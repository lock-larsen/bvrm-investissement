-- Consent is not an onboarding prerequisite. Record it only through an explicit
-- consent flow; completing the required identity document must not imply consent.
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
