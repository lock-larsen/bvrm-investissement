-- La relation entre le compte applicatif et l'identite Neon Auth devient
-- veritablement formelle : types alignes (uuid), cle etrangere vers
-- neon_auth.user(id), et provisionnement du compte a l'ouverture de session.
DO $$
DECLARE
  owner_tables text[] := ARRAY['users','consent','kyc_case','document','demo_wallet',
    'demo_position','demo_order','demo_cash_entry','operation_request','support_request'];
  v_table text;
  invalid bigint;
  sample text;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='bvrm' AND table_name='users' AND column_name='user_id' AND data_type='uuid'
  ) THEN
    RAISE NOTICE 'bvrm.users.user_id deja en uuid : conversion ignoree';
    RETURN;
  END IF;

  FOREACH v_table IN ARRAY owner_tables LOOP
    EXECUTE format('SELECT count(*), min(user_id) FROM bvrm.%I
      WHERE user_id !~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''',
      v_table) INTO invalid, sample;
    IF invalid > 0 THEN
      RAISE EXCEPTION 'bvrm.% contient % identifiant(s) inconvertis en uuid, exemple : %',
        v_table, invalid, sample;
    END IF;
  END LOOP;

  FOREACH v_table IN ARRAY owner_tables LOOP
    EXECUTE format('DROP POLICY owner_only ON bvrm.%I', v_table);
  END LOOP;

  ALTER TABLE bvrm.consent DROP CONSTRAINT IF EXISTS consent_user_id_fkey;
  ALTER TABLE bvrm.kyc_case DROP CONSTRAINT IF EXISTS kyc_case_user_id_fkey;
  ALTER TABLE bvrm.document DROP CONSTRAINT IF EXISTS document_user_id_fkey;
  ALTER TABLE bvrm.demo_wallet DROP CONSTRAINT IF EXISTS demo_wallet_user_id_fkey;
  ALTER TABLE bvrm.demo_position DROP CONSTRAINT IF EXISTS demo_position_user_id_fkey;
  ALTER TABLE bvrm.demo_order DROP CONSTRAINT IF EXISTS demo_order_user_id_fkey;
  ALTER TABLE bvrm.demo_cash_entry DROP CONSTRAINT IF EXISTS demo_cash_entry_user_id_fkey;
  ALTER TABLE bvrm.operation_request DROP CONSTRAINT IF EXISTS operation_request_user_id_fkey;
  ALTER TABLE bvrm.support_request DROP CONSTRAINT IF EXISTS support_request_user_id_fkey;
  ALTER TABLE bvrm.users DROP CONSTRAINT IF EXISTS users_identity_document;
  ALTER TABLE bvrm.users DROP CONSTRAINT IF EXISTS users_identity_document_back;

  FOREACH v_table IN ARRAY owner_tables LOOP
    EXECUTE format('ALTER TABLE bvrm.%I ALTER COLUMN user_id TYPE uuid USING user_id::uuid', v_table);
  END LOOP;

  ALTER TABLE bvrm.consent ADD CONSTRAINT consent_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.users(user_id);
  ALTER TABLE bvrm.kyc_case ADD CONSTRAINT kyc_case_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.users(user_id);
  ALTER TABLE bvrm.document ADD CONSTRAINT document_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.kyc_case(user_id);
  ALTER TABLE bvrm.demo_wallet ADD CONSTRAINT demo_wallet_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.users(user_id);
  ALTER TABLE bvrm.demo_position ADD CONSTRAINT demo_position_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.demo_wallet(user_id);
  ALTER TABLE bvrm.demo_order ADD CONSTRAINT demo_order_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.demo_wallet(user_id);
  ALTER TABLE bvrm.demo_cash_entry ADD CONSTRAINT demo_cash_entry_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.demo_wallet(user_id);
  ALTER TABLE bvrm.operation_request ADD CONSTRAINT operation_request_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.users(user_id);
  ALTER TABLE bvrm.support_request ADD CONSTRAINT support_request_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES bvrm.users(user_id);
  ALTER TABLE bvrm.users ADD CONSTRAINT users_identity_document
    FOREIGN KEY (user_id, identity_kind, identity_document_id) REFERENCES bvrm.document(user_id, kind, id);
  ALTER TABLE bvrm.users ADD CONSTRAINT users_identity_document_back
    FOREIGN KEY (user_id, identity_kind, identity_document_back_id) REFERENCES bvrm.document(user_id, kind, id);

  FOREACH v_table IN ARRAY owner_tables LOOP
    EXECUTE format('CREATE POLICY owner_only ON bvrm.%I
      USING (user_id::text = nullif(current_setting(''bvrm.user_id'', true), ''''))', v_table);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION bvrm.open_demo_wallet() RETURNS void
