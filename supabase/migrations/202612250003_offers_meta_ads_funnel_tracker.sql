-- Migration: Offers (Meta Ads End-to-End Funnel Tracker & Real-Time Attribution)
-- Strict multi-tenant isolation with FORCE ROW LEVEL SECURITY, performance indexes,
-- Supabase Realtime publication, and app_pages registration.

CREATE TABLE IF NOT EXISTS public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text,
  dominio text,
  ativo boolean NOT NULL DEFAULT true,
  tracking_key text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.offer_stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  nome text NOT NULL,
  cor text NOT NULL DEFAULT '#60A5FA',
  icone text NOT NULL DEFAULT 'Eye',
  event_name text NOT NULL,
  url_match text,
  ordem integer NOT NULL DEFAULT 0,
  is_conversao boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT offer_stages_offer_event_unique UNIQUE (offer_id, event_name)
);

CREATE TABLE IF NOT EXISTS public.offer_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  visitor_id text NOT NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  lead_nome text,
  lead_email text,
  lead_telefone text,
  current_stage_id uuid REFERENCES public.offer_stages(id) ON DELETE SET NULL,
  current_stage_ordem integer NOT NULL DEFAULT -1,
  max_stage_ordem integer NOT NULL DEFAULT -1,
  reached_stage_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  stage_timestamps jsonb NOT NULL DEFAULT '{}'::jsonb,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  ad_id text,
  adset_id text,
  campaign_id text,
  fbclid text,
  referrer text,
  landing_url text,
  user_agent text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  converted_at timestamptz,
  CONSTRAINT offer_sessions_offer_visitor_unique UNIQUE (offer_id, visitor_id)
);

CREATE TABLE IF NOT EXISTS public.offer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.offer_sessions(id) ON DELETE CASCADE,
  stage_id uuid REFERENCES public.offer_stages(id) ON DELETE SET NULL,
  event_name text NOT NULL,
  page_url text,
  referrer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  ad_id text,
  adset_id text,
  campaign_id text,
  fbclid text,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance indexes for funnel aggregation, attribution breakdown, and realtime lookups
CREATE INDEX IF NOT EXISTS idx_offers_tenant ON public.offers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_offers_tracking_key ON public.offers(tracking_key);
CREATE INDEX IF NOT EXISTS idx_offer_stages_offer_ordem ON public.offer_stages(offer_id, ordem);
CREATE INDEX IF NOT EXISTS idx_offer_stages_tenant ON public.offer_stages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_offer_sessions_offer_stage ON public.offer_sessions(offer_id, current_stage_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_offer_sessions_tenant_ad ON public.offer_sessions(tenant_id, campaign_id, ad_id);
CREATE INDEX IF NOT EXISTS idx_offer_events_offer_stage_time ON public.offer_events(offer_id, stage_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offer_events_session_time ON public.offer_events(session_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_offer_events_tenant ON public.offer_events(tenant_id);

-- Enforce strict RLS on all 4 tables
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers FORCE ROW LEVEL SECURITY;

ALTER TABLE public.offer_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_stages FORCE ROW LEVEL SECURITY;

ALTER TABLE public.offer_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.offer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_events FORCE ROW LEVEL SECURITY;

-- public.offers policies
DROP POLICY IF EXISTS offers_select ON public.offers;
CREATE POLICY offers_select ON public.offers
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offers_insert ON public.offers;
CREATE POLICY offers_insert ON public.offers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offers_update ON public.offers;
CREATE POLICY offers_update ON public.offers
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offers_delete ON public.offers;
CREATE POLICY offers_delete ON public.offers
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- public.offer_stages policies
DROP POLICY IF EXISTS offer_stages_select ON public.offer_stages;
CREATE POLICY offer_stages_select ON public.offer_stages
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_stages_insert ON public.offer_stages;
CREATE POLICY offer_stages_insert ON public.offer_stages
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_stages_update ON public.offer_stages;
CREATE POLICY offer_stages_update ON public.offer_stages
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_stages_delete ON public.offer_stages;
CREATE POLICY offer_stages_delete ON public.offer_stages
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- public.offer_sessions policies
DROP POLICY IF EXISTS offer_sessions_select ON public.offer_sessions;
CREATE POLICY offer_sessions_select ON public.offer_sessions
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_sessions_insert ON public.offer_sessions;
CREATE POLICY offer_sessions_insert ON public.offer_sessions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_sessions_update ON public.offer_sessions;
CREATE POLICY offer_sessions_update ON public.offer_sessions
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin())
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_sessions_delete ON public.offer_sessions;
CREATE POLICY offer_sessions_delete ON public.offer_sessions
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- public.offer_events policies
DROP POLICY IF EXISTS offer_events_select ON public.offer_events;
CREATE POLICY offer_events_select ON public.offer_events
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_events_insert ON public.offer_events;
CREATE POLICY offer_events_insert ON public.offer_events
  FOR INSERT TO authenticated
  WITH CHECK (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS offer_events_delete ON public.offer_events;
CREATE POLICY offer_events_delete ON public.offer_events
  FOR DELETE TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

-- Ensure service_role has full access for ingestion endpoint
GRANT ALL ON public.offers TO service_role;
GRANT ALL ON public.offer_stages TO service_role;
GRANT ALL ON public.offer_sessions TO service_role;
GRANT ALL ON public.offer_events TO service_role;

-- Keep updated_at fresh
DROP TRIGGER IF EXISTS offers_updated_at ON public.offers;
CREATE TRIGGER offers_updated_at
  BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

DROP TRIGGER IF EXISTS offer_stages_updated_at ON public.offer_stages;
CREATE TRIGGER offer_stages_updated_at
  BEFORE UPDATE ON public.offer_stages
  FOR EACH ROW EXECUTE FUNCTION public.set_crm_updated_at();

-- Enable Supabase Realtime for live funnel monitoring
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.offer_sessions;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.offer_events;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Register 'ofertas' in public.app_pages
INSERT INTO public.app_pages (slug, nome, trial_liberado, ordem, titulo_bloqueio, descricao, beneficios)
VALUES (
  'ofertas',
  'Ofertas',
  true,
  5,
  NULL,
  'Rastreie funis de campanhas do Facebook Ads (Meta Ads) em tempo real com atribuição ponta a ponta, pixel leve e análise de conversão por etapa.',
  jsonb_build_array(
    'Atribuição completa via UTM, ad_id, adset_id, campaign_id e fbclid',
    'Linha do tempo interativa com taxas de avanço e abandono por etapa',
    'Construtor drag-and-drop no-code com múltiplos funis independentes'
  )
)
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  trial_liberado = EXCLUDED.trial_liberado,
  ordem = EXCLUDED.ordem,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;
