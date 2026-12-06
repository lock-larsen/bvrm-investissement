-- =============================================================================
-- BVRM — 008-kyc-document-sync.sql : alignement des statuts de pièces sur la
-- décision KYC. À exécuter APRÈS db.sql, migration.sql et 007-activation.sql,
-- avec le rôle bvrm_owner (ou un rôle membre de bvrm_owner). Rejouable.
--
-- Dans l'éditeur SQL Neon, la connexion utilise le rôle par défaut du projet :
-- vérifier avec « SELECT current_user; ». Si ce n'est pas bvrm_owner, exécuter
-- « SET ROLE bvrm_owner; » d'abord (ou se connecter avec le rôle bvrm_owner).
--
-- Contexte : les décisions KYC (back-office, rôle bvrm_backoffice) mettaient à
-- jour bvrm.kyc_case sans propager le verdict aux pièces déposées, qui restaient
-- « en attente » (pending) dans l'espace investisseur. Ce script rattrape les
-- dossiers déjà décidés : dossier approuvé => pièces pending/quarantined
-- acceptées ; dossier refusé => pièces pending/quarantined refusées.
-- Les décisions à venir sont synchronisées dans la même transaction par
-- l'API back-office (app/api/back-office/route.ts, actions kyc et kyc-decision).
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' AND NOT pg_has_role(current_user, 'bvrm_owner', 'member') THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.kyc_case') IS NULL OR to_regclass('bvrm.document') IS NULL THEN
    RAISE EXCEPTION 'bvrm.kyc_case ou bvrm.document est absente : exécutez db.sql puis migration.sql d''abord.';
  END IF;
END $$;

-- FORCE ROW LEVEL SECURITY s'applique aussi au propriétaire : sans politiques
-- dédiées, les mises à jour du rattrapage seraient silencieusement ignorées.
-- Ces politiques ne concernent que bvrm_owner (rôle de migration, jamais
-- utilisé par l'application) et reproduisent le contournement documenté.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'kyc_manage_owner') THEN
    CREATE POLICY kyc_manage_owner ON bvrm.kyc_case
      FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polname = 'document_manage_owner') THEN
    CREATE POLICY document_manage_owner ON bvrm.document
      FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);
  END IF;
END $$;

UPDATE bvrm.document d
SET status = 'accepted'
FROM bvrm.kyc_case k
WHERE k.user_id = d.user_id
  AND k.status = 'approved'
  AND d.status IN ('pending', 'quarantined');

UPDATE bvrm.document d
SET status = 'rejected'
FROM bvrm.kyc_case k
WHERE k.user_id = d.user_id
  AND k.status = 'rejected'
  AND d.status IN ('pending', 'quarantined');

COMMIT;
