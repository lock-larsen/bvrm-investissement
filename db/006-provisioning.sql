-- Compte applicatif lié formellement à une identité Neon Auth (Better Auth :
-- table neon_auth.user), puis provisionné dès l'ouverture de la session,
-- avant le dépôt de la pièce dans l'espace.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables WHERE table_schema='neon_auth' AND table_name='user'
  ) THEN
    ALTER TABLE bvrm.users
      ADD CONSTRAINT users_account_identity FOREIGN KEY (user_id)
      REFERENCES neon_auth.user (id) ON DELETE CASCADE NOT VALID;
  ELSE
    RAISE NOTICE 'schema neon_auth absent : la contrainte users_account_identity n''est pas appliquee';
  END IF;
END $$;

CREATE FUNCTION bvrm.provision_user(p_name text, p_email text)
RETURNS void LANGUAGE sql SET search_path = pg_catalog AS $$
  INSERT INTO bvrm.users(user_id, full_name, email)
  SELECT
    nullif(current_setting('bvrm.user_id', true), ''),
    CASE WHEN char_length(trim(p_name)) BETWEEN 2 AND 120 THEN trim(p_name) ELSE 'Compte BVRM' END,
    p_email
  WHERE p_email IS NOT NULL AND char_length(p_email) BETWEEN 3 AND 254
  ON CONFLICT (user_id) DO NOTHING;
$$;

REVOKE ALL ON FUNCTION bvrm.provision_user(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bvrm.provision_user(text, text) TO bvrm_runtime;
