-- Migration: Multi-Tenant E-mail Marketing, Inbox, AI Email Agent,
-- WhatsApp Email Extraction, Opt-outs & Daily Digest.
-- Strict isolation with ENABLE + FORCE ROW LEVEL SECURITY.

-- 1) Expand channel_integrations CHECK constraint to allow 'custom_email'
ALTER TABLE public.channel_integrations
  DROP CONSTRAINT IF EXISTS channel_integrations_channel_check;

ALTER TABLE public.channel_integrations
  ADD CONSTRAINT channel_integrations_channel_check CHECK (
    channel = ANY (
      ARRAY[
        'whatsapp_waha'::text,
        'whatsapp_meta'::text,
        'instagram_direct'::text,
        'facebook_messenger'::text,
        'google_calendar'::text,
        'google_sheets'::text,
        'google_business'::text,
        'custom_email'::text,
        'notion'::text,
        'webhooks'::text,
        'telegram'::text,
        'olx'::text,
        'webmotors'::text
      ]
    )
  );

-- 2) Custom Email Domains / Sender Configurations (per tenant)
CREATE TABLE IF NOT EXISTS public.email_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'smtp', 'custom_http')),
  domain_name text NOT NULL,
  from_email text NOT NULL,
  from_name text NOT NULL,
  reply_to_email text,
  signature_html text,
  resend_domain_id text,
  spf_status text NOT NULL DEFAULT 'pending',
  dkim_status text NOT NULL DEFAULT 'pending',
  dmarc_status text NOT NULL DEFAULT 'pending',
  dns_records jsonb NOT NULL DEFAULT '[]'::jsonb,
  verified boolean NOT NULL DEFAULT false,
  secrets_encrypted text,
  secrets_masked jsonb NOT NULL DEFAULT '{}'::jsonb,
  smtp_host text,
  smtp_port integer,
  smtp_user text,
  webhook_secret_token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  ai_mode text NOT NULL DEFAULT 'draft' CHECK (ai_mode IN ('off', 'draft', 'autopilot')),
  ai_prompt text,
  ai_tone text NOT NULL DEFAULT 'Cordial, consultivo e objetivo',
  auto_welcome_form_enabled boolean NOT NULL DEFAULT false,
  auto_welcome_whatsapp_enabled boolean NOT NULL DEFAULT false,
  welcome_subject text NOT NULL DEFAULT 'Bem-vindo(a), {{nome}}! Recebemos seu contato',
  welcome_body_html text NOT NULL DEFAULT '<p>Olá, {{nome}}!</p><p>Recebemos seu interesse em <strong>{{oferta}}</strong>. Nossa equipe já está à disposição para te ajudar no que precisar.</p><p>Se tiver alguma dúvida rápida, basta responder este e-mail.</p>',
  daily_digest_enabled boolean NOT NULL DEFAULT true,
  daily_digest_send_whatsapp boolean NOT NULL DEFAULT false,
  daily_digest_hour text NOT NULL DEFAULT '08:00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3) Email Threads (Inbox conversations)
CREATE TABLE IF NOT EXISTS public.email_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  subject text NOT NULL DEFAULT '(Sem assunto)',
  participant_email text NOT NULL,
  participant_name text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ai_replied', 'replied', 'archived')),
  is_unread boolean NOT NULL DEFAULT true,
  ai_draft_reply text,
  ai_draft_generated_at timestamptz,
  snippet text,
  message_count integer NOT NULL DEFAULT 0,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_threads_tenant_last
  ON public.email_threads(tenant_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_threads_tenant_participant
  ON public.email_threads(tenant_id, lower(participant_email));

-- 4) Email Messages
CREATE TABLE IF NOT EXISTS public.email_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.email_threads(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  sender_type text NOT NULL CHECK (sender_type IN ('lead', 'human', 'ai', 'campaign')),
  from_email text NOT NULL,
  to_email text NOT NULL,
  subject text NOT NULL DEFAULT '(Sem assunto)',
  body_text text,
  body_html text,
  external_message_id text,
  delivery_status text NOT NULL DEFAULT 'sent' CHECK (
    delivery_status IN ('queued', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'failed', 'received')
  ),
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_messages_thread_time
  ON public.email_messages(thread_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_email_messages_external_id
  ON public.email_messages(external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_messages_tenant_time
  ON public.email_messages(tenant_id, created_at DESC);

-- 5) Email Templates
CREATE TABLE IF NOT EXISTS public.email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  categoria text NOT NULL DEFAULT 'campanha' CHECK (
    categoria IN ('boas_vindas', 'nutricao', 'campanha', 'entrega')
  ),
  subject text NOT NULL,
  body_html text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_templates_tenant
  ON public.email_templates(tenant_id, created_at DESC);

-- 6) Email Campaigns
CREATE TABLE IF NOT EXISTS public.email_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  subject text NOT NULL,
  body_html text NOT NULL,
  body_text text,
  segment_filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'scheduled', 'sending', 'sent', 'failed')
  ),
  scheduled_at timestamptz,
  sent_at timestamptz,
  total_recipients integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  delivered_count integer NOT NULL DEFAULT 0,
  opened_count integer NOT NULL DEFAULT 0,
  clicked_count integer NOT NULL DEFAULT 0,
  bounced_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_campaigns_tenant_time
  ON public.email_campaigns(tenant_id, created_at DESC);

