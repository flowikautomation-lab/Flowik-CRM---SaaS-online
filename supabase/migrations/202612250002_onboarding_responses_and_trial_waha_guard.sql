-- Migration: Onboarding responses table (strictly Super Admin readable) and tenant onboarding columns
-- Ensures real onboarding answers are persisted securely and isolated from regular users.

CREATE TABLE IF NOT EXISTS public.onboarding_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  user_email text,
  user_name text,
  organization_name text,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_onboarding_responses_completed_at
  ON public.onboarding_responses (completed_at DESC NULLS LAST, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_onboarding_responses_user_id
  ON public.onboarding_responses (user_id);

ALTER TABLE public.onboarding_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.onboarding_responses FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.onboarding_responses FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.onboarding_responses TO authenticated;
GRANT ALL ON TABLE public.onboarding_responses TO service_role;

DROP POLICY IF EXISTS onboarding_responses_super_admin_select ON public.onboarding_responses;
CREATE POLICY onboarding_responses_super_admin_select
  ON public.onboarding_responses
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

-- Idempotent guard columns on tenants so one-time onboarding state mirrors cleanly
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false;

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS onboarding_step integer NOT NULL DEFAULT 1;
