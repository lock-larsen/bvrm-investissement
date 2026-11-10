ALTER TABLE bvrm.profile RENAME TO users;
ALTER TABLE bvrm.document ADD CONSTRAINT document_owner_kind_id_key UNIQUE (user_id, kind, id);

ALTER TABLE bvrm.users
  ADD COLUMN email text CHECK (char_length(email) BETWEEN 3 AND 254),
  ADD COLUMN user_type text NOT NULL DEFAULT 'standard' CHECK (user_type IN ('standard','admin')),
  ADD COLUMN identity_kind text CHECK (identity_kind IN ('identity-card','passport','residence-card')),
  ADD COLUMN identity_document_id uuid,
  ADD COLUMN onboarding_completed_at timestamptz,
  ADD CONSTRAINT users_identity_document FOREIGN KEY (user_id, identity_kind, identity_document_id)
    REFERENCES bvrm.document(user_id, kind, id),
  ADD CONSTRAINT users_completed_onboarding CHECK (
    onboarding_completed_at IS NULL OR (
      email IS NOT NULL AND country IS NOT NULL AND identity_kind IS NOT NULL AND identity_document_id IS NOT NULL
    )
  );

REVOKE INSERT, UPDATE ON bvrm.users FROM bvrm_runtime;
GRANT INSERT (user_id, full_name, email) ON bvrm.users TO bvrm_runtime;
GRANT UPDATE (email, full_name, phone, country, updated_at, identity_kind, identity_document_id, onboarding_completed_at)
  ON bvrm.users TO bvrm_runtime;

CREATE FUNCTION bvrm.complete_onboarding(p_name text, p_country text, p_kind text, p_document uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  uid text := nullif(current_setting('bvrm.user_id', true), '');
  completed timestamptz;
  role_name text;
BEGIN
  SELECT onboarding_completed_at, user_type INTO completed, role_name
    FROM bvrm.users WHERE user_id=uid FOR UPDATE;
  IF role_name IS DISTINCT FROM 'standard' THEN RETURN false; END IF;
  IF completed IS NOT NULL THEN RETURN true; END IF;
  IF NOT EXISTS (SELECT 1 FROM bvrm.document WHERE user_id=uid AND kind=p_kind
    AND id=p_document AND status='quarantined') THEN RETURN false; END IF;

  INSERT INTO bvrm.consent(user_id, version)
    VALUES(uid,'onboarding-demo-v1') ON CONFLICT DO NOTHING;
  UPDATE bvrm.kyc_case SET status='submitted', submitted_at=now()
    WHERE user_id=uid AND status='draft';
  UPDATE bvrm.users SET full_name=p_name, country=p_country, identity_kind=p_kind,
    identity_document_id=p_document, onboarding_completed_at=now(), updated_at=now() WHERE user_id=uid;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION bvrm.complete_onboarding(text,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.complete_onboarding(text,text,text,uuid) TO bvrm_runtime;
