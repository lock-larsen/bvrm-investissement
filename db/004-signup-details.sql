ALTER TABLE bvrm.users DROP CONSTRAINT IF EXISTS users_country_check;
ALTER TABLE bvrm.users DROP CONSTRAINT IF EXISTS profile_country_check;
ALTER TABLE bvrm.users ADD CONSTRAINT users_country_check CHECK (country IN (
  'CI','SN','BF','ML','BJ','TG','NE','GW','OTHER',
  'AO','CM','CF','TD','CG','CD','GQ','GA','ST'
));
ALTER TABLE bvrm.users
  ADD COLUMN first_name text CHECK (first_name IS NULL OR char_length(first_name) BETWEEN 1 AND 80),
  ADD COLUMN last_name text CHECK (last_name IS NULL OR char_length(last_name) BETWEEN 1 AND 80),
  ADD COLUMN identity_document_back_id uuid,
  ADD CONSTRAINT users_identity_document_back FOREIGN KEY (user_id, identity_kind, identity_document_back_id)
    REFERENCES bvrm.document(user_id, kind, id),
  ADD CONSTRAINT users_signup_names_pair CHECK ((first_name IS NULL) = (last_name IS NULL));

ALTER TABLE bvrm.users DROP CONSTRAINT IF EXISTS users_completed_onboarding;
ALTER TABLE bvrm.users ADD CONSTRAINT users_completed_onboarding CHECK (
  onboarding_completed_at IS NULL OR (
    email IS NOT NULL AND country IS NOT NULL AND identity_kind IS NOT NULL AND identity_document_id IS NOT NULL AND
    ((first_name IS NULL AND last_name IS NULL) OR
      (first_name IS NOT NULL AND last_name IS NOT NULL AND phone IS NOT NULL AND
        (identity_kind = 'passport' OR identity_document_back_id IS NOT NULL)))
  )
);

GRANT INSERT (user_id, full_name, email, first_name, last_name, phone) ON bvrm.users TO bvrm_runtime;
GRANT UPDATE (email, full_name, first_name, last_name, phone, country, updated_at, identity_kind,
  identity_document_id, identity_document_back_id, onboarding_completed_at)
  ON bvrm.users TO bvrm_runtime;

CREATE OR REPLACE FUNCTION bvrm.complete_onboarding(
  p_first_name text, p_last_name text, p_phone text, p_country text,
  p_kind text, p_front_document uuid, p_back_document uuid
)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid text := nullif(current_setting('bvrm.user_id', true), '');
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

  INSERT INTO bvrm.consent(user_id, version) VALUES(uid,'onboarding-demo-v1') ON CONFLICT DO NOTHING;
  UPDATE bvrm.kyc_case SET status='submitted', submitted_at=now()
    WHERE user_id=uid AND status='draft';
  UPDATE bvrm.users SET first_name=p_first_name, last_name=p_last_name,
    full_name=p_first_name || ' ' || p_last_name, phone=p_phone, country=p_country,
    identity_kind=p_kind, identity_document_id=p_front_document,
    identity_document_back_id=p_back_document, onboarding_completed_at=now(), updated_at=now()
    WHERE user_id=uid;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION bvrm.complete_onboarding(text,text,text,text,text,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.complete_onboarding(text,text,text,text,text,uuid,uuid) TO bvrm_runtime;
