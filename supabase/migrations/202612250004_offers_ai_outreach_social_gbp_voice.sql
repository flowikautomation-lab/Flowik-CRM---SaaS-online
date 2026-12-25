-- Migration: Offers AI Opt-in Outreach, Social Automations (IG/FB + Birthdays),
-- Google Business Profile (OAuth + AI Review Replies), and Assistant Audio Logs.
-- Strict multi-tenant isolation with FORCE ROW LEVEL SECURITY.

-- 1) Extend public.offers & public.offer_sessions for opt-in AI WhatsApp outreach
ALTER TABLE public.offers
  ADD COLUMN IF NOT EXISTS auto_ai_outreach_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_ai_outreach_stage_id uuid REFERENCES public.offer_stages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS auto_ai_outreach_prompt text;

ALTER TABLE public.offer_sessions
  ADD COLUMN IF NOT EXISTS auto_outreach_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS auto_outreach_status text;

-- 2) Extend public.contacts with birthday date for scheduled birthday automations
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS data_nascimento date;

CREATE INDEX IF NOT EXISTS idx_contacts_tenant_birth_date
  ON public.contacts(tenant_id, data_nascimento)
  WHERE data_nascimento IS NOT NULL;

-- 3) Expand channel_integrations CHECK constraint to allow 'google_business'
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
        'notion'::text,
        'webhooks'::text,
        'telegram'::text,
        'olx'::text,
        'webmotors'::text
      ]
    )
  );

-- 4) Social Automation Rules (Instagram, Facebook, Birthdays)
CREATE TABLE IF NOT EXISTS public.social_automation_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  nome text NOT NULL,
  plataforma text NOT NULL DEFAULT 'instagram' CHECK (
    plataforma IN ('instagram', 'facebook', 'whatsapp', 'all')
  ),
  tipo text NOT NULL CHECK (
    tipo IN ('comment_to_dm', 'comment_auto_reply', 'birthday_reminder')
  ),
  ativo boolean NOT NULL DEFAULT true,
  palavras_chave text[] NOT NULL DEFAULT '{}'::text[],
  escopo_posts text NOT NULL DEFAULT 'all' CHECK (escopo_posts IN ('all', 'specific')),
  post_ids text[] NOT NULL DEFAULT '{}'::text[],
  prompt_ia text,
  tom_de_voz text NOT NULL DEFAULT 'Amigável e consultivo',
  mensagem_template text,
  cupom_oferta text,
  canal_aniversario text NOT NULL DEFAULT 'whatsapp' CHECK (
    canal_aniversario IN ('whatsapp', 'instagram', 'facebook')
  ),
  horario_envio text NOT NULL DEFAULT '09:00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_rules_tenant_tipo
  ON public.social_automation_rules(tenant_id, tipo, ativo);

-- 5) Social Automation Logs (deduplication + realtime audit)
CREATE TABLE IF NOT EXISTS public.social_automation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  rule_id uuid REFERENCES public.social_automation_rules(id) ON DELETE SET NULL,
  plataforma text NOT NULL,
  tipo text NOT NULL,
  external_id text,
  author_name text,
  trigger_text text,
  ai_reply text,
  status text NOT NULL DEFAULT 'sent' CHECK (
    status IN ('sent', 'pending_approval', 'failed', 'skipped')
  ),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_social_logs_dedup
  ON public.social_automation_logs(tenant_id, rule_id, external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_logs_tenant_time
  ON public.social_automation_logs(tenant_id, created_at DESC);

-- 6) Google Business Profile (per tenant)
CREATE TABLE IF NOT EXISTS public.google_business_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  account_name text,
  location_name text,
  business_title text,
  primary_phone text,
  website_url text,
  address_text text,
  business_hours_text text,
  description text,
  auto_reply_enabled boolean NOT NULL DEFAULT false,
  reply_tone text NOT NULL DEFAULT 'Cordial, humano e profissional',
  reply_instructions text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7) Google Business Reviews (with AI draft & reply tracking)
CREATE TABLE IF NOT EXISTS public.google_business_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  external_review_id text NOT NULL,
  reviewer_name text NOT NULL,
  reviewer_photo_url text,
  star_rating integer NOT NULL CHECK (star_rating >= 1 AND star_rating <= 5),
  comment text,
  review_created_at timestamptz,
  ai_draft_reply text,
  reply_text text,
  reply_status text NOT NULL DEFAULT 'pending' CHECK (
    reply_status IN ('pending', 'draft_ready', 'replied', 'ignored', 'failed')
  ),
  replied_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT google_business_reviews_unique UNIQUE (tenant_id, external_review_id)
);

CREATE INDEX IF NOT EXISTS idx_gbp_reviews_tenant_time
  ON public.google_business_reviews(tenant_id, review_created_at DESC, created_at DESC);

