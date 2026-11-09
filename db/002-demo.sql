CREATE ROLE bvrm_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT USAGE ON SCHEMA bvrm TO bvrm_runtime;
GRANT SELECT ON bvrm.instrument, bvrm.quote TO bvrm_runtime;
GRANT SELECT, INSERT, UPDATE ON bvrm.profile, bvrm.demo_wallet, bvrm.demo_position, bvrm.demo_order TO bvrm_runtime;
GRANT SELECT, INSERT ON bvrm.consent, bvrm.kyc_case, bvrm.document, bvrm.demo_cash_entry, bvrm.operation_request, bvrm.support_request TO bvrm_runtime;
GRANT UPDATE (status, submitted_at) ON bvrm.kyc_case TO bvrm_runtime;
GRANT UPDATE (status) ON bvrm.document TO bvrm_runtime;
GRANT USAGE ON SEQUENCE bvrm.demo_cash_entry_id_seq TO bvrm_runtime;

CREATE FUNCTION bvrm.open_demo_wallet() RETURNS void
LANGUAGE sql SET search_path = pg_catalog AS $$
  WITH new_wallet AS (
    INSERT INTO bvrm.demo_wallet(user_id)
    VALUES (nullif(current_setting('bvrm.user_id', true), ''))
    ON CONFLICT DO NOTHING RETURNING user_id, available
  )
  INSERT INTO bvrm.demo_cash_entry(user_id, available_delta, reserved_delta, reason)
  SELECT user_id, available, 0, 'opening' FROM new_wallet;
$$;

CREATE FUNCTION bvrm.place_demo_order(p_request uuid, p_code text, p_side text, p_type text, p_qty integer, p_limit numeric)
RETURNS bvrm.demo_order LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid text := nullif(current_setting('bvrm.user_id', true), '');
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

CREATE FUNCTION bvrm.cancel_demo_order(p_id uuid) RETURNS boolean
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid text := nullif(current_setting('bvrm.user_id', true), '');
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

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA bvrm FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bvrm TO bvrm_runtime;
