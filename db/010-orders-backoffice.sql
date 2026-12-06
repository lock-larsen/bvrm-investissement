-- =============================================================================
-- BVRM — 010-orders-backoffice.sql : salle de marché du back-office
-- À exécuter APRÈS db.sql, migration.sql, 007-activation.sql, 008-kyc-document-sync.sql
-- et 009-payment-methods.sql, avec le rôle bvrm_owner. Rejouable.
--
-- Contexte :
--   L'investisseur passe ses ordres (achats et ventes d'actions et d'obligations)
--   via bvrm.place_order ; les ordres restent « pending » jusqu'à décision de la
--   salle de marché. Cette migration donne au back-office (rôle bvrm_backoffice,
--   RLS forcée, jamais membre de bvrm_core) ce qui manque pour opérer ces ordres
--   et consulter les investisseurs :
--     1. Lecture de l'historique COMPLET des ordres (la politique db.sql ne
--        laissait voir que les ordres « pending »).
--     2. Lecture des comptes espèces, lignes de titres et journal de caisse,
--        nécessaire au détail investisseur (dépôts/retraits, portefeuille).
--     3. Exécution de bvrm.cancel_order : un ordre non exécutable (cours
--        indisponible, titres insuffisants…) doit pouvoir être annulé par le
--        back-office, dans le contexte du propriétaire (set_config bvrm.user_id).
--   L'exécution reste bvrm.execute_order (déjà accordée par db.sql) : les soldes
--   ne bougent QUE par le journal cash_ledger_entry, via les fonctions SECURITY
--   DEFINER de bvrm_core. Aucune écriture directe n'est accordée au back-office.
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' AND NOT pg_has_role(current_user, 'bvrm_owner', 'member') THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.trade_order') IS NULL THEN
    RAISE EXCEPTION 'bvrm.trade_order est absente : exécutez db.sql puis migration.sql d''abord.';
  END IF;
  IF to_regclass('bvrm.payment_provider') IS NULL THEN
    RAISE EXCEPTION 'bvrm.payment_provider est absente : exécutez 009-payment-methods.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Politiques RLS : lecture par bvrm_backoffice
--    (bvrm_backoffice est NOBYPASSRLS et FORCE ROW LEVEL SECURITY s'applique :
--    un GRANT sans politique ne suffit pas.)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS order_select_staff ON bvrm.trade_order;
CREATE POLICY order_select_staff ON bvrm.trade_order
  FOR SELECT TO bvrm_backoffice USING (true);

DROP POLICY IF EXISTS cash_account_select_staff ON bvrm.cash_account;
CREATE POLICY cash_account_select_staff ON bvrm.cash_account
  FOR SELECT TO bvrm_backoffice USING (true);

DROP POLICY IF EXISTS ledger_select_staff ON bvrm.cash_ledger_entry;
CREATE POLICY ledger_select_staff ON bvrm.cash_ledger_entry
  FOR SELECT TO bvrm_backoffice USING (true);

DROP POLICY IF EXISTS holding_select_staff ON bvrm.holding;
CREATE POLICY holding_select_staff ON bvrm.holding
  FOR SELECT TO bvrm_backoffice USING (true);

-- -----------------------------------------------------------------------------
-- 2. Privilèges : lecture des tables de position, exécution des annulations
-- -----------------------------------------------------------------------------
GRANT SELECT ON bvrm.cash_account, bvrm.cash_ledger_entry, bvrm.holding TO bvrm_backoffice;

REVOKE ALL ON FUNCTION bvrm.cancel_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.cancel_order(uuid) TO bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 3. Assertions : la migration échoue (et s'annule) si l'une est fausse
-- -----------------------------------------------------------------------------
DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO v
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'bvrm' AND c.relname IN
        ('trade_order', 'cash_account', 'cash_ledger_entry', 'holding')
    AND NOT EXISTS (
      SELECT 1 FROM pg_policy p
      WHERE p.polrelid = c.oid
        AND EXISTS (SELECT 1 FROM pg_roles r WHERE r.oid = ANY (p.polroles::oid[]) AND r.rolname = 'bvrm_backoffice'));
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'politique bvrm_backoffice manquante sur : %', v;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.role_table_grants
    WHERE grantee = 'bvrm_backoffice' AND table_schema = 'bvrm'
      AND table_name IN ('cash_account', 'cash_ledger_entry', 'holding')
      AND privilege_type = 'SELECT') THEN
    RAISE EXCEPTION 'GRANT SELECT manquant pour bvrm_backoffice';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bvrm' AND p.proname = 'cancel_order'
      AND has_function_privilege('bvrm_backoffice', p.oid, 'EXECUTE')
      AND pg_get_function_identity_arguments(p.oid) = 'p_order_id uuid') THEN
    RAISE EXCEPTION 'GRANT EXECUTE manquant : bvrm.cancel_order(uuid) -> bvrm_backoffice';
  END IF;
END $$;

COMMIT;