LANGUAGE sql SET search_path = pg_catalog AS $$
  WITH new_wallet AS (
    INSERT INTO bvrm.demo_wallet(user_id)
    VALUES (nullif(current_setting('bvrm.user_id', true), '')::uuid)
    ON CONFLICT DO NOTHING RETURNING user_id, available
  )
  INSERT INTO bvrm.demo_cash_entry(user_id, available_delta, reserved_delta, reason)
  SELECT user_id, available, 0, 'opening' FROM new_wallet;
$$;

CREATE OR REPLACE FUNCTION bvrm.place_demo_order(p_request uuid, p_code text, p_side text, p_type text, p_qty integer, p_limit numeric)
RETURNS bvrm.demo_order LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid uuid := nullif(current_setting('bvrm.user_id', true), '')::uuid;
  o bvrm.demo_order;
  unit numeric(18,2);
  cash numeric(18,2) := 0;
  hold numeric(18,2) := 0;
BEGIN
  IF p_qty IS NULL OR p_qty NOT BETWEEN 1 AND 100000 OR coalesce(p_side,'') NOT IN ('buy','sell')
     OR coalesce(p_type,'') NOT IN ('market','limit') OR p_request IS NULL THEN
    RAISE EXCEPTION 'invalid order' USING ERRCODE = '22023';
  END IF;
  PERFORM bvrm.open_demo_wallet();
  PERFORM 1 FROM bvrm.demo_wallet WHERE user_id = uid FOR UPDATE;
  SELECT * INTO o FROM bvrm.demo_order WHERE user_id = uid AND request_id = p_request;
  IF FOUND THEN
    IF (o.code, o.side, o.order_type, o.quantity) IS DISTINCT FROM (p_code, p_side, p_type, p_qty)
       OR (p_type = 'limit' AND o.unit_price IS DISTINCT FROM p_limit) THEN
      RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = '22023';
    END IF;
    RETURN o;
  END IF;
  SELECT q.price INTO unit FROM bvrm.instrument i JOIN bvrm.quote q ON q.code=i.code
    WHERE i.code=p_code AND i.tradable_demo AND q.source='prototype-demo' ORDER BY q.quoted_at DESC LIMIT 1;
  IF unit IS NULL OR (p_type='limit' AND (p_limit IS NULL OR p_limit NOT BETWEEN 0.01 AND 100000000 OR p_limit <> round(p_limit,2))) THEN
    RAISE EXCEPTION 'invalid instrument or price' USING ERRCODE = '22023';
  END IF;
  INSERT INTO bvrm.demo_order(user_id, request_id, code, side, order_type, quantity, unit_price, status)
  VALUES (uid,p_request,p_code,p_side,p_type,p_qty,CASE WHEN p_type='limit' THEN p_limit ELSE unit END,
    CASE WHEN p_type='limit' THEN 'pending' ELSE 'executed' END) RETURNING * INTO o;
  IF p_side='buy' THEN
    cash := -(o.gross + o.fee);
    IF p_type='limit' THEN hold := -cash;
    ELSE
      INSERT INTO bvrm.demo_position(user_id,code,available) VALUES(uid,p_code,p_qty)
      ON CONFLICT (user_id,code) DO UPDATE SET available = bvrm.demo_position.available + excluded.available;
    END IF;
  ELSE
    UPDATE bvrm.demo_position SET available=available-p_qty, reserved=reserved+CASE WHEN p_type='limit' THEN p_qty ELSE 0 END
      WHERE user_id=uid AND code=p_code AND available>=p_qty;
    IF NOT FOUND THEN RAISE EXCEPTION 'insufficient position' USING ERRCODE = '22023'; END IF;
    IF p_type='market' THEN cash := o.gross-o.fee; END IF;
  END IF;
  UPDATE bvrm.demo_wallet SET available=available+cash,reserved=reserved+hold
    WHERE user_id=uid AND available+cash>=0;
  IF NOT FOUND THEN RAISE EXCEPTION 'insufficient balance' USING ERRCODE = '22023'; END IF;
  IF cash<>0 OR hold<>0 THEN
    INSERT INTO bvrm.demo_cash_entry(user_id, order_id, available_delta,reserved_delta,reason)
    VALUES (uid,o.id,cash,hold,CASE WHEN p_type='limit' THEN 'reserve' ELSE 'execution' END);
  END IF;
  RETURN o;
END $$;