-- 7) Email Campaign Recipients (per-lead delivery tracking)
CREATE TABLE IF NOT EXISTS public.email_campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.email_campaigns(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  email text NOT NULL,
  nome text,
  external_message_id text,
  status text NOT NULL DEFAULT 'queued' CHECK (
    status IN ('queued', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained', 'unsubscribed', 'failed')
  ),
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_campaign_recipients_unique UNIQUE (campaign_id, email)
);

CREATE INDEX IF NOT EXISTS idx_campaign_recipients_ext_id
  ON public.email_campaign_recipients(external_message_id)
  WHERE external_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_campaign_recipients_tenant_campaign
  ON public.email_campaign_recipients(tenant_id, campaign_id);

-- 8) Email Opt-outs (Unsubscribes / Hard Bounces / Complaints)
CREATE TABLE IF NOT EXISTS public.email_opt_outs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  email text NOT NULL,
  reason text NOT NULL DEFAULT 'unsubscribe',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, email)
);

-- 9) Email Daily Digests (AI 24h Inbox Summary)
CREATE TABLE IF NOT EXISTS public.email_daily_digests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  digest_date date NOT NULL,
  total_received integer NOT NULL DEFAULT 0,
  hot_leads_count integer NOT NULL DEFAULT 0,
  urgent_count integer NOT NULL DEFAULT 0,
  complaints_count integer NOT NULL DEFAULT 0,
  summary_markdown text NOT NULL DEFAULT '',
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommended_actions jsonb NOT NULL DEFAULT '[]'::jsonb,
  sent_whatsapp boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_daily_digests_unique UNIQUE (tenant_id, digest_date)
);

CREATE INDEX IF NOT EXISTS idx_email_daily_digests_tenant_date
  ON public.email_daily_digests(tenant_id, digest_date DESC);

-- 10) ENABLE + FORCE ROW LEVEL SECURITY on all 8 tables
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'email_domains',
    'email_threads',
    'email_messages',
    'email_templates',
    'email_campaigns',
    'email_campaign_recipients',
    'email_opt_outs',
    'email_daily_digests'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_delete', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.is_member(tenant_id) OR public.is_super_admin())',
      t || '_select', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin())',
      t || '_insert', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.is_member(tenant_id) OR public.is_super_admin()) WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin())',
      t || '_update', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.is_member(tenant_id) OR public.is_super_admin())',
      t || '_delete', t
    );
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- 11) Updated_at triggers
DROP TRIGGER IF EXISTS email_domains_updated_at ON public.email_domains;
CREATE TRIGGER email_domains_updated_at
  BEFORE UPDATE ON public.email_domains
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS email_threads_updated_at ON public.email_threads;
CREATE TRIGGER email_threads_updated_at
  BEFORE UPDATE ON public.email_threads
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS email_templates_updated_at ON public.email_templates;
CREATE TRIGGER email_templates_updated_at
  BEFORE UPDATE ON public.email_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS email_campaigns_updated_at ON public.email_campaigns;
CREATE TRIGGER email_campaigns_updated_at
  BEFORE UPDATE ON public.email_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

-- 12) Enable Realtime for live inbox & digest updates
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.email_threads; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.email_messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.email_daily_digests; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 13) Seed 'emails' page in public.app_pages
INSERT INTO public.app_pages (slug, nome, trial_liberado, ordem, titulo_bloqueio, descricao, beneficios)
VALUES (
  'emails',
  'E-mails',
  true,
  6,
  NULL,
  'Gerencie sua caixa de entrada com domínio próprio, dispare campanhas segmentadas, automatize respostas com IA e acompanhe o resumo diário.',
  jsonb_build_array(
    'Conexão com domínio próprio (SPF/DKIM/DMARC) e credenciais criptografadas',
    'Captura automática de e-mails no WhatsApp e disparo imediato em formulários',
    'Agente de IA em modo rascunho ou piloto automático + resumo diário das 24h'
  )
)
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  trial_liberado = EXCLUDED.trial_liberado,
  ordem = EXCLUDED.ordem,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;
