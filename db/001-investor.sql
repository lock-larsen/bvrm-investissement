CREATE SCHEMA bvrm;
REVOKE ALL ON SCHEMA bvrm FROM PUBLIC;

CREATE TABLE bvrm.profile (
  user_id text PRIMARY KEY,
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  phone text CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  country text CHECK (country IN ('CI','SN','BF','ML','BJ','TG','NE','GW','OTHER')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bvrm.consent (
  user_id text NOT NULL REFERENCES bvrm.profile,
  version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, version)
);
CREATE TABLE bvrm.kyc_case (
  user_id text PRIMARY KEY REFERENCES bvrm.profile,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected')),
  submitted_at timestamptz,
  decided_at timestamptz,
  CHECK (status = 'draft' OR submitted_at IS NOT NULL),
  CHECK ((status IN ('approved','rejected')) = (decided_at IS NOT NULL))
);
CREATE TABLE bvrm.document (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES bvrm.kyc_case,
  kind text NOT NULL CHECK (kind IN ('identity-card','passport','residence-card','selfie','address-proof','bank-statement','payment-proof')),
  object_key text NOT NULL CHECK (object_key ~ '^[a-f0-9-]{36}$'),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf','image/jpeg','image/png')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 4194304),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','quarantined','accepted','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, object_key)
);
CREATE INDEX document_owner ON bvrm.document (user_id, created_at DESC);

CREATE TABLE bvrm.instrument (
  code text PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('equity','bond','index')),
  country text,
  sector text,
  coupon numeric(8,4),
  maturity_label text,
  tradable_demo boolean NOT NULL DEFAULT false,
  CHECK (kind <> 'index' OR NOT tradable_demo)
);
CREATE TABLE bvrm.quote (
  code text NOT NULL REFERENCES bvrm.instrument,
  quoted_at timestamptz NOT NULL,
  source text NOT NULL,
  price numeric(18,2) NOT NULL CHECK (price > 0),
  variation numeric(10,4),
  PRIMARY KEY (code, source, quoted_at)
);

CREATE TABLE bvrm.demo_wallet (
  user_id text PRIMARY KEY REFERENCES bvrm.profile,
  available numeric(18,2) NOT NULL DEFAULT 100000 CHECK (available >= 0),
  reserved numeric(18,2) NOT NULL DEFAULT 0 CHECK (reserved >= 0)
);
CREATE TABLE bvrm.demo_position (
  user_id text NOT NULL REFERENCES bvrm.demo_wallet,
  code text NOT NULL REFERENCES bvrm.instrument,
  available bigint NOT NULL CHECK (available >= 0),
  reserved bigint NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  PRIMARY KEY (user_id, code)
);
CREATE TABLE bvrm.demo_order (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES bvrm.demo_wallet,
  request_id uuid NOT NULL,
  code text NOT NULL REFERENCES bvrm.instrument,
  side text NOT NULL CHECK (side IN ('buy','sell')),
  order_type text NOT NULL CHECK (order_type IN ('market','limit')),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
  unit_price numeric(18,2) NOT NULL CHECK (unit_price > 0),
  gross numeric(18,2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
  fee numeric(18,2) GENERATED ALWAYS AS (round(quantity * unit_price * 0.013, 2)) STORED,
  status text NOT NULL CHECK (status IN ('pending','executed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, request_id)
);
CREATE INDEX demo_order_owner ON bvrm.demo_order (user_id, created_at DESC);
CREATE TABLE bvrm.demo_cash_entry (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id text NOT NULL REFERENCES bvrm.demo_wallet,
  order_id uuid REFERENCES bvrm.demo_order,
  available_delta numeric(18,2) NOT NULL,
  reserved_delta numeric(18,2) NOT NULL,
  reason text NOT NULL CHECK (reason IN ('opening','reserve','cancel','execution')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cash_entry_owner ON bvrm.demo_cash_entry (user_id, id DESC);

CREATE TABLE bvrm.operation_request (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES bvrm.profile,
  kind text NOT NULL CHECK (kind IN ('deposit','withdrawal','certificate')),
  amount numeric(18,2),
  channel text CHECK (channel IN ('mobile_money','bank')),
  status text NOT NULL DEFAULT 'simulation' CHECK (status = 'simulation'),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'certificate' AND amount IS NULL AND channel IS NULL)
     OR (kind <> 'certificate' AND amount IS NOT NULL AND amount > 0 AND channel IS NOT NULL))
);
CREATE INDEX operation_request_owner ON bvrm.operation_request (user_id, created_at DESC);

CREATE TABLE bvrm.support_request (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES bvrm.profile,
  message text NOT NULL CHECK (char_length(message) BETWEEN 10 AND 3000),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profile','consent','kyc_case','document','demo_wallet','demo_position','demo_order','demo_cash_entry','operation_request','support_request']
  LOOP
    EXECUTE format('ALTER TABLE bvrm.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE bvrm.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY owner_only ON bvrm.%I USING (user_id = nullif(current_setting(''bvrm.user_id'', true), ''''))', t);
  END LOOP;
END $$;
