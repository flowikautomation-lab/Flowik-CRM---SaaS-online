-- Migration #9: Chrome Extensions MV3 (Google Meet Assistant & Google Maps Leads)
-- NOTE: public.usage_counters already exists for organization billing; extension quotas
-- use public.extension_usage_counters to avoid any schema collision.
--
-- REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO:
-- As minutas em public.term_documents precisam de revisão jurídica formal antes do lançamento.

-- 1) Subscription addons (e.g., 'leads_500' — R$ 150/mês)
CREATE TABLE IF NOT EXISTS public.subscription_addons (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  addon text NOT NULL,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'cancelado', 'expirado')),
  provider_subscription_id text,
  valido_ate timestamptz NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, addon)
);

-- 2) Extension usage counters ('leads_maps' | 'meet_minutos')
CREATE TABLE IF NOT EXISTS public.extension_usage_counters (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  recurso text NOT NULL CHECK (recurso IN ('leads_maps', 'meet_minutos')),
  periodo date NOT NULL,
  usado integer NOT NULL DEFAULT 0 CHECK (usado >= 0),
  PRIMARY KEY (tenant_id, recurso, periodo)
);

-- 3) Extracted prospects from Google Maps
CREATE TABLE IF NOT EXISTS public.prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  telefone text NOT NULL,
  nome text,
  categoria text,
  endereco text,
  site text,
  avaliacao text,
  origem_url text,
  has_whatsapp boolean,
  status text NOT NULL DEFAULT 'extraido' CHECK (status IN ('extraido', 'verificado', 'sem_whatsapp', 'enfileirado', 'contatado', 'respondeu', 'opt_out', 'falhou')),
  extraido_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, telefone)
);

CREATE INDEX IF NOT EXISTS idx_prospects_tenant_status ON public.prospects(tenant_id, status);

-- 4) Opt-outs (SAIR / descadastro)
CREATE TABLE IF NOT EXISTS public.opt_outs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  telefone text NOT NULL,
  motivo text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, telefone)
);

-- 5) Extension devices & one-time pairing codes
CREATE TABLE IF NOT EXISTS public.extension_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  extension_slug text NOT NULL CHECK (extension_slug IN ('meet_assistant', 'maps_leads')),
  device_name text NOT NULL DEFAULT 'Chrome',
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'revogado')),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_extension_devices_tenant_ext ON public.extension_devices(tenant_id, extension_slug, status);
CREATE INDEX IF NOT EXISTS idx_extension_devices_user ON public.extension_devices(user_id, tenant_id);

CREATE TABLE IF NOT EXISTS public.pairing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  extension_slug text NOT NULL CHECK (extension_slug IN ('meet_assistant', 'maps_leads')),
  code_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pairing_codes_tenant_exp ON public.pairing_codes(tenant_id, expires_at);

-- 6) Commitment terms (append-only acceptances)
CREATE TABLE IF NOT EXISTS public.term_documents (
  extension_slug text NOT NULL CHECK (extension_slug IN ('meet_assistant', 'maps_leads')),
  versao integer NOT NULL CHECK (versao >= 1),
  titulo text NOT NULL,
  texto text NOT NULL,
  publicado_em timestamptz NOT NULL DEFAULT now(),
  revisao_juridica_pendente boolean NOT NULL DEFAULT true,
  PRIMARY KEY (extension_slug, versao)
);

CREATE TABLE IF NOT EXISTS public.term_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  extension_slug text NOT NULL CHECK (extension_slug IN ('meet_assistant', 'maps_leads')),
  versao integer NOT NULL,
  aceito_em timestamptz NOT NULL DEFAULT now(),
  ip_address text,
  user_agent text,
  UNIQUE (user_id, tenant_id, extension_slug, versao),
  FOREIGN KEY (extension_slug, versao) REFERENCES public.term_documents(extension_slug, versao) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_term_acceptances_lookup
  ON public.term_acceptances(user_id, tenant_id, extension_slug, versao DESC);

