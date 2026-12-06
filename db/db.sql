-- =============================================================================
-- BVRM — db.sql : schéma normalisé pour Neon (Neon Auth = Better Auth managé)
-- Prérequis : PostgreSQL 15+ ; table neon_auth."user" (id uuid) existante.
-- Exécution : UNE fois, avec le rôle propriétaire bvrm_owner, sur un schéma
--             bvrm inexistant. Ensuite seulement : migration.sql.
-- Tout est transactionnel : la moindre garde ou assertion qui échoue annule tout.
--
-- Rôles (existants chez toi : bvrm_owner, bvrm_runtime, bvrm_app, bvrm_web)
--   bvrm_owner      propriétaire des objets, migrations UNIQUEMENT. Membre de
--                   neon_superuser => contourne la RLS : jamais utilisé par l'appli.
--   bvrm_runtime    groupe NOLOGIN portant tous les droits applicatifs.
--   bvrm_app/_web   rôles de connexion de l'appli, membres de bvrm_runtime.
--   bvrm_core       NOLOGIN (créé ici) : propriétaire des fonctions SECURITY
--                   DEFINER de trading, soumis à la RLS.
--   bvrm_backoffice NOLOGIN (créé ici) : décisions KYC, exécution des ordres.
--                   À accorder à des comptes de connexion DISTINCTS, jamais à
--                   bvrm_app/bvrm_web.
-- =============================================================================

-- Pour repartir de zéro (DESTRUCTIF, sauvegarde d'abord) :
--   DROP SCHEMA bvrm CASCADE;

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. Gardes
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF current_user <> 'bvrm_owner' THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bvrm') THEN
    RAISE EXCEPTION 'Le schéma bvrm existe déjà : sauvegardez puis DROP SCHEMA bvrm CASCADE.';
  END IF;
  IF to_regclass('neon_auth."user"') IS NULL THEN
    RAISE EXCEPTION 'neon_auth."user" est absente : activez Neon Auth avant ce script.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'neon_auth' AND table_name = 'user'
                   AND column_name = 'id' AND data_type = 'uuid') THEN
    RAISE EXCEPTION 'neon_auth."user".id n''est pas de type uuid : adaptez bvrm.users.user_id.';
  END IF;
  IF NOT has_table_privilege(current_user, 'neon_auth."user"', 'REFERENCES') THEN
    RAISE EXCEPTION '% n''a pas le droit REFERENCES sur neon_auth."user".', current_user;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Rôles
-- -----------------------------------------------------------------------------
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['bvrm_runtime', 'bvrm_app', 'bvrm_web', 'bvrm_core', 'bvrm_backoffice'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I %s NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
                     r, CASE WHEN r IN ('bvrm_app', 'bvrm_web') THEN 'LOGIN' ELSE 'NOLOGIN' END);
    ELSIF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r
                  AND (rolsuper OR rolbypassrls OR rolreplication OR rolcreaterole OR rolcreatedb)) THEN
      RAISE EXCEPTION 'Le rôle % existe avec des privilèges de contournement : corrigez-le (ALTER ROLE) ou recréez-le en SQL.', r;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser')
       AND pg_has_role(r, 'neon_superuser', 'MEMBER') THEN
      RAISE EXCEPTION 'Le rôle % est membre de neon_superuser (rôle créé via la console ?) : recréez-le en SQL.', r;
    END IF;
  END LOOP;
END $$;

ALTER ROLE bvrm_runtime NOLOGIN;
ALTER ROLE bvrm_app INHERIT;
ALTER ROLE bvrm_web INHERIT;
GRANT bvrm_runtime TO bvrm_app, bvrm_web;
GRANT bvrm_core TO CURRENT_USER;          -- nécessaire pour ALTER FUNCTION ... OWNER TO

-- Les mots de passe de bvrm_app / bvrm_web se définissent hors script (ALTER ROLE ... PASSWORD).
ALTER ROLE bvrm_app SET statement_timeout = '15s';
ALTER ROLE bvrm_app SET lock_timeout = '5s';
ALTER ROLE bvrm_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE bvrm_app SET row_security = on;
ALTER ROLE bvrm_web SET statement_timeout = '15s';
ALTER ROLE bvrm_web SET lock_timeout = '5s';
ALTER ROLE bvrm_web SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE bvrm_web SET row_security = on;

-- Aucun accès des rôles applicatifs à neon_auth (hashes, jetons de session).
-- (Pas de REVOKE sur PUBLIC : on ne touche pas aux droits propres à Neon Auth.)
REVOKE ALL ON SCHEMA neon_auth FROM bvrm_runtime, bvrm_app, bvrm_web, bvrm_core, bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 2. Schéma et contexte utilisateur
-- -----------------------------------------------------------------------------
CREATE SCHEMA bvrm;
REVOKE ALL ON SCHEMA bvrm FROM PUBLIC;
GRANT USAGE ON SCHEMA bvrm TO bvrm_runtime, bvrm_core, bvrm_backoffice;

-- Contexte posé par le SERVEUR (jamais le navigateur), par transaction :
--   SELECT set_config('bvrm.user_id', '<neon_auth.user.id>', true);
-- Valeur absente ou invalide => NULL => aucune ligne visible.
CREATE FUNCTION bvrm.current_user_id() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE SET search_path = pg_catalog AS $$
  SELECT CASE WHEN v ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              THEN v::uuid END
  FROM (SELECT nullif(current_setting('bvrm.user_id', true), '') AS v) s
$$;

