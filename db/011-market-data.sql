-- =============================================================================
-- BVRM — 011-market-data.sql : référentiel de marché BRVM (actions et obligations)
-- À exécuter APRÈS db.sql, migration.sql et les migrations 007 à 010, avec le
-- rôle bvrm_owner. Rejouable.
--
-- Objectif : la passation d'ordres (achats et ventes d'actions et d'obligations)
-- exige que chaque titre affiché dans l'espace investisseur existe dans
-- bvrm.instrument (is_tradable), avec son dernier cours dans bvrm.quote
-- (ordre « au marché ») et ses conditions pour les obligations
-- (bvrm.bond_terms : coupon, échéance). Sans ce référentiel, toute transmission
-- d'ordre échoue en « Titre inconnu. » (HTTP 400).
--
-- Source des données : app/data.ts (catalogue affiché au public), cours figés à
-- la séance de référence du 6 novembre 2026 18:00 UTC. Les indices BRVM sont
-- chargés pour référence (non négociables, contrainte kind <> 'index').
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
  IF to_regclass('bvrm.instrument') IS NULL THEN
    RAISE EXCEPTION 'bvrm.instrument est absente : exécutez db.sql d''abord.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Droit de gestion pour bvrm_owner : les tables de marché sont en FORCE ROW
--    LEVEL SECURITY (db.sql), le propriétaire ne peut donc écrire le seed qu'à
--    travers une politique dédiée (même approche que 009-payment-methods).
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS sector_manage ON bvrm.sector;
CREATE POLICY sector_manage ON bvrm.sector
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS market_data_source_manage ON bvrm.market_data_source;
CREATE POLICY market_data_source_manage ON bvrm.market_data_source
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS instrument_manage ON bvrm.instrument;
CREATE POLICY instrument_manage ON bvrm.instrument
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS bond_terms_manage ON bvrm.bond_terms;
CREATE POLICY bond_terms_manage ON bvrm.bond_terms
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS quote_manage ON bvrm.quote;
CREATE POLICY quote_manage ON bvrm.quote
  FOR ALL TO bvrm_owner USING (true) WITH CHECK (true);

-- -----------------------------------------------------------------------------
-- 2. Référentiels : secteurs et source de cotations.
-- -----------------------------------------------------------------------------
INSERT INTO bvrm.sector (name) VALUES
  ('Agriculture'),
  ('Consommation'),
  ('Finance'),
  ('Industrie'),
  ('Services publics'),
  ('Télécommunications'),
  ('Énergie')
ON CONFLICT (name) DO NOTHING;