-- Seed v1 term drafts — REVISAO_JURIDICA_OBRIGATORIA_ANTES_DO_LANCAMENTO
INSERT INTO public.term_documents (extension_slug, versao, titulo, texto, revisao_juridica_pendente) VALUES
(
  'meet_assistant',
  1,
  'Termo de Compromisso — Assistente de Reuniões',
  'Declaro que informarei todos os participantes, antes do início, de que a reunião será transcrita e analisada por inteligência artificial, e que só usarei a ferramenta se eles concordarem. Sou responsável pelo uso das informações obtidas e pela revisão de resumos, propostas e sugestões antes de enviá-los. A IA pode cometer erros. Comprometo-me a cumprir a LGPD e demais leis aplicáveis.',
  true
),
(
  'maps_leads',
  1,
  'Termo de Compromisso — Captação de Leads',
  'Declaro que sou responsável pelos dados que coletar e pelas mensagens que enviar, inclusive por ter base legal para o contato conforme a LGPD e por respeitar imediatamente pedidos de descadastro. Estou ciente de que a coleta automatizada pode contrariar os termos do Google Maps e de que o envio de mensagens não solicitadas contraria as políticas do WhatsApp, podendo resultar em bloqueio ou banimento do meu número, sem responsabilidade da plataforma por essa medida.',
  true
)
ON CONFLICT (extension_slug, versao) DO NOTHING;

-- 7) Outreach campaigns & send queue (Google Maps -> WhatsApp)
CREATE TABLE IF NOT EXISTS public.outreach_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  nome text NOT NULL,
  mensagem_template text NOT NULL,
  status text NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'pausada', 'concluida', 'cancelada')),
  total_destinatarios integer NOT NULL DEFAULT 0,
  enviados integer NOT NULL DEFAULT 0,
  falhas integer NOT NULL DEFAULT 0,
  falhas_consecutivas integer NOT NULL DEFAULT 0,
  paused_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outreach_campaigns_tenant ON public.outreach_campaigns(tenant_id, status);

CREATE TABLE IF NOT EXISTS public.outreach_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.outreach_campaigns(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  prospect_id uuid REFERENCES public.prospects(id) ON DELETE SET NULL,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  telefone text NOT NULL,
  mensagem_renderizada text NOT NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'enviando', 'enviado', 'falhou', 'cancelado', 'opt_out', 'respondeu')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outreach_queue_claim
  ON public.outreach_queue(tenant_id, status, scheduled_for)
  WHERE status = 'pendente';

-- 8) Meetings & meeting reports (NO audio stored anywhere)
CREATE TABLE IF NOT EXISTS public.meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  titulo text NOT NULL DEFAULT 'Reunião Google Meet',
  status text NOT NULL DEFAULT 'em_andamento' CHECK (status IN ('em_andamento', 'pausada', 'encerrada')),
  participantes_avisados boolean NOT NULL DEFAULT false,
  duracao_segundos integer NOT NULL DEFAULT 0,
  transcricao jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meetings_tenant_created ON public.meetings(tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.meeting_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL UNIQUE REFERENCES public.meetings(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  resumo text NOT NULL,
  topicos jsonb NOT NULL DEFAULT '[]'::jsonb,
  objecoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  proximos_passos jsonb NOT NULL DEFAULT '[]'::jsonb,
  temperatura_lead text CHECK (temperatura_lead IN ('quente', 'morno', 'frio')),
  justificativa_temperatura text,
  tipo_rascunho text NOT NULL DEFAULT 'briefing' CHECK (tipo_rascunho IN ('contraproposta', 'briefing')),
  rascunho_editavel text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_reports_tenant ON public.meeting_reports(tenant_id, created_at DESC);

-- 9) Feature waitlist (e.g., 'ligacoes_ia')
CREATE TABLE IF NOT EXISTS public.feature_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  feature_slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id, feature_slug)
);

-- 10) RLS (enable + force on every new table; clients read only where appropriate, write via service_role)
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'subscription_addons',
    'extension_usage_counters',
    'prospects',
    'opt_outs',
    'extension_devices',
    'pairing_codes',
    'term_acceptances',
    'outreach_campaigns',
    'outreach_queue',
    'meetings',
    'meeting_reports',
    'feature_waitlist'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_select', t);
  END LOOP;
END $$;

ALTER TABLE public.term_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_documents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS term_documents_select ON public.term_documents;
CREATE POLICY term_documents_select ON public.term_documents
  FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON TABLE public.term_documents FROM public, anon, authenticated;

