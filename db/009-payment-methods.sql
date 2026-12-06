-- =============================================================================
-- BVRM — 009-payment-methods.sql : opérateurs Mobile Money et banques (référentiel)
-- À exécuter APRÈS db.sql, migration.sql, 007-activation.sql et 008-kyc-document-sync.sql,
-- avec le rôle bvrm_owner (ou un rôle membre de bvrm_owner). Rejouable.
--
-- Dans l'éditeur SQL Neon, la connexion utilise le rôle par défaut du projet :
-- vérifier avec « SELECT current_user; ». Si ce n'est pas bvrm_owner, exécuter
-- « SET ROLE bvrm_owner; » d'abord (ou se connecter avec le rôle bvrm_owner).
--
-- Objectif :
--   1. Référentiel bvrm.payment_provider : opérateurs Mobile Money (cf. section
--      « Vos habitudes, votre liberté » du site public) et banques d'Afrique de
--      l'Ouest et du Centre, avec logo et pays couverts.
--   2. bvrm.operation_request.provider : moyen de paiement choisi par
--      l'investisseur pour un dépôt ou un retrait. La clé étrangère composite
--      (provider, channel) => payment_provider (slug, kind) garantit que le
--      moyen correspond au canal (un opérateur Mobile Money pour mobile_money,
--      une banque pour bank).
--   3. bvrm.request_deposit : enregistre le moyen de paiement du dépôt.
-- =============================================================================

BEGIN;

DO $$
BEGIN
  IF current_user <> 'bvrm_owner' AND NOT pg_has_role(current_user, 'bvrm_owner', 'member') THEN
    RAISE EXCEPTION 'Exécutez ce script avec le rôle bvrm_owner (rôle courant : %).', current_user;
  END IF;
  IF to_regclass('bvrm.operation_request') IS NULL THEN
    RAISE EXCEPTION 'bvrm.operation_request est absente : exécutez db.sql puis migration.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Référentiel des moyens de paiement.
--    La politique payment_provider_manage rend la table administrable par
--    bvrm_owner malgré FORCE ROW LEVEL SECURITY (rejeu du seed compris).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bvrm.payment_provider (
  slug       text PRIMARY KEY,
  kind       text NOT NULL CHECK (kind IN ('mobile_money', 'bank')),
  name       text NOT NULL,
  logo_url   text,
  countries  text,
  position   integer NOT NULL DEFAULT 0,
  active     boolean NOT NULL DEFAULT true,
  UNIQUE (slug, kind)
);

ALTER TABLE bvrm.payment_provider ENABLE ROW LEVEL SECURITY;
ALTER TABLE bvrm.payment_provider FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payment_provider_read ON bvrm.payment_provider;
CREATE POLICY payment_provider_read ON bvrm.payment_provider
  FOR SELECT TO bvrm_runtime, bvrm_core, bvrm_backoffice USING (true);

DROP POLICY IF EXISTS payment_provider_manage ON bvrm.payment_provider;
CREATE POLICY payment_provider_manage ON bvrm.payment_provider
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

GRANT SELECT ON bvrm.payment_provider TO bvrm_runtime, bvrm_core, bvrm_backoffice;