-- -----------------------------------------------------------------------------
-- 3. Référentiels (lecture seule)
-- -----------------------------------------------------------------------------
CREATE TABLE bvrm.country (
  code text PRIMARY KEY CHECK (code ~ '^[A-Z]{2}$'),
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 80)
);
CREATE TABLE bvrm.sector (
  id   smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 80)
);
CREATE TABLE bvrm.market_data_source (
  id   smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 80)
);
CREATE TABLE bvrm.consent_version (
  version      text PRIMARY KEY CHECK (char_length(version) BETWEEN 1 AND 32),
  published_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bvrm.fee_schedule (
  id             smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rate           numeric(6,5) NOT NULL CHECK (rate >= 0 AND rate < 1),
  effective_from timestamptz NOT NULL UNIQUE
);

-- Pays acceptés à l'inscription (UEMOA + CEMAC + AO, CD, ST). ZZ = autre pays.
INSERT INTO bvrm.country (code, name) VALUES
  ('CI', 'Côte d''Ivoire'), ('SN', 'Sénégal'), ('BF', 'Burkina Faso'), ('ML', 'Mali'),
  ('BJ', 'Bénin'), ('TG', 'Togo'), ('NE', 'Niger'), ('GW', 'Guinée-Bissau'),
  ('CM', 'Cameroun'), ('CF', 'République centrafricaine'), ('TD', 'Tchad'),
  ('CG', 'Congo'), ('GQ', 'Guinée équatoriale'), ('GA', 'Gabon'),
  ('AO', 'Angola'), ('CD', 'République démocratique du Congo'), ('ST', 'Sao Tomé-et-Principe'),
  ('ZZ', 'Autre pays');
INSERT INTO bvrm.fee_schedule (rate, effective_from) VALUES (0.013, timestamptz '2000-01-01');
-- Version de consentement initiale : à adapter à vos CGU réelles.
INSERT INTO bvrm.consent_version (version) VALUES ('cgu-v1');

-- -----------------------------------------------------------------------------
-- 4. Identité et conformité (ancrées sur neon_auth."user")
--    e-mail et mot de passe restent dans neon_auth (source unique, pas de doublon).
--    first_name/last_name = identité légale (distincte du nom d'affichage Neon Auth).
--    ON DELETE RESTRICT : un compte ne se supprime pas côté Neon Auth sans
--    procédure d'effacement contrôlée.
-- -----------------------------------------------------------------------------
CREATE TABLE bvrm.users (
  user_id      uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE RESTRICT,
  first_name   text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 80 AND first_name = btrim(first_name)),
  last_name    text NOT NULL CHECK (char_length(last_name)  BETWEEN 1 AND 80 AND last_name  = btrim(last_name)),
  full_name    text GENERATED ALWAYS AS (first_name || ' ' || last_name) STORED,
  phone        text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  country_code text NOT NULL REFERENCES bvrm.country (code),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz -- posé à la créditure du dépôt d'activation (back-office)
);
CREATE INDEX users_country ON bvrm.users (country_code);

CREATE TABLE bvrm.consent (
  user_id     uuid NOT NULL REFERENCES bvrm.users (user_id),
  version     text NOT NULL REFERENCES bvrm.consent_version (version),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, version)
);

CREATE TABLE bvrm.kyc_case (
  user_id      uuid PRIMARY KEY REFERENCES bvrm.users (user_id),
  status       text NOT NULL DEFAULT 'draft'
               CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')),
  submitted_at timestamptz,
  decided_at   timestamptz,
  CHECK (status = 'draft' OR submitted_at IS NOT NULL),
  CHECK ((status IN ('approved', 'rejected')) = (decided_at IS NOT NULL)),
  CHECK (decided_at IS NULL OR decided_at >= submitted_at)
);

-- Métadonnées des fichiers stockés dans Neon Object Storage (buckets privés S3).
-- La ligne n'est insérée qu'APRÈS confirmation que l'objet existe dans le bucket.
-- Convention : bucket = `kind` (passport, identity-card, residence-card, address-proof,
-- bank-statement, selfie, payment-proof) ; clé d'objet = {user_id}/{object_key}.
CREATE TABLE bvrm.document (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES bvrm.users (user_id),
  kind        text NOT NULL CHECK (kind IN ('passport', 'identity-card', 'residence-card',
                'address-proof', 'bank-statement', 'selfie', 'payment-proof')),
  object_key  uuid NOT NULL UNIQUE,
  mime_type   text NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  byte_size   integer NOT NULL CHECK (byte_size BETWEEN 1 AND 4194304),
  status      text NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending', 'quarantined', 'accepted', 'rejected')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_owner ON bvrm.document (user_id, created_at DESC);
-- Accélère le test « pièce d'identité fournie ? » (inscription achevée).
CREATE INDEX document_identity ON bvrm.document (user_id)
  WHERE kind IN ('passport', 'identity-card', 'residence-card') AND status <> 'rejected';

-- -----------------------------------------------------------------------------
-- 5. Marché
-- -----------------------------------------------------------------------------
CREATE TABLE bvrm.instrument (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code         text NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 1 AND 32),
  name         text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  kind         text NOT NULL CHECK (kind IN ('equity', 'bond', 'index')),
  country_code text REFERENCES bvrm.country (code),
  sector_id    smallint REFERENCES bvrm.sector (id),
  is_tradable  boolean NOT NULL DEFAULT false,
  UNIQUE (id, kind),
  CHECK (kind <> 'index' OR NOT is_tradable)
);
CREATE INDEX instrument_country ON bvrm.instrument (country_code);
CREATE INDEX instrument_sector  ON bvrm.instrument (sector_id);

CREATE TABLE bvrm.bond_terms (
  instrument_id integer PRIMARY KEY,
  kind          text NOT NULL DEFAULT 'bond' CHECK (kind = 'bond'),
  coupon_rate   numeric(8,4) NOT NULL CHECK (coupon_rate >= 0),
  maturity_date date NOT NULL,
  FOREIGN KEY (instrument_id, kind) REFERENCES bvrm.instrument (id, kind)
);