-- Select policies scoped by tenant membership
CREATE POLICY subscription_addons_select ON public.subscription_addons
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY extension_usage_counters_select ON public.extension_usage_counters
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY prospects_select ON public.prospects
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY opt_outs_select ON public.opt_outs
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY extension_devices_select ON public.extension_devices
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY pairing_codes_select ON public.pairing_codes
  FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_member(tenant_id));
CREATE POLICY term_acceptances_select ON public.term_acceptances
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY outreach_campaigns_select ON public.outreach_campaigns
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY outreach_queue_select ON public.outreach_queue
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY meetings_select ON public.meetings
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY meeting_reports_select ON public.meeting_reports
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));
CREATE POLICY feature_waitlist_select ON public.feature_waitlist
  FOR SELECT TO authenticated USING (public.is_member(tenant_id));

-- Strictly revoke direct client writes on append-only / server-managed tables
REVOKE INSERT, UPDATE, DELETE ON TABLE
  public.subscription_addons,
  public.extension_usage_counters,
  public.prospects,
  public.opt_outs,
  public.extension_devices,
  public.pairing_codes,
  public.term_acceptances,
  public.outreach_campaigns,
  public.outreach_queue
FROM public, anon, authenticated;

-- Allow users to delete their tenant's meetings/reports (LGPD) and edit report drafts
DROP POLICY IF EXISTS meetings_delete ON public.meetings;
CREATE POLICY meetings_delete ON public.meetings
  FOR DELETE TO authenticated USING (public.is_member(tenant_id));

DROP POLICY IF EXISTS meeting_reports_update ON public.meeting_reports;
CREATE POLICY meeting_reports_update ON public.meeting_reports
  FOR UPDATE TO authenticated
  USING (public.is_member(tenant_id))
  WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS meeting_reports_delete ON public.meeting_reports;
CREATE POLICY meeting_reports_delete ON public.meeting_reports
  FOR DELETE TO authenticated USING (public.is_member(tenant_id));

-- Waitlist insert by authenticated member
DROP POLICY IF EXISTS feature_waitlist_insert ON public.feature_waitlist;
CREATE POLICY feature_waitlist_insert ON public.feature_waitlist
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_member(tenant_id));

-- 11) Atomic RPC: import_prospects (server-side service_role only)
CREATE OR REPLACE FUNCTION public.import_prospects(p_tenant uuid, p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acesso text;
  v_limite int := 50;
  v_periodo date;
  v_usado int;
  v_novos int := 0;
  v_ignorados int := 0;
  v_recusados_limite int := 0;
  i jsonb;
  v_linhas int;
  v_tel text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('leads:' || p_tenant::text));

  v_acesso := public.tenant_access_internal(p_tenant);
  IF v_acesso = 'bloqueado' THEN
    RAISE EXCEPTION 'acesso_bloqueado';
  END IF;

  IF v_acesso = 'pago' AND EXISTS (
    SELECT 1 FROM public.subscription_addons
    WHERE tenant_id = p_tenant
      AND addon = 'leads_500'
      AND status IN ('ativo', 'cancelado')
      AND valido_ate > now()
  ) THEN
    v_limite := 500;
  END IF;

  IF v_acesso = 'trial' THEN
    SELECT coalesce(s.trial_inicio, s.created_at)::date INTO v_periodo
    FROM public.subscriptions s
    WHERE s.tenant_id = p_tenant
       OR s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = p_tenant LIMIT 1)
    LIMIT 1;
    v_periodo := coalesce(v_periodo, (now() AT TIME ZONE 'America/Sao_Paulo')::date);
  ELSE
    v_periodo := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  END IF;

  INSERT INTO public.extension_usage_counters(tenant_id, recurso, periodo, usado)
  VALUES (p_tenant, 'leads_maps', v_periodo, 0)
  ON CONFLICT (tenant_id, recurso, periodo) DO NOTHING;

  SELECT usado INTO v_usado
  FROM public.extension_usage_counters
  WHERE tenant_id = p_tenant AND recurso = 'leads_maps' AND periodo = v_periodo
  FOR UPDATE;

  FOR i IN SELECT * FROM jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) LOOP
    v_tel := coalesce(i->>'telefone', '');
    IF v_tel !~ '^\+[1-9][0-9]{9,14}$' THEN
      v_ignorados := v_ignorados + 1;
      CONTINUE;
    END IF;
    IF EXISTS (SELECT 1 FROM public.opt_outs WHERE tenant_id = p_tenant AND telefone = v_tel) THEN
      v_ignorados := v_ignorados + 1;
      CONTINUE;
    END IF;
    IF EXISTS (SELECT 1 FROM public.prospects WHERE tenant_id = p_tenant AND telefone = v_tel) THEN
      v_ignorados := v_ignorados + 1;
      CONTINUE;
    END IF;
    IF v_usado + v_novos >= v_limite THEN
      v_recusados_limite := v_recusados_limite + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.prospects(tenant_id, telefone, nome, categoria, endereco, site, avaliacao, origem_url)
    VALUES (
      p_tenant,
      v_tel,
      nullif(trim(i->>'nome'), ''),
      nullif(trim(i->>'categoria'), ''),
      nullif(trim(i->>'endereco'), ''),
      nullif(trim(i->>'site'), ''),
      nullif(trim(i->>'avaliacao'), ''),
      nullif(trim(i->>'url'), '')
    )
    ON CONFLICT (tenant_id, telefone) DO NOTHING;
    GET DIAGNOSTICS v_linhas = ROW_COUNT;
    v_novos := v_novos + v_linhas;
  END LOOP;

  UPDATE public.extension_usage_counters
  SET usado = usado + v_novos
  WHERE tenant_id = p_tenant AND recurso = 'leads_maps' AND periodo = v_periodo;

  RETURN jsonb_build_object(
    'novos', v_novos,
    'ignorados', v_ignorados,
    'recusados_limite', v_recusados_limite,
    'usado', v_usado + v_novos,
    'limite', v_limite,
    'periodo', v_periodo
  );