INSERT INTO bvrm.market_data_source (name) VALUES ('prototype-demo')
ON CONFLICT (name) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Instruments : actions (equity) et obligations (bond) négociables,
--    indices de référence non négociables.
-- -----------------------------------------------------------------------------
INSERT INTO bvrm.instrument (code, name, kind, country_code, sector_id, is_tradable) VALUES
  ('SNTS', 'Sonatel Sénégal', 'equity', 'SN', (SELECT id FROM bvrm.sector WHERE name = 'Télécommunications'), true),
  ('ORAC', 'Orange CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Télécommunications'), true),
  ('SGBC', 'Société Générale CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('ETIT', 'Ecobank Transnational TG', 'equity', 'TG', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('SLBC', 'Solibra CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('BOAB', 'BOA Bénin', 'equity', 'BJ', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BOABF', 'BOA Burkina Faso', 'equity', 'BF', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BOAC', 'BOA Côte d’Ivoire', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BOAM', 'BOA Mali', 'equity', 'ML', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BOAN', 'BOA Niger', 'equity', 'NE', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BOAS', 'BOA Sénégal', 'equity', 'SN', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BICC', 'BICI CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BICB', 'BIIC Bénin', 'equity', 'BJ', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('BNBC', 'Bernabé CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('CABC', 'Sicable CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('CBIBF', 'Coris Bank BF', 'equity', 'BF', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('CFAC', 'CFAO Motors CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('CIEC', 'CIE CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Services publics'), true),
  ('ECOC', 'Ecobank CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('FTSC', 'Filtisac CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('LNBB', 'Loterie Nationale Bénin', 'equity', 'BJ', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('NEIC', 'NEI-CEDA CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('NSBC', 'NSIA Banque CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('NTLC', 'Nestlé CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('ONTBF', 'Onatel BF', 'equity', 'BF', (SELECT id FROM bvrm.sector WHERE name = 'Télécommunications'), true),
  ('PALC', 'Palm CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Agriculture'), true),
  ('PRSC', 'Tractafric Motors CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('SAFC', 'Safca CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('SCRC', 'Sucrivoire CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Agriculture'), true),
  ('SDCC', 'Sode CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Services publics'), true),
  ('SDSC', 'Africa Global Logistics CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('SEMC', 'Sonoco Metal Packaging', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('SHEC', 'Vivo Energy CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Énergie'), true),
  ('SIBC', 'SIB CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('SICC', 'Sicor CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Agriculture'), true),
  ('SIVC', 'Erium CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('SMBC', 'SMB CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Énergie'), true),
  ('SOGC', 'Sogb CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Agriculture'), true),
  ('SPHC', 'Saph CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Agriculture'), true),
  ('STAC', 'Setao CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('STBC', 'Sitab CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('TTLC', 'TotalEnergies CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Énergie'), true),
  ('TTLS', 'TotalEnergies Sénégal', 'equity', 'SN', (SELECT id FROM bvrm.sector WHERE name = 'Énergie'), true),
  ('UNLC', 'Unilever CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('UNXC', 'Uniwax CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Consommation'), true),
  ('ABJC', 'Servair Abidjan', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Industrie'), true),
  ('BBGC', 'Bridge Bank Group CI', 'equity', 'CI', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true),
  ('ORGT', 'Oragroup TG', 'equity', 'TG', (SELECT id FROM bvrm.sector WHERE name = 'Finance'), true)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name, kind = EXCLUDED.kind, country_code = EXCLUDED.country_code,
      sector_id = EXCLUDED.sector_id, is_tradable = EXCLUDED.is_tradable;

INSERT INTO bvrm.instrument (code, name, kind, is_tradable) VALUES
  ('BABS.O1', 'GSS BAOBAB 6,80 % 2024-2029', 'bond', true),
  ('BIDC.O4', 'BIDC-EBID 6,10 % 2017-2027', 'bond', true),
  ('BIDC.O6', 'BIDC-EBID 6,50 % 2021-2028', 'bond', true),
  ('BIDC.O7', 'BIDC-EBID 5,90 % 2022-2029', 'bond', true),
  ('BIDC.O8', 'BIDC-EBID GSS BOND 6,50 % 2024-2031', 'bond', true),
  ('CRRH.O10', 'CRRH-UEMOA 6,10 % 2022-2037', 'bond', true),
  ('CRRH.O11', 'SOCIAL BOND CRRH-UEMOA 6,00 % 2025-2040', 'bond', true),
  ('CRRH.O6', 'CRRH-UEMOA 5,85 % 2016-2026', 'bond', true),
  ('CRRH.O7', 'CRRH-UEMOA 5,95 % 2017-2029', 'bond', true),
  ('CRRH.O8', 'CRRH-UEMOA 5,95 % 2018-2030', 'bond', true),
  ('CRRH.O9', 'CRRH-UEMOA 6,05 % 2018-2033', 'bond', true),
  ('ECOC.O1', 'GENDER BOND ECOBANK CI 6,50 % 2024-2029', 'bond', true),
  ('EOM.O10', 'État du Mali 6,20 % 2022-2029', 'bond', true),
  ('EOM.O11', 'État du Mali 6,40 % 2023-2030', 'bond', true),
  ('EOM.O12', 'État du Mali 6,50 % 2023-2030', 'bond', true),
  ('EOM.O13', 'État du Mali 6,50 % 2024-2034', 'bond', true),
  ('EOM.O14', 'État du Mali 3,00 % 2024-2031', 'bond', true),
  ('EOM.O15', 'État du Mali 6,55 % 2024-2031', 'bond', true),
  ('EOM.O16', 'État du Mali 6,35 % 2024-2029', 'bond', true)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name, kind = EXCLUDED.kind, is_tradable = EXCLUDED.is_tradable;

INSERT INTO bvrm.instrument (code, name, kind, is_tradable) VALUES
  ('COMPOSITE', 'BRVM COMPOSITE', 'index', false),
  ('BRVM30', 'BRVM 30', 'index', false),
  ('PRESTIGE', 'BRVM PRESTIGE', 'index', false)
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name, kind = EXCLUDED.kind, is_tradable = false;

-- -----------------------------------------------------------------------------
-- 4. Conditions des obligations : coupon et échéance.
-- -----------------------------------------------------------------------------
INSERT INTO bvrm.bond_terms (instrument_id, kind, coupon_rate, maturity_date)
SELECT i.id, 'bond', c.coupon_rate, c.maturity_date
FROM bvrm.instrument i
JOIN (VALUES
  ('BABS.O1', 6.8, DATE '2029-12-31'),
  ('BIDC.O4', 6.1, DATE '2027-06-28'),
  ('BIDC.O6', 6.5, DATE '2028-12-31'),
  ('BIDC.O7', 5.9, DATE '2029-12-31'),
  ('BIDC.O8', 6.5, DATE '2031-12-31'),
  ('CRRH.O10', 6.1, DATE '2037-12-31'),
  ('CRRH.O11', 6, DATE '2040-12-31'),
  ('CRRH.O6', 5.85, DATE '2027-01-28'),
  ('CRRH.O7', 5.95, DATE '2029-12-31'),
  ('CRRH.O8', 5.95, DATE '2030-12-31'),
  ('CRRH.O9', 6.05, DATE '2033-12-31'),
  ('ECOC.O1', 6.5, DATE '2029-03-28'),
  ('EOM.O10', 6.2, DATE '2029-12-28'),
  ('EOM.O11', 6.4, DATE '2030-04-28'),
  ('EOM.O12', 6.5, DATE '2030-07-28'),
  ('EOM.O13', 6.5, DATE '2034-04-28'),
  ('EOM.O14', 3, DATE '2031-08-28'),
  ('EOM.O15', 6.55, DATE '2031-10-28'),
  ('EOM.O16', 6.35, DATE '2029-10-28')
) AS c(code, coupon_rate, maturity_date) ON c.code = i.code
ON CONFLICT (instrument_id) DO UPDATE
  SET coupon_rate = EXCLUDED.coupon_rate, maturity_date = EXCLUDED.maturity_date;

-- -----------------------------------------------------------------------------
-- 5. Cours de séance (ordre « au marché » : place_order prend le dernier cours).
-- -----------------------------------------------------------------------------
INSERT INTO bvrm.quote (instrument_id, source_id, quoted_at, price)
SELECT i.id,
       (SELECT id FROM bvrm.market_data_source WHERE name = 'prototype-demo'),
       TIMESTAMPTZ '2026-11-06T18:00:00+00:00',
       c.price
FROM bvrm.instrument i
JOIN (VALUES
  ('SNTS', 4000),
  ('ORAC', 21100),
  ('SGBC', 39200),
  ('ETIT', 60),
  ('SLBC', 39100),
  ('BOAB', 9495),
  ('BOABF', 8000),
  ('BOAC', 11960),
  ('BOAM', 5890),
  ('BOAN', 5000),
  ('BOAS', 8380),
  ('BICC', 31995),
  ('BICB', 8100),
  ('BNBC', 1905),
  ('CABC', 2750),
  ('CBIBF', 32570),
  ('CFAC', 1260),
  ('CIEC', 5200),
  ('ECOC', 16100),
  ('FTSC', 1715),
  ('LNBB', 3935),
  ('NEIC', 1850),
  ('NSBC', 17545),
  ('NTLC', 13100),
  ('ONTBF', 2990),
  ('PALC', 8000),
  ('PRSC', 3650),
  ('SAFC', 3700),
  ('SCRC', 1720),
  ('SDCC', 12500),
  ('SDSC', 2930),
  ('SEMC', 1495),
  ('SHEC', 2200),
  ('SIBC', 8875),
  ('SICC', 8400),
  ('SIVC', 1700),
  ('SMBC', 17900),
  ('SOGC', 7700),
  ('SPHC', 8000),
  ('STAC', 1950),
  ('STBC', 21150),
  ('TTLC', 3005),
  ('TTLS', 3700),
  ('UNLC', 47500),
  ('UNXC', 2015),
  ('ABJC', 3395),
  ('BBGC', 9600),
  ('ORGT', 2675),
  ('BABS.O1', 9800),
  ('BIDC.O4', 1250),
  ('BIDC.O6', 4300),
  ('BIDC.O7', 5940),
  ('BIDC.O8', 10000),
  ('CRRH.O10', 10000),
  ('CRRH.O11', 10000),
  ('CRRH.O6', 9800),
  ('CRRH.O7', 2900),
  ('CRRH.O8', 3713),
  ('CRRH.O9', 5000),
  ('ECOC.O1', 10000),
  ('EOM.O10', 10000),
  ('EOM.O11', 10000),
  ('EOM.O12', 10000),
  ('EOM.O13', 10000),
  ('EOM.O14', 10000),
  ('EOM.O15', 10000),
  ('EOM.O16', 10000),
  ('COMPOSITE', 520.74),
  ('BRVM30', 251.79),
  ('PRESTIGE', 194.71)
) AS c(code, price) ON c.code = i.code
ON CONFLICT (instrument_id, source_id, quoted_at) DO UPDATE
  SET price = EXCLUDED.price;

-- -----------------------------------------------------------------------------
-- 6. Assertions : la migration échoue (et s'annule) si le catalogue est incomplet.
-- -----------------------------------------------------------------------------
DO $$
DECLARE v_n integer; v_b integer; v_q integer;
BEGIN
  SELECT count(*) INTO v_n FROM bvrm.instrument WHERE is_tradable;
  IF v_n <> 67 THEN
    RAISE EXCEPTION 'catalogue incomplet : % titres négociables au lieu de 67', v_n;
  END IF;
  SELECT count(*) INTO v_b FROM bvrm.bond_terms;
  IF v_b < 19 THEN
    RAISE EXCEPTION 'conditions obligataires incomplètes : % au lieu de 19', v_b;
  END IF;
  SELECT count(DISTINCT instrument_id) INTO v_q FROM bvrm.quote
   WHERE source_id = (SELECT id FROM bvrm.market_data_source WHERE name = 'prototype-demo');
  IF v_q < 67 THEN
    RAISE EXCEPTION 'cotations incomplètes : % titres cotés au lieu de 67', v_q;
  END IF;
END $$;

COMMIT;