-- -----------------------------------------------------------------------------
-- 2. Données de référence : opérateurs Mobile Money puis banques.
-- -----------------------------------------------------------------------------
INSERT INTO bvrm.payment_provider (slug, kind, name, logo_url, countries, position) VALUES
  ('orange-money',  'mobile_money', 'Orange Money', '/images/payments/orange-money.png',  'Bénin, Burkina Faso, Cameroun, Côte d''Ivoire, Guinée, Mali, Niger, RDC, Sénégal', 1),
  ('mtn-momo',      'mobile_money', 'MTN MoMo',     '/images/payments/mtn-momo.jpg',      'Bénin, Cameroun, Congo, Côte d''Ivoire, Gabon, Ghana, Guinée, RDC', 2),
  ('moov-money',    'mobile_money', 'Moov Money',   '/images/payments/moov-money.webp',   'Bénin, Burkina Faso, Cameroun, Congo, Côte d''Ivoire, Gabon, Niger, RDC, Togo', 3),
  ('airtel-money',  'mobile_money', 'Airtel Money', '/images/payments/airtel-money.jpg',  'Congo, Gabon, Niger, RDC, Tchad', 4),
  ('t-money',       'mobile_money', 'T-Money',      '/images/payments/t-money.jpg',       'Togo', 5),
  ('wave',          'mobile_money', 'Wave',         '/images/payments/wave.png',          'Côte d''Ivoire, Gambie, Mali, Sénégal', 6),
  ('ecobank',         'bank', 'Ecobank',                    '/images/banks/ecobank.png',              'Bénin, Burkina Faso, Cameroun, Congo, Côte d''Ivoire, Gabon, Ghana, Guinée-Bissau, Guinée équatoriale, Mali, Niger, Nigeria, RCA, RDC, Sénégal, Tchad, Togo', 10),
  ('boa',             'bank', 'Bank of Africa (BOA)',       '/images/banks/boa.png',                  'Bénin, Burkina Faso, Côte d''Ivoire, Mali, Niger, Sénégal, Togo', 11),
  ('societe-generale','bank', 'Société Générale',           '/images/banks/societe-generale.svg.png', 'Bénin, Burkina Faso, Côte d''Ivoire, Guinée, Sénégal', 12),
  ('orabank',         'bank', 'Orabank',                    NULL,                                     'Bénin, Burkina Faso, Côte d''Ivoire, Gabon, Guinée-Bissau, Guinée équatoriale, Mali, Niger, Sénégal, Tchad, Togo', 13),
  ('coris',           'bank', 'Coris Bank International',   '/images/banks/coris.svg.png',            'Bénin, Burkina Faso, Côte d''Ivoire, Guinée-Bissau, Mali, Niger, Sénégal, Togo', 14),
  ('biciab',          'bank', 'BICIA-B',                    NULL,                                     'Burkina Faso', 15),
  ('bni-ci',          'bank', 'BNI - Banque Nationale d''Investissement', NULL,                       'Côte d''Ivoire', 16),
  ('banque-atlantique','bank','Banque Atlantique',          '/images/banks/banque-atlantique.png',    'Bénin, Burkina Faso, Cameroun, Congo, Côte d''Ivoire, Mali, Niger, RCA, Sénégal, Togo', 17),
  ('nsia',            'bank', 'NSIA Banque',                '/images/banks/nsia.jpg',                 'Bénin, Cameroun, Congo, Côte d''Ivoire, Guinée équatoriale, Sénégal', 18),
  ('sunu',            'bank', 'SUNU Bank',                  NULL,                                     'Bénin, Burkina Faso, Togo', 19),
  ('absa',            'bank', 'Absa Bank',                  '/images/banks/absa.svg.png',             'Cameroun, Côte d''Ivoire, Ghana, Sénégal', 20),
  ('gtbank',          'bank', 'GTBank (Guaranty Trust Bank)','/images/banks/gtbank.svg.png',          'Côte d''Ivoire, Gambie, Ghana, Nigeria', 21),
  ('zenith-bank',     'bank', 'Zenith Bank',                '/images/banks/zenith-bank.svg.png',      'Côte d''Ivoire, Ghana, Nigeria, Sénégal', 22),
  ('access-bank',     'bank', 'Access Bank',                '/images/banks/access-bank.png',          'Côte d''Ivoire, Ghana, Guinée, Nigeria, RDC', 23),
  ('uba',             'bank', 'UBA (United Bank for Africa)','/images/banks/uba.svg.png',             'Bénin, Cameroun, Congo, Côte d''Ivoire, Gabon, Ghana, Guinée équatoriale, Nigeria, RDC, Sénégal, Tchad', 24),
  ('fidelity-bank',   'bank', 'Fidelity Bank',              NULL,                                     'Ghana, Nigeria', 25),
  ('gcb',             'bank', 'GCB Bank',                   NULL,                                     'Ghana', 26),
  ('attijariwafa',    'bank', 'Attijariwafa Bank',          '/images/banks/attijariwafa.png',         'Cameroun, Congo, Côte d''Ivoire, Gabon, Sénégal', 27),
  ('bicec',           'bank', 'BICEC',                      NULL,                                     'Cameroun', 28),
  ('scb-cameroun',    'bank', 'SCB Cameroun',               NULL,                                     'Cameroun', 29),
  ('afriland',        'bank', 'Afriland First Bank',        '/images/banks/afriland.png',             'Cameroun, Guinée équatoriale, RDC', 30),
  ('bgfi',            'bank', 'BGFI Bank',                  NULL,                                     'Cameroun, Congo, Gabon, Guinée équatoriale, RCA, RDC, Tchad', 31),
  ('bsic',            'bank', 'BSIC (Banque Sahélo-Saharienne pour l''Investissement et le Commerce)', '/images/banks/bsic.png', 'Cameroun, Congo, Gabon, Guinée équatoriale, RCA, Tchad', 32),
  ('equity-bcdc',     'bank', 'Equity BCDC',                '/images/banks/equity-bcdc.png',          'RDC', 33),
  ('rawbank',         'bank', 'Rawbank',                    '/images/banks/rawbank.png',              'RDC', 34),
  ('tmb',             'bank', 'TMB (Trust Merchant Bank)',  '/images/banks/tmb.png',                  'RDC', 35),
  ('ccei',            'bank', 'CCEI Bank GE',               NULL,                                     'Guinée équatoriale', 36),
  ('lcb',             'bank', 'LCB - La Congolaise de Banque', NULL,                                  'Congo', 37)
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      logo_url = EXCLUDED.logo_url,
      countries = EXCLUDED.countries,
      position = EXCLUDED.position,
      active = EXCLUDED.active;

