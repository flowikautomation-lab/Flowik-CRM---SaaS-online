-- 1. Audio-to-Summary columns on public.messages
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS transcricao text,
  ADD COLUMN IF NOT EXISTS resumo_audio text,
  ADD COLUMN IF NOT EXISTS transcricao_em timestamptz;

-- 2. Public booking links (/a/[slug])
CREATE TABLE IF NOT EXISTS public.booking_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  titulo text NOT NULL,
  descricao text,
  duracao_minutos integer NOT NULL DEFAULT 30 CHECK (duracao_minutos BETWEEN 10 AND 240),
  buffer_minutos integer NOT NULL DEFAULT 10 CHECK (buffer_minutos BETWEEN 0 AND 120),
  dias_semana integer[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],
  hora_inicio text NOT NULL DEFAULT '09:00',
  hora_fim text NOT NULL DEFAULT '18:00',
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  accent_color text NOT NULL DEFAULT '#0066FF',
  is_active boolean NOT NULL DEFAULT true,
  send_whatsapp_confirmation boolean NOT NULL DEFAULT true,
  bookings_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_links_tenant ON public.booking_links (tenant_id);
CREATE INDEX IF NOT EXISTS idx_booking_links_org ON public.booking_links (organization_id);

DROP TRIGGER IF EXISTS booking_links_updated_at ON public.booking_links;
CREATE TRIGGER booking_links_updated_at
  BEFORE UPDATE ON public.booking_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.booking_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS booking_links_member_all ON public.booking_links;
CREATE POLICY booking_links_member_all ON public.booking_links
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = booking_links.organization_id
        AND om.user_id = (select auth.uid())
    )
    OR public.is_super_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = booking_links.organization_id
        AND om.user_id = (select auth.uid())
    )
    OR public.is_super_admin()
  );

-- 3. Remaining high-value FK covering indexes
CREATE INDEX IF NOT EXISTS idx_achievements_user_id ON public.achievements (user_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_referral_id ON public.affiliate_commissions (referral_id);
CREATE INDEX IF NOT EXISTS idx_demo_bookings_org_id ON public.demo_bookings (organization_id);
CREATE INDEX IF NOT EXISTS idx_demo_bookings_user_id ON public.demo_bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_email_domains_org_id ON public.email_domains (organization_id);
CREATE INDEX IF NOT EXISTS idx_extension_devices_revoked_by ON public.extension_devices (revoked_by) WHERE revoked_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_feature_waitlist_user_id ON public.feature_waitlist (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoice_records_approved_by ON public.invoice_records (approved_by) WHERE approved_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoice_settings_org_id ON public.invoice_settings (organization_id);
CREATE INDEX IF NOT EXISTS idx_lead_form_submissions_contact_id ON public.lead_form_submissions (contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_lead_forms_offer_id ON public.lead_forms (offer_id) WHERE offer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meeting_reports_contact_id ON public.meeting_reports (contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_memberships_role_key ON public.memberships (role_key);
CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_offer_id ON public.meta_ads_catalog (offer_id) WHERE offer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_onboarding_analytics_user_id ON public.onboarding_analytics_events (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_onboarding_progress_user_id ON public.onboarding_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_responses_tenant_id ON public.onboarding_responses (tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_campaigns_created_by ON public.outreach_campaigns (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_queue_campaign_id ON public.outreach_queue (campaign_id);
CREATE INDEX IF NOT EXISTS idx_outreach_queue_contact_id ON public.outreach_queue (contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_outreach_queue_prospect_id ON public.outreach_queue (prospect_id) WHERE prospect_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pairing_codes_user_id ON public.pairing_codes (user_id);
CREATE INDEX IF NOT EXISTS idx_privacy_requests_requested_by ON public.privacy_requests (requested_by) WHERE requested_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reminders_criado_por ON public.reminders (criado_por) WHERE criado_por IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_social_automation_rules_org_id ON public.social_automation_rules (organization_id);
CREATE INDEX IF NOT EXISTS idx_system_error_logs_resolved_by ON public.system_error_logs (resolved_by) WHERE resolved_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_system_error_logs_tenant_id ON public.system_error_logs (tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_system_error_logs_user_id ON public.system_error_logs (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_term_acceptances_tenant_id ON public.term_acceptances (tenant_id) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_usage_events_actor_user_id ON public.usage_events (actor_user_id) WHERE actor_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_webhook_dlq_queue_id ON public.webhook_dead_letter_queue (queue_id) WHERE queue_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_webhook_queue_org_id ON public.webhook_ingestion_queue (organization_id) WHERE organization_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_workspace_api_keys_created_by ON public.workspace_api_keys (created_by) WHERE created_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_workspace_invites_invited_by ON public.workspace_invites (invited_by) WHERE invited_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_created_by ON public.whatsapp_sessions (created_by_user_id) WHERE created_by_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_risk_ack_by ON public.whatsapp_sessions (risk_ack_by) WHERE risk_ack_by IS NOT NULL;
