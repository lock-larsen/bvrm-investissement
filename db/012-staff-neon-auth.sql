-- =============================================================================
-- BVRM — 012-staff-neon-auth.sql : administrateurs du back-office gérés par
-- Neon Auth
-- À exécuter APRÈS db.sql, migration.sql et les migrations 007 à 011, avec le
-- rôle bvrm_owner. Rejouable.
--
-- Objectif : l'identité (e-mail) et les mots de passe des administrateurs vivent
-- exclusivement dans Neon Auth (Better Auth managé). La table bvrm.staff devient
-- l'annuaire des admins du back-office : l'appartenance vaut privilège admin,
-- avec nom complet (full_name) et téléphone (phone). Les colonnes display_name
-- et password_hash disparaissent, ainsi que le cookie de session HMAC côté
-- application : la console s'appuie sur la session Neon Auth vérifiée.
--
-- Prérequis : le premier administrateur doit déjà exister dans Neon Auth avec
-- une adresse vérifiée et le rôle « admin » (console Neon : Auth → Users →
-- Make admin), puis être enregistré ici via scripts/add-staff.cjs. Les admins
-- suivants se créent depuis le back-office (admin/create-user, rôle admin).
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' AND NOT pg_has_role(current_user, 'bvrm_owner', 'member') THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.staff') IS NULL THEN
    RAISE EXCEPTION 'bvrm.staff est absente : exécutez db.sql et 007-activation.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Colonnes : full_name (backfill depuis display_name) et phone.
-- -----------------------------------------------------------------------------
ALTER TABLE bvrm.staff ADD COLUMN IF NOT EXISTS full_name text;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'bvrm' AND table_name = 'staff'
               AND column_name = 'display_name') THEN
    UPDATE bvrm.staff SET full_name = display_name
     WHERE full_name IS NULL OR btrim(full_name) = '';
    ALTER TABLE bvrm.staff DROP COLUMN display_name;
  END IF;
END $$;

ALTER TABLE bvrm.staff
  ALTER COLUMN full_name SET NOT NULL;

ALTER TABLE bvrm.staff ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE bvrm.staff DROP CONSTRAINT IF EXISTS staff_full_name_check;
ALTER TABLE bvrm.staff
  ADD CONSTRAINT staff_full_name_check CHECK (char_length(full_name) BETWEEN 2 AND 80);

ALTER TABLE bvrm.staff DROP CONSTRAINT IF EXISTS staff_phone_check;
ALTER TABLE bvrm.staff
  ADD CONSTRAINT staff_phone_check CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$');

-- Le hachage du mot de passe quitte PostgreSQL : Neon Auth (Better Auth) est la
-- seule source des identifiants.
ALTER TABLE bvrm.staff DROP COLUMN IF EXISTS password_hash;

-- -----------------------------------------------------------------------------
-- 2. RLS et politiques : lecture et ajout par bvrm_backoffice (tout admin peut
--    créer un autre admin, mêmes privilèges), mise à jour du profil par le
--    titulaire de la session via le contexte bvrm.staff_email posé par le
--    serveur, écritures de migration par bvrm_owner.
-- -----------------------------------------------------------------------------
ALTER TABLE bvrm.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE bvrm.staff FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_select_staff ON bvrm.staff;
CREATE POLICY staff_select_staff ON bvrm.staff FOR SELECT TO bvrm_backoffice USING (true);

DROP POLICY IF EXISTS staff_insert_staff ON bvrm.staff;
CREATE POLICY staff_insert_staff ON bvrm.staff FOR INSERT TO bvrm_backoffice WITH CHECK (true);

DROP POLICY IF EXISTS staff_update_self ON bvrm.staff;
CREATE POLICY staff_update_self ON bvrm.staff FOR UPDATE TO bvrm_backoffice
  USING (email = nullif(current_setting('bvrm.staff_email', true), ''))
  WITH CHECK (email = nullif(current_setting('bvrm.staff_email', true), ''));

DROP POLICY IF EXISTS staff_manage ON bvrm.staff;
CREATE POLICY staff_manage ON bvrm.staff FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 3. Privilèges de table (moindre privilège, au niveau colonne).
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT ON bvrm.staff TO bvrm_backoffice;
GRANT UPDATE (full_name, phone) ON bvrm.staff TO bvrm_backoffice;

COMMIT;