-- -----------------------------------------------------------------------------
-- 3. Moyen de paiement enregistré sur chaque demande de dépôt / retrait.
-- -----------------------------------------------------------------------------
ALTER TABLE bvrm.operation_request ADD COLUMN IF NOT EXISTS provider text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'operation_request_provider_fk') THEN
    ALTER TABLE bvrm.operation_request ADD CONSTRAINT operation_request_provider_fk
      FOREIGN KEY (provider, channel) REFERENCES bvrm.payment_provider (slug, kind);
  END IF;
END $$;

GRANT INSERT (provider) ON bvrm.operation_request TO bvrm_runtime;

-- -----------------------------------------------------------------------------
-- 4. bvrm.request_deposit : enregistre le moyen de paiement du dépôt.
-- -----------------------------------------------------------------------------
DROP FUNCTION bvrm.request_deposit(numeric, text, text);

CREATE FUNCTION bvrm.request_deposit(p_amount numeric, p_channel text, p_email text, p_provider text)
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
  IF p_provider IS NULL OR NOT EXISTS (
       SELECT 1 FROM bvrm.payment_provider
        WHERE slug = p_provider AND kind = p_channel AND active) THEN
    RAISE EXCEPTION 'moyen de paiement invalide' USING ERRCODE = '22023';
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
        (user_id, kind, amount, channel, provider, serial_code, is_activation, contact_email)
      VALUES
        (v_user, 'deposit', round(p_amount, 2), p_channel, p_provider, v_code, NOT v_activated, lower(p_email));
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      CONTINUE;
    END;
  END LOOP;
  RETURN v_code;
END $$;

REVOKE ALL ON FUNCTION bvrm.request_deposit(numeric, text, text, text) FROM PUBLIC;
-- Le nouveau propriétaire doit avoir CREATE sur le schéma le temps du transfert
-- (même pattern que 007-activation.sql).
GRANT CREATE ON SCHEMA bvrm TO bvrm_core;
ALTER FUNCTION bvrm.request_deposit(numeric, text, text, text) OWNER TO bvrm_core;
REVOKE CREATE ON SCHEMA bvrm FROM bvrm_core;
GRANT EXECUTE ON FUNCTION bvrm.request_deposit(numeric, text, text, text) TO bvrm_runtime;

COMMIT;