CREATE TABLE bvrm.quote (
  instrument_id integer NOT NULL REFERENCES bvrm.instrument (id),
  source_id     smallint NOT NULL REFERENCES bvrm.market_data_source (id),
  quoted_at     timestamptz NOT NULL,
  price         numeric(18,2) NOT NULL CHECK (price > 0),
  PRIMARY KEY (instrument_id, source_id, quoted_at)
);
CREATE INDEX quote_latest ON bvrm.quote (instrument_id, quoted_at DESC);

CREATE VIEW bvrm.instrument_last_quote WITH (security_invoker = true) AS
SELECT i.id AS instrument_id, i.code, lq.source_id, lq.quoted_at, lq.price,
       round((lq.price - pq.price) / pq.price * 100, 4) AS variation_pct
FROM bvrm.instrument i
JOIN LATERAL (
  SELECT q.source_id, q.quoted_at, q.price FROM bvrm.quote q
  WHERE q.instrument_id = i.id ORDER BY q.quoted_at DESC LIMIT 1
) lq ON true
LEFT JOIN LATERAL (
  SELECT q.price FROM bvrm.quote q
  WHERE q.instrument_id = i.id AND q.source_id = lq.source_id
  ORDER BY q.quoted_at DESC LIMIT 1 OFFSET 1
) pq ON true;

-- -----------------------------------------------------------------------------
-- 6. Trading : compte espèces, titres, ordres, journal
--    Les soldes ne changent que par insertion dans cash_ledger_entry.
--    Le compte espèces s'ouvre après KYC approuvé (back-office), sans solde offert.
-- -----------------------------------------------------------------------------
CREATE TABLE bvrm.cash_account (
  user_id   uuid PRIMARY KEY REFERENCES bvrm.users (user_id),
  available numeric(18,2) NOT NULL DEFAULT 0
            CONSTRAINT cash_account_available_nonneg CHECK (available >= 0),
  reserved  numeric(18,2) NOT NULL DEFAULT 0
            CONSTRAINT cash_account_reserved_nonneg CHECK (reserved >= 0),
  opened_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE bvrm.holding (
  user_id       uuid NOT NULL REFERENCES bvrm.cash_account (user_id),
  instrument_id integer NOT NULL REFERENCES bvrm.instrument (id),
  available     bigint NOT NULL DEFAULT 0 CONSTRAINT holding_available_nonneg CHECK (available >= 0),
  reserved      bigint NOT NULL DEFAULT 0 CONSTRAINT holding_reserved_nonneg CHECK (reserved >= 0),
  PRIMARY KEY (user_id, instrument_id)
);
CREATE INDEX holding_instrument ON bvrm.holding (instrument_id);

-- unit_price : prix limite (limit) ou cours de référence figé (market).
-- fee_rate   : taux figé à la création, issu de fee_schedule.
CREATE TABLE bvrm.trade_order (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES bvrm.cash_account (user_id),
  request_id    uuid NOT NULL,
  instrument_id integer NOT NULL REFERENCES bvrm.instrument (id),
  side          text NOT NULL CHECK (side IN ('buy', 'sell')),
  order_type    text NOT NULL CHECK (order_type IN ('market', 'limit')),
  quantity      integer NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
  unit_price    numeric(18,2) NOT NULL CHECK (unit_price > 0),
  fee_rate      numeric(6,5) NOT NULL CHECK (fee_rate >= 0 AND fee_rate < 1),
  gross         numeric(18,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  fee           numeric(18,2) GENERATED ALWAYS AS (round(quantity * unit_price * fee_rate, 2)) STORED,
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executed', 'cancelled')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  closed_at     timestamptz,
  UNIQUE (user_id, request_id),
  UNIQUE (id, user_id),
  CHECK ((status = 'pending') = (closed_at IS NULL))
);
CREATE INDEX trade_order_owner      ON bvrm.trade_order (user_id, created_at DESC);
CREATE INDEX trade_order_pending    ON bvrm.trade_order (created_at) WHERE status = 'pending';
CREATE INDEX trade_order_instrument ON bvrm.trade_order (instrument_id);

CREATE TABLE bvrm.cash_ledger_entry (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES bvrm.cash_account (user_id),
  order_id        uuid,
  available_delta numeric(18,2) NOT NULL,
  reserved_delta  numeric(18,2) NOT NULL,
  reason          text NOT NULL CONSTRAINT cash_ledger_entry_reason_check
                  CHECK (reason IN ('opening', 'deposit', 'reserve', 'cancel', 'execution')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (order_id, user_id) REFERENCES bvrm.trade_order (id, user_id),
  CONSTRAINT cash_ledger_entry_delta_check CHECK (available_delta <> 0 OR reserved_delta <> 0),
  CONSTRAINT cash_ledger_entry_order_check CHECK ((reason IN ('opening', 'deposit')) = (order_id IS NULL)),
  CONSTRAINT cash_ledger_entry_amount_check
    CHECK (reason NOT IN ('opening', 'deposit') OR (available_delta > 0 AND reserved_delta = 0)),
  CHECK (reason NOT IN ('reserve', 'cancel') OR available_delta + reserved_delta = 0)
);
CREATE INDEX cash_ledger_owner ON bvrm.cash_ledger_entry (user_id, id DESC);
CREATE INDEX cash_ledger_order ON bvrm.cash_ledger_entry (order_id) WHERE order_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 7. Demandes (dépôt, retrait, attestation) et support
-- -----------------------------------------------------------------------------
CREATE TABLE bvrm.operation_request (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES bvrm.users (user_id),
  kind          text NOT NULL CHECK (kind IN ('deposit', 'withdrawal', 'certificate')),
  amount        numeric(18,2),
  channel       text CHECK (channel IN ('mobile_money', 'bank')),
  status        text NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'processing', 'completed', 'rejected', 'cancelled')),
  serial_code   text, -- numéro de série du dépôt, à envoyer à l'agent par WhatsApp
  is_activation boolean NOT NULL DEFAULT false, -- dépôt d'activation (100 000 min.)
  credited_at   timestamptz, -- créditure par l'admin
  contact_email text, -- e-mail de notification du titulaire, copié à la création
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'certificate' AND amount IS NULL AND channel IS NULL)
      OR (kind <> 'certificate' AND amount IS NOT NULL AND amount > 0 AND channel IS NOT NULL))
);
CREATE INDEX operation_request_owner ON bvrm.operation_request (user_id, created_at DESC);
CREATE UNIQUE INDEX operation_request_serial ON bvrm.operation_request (serial_code)
  WHERE serial_code IS NOT NULL;
