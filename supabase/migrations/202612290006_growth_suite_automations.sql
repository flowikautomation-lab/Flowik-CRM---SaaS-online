-- Growth Suite: automation settings, PDF proposals with view tracking,
-- agency multi-account health, idempotent dispatch logs, CNPJ enrichment & NPS/win-back fields.

CREATE TABLE IF NOT EXISTS public.automation_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  hot_lead_alert_enabled boolean NOT NULL DEFAULT false,
  hot_lead_score_threshold integer NOT NULL DEFAULT 75,
  hot_lead_sla_minutes integer NOT NULL DEFAULT 5,
  hot_lead_notify_phone text,
  agenda_reminders_enabled boolean NOT NULL DEFAULT false,
  agenda_remind_24h boolean NOT NULL DEFAULT true,
  agenda_remind_2h boolean NOT NULL DEFAULT true,
  agenda_remind_15m boolean NOT NULL DEFAULT true,
  weekly_report_enabled boolean NOT NULL DEFAULT false,
  weekly_report_phone text,
  nps_enabled boolean NOT NULL DEFAULT false,
  nps_delay_days integer NOT NULL DEFAULT 3,
  nps_google_review_url text,
  winback_enabled boolean NOT NULL DEFAULT false,
  winback_days integer NOT NULL DEFAULT 30,
  cnpj_auto_enrich boolean NOT NULL DEFAULT true,
  meta_capi_enabled boolean NOT NULL DEFAULT false,
  meta_capi_pixel_id text,
  meta_capi_access_token text,
  agency_mode_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  public_token text NOT NULL UNIQUE,
  titulo text NOT NULL,
  observacoes text,
  validade_dias integer NOT NULL DEFAULT 7,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  desconto numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','viewed','accepted','expired')),
  sent_at timestamptz,
  viewed_at timestamptz,
  view_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agency_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  client_tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  label text,
  monthly_fee numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','churned')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_tenant_id, client_tenant_id)
);

CREATE TABLE IF NOT EXISTS public.automation_dispatch_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL,
  entity_key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, kind, entity_key)
);

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS cnpj text,
  ADD COLUMN IF NOT EXISTS empresa_dados jsonb,
  ADD COLUMN IF NOT EXISTS nps_score integer,
  ADD COLUMN IF NOT EXISTS nps_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS winback_sent_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_proposals_tenant ON public.proposals(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proposals_contact ON public.proposals(contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agency_clients_agency ON public.agency_clients(agency_tenant_id);
CREATE INDEX IF NOT EXISTS idx_automation_dispatch_lookup ON public.automation_dispatch_logs(tenant_id, kind, created_at DESC);

ALTER TABLE public.automation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_dispatch_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS automation_settings_member_all ON public.automation_settings;
CREATE POLICY automation_settings_member_all ON public.automation_settings
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = automation_settings.tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = automation_settings.tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  );

DROP POLICY IF EXISTS proposals_member_all ON public.proposals;
CREATE POLICY proposals_member_all ON public.proposals
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = proposals.tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = proposals.tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  );

DROP POLICY IF EXISTS agency_clients_member_all ON public.agency_clients;
CREATE POLICY agency_clients_member_all ON public.agency_clients
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = agency_clients.agency_tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = agency_clients.agency_tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  );

DROP POLICY IF EXISTS automation_dispatch_logs_member_read ON public.automation_dispatch_logs;
CREATE POLICY automation_dispatch_logs_member_read ON public.automation_dispatch_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = automation_dispatch_logs.tenant_id
        AND tm.user_id = (SELECT auth.uid())
        AND tm.ativo IS DISTINCT FROM false
    )
  );