END;
$$;

-- Helper: tenant access evaluation usable under service_role without auth.uid()
CREATE OR REPLACE FUNCTION public.tenant_access_internal(p_tenant uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce((
    SELECT CASE
      WHEN s.status IN ('active', 'ativo', 'past_due')
           AND (s.current_period_end IS NULL OR s.current_period_end + interval '3 days' > now())
        THEN 'pago'
      WHEN s.status IN ('canceled', 'cancelado')
           AND s.current_period_end IS NOT NULL
           AND s.current_period_end > now()
        THEN 'pago'
      WHEN s.status IN ('trialing', 'trial')
           AND s.trial_ends_at IS NOT NULL
           AND s.trial_ends_at > now()
        THEN 'trial'
      ELSE 'bloqueado'
    END
    FROM public.subscriptions s
    WHERE s.tenant_id = p_tenant
       OR s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = p_tenant LIMIT 1)
    LIMIT 1
  ), 'bloqueado');
$$;

REVOKE ALL ON FUNCTION public.tenant_access_internal(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenant_access_internal(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.import_prospects(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_prospects(uuid, jsonb) TO service_role;

-- 12) Atomic RPC: consume_meet_minutes (60 trial / 600 paid or plans.limits->>'meet_minutes')
CREATE OR REPLACE FUNCTION public.consume_meet_minutes(p_tenant uuid, p_minutes integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acesso text;
  v_limite int;
  v_periodo date;
  v_usado int;
  v_delta int := greatest(0, coalesce(p_minutes, 0));
  v_plan_limit int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('meet:' || p_tenant::text));

  v_acesso := public.tenant_access_internal(p_tenant);
  IF v_acesso = 'bloqueado' THEN
    RAISE EXCEPTION 'acesso_bloqueado';
  END IF;

  SELECT nullif(p.limits->>'meet_minutes', '')::int INTO v_plan_limit
  FROM public.subscriptions s
  JOIN public.plans p ON p.id = s.plan_id
  WHERE s.tenant_id = p_tenant
     OR s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = p_tenant LIMIT 1)
  LIMIT 1;

  IF v_acesso = 'trial' THEN
    v_limite := coalesce(v_plan_limit, 60);
    SELECT coalesce(s.trial_inicio, s.created_at)::date INTO v_periodo
    FROM public.subscriptions s
    WHERE s.tenant_id = p_tenant
       OR s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = p_tenant LIMIT 1)
    LIMIT 1;
    v_periodo := coalesce(v_periodo, (now() AT TIME ZONE 'America/Sao_Paulo')::date);
  ELSE
    v_limite := coalesce(v_plan_limit, 600);
    v_periodo := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  END IF;

  INSERT INTO public.extension_usage_counters(tenant_id, recurso, periodo, usado)
  VALUES (p_tenant, 'meet_minutos', v_periodo, 0)
  ON CONFLICT (tenant_id, recurso, periodo) DO NOTHING;

  SELECT usado INTO v_usado
  FROM public.extension_usage_counters
  WHERE tenant_id = p_tenant AND recurso = 'meet_minutos' AND periodo = v_periodo
  FOR UPDATE;

  IF v_usado + v_delta > v_limite THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'usado', v_usado,
      'limite', v_limite,
      'restante', greatest(0, v_limite - v_usado)
    );
  END IF;

  UPDATE public.extension_usage_counters
  SET usado = usado + v_delta
  WHERE tenant_id = p_tenant AND recurso = 'meet_minutos' AND periodo = v_periodo;

  RETURN jsonb_build_object(
    'allowed', true,
    'usado', v_usado + v_delta,
    'limite', v_limite,
    'restante', greatest(0, v_limite - (v_usado + v_delta))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_meet_minutes(uuid, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_meet_minutes(uuid, integer) TO service_role;

-- 13) Atomic queue claim (Mon-Fri 9h-18h tenant TZ, max 25/day, min 2 min interval, FOR UPDATE SKIP LOCKED)
CREATE OR REPLACE FUNCTION public.claim_next_outreach_item(
  p_tenant uuid,
  p_min_interval_seconds integer DEFAULT 120,
  p_daily_limit integer DEFAULT 25
)
RETURNS TABLE (
  queue_id uuid,
  campaign_id uuid,
  prospect_id uuid,
  contact_id uuid,
  telefone text,
  mensagem_renderizada text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tz text := 'America/Sao_Paulo';
  v_local timestamp;
  v_dow int;
  v_hour int;
  v_sent_today int;
  v_last_sent timestamptz;
  v_item record;
BEGIN
  SELECT coalesce(nullif(t.timezone, ''), 'America/Sao_Paulo') INTO v_tz
  FROM public.tenants t WHERE t.id = p_tenant LIMIT 1;

  v_local := now() AT TIME ZONE v_tz;
  v_dow := extract(isodow FROM v_local)::int; -- 1=Mon ... 7=Sun
  v_hour := extract(hour FROM v_local)::int;

  IF v_dow > 5 OR v_hour < 9 OR v_hour >= 18 THEN
    RETURN;
  END IF;

  SELECT count(*)::int, max(q.sent_at)
  INTO v_sent_today, v_last_sent
  FROM public.outreach_queue q
  WHERE q.tenant_id = p_tenant
    AND q.status = 'enviado'
    AND (q.sent_at AT TIME ZONE v_tz)::date = v_local::date;

  IF v_sent_today >= p_daily_limit THEN
    RETURN;
  END IF;

  IF v_last_sent IS NOT NULL AND extract(epoch FROM (now() - v_last_sent)) < p_min_interval_seconds THEN
    RETURN;
  END IF;

  -- Cancel any pending items whose phone opted out
  UPDATE public.outreach_queue q
  SET status = 'opt_out', last_error = 'opt_out'
  WHERE q.tenant_id = p_tenant
    AND q.status = 'pendente'
    AND EXISTS (
      SELECT 1 FROM public.opt_outs o
      WHERE o.tenant_id = p_tenant AND o.telefone = q.telefone
    );

  SELECT q.id, q.campaign_id, q.prospect_id, q.contact_id, q.telefone, q.mensagem_renderizada
  INTO v_item
  FROM public.outreach_queue q
  JOIN public.outreach_campaigns c ON c.id = q.campaign_id
  WHERE q.tenant_id = p_tenant
    AND c.status = 'ativa'
    AND q.status = 'pendente'
    AND q.scheduled_for <= now()
  ORDER BY q.scheduled_for ASC, q.created_at ASC
  LIMIT 1
  FOR UPDATE OF q SKIP LOCKED;

  IF v_item.id IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.outreach_queue
  SET status = 'enviando', attempts = attempts + 1
  WHERE id = v_item.id;

  queue_id := v_item.id;
  campaign_id := v_item.campaign_id;
  prospect_id := v_item.prospect_id;
  contact_id := v_item.contact_id;
  telefone := v_item.telefone;
  mensagem_renderizada := v_item.mensagem_renderizada;
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_next_outreach_item(uuid, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_outreach_item(uuid, integer, integer) TO service_role;
