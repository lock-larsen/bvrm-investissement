-- =============================================================================
-- BVRM — 007-activation.sql : dépôt d'activation, numéro de série et créditure
-- À exécuter APRÈS db.sql et migration.sql, avec le rôle bvrm_owner. Rejouable.
--
-- Parcours :
--   1. L'investisseur dépose sa pièce d'identité (CNI) : inscription complète.
--   2. Il crée sa demande de dépôt d'activation (100 000 FCFA minimum) : la base
--      génère un numéro de série unique BVRM-AAAA-XXXXXX qu'il envoie à son
--      agent par WhatsApp. La demande reste « en attente de confirmation ».
--   3. L'admin (back-office, rôle bvrm_backoffice) crédite la demande après
--      encaissement : le compte espèces est ouvert (KYC approuvé exigé), le
--      solde crédité, l'horodatage posé, et le compte est activé si la demande
--      portait l'activation. Les recharges suivantes exigent 10 000 FCFA min.
--   4. Tant que le compte n'est pas activé, les ordres sont refusés.
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.users') IS NULL THEN
    RAISE EXCEPTION 'bvrm.users est absente : exécutez db.sql puis migration.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Colonnes
-- -----------------------------------------------------------------------------
ALTER TABLE bvrm.users
  ADD COLUMN IF NOT EXISTS activated_at timestamptz;

ALTER TABLE bvrm.operation_request
  ADD COLUMN IF NOT EXISTS serial_code   text,
  ADD COLUMN IF NOT EXISTS is_activation boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credited_at   timestamptz,
  ADD COLUMN IF NOT EXISTS contact_email text;

CREATE UNIQUE INDEX IF NOT EXISTS operation_request_serial
  ON bvrm.operation_request (serial_code) WHERE serial_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS operation_request_status
  ON bvrm.operation_request (status, created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. Journal d'espèces : nouveau motif « deposit » (créditure par l'admin)