CREATE INDEX operation_request_status ON bvrm.operation_request (status, created_at DESC);

CREATE TABLE bvrm.support_request (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES bvrm.users (user_id),
  message    text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 3000),
  status     text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_request_owner ON bvrm.support_request (user_id, created_at DESC);

-- Annuaire des admins du back-office : identité (e-mail) et mots de passe gérés
-- par Neon Auth (Better Auth managé) ; l'appartenance à bvrm.staff vaut
-- privilège admin. Propriétés : nom complet et téléphone. Écritures :
-- bvrm_backoffice (ajout d'un admin, mise à jour du profil via le contexte
-- bvrm.staff_email) et bvrm_owner (scripts de migration).
CREATE TABLE bvrm.staff (
  email      text PRIMARY KEY
             CHECK (email = lower(email) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
                    AND char_length(email) BETWEEN 5 AND 254),
  full_name  text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 80),
  phone      text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 8. Triggers d'intégrité (invoker, search_path figé)
-- -----------------------------------------------------------------------------
-- users : horodatage ; le nom légal est verrouillé une fois le KYC soumis/approuvé.
CREATE FUNCTION bvrm.users_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (NEW.first_name, NEW.last_name) IS DISTINCT FROM (OLD.first_name, OLD.last_name)
     AND EXISTS (SELECT 1 FROM bvrm.kyc_case k
                 WHERE k.user_id = OLD.user_id AND k.status IN ('submitted', 'approved')) THEN
    RAISE EXCEPTION 'le nom légal est verrouillé une fois le dossier KYC soumis' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER users_guard BEFORE UPDATE ON bvrm.users
  FOR EACH ROW EXECUTE FUNCTION bvrm.users_guard();

CREATE FUNCTION bvrm.forbid_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN RAISE EXCEPTION '% est en ajout seul', TG_TABLE_NAME USING ERRCODE = '42501'; END $$;
CREATE TRIGGER ledger_append_only BEFORE UPDATE OR DELETE ON bvrm.cash_ledger_entry
  FOR EACH ROW EXECUTE FUNCTION bvrm.forbid_mutation();
CREATE TRIGGER ledger_no_truncate BEFORE TRUNCATE ON bvrm.cash_ledger_entry
  FOR EACH STATEMENT EXECUTE FUNCTION bvrm.forbid_mutation();
CREATE TRIGGER consent_append_only BEFORE UPDATE OR DELETE ON bvrm.consent
  FOR EACH ROW EXECUTE FUNCTION bvrm.forbid_mutation();