CREATE OR REPLACE FUNCTION bvrm.cancel_demo_order(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid uuid := nullif(current_setting('bvrm.user_id', true), '')::uuid;
  o bvrm.demo_order;
  released numeric(18,2);
BEGIN
  PERFORM 1 FROM bvrm.demo_wallet WHERE user_id=uid FOR UPDATE;
  UPDATE bvrm.demo_order SET status='cancelled' WHERE id=p_id AND user_id=uid AND status='pending' RETURNING * INTO o;
  IF NOT FOUND THEN RETURN false; END IF;
  IF o.side='buy' THEN
    released := o.gross+o.fee;
    UPDATE bvrm.demo_wallet SET available=available+released,reserved=reserved-released WHERE user_id=uid;
    INSERT INTO bvrm.demo_cash_entry(user_id,order_id,available_delta,reserved_delta,reason)
    VALUES(uid,o.id,released,-released,'cancel');
  ELSE
    UPDATE bvrm.demo_position SET available=available+o.quantity,reserved=reserved-o.quantity WHERE user_id=uid AND code=o.code;
  END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION bvrm.complete_onboarding(
  p_first_name text, p_last_name text, p_phone text, p_country text,
  p_kind text, p_front_document uuid, p_back_document uuid
)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid uuid := nullif(current_setting('bvrm.user_id', true), '')::uuid;
  completed timestamptz;
  role_name text;
BEGIN
  IF char_length(p_first_name) NOT BETWEEN 1 AND 80 OR char_length(p_last_name) NOT BETWEEN 1 AND 80
    OR p_phone !~ '^\+[1-9][0-9]{7,14}$' THEN RETURN false; END IF;
  SELECT onboarding_completed_at, user_type INTO completed, role_name
    FROM bvrm.users WHERE user_id=uid FOR UPDATE;
  IF role_name IS DISTINCT FROM 'standard' THEN RETURN false; END IF;
  IF completed IS NOT NULL THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM bvrm.document WHERE user_id=uid AND kind=p_kind
    AND id=p_front_document AND status='quarantined') OR
     (p_kind = 'passport' AND p_back_document IS NOT NULL) OR
     (p_kind <> 'passport' AND (p_back_document IS NULL OR NOT EXISTS (SELECT 1 FROM bvrm.document WHERE user_id=uid AND kind=p_kind
      AND id=p_back_document AND status='quarantined'))) THEN RETURN false; END IF;

  UPDATE bvrm.kyc_case SET status='submitted', submitted_at=now()
    WHERE user_id=uid AND status='draft';
  UPDATE bvrm.users SET first_name=p_first_name, last_name=p_last_name,
    full_name=p_first_name || ' ' || p_last_name, phone=p_phone, country=p_country,
    identity_kind=p_kind, identity_document_id=p_front_document,
    identity_document_back_id=p_back_document, onboarding_completed_at=now(), updated_at=now()
    WHERE user_id=uid;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION bvrm.provision_user(p_name text, p_email text)
RETURNS void LANGUAGE sql SET search_path = pg_catalog AS $$
  INSERT INTO bvrm.users(user_id, full_name, email)
  SELECT
    nullif(current_setting('bvrm.user_id', true), '')::uuid,
    CASE WHEN char_length(trim(p_name)) BETWEEN 2 AND 120 THEN trim(p_name) ELSE 'Compte BVRM' END,
    p_email
  WHERE p_email IS NOT NULL AND char_length(p_email) BETWEEN 3 AND 254
  ON CONFLICT (user_id) DO NOTHING;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_schema='neon_auth' AND table_name='user'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname='users_account_identity' AND conrelid='bvrm.users'::regclass
  ) THEN
    ALTER TABLE bvrm.users
      ADD CONSTRAINT users_account_identity FOREIGN KEY (user_id)
      REFERENCES neon_auth.user (id) ON DELETE CASCADE NOT VALID;
  ELSE
    RAISE NOTICE 'lieu users_account_identity non applique (schema neon_auth absent ou contrainte deja posee)';
  END IF;
END $$;

REVOKE ALL ON FUNCTION bvrm.open_demo_wallet() FROM PUBLIC;
REVOKE ALL ON FUNCTION bvrm.place_demo_order(uuid,text,text,text,integer,numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION bvrm.cancel_demo_order(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bvrm.complete_onboarding(text,text,text,text,text,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION bvrm.provision_user(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.open_demo_wallet() TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.place_demo_order(uuid,text,text,text,integer,numeric) TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.cancel_demo_order(uuid) TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.complete_onboarding(text,text,text,text,text,uuid,uuid) TO bvrm_runtime;
GRANT EXECUTE ON FUNCTION bvrm.provision_user(text, text) TO bvrm_runtime;
