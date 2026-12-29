CREATE TABLE IF NOT EXISTS public.lead_forms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  title text NOT NULL,
  subtitle text,
  button_label text NOT NULL DEFAULT 'Enviar',
  success_message text NOT NULL DEFAULT 'Recebemos seus dados! Em breve nossa equipe entra em contato.',
  accent_color text NOT NULL DEFAULT '#2563EB',
  background_style text NOT NULL DEFAULT 'light' CHECK (background_style IN ('light', 'dark', 'gradient')),
  card_style text NOT NULL DEFAULT 'elevated' CHECK (card_style IN ('elevated', 'bordered', 'minimal')),
  fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  auto_ai_contact boolean NOT NULL DEFAULT true,
  ai_outreach_prompt text,
  offer_id uuid REFERENCES public.offers(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  submissions_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lead_form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id uuid NOT NULL REFERENCES public.lead_forms(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  lead_name text,
  lead_phone text,
  lead_email text,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_contacted boolean NOT NULL DEFAULT false,
  ai_contact_status text,
  utm_source text,
  utm_campaign text,
  page_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_forms_tenant ON public.lead_forms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_lead_forms_org ON public.lead_forms(organization_id);
CREATE INDEX IF NOT EXISTS idx_lead_form_submissions_form_created ON public.lead_form_submissions(form_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_lead_form_submissions_tenant ON public.lead_form_submissions(tenant_id);

ALTER TABLE public.lead_forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_form_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lead_forms_member_all ON public.lead_forms;
CREATE POLICY lead_forms_member_all ON public.lead_forms
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = lead_forms.organization_id
        AND om.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organization_members om
      WHERE om.organization_id = lead_forms.organization_id
        AND om.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS lead_form_submissions_member_select ON public.lead_form_submissions;
CREATE POLICY lead_form_submissions_member_select ON public.lead_form_submissions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.lead_forms lf
      JOIN public.organization_members om ON om.organization_id = lf.organization_id
      WHERE lf.id = lead_form_submissions.form_id
        AND om.user_id = auth.uid()
    )
  );