-- Machine à états KYC : draft→submitted (pièce d'identité requise),
-- submitted→approved|rejected, rejected→draft.
CREATE FUNCTION bvrm.kyc_case_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.user_id <> OLD.user_id THEN
    RAISE EXCEPTION 'kyc_case.user_id est immuable' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = OLD.status THEN
    NEW.submitted_at := OLD.submitted_at; NEW.decided_at := OLD.decided_at;
  ELSIF OLD.status = 'draft' AND NEW.status = 'submitted' THEN
    IF NOT EXISTS (SELECT 1 FROM bvrm.document d
                   WHERE d.user_id = NEW.user_id
                     AND d.kind IN ('passport', 'identity-card', 'residence-card')
                     AND d.status <> 'rejected') THEN
      RAISE EXCEPTION 'pièce d''identité requise pour soumettre le dossier KYC' USING ERRCODE = '23514';
    END IF;
    NEW.submitted_at := now(); NEW.decided_at := NULL;
  ELSIF OLD.status = 'submitted' AND NEW.status IN ('approved', 'rejected') THEN
    NEW.submitted_at := OLD.submitted_at; NEW.decided_at := now();
  ELSIF OLD.status = 'rejected' AND NEW.status = 'draft' THEN
    NEW.submitted_at := OLD.submitted_at; NEW.decided_at := NULL;
  ELSE
    RAISE EXCEPTION 'transition KYC invalide : % -> %', OLD.status, NEW.status USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER kyc_case_guard BEFORE UPDATE ON bvrm.kyc_case
  FOR EACH ROW EXECUTE FUNCTION bvrm.kyc_case_guard();

-- Un ordre est immuable, sauf pending -> executed|cancelled.
CREATE FUNCTION bvrm.trade_order_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF (NEW.id, NEW.user_id, NEW.request_id, NEW.instrument_id, NEW.side, NEW.order_type,
      NEW.quantity, NEW.unit_price, NEW.fee_rate, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.user_id, OLD.request_id, OLD.instrument_id, OLD.side, OLD.order_type,
      OLD.quantity, OLD.unit_price, OLD.fee_rate, OLD.created_at) THEN
    RAISE EXCEPTION 'ordre immuable' USING ERRCODE = '23514';
  END IF;
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'ordre déjà clôturé' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trade_order_guard BEFORE UPDATE ON bvrm.trade_order
  FOR EACH ROW EXECUTE FUNCTION bvrm.trade_order_guard();

-- Les soldes ne se modifient que depuis le trigger du journal (profondeur >= 2).
CREATE FUNCTION bvrm.cash_account_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF pg_trigger_depth() < 2 THEN
    RAISE EXCEPTION 'les soldes sont maintenus par le journal' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cash_account_guard BEFORE UPDATE ON bvrm.cash_account
  FOR EACH ROW EXECUTE FUNCTION bvrm.cash_account_guard();

CREATE FUNCTION bvrm.apply_cash_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE bvrm.cash_account
     SET available = available + NEW.available_delta,
         reserved  = reserved  + NEW.reserved_delta
   WHERE user_id = NEW.user_id;
  RETURN NULL;
END $$;
CREATE TRIGGER cash_ledger_apply AFTER INSERT ON bvrm.cash_ledger_entry
  FOR EACH ROW EXECUTE FUNCTION bvrm.apply_cash_entry();

-- -----------------------------------------------------------------------------
-- 9. Fonctions métier SECURITY DEFINER (propriétaire bvrm_core, soumis à la RLS)
--    Toutes opèrent uniquement sur l'utilisateur du contexte bvrm.user_id.
-- -----------------------------------------------------------------------------
-- Idempotente sur (utilisateur, request_id) : un rejeu identique renvoie le même
-- ordre ; un rejeu avec des paramètres différents est refusé.
CREATE FUNCTION bvrm.place_order(
  p_request_id uuid, p_instrument_id integer, p_side text, p_order_type text,
  p_quantity integer, p_limit_price numeric DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user     uuid := bvrm.current_user_id();
  v_avail    numeric(18,2);
  v_existing bvrm.trade_order;
  v_price    numeric(18,2);
  v_rate     numeric(6,5);
  v_order    uuid;
  v_total    numeric(18,2);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  IF p_request_id IS NULL OR p_quantity IS NULL OR p_quantity NOT BETWEEN 1 AND 100000
     OR coalesce(p_side, '') NOT IN ('buy', 'sell')
     OR coalesce(p_order_type, '') NOT IN ('market', 'limit') THEN
    RAISE EXCEPTION 'ordre invalide' USING ERRCODE = '22023';
  END IF;

  -- Verrou du compte : sérialise les ordres d'un même utilisateur.
  SELECT available INTO v_avail FROM bvrm.cash_account WHERE user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'compte espèces non ouvert' USING ERRCODE = '55000';
  END IF;

  SELECT * INTO v_existing FROM bvrm.trade_order
   WHERE user_id = v_user AND request_id = p_request_id;
  IF FOUND THEN
    IF (v_existing.instrument_id, v_existing.side, v_existing.order_type, v_existing.quantity)
         IS DISTINCT FROM (p_instrument_id, p_side, p_order_type, p_quantity)
       OR (p_order_type = 'limit' AND v_existing.unit_price IS DISTINCT FROM p_limit_price) THEN
      RAISE EXCEPTION 'conflit d''idempotence' USING ERRCODE = '22023';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM bvrm.instrument WHERE id = p_instrument_id AND is_tradable) THEN
    RAISE EXCEPTION 'instrument non négociable' USING ERRCODE = '22023';
  END IF;
  IF p_order_type = 'limit' THEN
    IF p_limit_price IS NULL OR p_limit_price NOT BETWEEN 0.01 AND 100000000
       OR p_limit_price <> round(p_limit_price, 2) THEN
      RAISE EXCEPTION 'prix limite invalide' USING ERRCODE = '22023';
    END IF;
    v_price := p_limit_price;
  ELSE
    IF p_limit_price IS NOT NULL THEN
      RAISE EXCEPTION 'prix incompatible avec le type d''ordre' USING ERRCODE = '22023';
    END IF;
    SELECT q.price INTO v_price FROM bvrm.quote q
     WHERE q.instrument_id = p_instrument_id ORDER BY q.quoted_at DESC LIMIT 1;
    IF v_price IS NULL THEN
      RAISE EXCEPTION 'aucun cours disponible' USING ERRCODE = '22023';
    END IF;
  END IF;
  SELECT f.rate INTO v_rate FROM bvrm.fee_schedule f
   WHERE f.effective_from <= now() ORDER BY f.effective_from DESC LIMIT 1;
  IF v_rate IS NULL THEN
    RAISE EXCEPTION 'barème de frais absent' USING ERRCODE = '22023';
  END IF;

  INSERT INTO bvrm.trade_order (user_id, request_id, instrument_id, side, order_type,
                                quantity, unit_price, fee_rate)
  VALUES (v_user, p_request_id, p_instrument_id, p_side, p_order_type,
          p_quantity, v_price, v_rate)
  RETURNING id, gross + fee INTO v_order, v_total;

  IF p_side = 'buy' THEN
    IF v_avail < v_total THEN
      RAISE EXCEPTION 'solde insuffisant' USING ERRCODE = '23514';
    END IF;
    INSERT INTO bvrm.cash_ledger_entry (user_id, order_id, available_delta, reserved_delta, reason)
    VALUES (v_user, v_order, -v_total, v_total, 'reserve');
  ELSE
    UPDATE bvrm.holding SET available = available - p_quantity, reserved = reserved + p_quantity
     WHERE user_id = v_user AND instrument_id = p_instrument_id AND available >= p_quantity;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'titres insuffisants' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN v_order;
END $$;

CREATE FUNCTION bvrm.cancel_order(p_order_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user uuid := bvrm.current_user_id();
  v_side text; v_instr integer; v_qty integer; v_total numeric(18,2);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  PERFORM 1 FROM bvrm.cash_account WHERE user_id = v_user FOR UPDATE;
  UPDATE bvrm.trade_order SET status = 'cancelled', closed_at = now()
   WHERE id = p_order_id AND user_id = v_user AND status = 'pending'
  RETURNING side, instrument_id, quantity, gross + fee INTO v_side, v_instr, v_qty, v_total;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ordre introuvable ou non annulable' USING ERRCODE = 'P0002';
  END IF;
  IF v_side = 'buy' THEN
    INSERT INTO bvrm.cash_ledger_entry (user_id, order_id, available_delta, reserved_delta, reason)
    VALUES (v_user, p_order_id, v_total, -v_total, 'cancel');
  ELSE
    UPDATE bvrm.holding SET available = available + v_qty, reserved = reserved - v_qty
     WHERE user_id = v_user AND instrument_id = v_instr;
  END IF;
END $$;

-- Réservée au moteur d'exécution (bvrm_backoffice), dans le contexte du propriétaire de l'ordre.
CREATE FUNCTION bvrm.execute_order(p_order_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user uuid := bvrm.current_user_id();
  v_side text; v_instr integer; v_qty integer; v_gross numeric(18,2); v_fee numeric(18,2);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  PERFORM 1 FROM bvrm.cash_account WHERE user_id = v_user FOR UPDATE;
  UPDATE bvrm.trade_order SET status = 'executed', closed_at = now()
   WHERE id = p_order_id AND user_id = v_user AND status = 'pending'
  RETURNING side, instrument_id, quantity, gross, fee INTO v_side, v_instr, v_qty, v_gross, v_fee;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ordre introuvable ou déjà clôturé' USING ERRCODE = 'P0002';
  END IF;
  IF v_side = 'buy' THEN
    INSERT INTO bvrm.holding (user_id, instrument_id, available)
    VALUES (v_user, v_instr, v_qty)
    ON CONFLICT (user_id, instrument_id)
    DO UPDATE SET available = bvrm.holding.available + EXCLUDED.available;
    INSERT INTO bvrm.cash_ledger_entry (user_id, order_id, available_delta, reserved_delta, reason)
    VALUES (v_user, p_order_id, 0, -(v_gross + v_fee), 'execution');
  ELSE
    UPDATE bvrm.holding SET reserved = reserved - v_qty
     WHERE user_id = v_user AND instrument_id = v_instr;
    INSERT INTO bvrm.cash_ledger_entry (user_id, order_id, available_delta, reserved_delta, reason)
    VALUES (v_user, p_order_id, v_gross - v_fee, 0, 'execution');
  END IF;
END $$;

-- Ouverture du compte espèces : back-office uniquement, après KYC approuvé.
CREATE FUNCTION bvrm.open_cash_account(p_opening_amount numeric) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE v_user uuid := bvrm.current_user_id();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  IF p_opening_amount IS NULL OR round(p_opening_amount, 2) <= 0 THEN
    RAISE EXCEPTION 'montant d''ouverture invalide' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM bvrm.kyc_case WHERE user_id = v_user AND status = 'approved') THEN
    RAISE EXCEPTION 'KYC non approuvé' USING ERRCODE = '42501';
  END IF;
  INSERT INTO bvrm.cash_account (user_id) VALUES (v_user);
  INSERT INTO bvrm.cash_ledger_entry (user_id, available_delta, reserved_delta, reason)
  VALUES (v_user, round(p_opening_amount, 2), 0, 'opening');
END $$;

-- Dépôt d'activation / recharge : crée la demande avec numéro de série unique
-- (BVRM-AAAA-XXXXXX) et retourne ce numéro, à envoyer à l'agent par WhatsApp.
-- Minimum : 100 000 FCFA tant que le compte n'est pas activé, 10 000 FCFA ensuite.
CREATE FUNCTION bvrm.request_deposit(p_amount numeric, p_channel text, p_email text)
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

-- Créditure d'un dépôt par l'admin (back-office), dans le contexte du
-- propriétaire de la demande. Ouvre le compte espèces (KYC approuvé exigé),
-- crédite le solde, journalise « deposit », horodate et active le compte
-- si la demande portait l'activation. Retourne le montant crédité.
CREATE FUNCTION bvrm.credit_deposit(p_request_id uuid)
RETURNS numeric(18,2)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  v_user       uuid := bvrm.current_user_id();
  v_amount     numeric(18,2);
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bvrm FROM PUBLIC;
GRANT CREATE ON SCHEMA bvrm TO bvrm_core;
ALTER FUNCTION bvrm.place_order(uuid, integer, text, text, integer, numeric) OWNER TO bvrm_core;
ALTER FUNCTION bvrm.cancel_order(uuid)                                       OWNER TO bvrm_core;
ALTER FUNCTION bvrm.execute_order(uuid)                                      OWNER TO bvrm_core;
ALTER FUNCTION bvrm.open_cash_account(numeric)                               OWNER TO bvrm_core;
ALTER FUNCTION bvrm.request_deposit(numeric, text, text)                     OWNER TO bvrm_core;
ALTER FUNCTION bvrm.credit_deposit(uuid)                                     OWNER TO bvrm_core;
REVOKE CREATE ON SCHEMA bvrm FROM bvrm_core;

GRANT EXECUTE ON FUNCTION bvrm.current_user_id() TO bvrm_runtime, bvrm_core, bvrm_backoffice;
GRANT EXECUTE ON FUNCTION bvrm.place_order(uuid, integer, text, text, integer, numeric) TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.cancel_order(uuid)         TO bvrm_runtime, bvrm_backoffice;
GRANT EXECUTE ON FUNCTION bvrm.execute_order(uuid)        TO bvrm_backoffice;
GRANT EXECUTE ON FUNCTION bvrm.open_cash_account(numeric) TO bvrm_backoffice;
GRANT EXECUTE ON FUNCTION bvrm.request_deposit(numeric, text, text)       TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.credit_deposit(uuid)                       TO bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 10. Privilèges de table (moindre privilège, au niveau colonne)
-- -----------------------------------------------------------------------------
GRANT SELECT ON bvrm.country, bvrm.sector, bvrm.market_data_source, bvrm.consent_version,
                bvrm.fee_schedule, bvrm.instrument, bvrm.bond_terms, bvrm.quote,
                bvrm.instrument_last_quote
  TO bvrm_runtime, bvrm_core, bvrm_backoffice;

-- bvrm_runtime (application)
GRANT SELECT ON bvrm.users, bvrm.consent, bvrm.kyc_case, bvrm.document, bvrm.cash_account,
                bvrm.cash_ledger_entry, bvrm.holding, bvrm.trade_order,
                bvrm.operation_request, bvrm.support_request TO bvrm_runtime;
GRANT INSERT (user_id, first_name, last_name, phone, country_code) ON bvrm.users TO bvrm_runtime;
GRANT UPDATE (first_name, last_name, phone, country_code)          ON bvrm.users TO bvrm_runtime;
GRANT INSERT (user_id, version)                        ON bvrm.consent TO bvrm_runtime;
GRANT INSERT (user_id)                                 ON bvrm.kyc_case TO bvrm_runtime;
GRANT UPDATE (status)                                  ON bvrm.kyc_case TO bvrm_runtime;
GRANT INSERT (user_id, kind, object_key, mime_type, byte_size) ON bvrm.document TO bvrm_runtime;
GRANT INSERT (user_id, kind, amount, channel)          ON bvrm.operation_request TO bvrm_runtime;
GRANT UPDATE (status)                                  ON bvrm.operation_request TO bvrm_runtime;
GRANT SELECT, INSERT, UPDATE ON bvrm.operation_request TO bvrm_core;
GRANT SELECT ON bvrm.users TO bvrm_core;
GRANT UPDATE (activated_at) ON bvrm.users TO bvrm_core;
GRANT INSERT (user_id, message)                        ON bvrm.support_request TO bvrm_runtime;

-- bvrm_backoffice
GRANT SELECT ON bvrm.users, bvrm.kyc_case, bvrm.document, bvrm.operation_request,
                bvrm.support_request, bvrm.trade_order, bvrm.staff,
                bvrm.cash_account, bvrm.cash_ledger_entry, bvrm.holding TO bvrm_backoffice;
GRANT UPDATE (status) ON bvrm.kyc_case, bvrm.document, bvrm.operation_request,
                         bvrm.support_request TO bvrm_backoffice;
GRANT INSERT ON bvrm.staff TO bvrm_backoffice;
GRANT UPDATE (full_name, phone) ON bvrm.staff TO bvrm_backoffice;

-- bvrm_core (fonctions métier uniquement)
GRANT SELECT ON bvrm.kyc_case, bvrm.cash_account, bvrm.cash_ledger_entry,
                bvrm.holding, bvrm.trade_order TO bvrm_core;
GRANT INSERT ON bvrm.cash_account, bvrm.cash_ledger_entry, bvrm.holding, bvrm.trade_order TO bvrm_core;
GRANT UPDATE (available, reserved) ON bvrm.cash_account, bvrm.holding TO bvrm_core;
GRANT UPDATE (status, closed_at)   ON bvrm.trade_order TO bvrm_core;

-- -----------------------------------------------------------------------------
-- 11. Row Level Security : activée ET forcée sur toutes les tables
--     (les politiques ciblent bvrm_runtime : bvrm_app et bvrm_web en sont membres)
-- -----------------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'bvrm' LOOP
    EXECUTE format('ALTER TABLE bvrm.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE bvrm.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['country', 'sector', 'market_data_source', 'consent_version',
                           'fee_schedule', 'instrument', 'bond_terms', 'quote'] LOOP
    EXECUTE format('CREATE POLICY %I ON bvrm.%I FOR SELECT TO bvrm_runtime, bvrm_core, bvrm_backoffice USING (true)',
                   t || '_read', t);
  END LOOP;
END $$;

-- users
CREATE POLICY users_select_own ON bvrm.users FOR SELECT TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY users_select_staff ON bvrm.users FOR SELECT TO bvrm_backoffice USING (true);
-- bvrm_core : lecture et pose de activated_at via credit_deposit (SECURITY DEFINER).
CREATE POLICY users_select_core ON bvrm.users FOR SELECT TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY users_update_core ON bvrm.users FOR UPDATE TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY users_insert_own ON bvrm.users FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY users_update_own ON bvrm.users FOR UPDATE TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

-- consent (ajout seul, via un parcours explicite)
CREATE POLICY consent_select_own ON bvrm.consent FOR SELECT TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY consent_insert_own ON bvrm.consent FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

-- kyc_case : le demandeur ouvre (draft) et soumet ; seul le back-office décide.
CREATE POLICY kyc_select_own ON bvrm.kyc_case FOR SELECT TO bvrm_runtime, bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY kyc_select_staff ON bvrm.kyc_case FOR SELECT TO bvrm_backoffice USING (true);
CREATE POLICY kyc_insert_own ON bvrm.kyc_case FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()) AND status = 'draft');
CREATE POLICY kyc_update_own ON bvrm.kyc_case FOR UPDATE TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()) AND status IN ('draft', 'rejected'))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()) AND status IN ('draft', 'submitted'));
CREATE POLICY kyc_update_staff ON bvrm.kyc_case FOR UPDATE TO bvrm_backoffice
  USING (status = 'submitted') WITH CHECK (status IN ('approved', 'rejected'));

