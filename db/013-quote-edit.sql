-- =============================================================================
-- BVRM — 013-quote-edit.sql : droit d'édition des cotations pour le back-office
-- À exécuter APRÈS db.sql et 011-market-data.sql, avec le rôle bvrm_owner.
-- Rejouable.
--
-- Objectif : l'action « update-quote » de POST /api/back-office insère une
-- NOUVELLE ligne dans bvrm.quote (nouveau cours ; la variation affichée est
-- recalculée par la vue bvrm.instrument_last_quote par rapport au cours
-- précédent). Or la connexion back-office (BACKOFFICE_DATABASE_URL, membre de
-- bvrm_backoffice) n'a aujourd'hui que le droit SELECT sur bvrm.quote
-- (politique quote_read), et la table est en FORCE ROW LEVEL SECURITY :
-- sans ce script, toute insertion échoue en « permission denied »
-- (code 42501) et l'espace admin affiche « Écriture des cotations non
-- autorisée… ».
--
-- Dans l'éditeur SQL Neon, vérifier « SELECT current_user; » : si ce n'est pas
-- bvrm_owner, exécuter « SET ROLE bvrm_owner; » d'abord.
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' AND NOT pg_has_role(current_user, 'bvrm_owner', 'member') THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.quote') IS NULL THEN
    RAISE EXCEPTION 'bvrm.quote est absente : exécutez db.sql d''abord.';
  END IF;
END $$;

-- Politique RLS d'insertion : réservée au rôle back-office (jamais
-- bvrm_runtime/bvrm_app/bvrm_web, qui ne font que lire les cotations).
DROP POLICY IF EXISTS quote_insert ON bvrm.quote;
CREATE POLICY quote_insert ON bvrm.quote
  FOR INSERT TO bvrm_backoffice
  WITH CHECK (true);

-- Moindre privilège : insertion limitée aux quatre colonnes utiles.
GRANT INSERT (instrument_id, source_id, quoted_at, price) ON bvrm.quote TO bvrm_backoffice;

COMMIT;
