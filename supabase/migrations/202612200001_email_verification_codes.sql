-- Custom Email Verification OTP (Resend) — zero plaintext storage, server-only access
CREATE TABLE IF NOT EXISTS public.email_verification_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  code_hash text NOT NULL,
  code_salt text NOT NULL,
  purpose text NOT NULL DEFAULT 'email_verification'
    CHECK (purpose IN ('email_verification')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts smallint NOT NULL DEFAULT 5 CHECK (max_attempts > 0 AND max_attempts <= 10),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_email_active
  ON public.email_verification_codes (lower(email), created_at DESC)
  WHERE consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_user_id
  ON public.email_verification_codes (user_id);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_expires_at
  ON public.email_verification_codes (expires_at);

ALTER TABLE public.email_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_verification_codes FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.email_verification_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.email_verification_codes TO service_role;

-- Server-only O(1) lookup to check whether an email already exists in auth.users
-- and whether it is still awaiting email verification.
CREATE OR REPLACE FUNCTION public.find_unconfirmed_auth_user_by_email(p_email text)
RETURNS TABLE (
  user_id uuid,
  email text,
  email_confirmed_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = auth, public
AS $$
  SELECT u.id AS user_id, u.email::text AS email, u.email_confirmed_at
  FROM auth.users u
  WHERE lower(u.email) = lower(btrim(p_email))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.find_unconfirmed_auth_user_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_unconfirmed_auth_user_by_email(text) TO service_role;