-- document : dépôt libre par le titulaire (pièce d'identité à l'inscription, autres
-- pièces plus tard) ; le statut est décidé par le back-office / l'analyse antivirus.
CREATE POLICY document_select_own ON bvrm.document FOR SELECT TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY document_select_staff ON bvrm.document FOR SELECT TO bvrm_backoffice USING (true);
CREATE POLICY document_insert_own ON bvrm.document FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY document_update_staff ON bvrm.document FOR UPDATE TO bvrm_backoffice
  USING (status IN ('pending', 'quarantined'))
  WITH CHECK (status IN ('quarantined', 'accepted', 'rejected'));

-- cash_account / cash_ledger_entry / holding / trade_order : lecture par le titulaire,
-- écriture uniquement par les fonctions métier (bvrm_core), dans le contexte du titulaire.
CREATE POLICY cash_account_select_own ON bvrm.cash_account FOR SELECT TO bvrm_runtime, bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY cash_account_insert_core ON bvrm.cash_account FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()) AND available = 0 AND reserved = 0);
CREATE POLICY cash_account_update_core ON bvrm.cash_account FOR UPDATE TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

CREATE POLICY ledger_select_own ON bvrm.cash_ledger_entry FOR SELECT TO bvrm_runtime, bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY ledger_insert_core ON bvrm.cash_ledger_entry FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

