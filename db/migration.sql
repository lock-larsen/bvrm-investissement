-- =============================================================================
-- BVRM — migration.sql : migrations 002 à 006 harmonisées avec db.sql
-- À exécuter APRÈS db.sql, avec bvrm_owner. Rejouable sans effet (CREATE OR REPLACE).
--
-- Devenir des anciennes migrations :
--   002-demo           Abandonnée. Portefeuille et ordres « demo » remplacés par le
--                      trading réel de db.sql (place_order idempotente, cancel_order,
--                      execute_order, open_cash_account). Droits bvrm_runtime : db.sql.
--   003-onboarding     Remplacée par register_user + account_status (ci-dessous).
--                      Colonnes email, user_type, identity_*, onboarding_completed_at
--                      supprimées : l'e-mail reste dans neon_auth, la pièce d'identité
--                      est une ligne de bvrm.document, l'achèvement est calculé.
--   004-signup-details Intégrée : prénom, nom, téléphone, pays obligatoires dans
--                      bvrm.users (db.sql) et saisis via register_user. Le verso
--                      obligatoire n'est plus exigé (seule UNE pièce d'identité l'est).
--   005-consent        Respectée par construction : le consentement n'est jamais
--                      écrit à l'inscription, seulement par un parcours explicite.
--   006-provisioning   La contrainte vers neon_auth."user" est dans db.sql.
--                      provision_user(nom, email) n'est pas reprise : un compte
--                      minimal violerait les champs obligatoires.
-- =============================================================================
BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.users') IS NULL THEN
    RAISE EXCEPTION 'bvrm.users est absente : exécutez db.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- Inscription (003 + 004 + 006)
-- Appelée par le SERVEUR juste après la création du compte Neon Auth, avec
-- bvrm.user_id = id retourné par l'inscription (même avant la saisie du code
-- e-mail). Idempotente : renvoie true si le profil vient d'être créé, false s'il
-- existait déjà. Crée aussi le dossier KYC en brouillon.
-- Le consentement n'est PAS enregistré ici (005).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION bvrm.register_user(
  p_first_name text, p_last_name text, p_phone text, p_country text
) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  v_user    uuid := bvrm.current_user_id();
  v_first   text := btrim(p_first_name);
  v_last    text := btrim(p_last_name);
  v_created boolean;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'contexte utilisateur absent' USING ERRCODE = '28000';
  END IF;
  IF v_first IS NULL OR char_length(v_first) NOT BETWEEN 1 AND 80
     OR v_last IS NULL OR char_length(v_last) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'nom ou prénom invalide' USING ERRCODE = '22023';
  END IF;
  IF p_phone IS NULL OR p_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    RAISE EXCEPTION 'téléphone invalide (format international +XXXXXXXX attendu)' USING ERRCODE = '22023';
  END IF;
  IF p_country IS NULL THEN
    RAISE EXCEPTION 'pays requis' USING ERRCODE = '22023';
  END IF;

  INSERT INTO bvrm.users (user_id, first_name, last_name, phone, country_code)
  VALUES (v_user, v_first, v_last, p_phone, p_country)
  ON CONFLICT (user_id) DO NOTHING;
  v_created := FOUND;

  INSERT INTO bvrm.kyc_case (user_id) VALUES (v_user) ON CONFLICT (user_id) DO NOTHING;
  RETURN v_created;
END $$;

REVOKE ALL ON FUNCTION bvrm.register_user(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.register_user(text, text, text, text) TO bvrm_runtime;

-- -----------------------------------------------------------------------------
-- État du compte (003 + 004) : lu après la connexion pour décider d'afficher le
-- formulaire de pièce d'identité. Inscription ACHEVÉE si et seulement si une pièce
-- d'identité (passport, identity-card, residence-card) est enregistrée et non
-- refusée. Rien d'autre (paiement, selfie, justificatifs, consentement, KYC) n'y
-- intervient. Aucune ligne = profil absent (inscription à reprendre).
-- La RLS s'applique : chaque utilisateur ne voit que sa ligne.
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
