-- =============================================================================
-- BVRM — 008-kyc-document-sync.sql : alignement des statuts de pièces sur la
-- décision KYC. À exécuter APRÈS db.sql, migration.sql et 007-activation.sql,
-- avec le rôle bvrm_owner. Rejouable.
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
  IF current_user <> 'bvrm_owner' THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.kyc_case') IS NULL OR to_regclass('bvrm.document') IS NULL THEN
    RAISE EXCEPTION 'bvrm.kyc_case ou bvrm.document est absente : exécutez db.sql puis migration.sql d''abord.';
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