CREATE POLICY holding_select_own ON bvrm.holding FOR SELECT TO bvrm_runtime, bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY holding_insert_core ON bvrm.holding FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY holding_update_core ON bvrm.holding FOR UPDATE TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

CREATE POLICY order_select_own ON bvrm.trade_order FOR SELECT TO bvrm_runtime, bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY order_select_staff ON bvrm.trade_order FOR SELECT TO bvrm_backoffice
  USING (true);
CREATE POLICY cash_account_select_staff ON bvrm.cash_account FOR SELECT TO bvrm_backoffice
  USING (true);
CREATE POLICY ledger_select_staff ON bvrm.cash_ledger_entry FOR SELECT TO bvrm_backoffice
  USING (true);
CREATE POLICY holding_select_staff ON bvrm.holding FOR SELECT TO bvrm_backoffice
  USING (true);
CREATE POLICY order_insert_core ON bvrm.trade_order FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()) AND status = 'pending');
CREATE POLICY order_update_core ON bvrm.trade_order FOR UPDATE TO bvrm_core
  USING (user_id = (SELECT bvrm.current_user_id()))
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));

-- operation_request : création, annulation par le titulaire, traitement par le back-office.
CREATE POLICY operation_select_own ON bvrm.operation_request FOR SELECT TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY operation_select_staff ON bvrm.operation_request FOR SELECT TO bvrm_backoffice USING (true);
CREATE POLICY operation_insert_own ON bvrm.operation_request FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY operation_cancel_own ON bvrm.operation_request FOR UPDATE TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()) AND status = 'pending')
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()) AND status = 'cancelled');
CREATE POLICY operation_update_staff ON bvrm.operation_request FOR UPDATE TO bvrm_backoffice
  USING (status IN ('pending', 'processing'))
  WITH CHECK (status IN ('processing', 'completed', 'rejected'));