-- 8) Assistant Audio Logs (metadata only — no raw audio stored)
CREATE TABLE IF NOT EXISTS public.assistant_audio_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  provider text NOT NULL,
  duration_seconds numeric,
  transcript_chars integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_assistant_audio_logs_tenant
  ON public.assistant_audio_logs(tenant_id, created_at DESC);

-- 9) Strict RLS + FORCE RLS on all 5 new tables
ALTER TABLE public.social_automation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_automation_rules FORCE ROW LEVEL SECURITY;

ALTER TABLE public.social_automation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_automation_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.google_business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_business_profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.google_business_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_business_reviews FORCE ROW LEVEL SECURITY;

ALTER TABLE public.assistant_audio_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_audio_logs FORCE ROW LEVEL SECURITY;

-- Policies: social_automation_rules
DROP POLICY IF EXISTS social_rules_select ON public.social_automation_rules;
CREATE POLICY social_rules_select ON public.social_automation_rules
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS social_rules_insert ON public.social_automation_rules;
CREATE POLICY social_rules_insert ON public.social_automation_rules
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS social_rules_update ON public.social_automation_rules;
CREATE POLICY social_rules_update ON public.social_automation_rules
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS social_rules_delete ON public.social_automation_rules;
CREATE POLICY social_rules_delete ON public.social_automation_rules
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- Policies: social_automation_logs
DROP POLICY IF EXISTS social_logs_select ON public.social_automation_logs;
CREATE POLICY social_logs_select ON public.social_automation_logs
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS social_logs_insert ON public.social_automation_logs;
CREATE POLICY social_logs_insert ON public.social_automation_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS social_logs_delete ON public.social_automation_logs;
CREATE POLICY social_logs_delete ON public.social_automation_logs
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- Policies: google_business_profiles
DROP POLICY IF EXISTS gbp_profiles_select ON public.google_business_profiles;
CREATE POLICY gbp_profiles_select ON public.google_business_profiles
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_profiles_insert ON public.google_business_profiles;
CREATE POLICY gbp_profiles_insert ON public.google_business_profiles
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_profiles_update ON public.google_business_profiles;
CREATE POLICY gbp_profiles_update ON public.google_business_profiles
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_profiles_delete ON public.google_business_profiles;
CREATE POLICY gbp_profiles_delete ON public.google_business_profiles
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- Policies: google_business_reviews
DROP POLICY IF EXISTS gbp_reviews_select ON public.google_business_reviews;
CREATE POLICY gbp_reviews_select ON public.google_business_reviews
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_reviews_insert ON public.google_business_reviews;
CREATE POLICY gbp_reviews_insert ON public.google_business_reviews
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_reviews_update ON public.google_business_reviews;
CREATE POLICY gbp_reviews_update ON public.google_business_reviews
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS gbp_reviews_delete ON public.google_business_reviews;
CREATE POLICY gbp_reviews_delete ON public.google_business_reviews
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- Policies: assistant_audio_logs
DROP POLICY IF EXISTS audio_logs_select ON public.assistant_audio_logs;
CREATE POLICY audio_logs_select ON public.assistant_audio_logs
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS audio_logs_insert ON public.assistant_audio_logs;
CREATE POLICY audio_logs_insert ON public.assistant_audio_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

-- Service role grants
GRANT ALL ON public.social_automation_rules TO service_role;
GRANT ALL ON public.social_automation_logs TO service_role;
GRANT ALL ON public.google_business_profiles TO service_role;
GRANT ALL ON public.google_business_reviews TO service_role;
GRANT ALL ON public.assistant_audio_logs TO service_role;

-- Updated_at triggers
DROP TRIGGER IF EXISTS social_automation_rules_updated_at ON public.social_automation_rules;
CREATE TRIGGER social_automation_rules_updated_at
  BEFORE UPDATE ON public.social_automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS google_business_profiles_updated_at ON public.google_business_profiles;
CREATE TRIGGER google_business_profiles_updated_at
  BEFORE UPDATE ON public.google_business_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS google_business_reviews_updated_at ON public.google_business_reviews;
CREATE TRIGGER google_business_reviews_updated_at
  BEFORE UPDATE ON public.google_business_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

-- Realtime publications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.social_automation_logs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.google_business_reviews;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Seed 'automacoes-sociais' page in public.app_pages
INSERT INTO public.app_pages (slug, nome, trial_liberado, ordem, titulo_bloqueio, descricao, beneficios)
VALUES (
  'automacoes-sociais',
  'Automações Sociais',
  false,
  11,
  'Automações Sociais (Instagram & Facebook)',
  'Transforme comentários em conversas no Direct, responda automaticamente publicações mantendo o contexto e dispare felicitações de aniversário personalizadas com IA.',
  jsonb_build_array(
    'Palavra-chave nos comentários com envio automático no Direct/Inbox',
    'Respostas públicas com IA em Reels, Feed e vídeos do Facebook',
    'Lembretes automáticos de aniversário com cupom e canal configurável'
  )
)
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  trial_liberado = EXCLUDED.trial_liberado,
  ordem = EXCLUDED.ordem,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;
