-- Migration: 202612180002_stripe_n8n_and_channel_integrations.sql
-- Purpose:
--   1. Add Stripe billing status columns (is_active, plan_status, stripe_customer_id)
--      to public.organizations and public.profiles with backfill from subscriptions.
--   2. Create public.channel_integrations (encrypted real lead channel credentials)
--      and public.channel_webhook_events (append-only webhook telemetry) with strict RLS.

-- ============================================================================
-- Part 1: Stripe billing status columns on organizations & profiles
-- ============================================================================
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS stripe_customer_id text;

CREATE INDEX IF NOT EXISTS idx_organizations_stripe_customer_id
  ON public.organizations (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS plan_status text NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS stripe_customer_id text;

CREATE INDEX IF NOT EXISTS idx_profiles_stripe_customer_id
  ON public.profiles (stripe_customer_id)
  WHERE stripe_customer_id IS NOT NULL;

UPDATE public.organizations o
SET
  is_active = (s.status IN ('active', 'trialing') AND NOT COALESCE(s.read_only_mode, false)),
  plan_status = s.status,
  stripe_customer_id = COALESCE(s.stripe_customer_id, o.stripe_customer_id),
  updated_at = now()
FROM public.subscriptions s
WHERE s.organization_id = o.id;

UPDATE public.profiles p
SET
  is_active = o.is_active,
  plan_status = o.plan_status,
  stripe_customer_id = COALESCE(o.stripe_customer_id, p.stripe_customer_id),
  updated_at = now()
FROM public.organizations o
WHERE o.owner_id = p.id;

-- ============================================================================
-- Part 2: Channel Integrations & Webhook Events (Real credentials + RLS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.channel_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (
    channel IN (
      'whatsapp_waha',
      'whatsapp_meta',
      'instagram_direct',
      'facebook_messenger',
      'olx',
      'webmotors'
    )
  ),
  display_name text NOT NULL,
  status text NOT NULL DEFAULT 'disconnected' CHECK (
    status IN ('connected', 'disconnected', 'error')
  ),
  public_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  secrets_encrypted text,
  secrets_masked jsonb NOT NULL DEFAULT '{}'::jsonb,
  webhook_token text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  sync_enabled boolean NOT NULL DEFAULT true,
  last_tested_at timestamptz,
  last_synced_at timestamptz,
  last_error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, channel)
);

CREATE TABLE IF NOT EXISTS public.channel_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  integration_id uuid REFERENCES public.channel_integrations(id) ON DELETE SET NULL,
  channel text NOT NULL,
  event_type text NOT NULL,
  external_event_id text,
  status text NOT NULL CHECK (
    status IN ('received', 'processed', 'rejected', 'error')
  ),
  lead_id uuid,
  error_message text,
  payload_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channel_integrations_org_channel
  ON public.channel_integrations (organization_id, channel);

CREATE INDEX IF NOT EXISTS idx_channel_integrations_webhook_token
  ON public.channel_integrations (webhook_token);

CREATE INDEX IF NOT EXISTS idx_channel_webhook_events_org_created
  ON public.channel_webhook_events (organization_id, created_at DESC);

ALTER TABLE public.channel_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.channel_integrations FROM anon;
REVOKE ALL ON public.channel_webhook_events FROM anon;
REVOKE SELECT (secrets_encrypted) ON public.channel_integrations FROM authenticated;

DROP POLICY IF EXISTS channel_integrations_select_org ON public.channel_integrations;
CREATE POLICY channel_integrations_select_org
  ON public.channel_integrations
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS channel_integrations_insert_admin ON public.channel_integrations;
CREATE POLICY channel_integrations_insert_admin
  ON public.channel_integrations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
        AND om.role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS channel_integrations_update_admin ON public.channel_integrations;
CREATE POLICY channel_integrations_update_admin
  ON public.channel_integrations
  FOR UPDATE
  TO authenticated
  USING (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
        AND om.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
        AND om.role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS channel_integrations_delete_admin ON public.channel_integrations;
CREATE POLICY channel_integrations_delete_admin
  ON public.channel_integrations
  FOR DELETE
  TO authenticated
  USING (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
        AND om.role IN ('owner', 'admin')
    )
  );

DROP POLICY IF EXISTS channel_webhook_events_select_org ON public.channel_webhook_events;
CREATE POLICY channel_webhook_events_select_org
  ON public.channel_webhook_events
  FOR SELECT
  TO authenticated
  USING (
    organization_id IN (
      SELECT om.organization_id
      FROM public.organization_members om
      WHERE om.user_id = (SELECT auth.uid())
    )
  );