-- bvrm_core : via les fonctions SECURITY DEFINER request_deposit / credit_deposit.
CREATE POLICY operation_select_core ON bvrm.operation_request FOR SELECT TO bvrm_core USING (true);
CREATE POLICY operation_insert_core ON bvrm.operation_request FOR INSERT TO bvrm_core
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY operation_update_core ON bvrm.operation_request FOR UPDATE TO bvrm_core
  USING (status IN ('pending', 'processing'))
  WITH CHECK (status IN ('processing', 'completed', 'rejected'));

-- support_request
CREATE POLICY support_select_own ON bvrm.support_request FOR SELECT TO bvrm_runtime
  USING (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY support_select_staff ON bvrm.support_request FOR SELECT TO bvrm_backoffice USING (true);
CREATE POLICY support_insert_own ON bvrm.support_request FOR INSERT TO bvrm_runtime
  WITH CHECK (user_id = (SELECT bvrm.current_user_id()));
CREATE POLICY support_close_staff ON bvrm.support_request FOR UPDATE TO bvrm_backoffice
  USING (status = 'received') WITH CHECK (status = 'closed');

-- staff : annuaire des admins du back-office ; lecture et ajout par
-- bvrm_backoffice, mise à jour du profil par le titulaire de la session
-- (contexte bvrm.staff_email) et par bvrm_owner (scripts de migration).
CREATE POLICY staff_select_staff ON bvrm.staff FOR SELECT TO bvrm_backoffice USING (true);
CREATE POLICY staff_insert_staff ON bvrm.staff FOR INSERT TO bvrm_backoffice WITH CHECK (true);
CREATE POLICY staff_update_self ON bvrm.staff FOR UPDATE TO bvrm_backoffice
  USING (email = nullif(current_setting('bvrm.staff_email', true), ''))
  WITH CHECK (email = nullif(current_setting('bvrm.staff_email', true), ''));

-- -----------------------------------------------------------------------------
-- 12. Assertions de sécurité : le script échoue (et s'annule) si l'une est fausse
--     (bvrm_owner est volontairement exclu : membre de neon_superuser, il
--      contourne la RLS et ne doit servir qu'aux migrations.)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v text;
  r text;
  runtime_roles text[] := ARRAY['bvrm_runtime', 'bvrm_app', 'bvrm_web', 'bvrm_core', 'bvrm_backoffice'];
BEGIN
  SELECT string_agg(c.relname, ', ') INTO v
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'bvrm' AND c.relkind = 'r'
    AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity
         OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid));
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'RLS incomplète sur : %', v;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ANY (runtime_roles)
               AND (rolsuper OR rolbypassrls OR rolreplication OR rolcreaterole OR rolcreatedb)) THEN
    RAISE EXCEPTION 'un rôle applicatif BVRM possède un privilège de contournement';
  END IF;

  FOREACH r IN ARRAY runtime_roles LOOP
    IF pg_has_role(r, 'neon_superuser', 'MEMBER') THEN
      RAISE EXCEPTION 'le rôle % est membre de neon_superuser', r;
    END IF;
    IF has_schema_privilege(r, 'neon_auth', 'USAGE') THEN
      RAISE WARNING 'le rôle % peut encore accéder au schéma neon_auth (droit hérité de PUBLIC ?) : à vérifier', r;
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'bvrm' AND c.relkind IN ('r', 'v')
               AND c.relowner IN (SELECT oid FROM pg_roles WHERE rolname = ANY (runtime_roles))) THEN
    RAISE EXCEPTION 'un rôle applicatif BVRM est propriétaire d''une table ou d''une vue';
  END IF;
END $$;

COMMIT;