--    Les gardes de db.sql sont reconstruites avec des noms explicites.
-- -----------------------------------------------------------------------------
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'bvrm.cash_ledger_entry'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) LIKE '%opening%'
  LOOP
    EXECUTE format('ALTER TABLE bvrm.cash_ledger_entry DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE bvrm.cash_ledger_entry
  ADD CONSTRAINT cash_ledger_entry_reason_check
    CHECK (reason IN ('opening', 'deposit', 'reserve', 'cancel', 'execution')),
  ADD CONSTRAINT cash_ledger_entry_order_check
    CHECK ((reason IN ('opening', 'deposit')) = (order_id IS NULL)),
  ADD CONSTRAINT cash_ledger_entry_amount_check
    CHECK (reason NOT IN ('opening', 'deposit') OR (available_delta > 0 AND reserved_delta = 0));

-- -----------------------------------------------------------------------------
-- 3. Annuaire des admins (back-office). Identité et mots de passe gérés par
--    Neon Auth ; lecture/écriture du profil réservées à bvrm_backoffice et à
--    bvrm_owner (scripts de migration). Les bases existantes sont migrées par
--    db/012-staff-neon-auth.sql.
-- -----------------------------------------------------------------------------
-- Annuaire des admins (back-office) : identité et mots de passe gérés par Neon
-- Auth (Better Auth managé) ; l'appartenance à bvrm.staff vaut privilège admin.
-- Lecture et ajout par bvrm_backoffice, mise à jour du profil par le titulaire
-- de la session (contexte bvrm.staff_email), migrations par bvrm_owner.
CREATE TABLE IF NOT EXISTS bvrm.staff (
  email      text PRIMARY KEY
             CHECK (email = lower(email) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
                    AND char_length(email) BETWEEN 5 AND 254),
  full_name  text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 80),
  phone      text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bvrm.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE bvrm.staff FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS staff_select_staff ON bvrm.staff;
CREATE POLICY staff_select_staff ON bvrm.staff FOR SELECT TO bvrm_backoffice USING (true);

GRANT SELECT ON bvrm.staff TO bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 4. Accès bvrm_core aux demandes d'opération et à l'activation
--    (fonctions SECURITY DEFINER de dépôt/créditure, comme place_order).
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS operation_select_core ON bvrm.operation_request;
DROP POLICY IF EXISTS operation_insert_core ON bvrm.operation_request;
DROP POLICY IF EXISTS operation_update_core ON bvrm.operation_request;
CREATE POLICY operation_select_core ON bvrm.operation_request FOR SELECT TO bvrm_core USING (true);
CREATE POLICY operation_insert_core ON bvrm.operation_request FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY operation_update_core ON bvrm.operation_request FOR UPDATE TO bvrm_core
  USING (status IN ('pending', 'processing'))
  WITH CHECK (status IN ('processing', 'completed', 'rejected'));

DROP POLICY IF EXISTS users_select_core ON bvrm.users;
DROP POLICY IF EXISTS users_update_core ON bvrm.users;
CREATE POLICY users_select_core ON bvrm.users FOR SELECT TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY users_update_core ON bvrm.users FOR UPDATE TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

GRANT SELECT, INSERT, UPDATE ON bvrm.operation_request TO bvrm_core;
GRANT SELECT ON bvrm.users TO bvrm_core;
GRANT UPDATE (activated_at) ON bvrm.users TO bvrm_core;

-- -----------------------------------------------------------------------------
-- 5. Création d'une demande de dépôt avec numéro de série (investisseur).
--    Retourne le numéro de série à envoyer à l'agent par WhatsApp.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bvrm.request_deposit(p_amount numeric, p_channel text, p_email text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user      uuid := bvrm.current_user_id();
  v_activated boolean;
  v_code      text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  IF p_amount IS NULL OR round(p_amount, 2) <= 0 OR round(p_amount, 2) > 100000000
     OR coalesce(p_channel, '') NOT IN ('mobile_money', 'bank') THEN
    RAISE EXCEPTION 'montant ou canal invalide' USING ERRCODE = '22023';
  END IF;
  IF p_email IS NULL OR char_length(p_email) > 254
     OR p_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'e-mail de contact invalide' USING ERRCODE = '22023';
  END IF;
  SELECT activated_at IS NOT NULL INTO v_activated FROM bvrm.users WHERE user_id = v_user;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profil introuvable' USING ERRCODE = 'P0002';
  END IF;
  IF round(p_amount, 2) < (CASE WHEN v_activated THEN 10000 ELSE 100000 END) THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = CASE WHEN v_activated
        THEN 'La recharge exige au moins 10 000 FCFA.'
        ELSE 'Le dépôt d''activation exige au moins 100 000 FCFA.' END;
  END IF;
  LOOP
    v_code := 'BVRM-' || to_char(now(), 'YYYY') || '-'
      || upper(substr(md5(v_user::text || clock_timestamp()::text || random()::text), 1, 6));
    BEGIN
      INSERT INTO bvrm.operation_request
        (user_id, kind, amount, channel, serial_code, is_activation, contact_email)
      VALUES
        (v_user, 'deposit', round(p_amount, 2), p_channel, v_code, NOT v_activated, lower(p_email));
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      CONTINUE;
    END;
  END LOOP;
  RETURN v_code;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Créditure d'un dépôt (admin). Appelée dans le contexte du propriétaire de
--    la demande (set_config('bvrm.user_id', …)), comme execute_order.
--    Retourne le montant crédité.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bvrm.credit_deposit(p_request_id uuid)
RETURNS numeric(18,2)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user      uuid := bvrm.current_user_id();
  v_amount    numeric(18,2);
  v_activation boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  SELECT amount, is_activation INTO v_amount, v_activation
    FROM bvrm.operation_request
   WHERE id = p_request_id AND user_id = v_user AND kind = 'deposit' AND status = 'pending'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dépôt introuvable ou déjà traité' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM bvrm.cash_account WHERE user_id = v_user) THEN
    IF NOT EXISTS (SELECT 1 FROM bvrm.kyc_case WHERE user_id = v_user AND status = 'approved') THEN
      RAISE EXCEPTION USING ERRCODE = '42501',
        MESSAGE = 'Validez d''abord le dossier KYC du client avant de créditer.';
    END IF;
    INSERT INTO bvrm.cash_account (user_id) VALUES (v_user);
  END IF;
  INSERT INTO bvrm.cash_ledger_entry (user_id, available_delta, reserved_delta, reason)
    VALUES (v_user, v_amount, 0, 'deposit');
  UPDATE bvrm.operation_request SET status = 'completed', credited_at = now()
   WHERE id = p_request_id;
  IF v_activation THEN
    UPDATE bvrm.users SET activated_at = now() WHERE user_id = v_user;
  END IF;
  RETURN v_amount;
END $$;

REVOKE ALL ON FUNCTION bvrm.request_deposit(numeric, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION bvrm.credit_deposit(uuid) FROM PUBLIC;
GRANT CREATE ON SCHEMA bvrm TO bvrm_core;
ALTER FUNCTION bvrm.request_deposit(numeric, text, text) OWNER TO bvrm_core;
ALTER FUNCTION bvrm.credit_deposit(uuid) OWNER TO bvrm_core;
REVOKE CREATE ON SCHEMA bvrm FROM bvrm_core;
GRANT EXECUTE ON FUNCTION bvrm.request_deposit(numeric, text, text) TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.credit_deposit(uuid) TO bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 7. Vue d'état du compte : exposer l'activation (rejoue migration.sql + colonne)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW bvrm.account_status WITH (security_invoker = true) AS
SELECT u.user_id,
       u.first_name, u.last_name, u.full_name, u.phone, u.country_code,
       idoc.kind   AS identity_kind,
       idoc.id     AS identity_document_id,
       idoc.status AS identity_document_status,
       (idoc.id IS NOT NULL) AS registration_complete,
       k.status    AS kyc_status,
       u.activated_at
FROM bvrm.users u
LEFT JOIN bvrm.kyc_case k ON k.user_id = u.user_id
LEFT JOIN LATERAL (
  SELECT d.id, d.kind, d.status
  FROM bvrm.document d
  WHERE d.user_id = u.user_id
    AND d.kind IN ('passport', 'identity-card', 'residence-card')
    AND d.status <> 'rejected'
  ORDER BY d.created_at DESC
  LIMIT 1
) idoc ON true;

REVOKE ALL ON bvrm.account_status FROM PUBLIC;
GRANT SELECT ON bvrm.account_status TO bvrm_runtime, bvrm_backoffice;

COMMIT;
