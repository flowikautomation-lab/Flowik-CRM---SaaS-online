-- Migration: 202612210003_trial_plans_app_pages_and_rls.sql
-- Part B DB Engine: plans.provider_ids, app_pages (trial gate catalog & B6 copy),
-- subscriptions 3-day trial & read-only enforcement, billing_events idempotency log,
-- tenant_access / page_liberada / org_page_liberada / get_access_state,
-- restrictive write RLS policies, ingest_message access flags, and Realtime.

-- 1) Extend public.plans
ALTER TABLE public.plans
  ADD COLUMN IF NOT EXISTS ordem integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS provider_ids jsonb NOT NULL DEFAULT '{}'::jsonb;

UPDATE public.plans
SET
  ordem = CASE slug
    WHEN 'starter' THEN 1
    WHEN 'start' THEN 1
    WHEN 'professional' THEN 2
    WHEN 'business' THEN 3
    ELSE ordem
  END,
  provider_ids = jsonb_build_object(
    'stripe',
    coalesce(limits -> 'stripe_prices', jsonb_build_object('monthly', stripe_price_id))
  )
WHERE provider_ids = '{}'::jsonb OR ordem = 0;

-- 2) Create public.app_pages & seed all CRM pages + B6 lock copy
CREATE TABLE IF NOT EXISTS public.app_pages (
  slug text PRIMARY KEY,
  nome text NOT NULL,
  ordem integer NOT NULL DEFAULT 0,
  trial_liberado boolean NOT NULL DEFAULT false,
  titulo_bloqueio text,
  descricao text,
  beneficios jsonb NOT NULL DEFAULT '[]'::jsonb
);

ALTER TABLE public.app_pages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS pages_select ON public.app_pages;
CREATE POLICY pages_select ON public.app_pages FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE ON TABLE public.app_pages FROM public, anon, authenticated;

INSERT INTO public.app_pages (slug, nome, ordem, trial_liberado, titulo_bloqueio, descricao, beneficios) VALUES
  ('dashboard', 'Dashboard', 1, true, NULL, NULL, '[]'::jsonb),
  ('inbox', 'Inbox', 2, true, NULL, NULL, '[]'::jsonb),
  ('leads', 'Leads', 3, true, NULL, NULL, '[]'::jsonb),
  ('contatos', 'Contatos', 4, true, NULL, NULL, '[]'::jsonb),
  ('pipeline', 'Pipeline', 5, true, NULL, NULL, '[]'::jsonb),
  ('agenda', 'Agenda', 6, false, 'Agenda', 'Acompanhe em tempo real os agendamentos que a IA faz para você.', '["Calendário mensal, semanal e em lista","Selo IA ou Humano em cada compromisso","Confirmação e cancelamento em um clique"]'::jsonb),
  ('fluxos', 'Fluxos', 7, false, 'Fluxos de automação', 'Desenhe o que acontece em cada etapa da conversa, sem escrever código.', '["Gatilhos, condições e ações visuais","Disparo automático de mensagens, tags e mudança de etapa","Modelos prontos de vendas e suporte"]'::jsonb),
  ('horarios', 'Horários', 8, false, 'Horários de atendimento', 'Defina quando a IA e a equipe atendem e o que responder fora do expediente.', '["Horário por dia da semana e feriados","Mensagem automática fora do horário","Fuso horário por workspace"]'::jsonb),
  ('assistente', 'Assistente', 9, true, NULL, NULL, '[]'::jsonb),
  ('activities', 'Activities', 10, false, 'Activities', 'A linha do tempo de tudo que acontece com seus leads: tarefas, follow-ups e interações.', '["Tarefas e lembretes por lead","Histórico unificado de interações","Nenhum follow-up esquecido"]'::jsonb),
  ('produtos', 'Produtos', 11, false, 'Produtos', 'Cadastre o catálogo que a IA consulta para responder preço e estoque.', '["CRUD com fotos","Importação por planilha CSV","A IA responde com dados sempre atualizados"]'::jsonb),
  ('integracoes', 'Integrações', 12, true, NULL, NULL, '[]'::jsonb),
  ('conexoes', 'Conexões', 13, true, NULL, NULL, '[]'::jsonb),
  ('agentes', 'Agentes', 14, false, 'Agentes de IA', 'Configure múltiplos agentes especializados por fila, produto ou horário.', '["Roteamento inteligente por intenção","Base de conhecimento e skills por agente","Escalonamento automático para humanos"]'::jsonb),
  ('equipe', 'Equipe', 15, false, 'Equipe', 'Convide atendentes, defina papéis e distribua as conversas.', '["Convites por e-mail","Papéis owner, admin e agente","Assumir e devolver conversas para a IA"]'::jsonb),
  ('relatorios', 'Relatórios', 16, false, 'Relatórios', 'Acompanhe conversão, tempo de resposta e performance do funil comercial.', '["Métricas por período e canal","Desempenho da IA versus atendimento humano","Exportação de dados para análise"]'::jsonb),
  ('consumo', 'Consumo', 17, false, 'Consumo de IA', 'Monitore créditos de IA, limites do plano e uso por canal em tempo real.', '["Acompanhamento de créditos mensais","Alertas de limite antes da pausa","Histórico de consumo do workspace"]'::jsonb),
  ('auditoria', 'Auditoria', 18, false, 'Auditoria', 'Veja quem fez o quê e quando dentro do seu workspace.', '["Registro de alterações e acessos","Filtros por usuário e período","Exportação de logs para conformidade"]'::jsonb),
  ('billing', 'Billing', 19, true, NULL, NULL, '[]'::jsonb),
  ('seguranca', 'Segurança', 20, true, NULL, NULL, '[]'::jsonb),
  ('configuracoes', 'Configurações', 21, true, NULL, NULL, '[]'::jsonb),
  ('usuario', 'Meu perfil', 22, true, NULL, NULL, '[]'::jsonb)
ON CONFLICT (slug) DO UPDATE SET
  nome = excluded.nome,
  ordem = excluded.ordem,
  trial_liberado = excluded.trial_liberado,
  titulo_bloqueio = excluded.titulo_bloqueio,
  descricao = excluded.descricao,
  beneficios = excluded.beneficios;

-- 3) Extend public.subscriptions (read-only for authenticated clients, Realtime enabled)
ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS trial_inicio timestamptz,
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS provider_customer_id text,
  ADD COLUMN IF NOT EXISTS provider_subscription_id text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_tenant_id_uq
  ON public.subscriptions(tenant_id)
  WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_status_trial_ends
  ON public.subscriptions(status, trial_ends_at);

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_status_check CHECK (
  status = ANY (ARRAY[
    'pending','trialing','trial','incomplete','active','ativo',
    'past_due','paused','canceled','cancelado','unpaid',
    'incomplete_expired','expired','expirado'
  ])
);

UPDATE public.subscriptions s
SET
  tenant_id = coalesce(s.tenant_id, t.id),
  provider = coalesce(s.provider, CASE WHEN s.stripe_customer_id IS NOT NULL OR s.stripe_subscription_id IS NOT NULL THEN 'stripe' ELSE NULL END),
  provider_customer_id = coalesce(s.provider_customer_id, s.stripe_customer_id),
  provider_subscription_id = coalesce(s.provider_subscription_id, s.stripe_subscription_id),
  trial_inicio = coalesce(s.trial_inicio, CASE WHEN s.status IN ('trialing','trial') THEN s.created_at ELSE NULL END)
FROM public.tenants t
WHERE t.organization_id = s.organization_id;

CREATE OR REPLACE FUNCTION public.sync_subscription_tenant_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF new.tenant_id IS NULL AND new.organization_id IS NOT NULL THEN
    SELECT id INTO new.tenant_id FROM public.tenants WHERE organization_id = new.organization_id LIMIT 1;
  END IF;
  IF new.organization_id IS NULL AND new.tenant_id IS NOT NULL THEN
    SELECT organization_id INTO new.organization_id FROM public.tenants WHERE id = new.tenant_id LIMIT 1;
  END IF;
  IF new.stripe_customer_id IS NOT NULL AND new.provider_customer_id IS NULL THEN
    new.provider_customer_id := new.stripe_customer_id;
    new.provider := coalesce(new.provider, 'stripe');
  END IF;
  IF new.stripe_subscription_id IS NOT NULL AND new.provider_subscription_id IS NULL THEN
    new.provider_subscription_id := new.stripe_subscription_id;
    new.provider := coalesce(new.provider, 'stripe');
  END IF;
  IF new.status IN ('trialing','trial') THEN
    new.trial_inicio := coalesce(new.trial_inicio, now());
    new.trial_ends_at := coalesce(new.trial_ends_at, now() + interval '3 days');
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_subscription_tenant_link ON public.subscriptions;
CREATE TRIGGER trg_sync_subscription_tenant_link
  BEFORE INSERT OR UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.sync_subscription_tenant_link();

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions FORCE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.subscriptions FROM public, anon, authenticated;

DROP POLICY IF EXISTS subscriptions_select_member ON public.subscriptions;
CREATE POLICY subscriptions_select_member ON public.subscriptions
  FOR SELECT TO authenticated
  USING (
    public.is_org_member(organization_id)
    OR (tenant_id IS NOT NULL AND public.is_member(tenant_id))
  );

-- Every new tenant starts with a 3-day free trial automatically
CREATE OR REPLACE FUNCTION public.tenant_start_trial()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id uuid;
BEGIN
  IF new.organization_id IS NULL THEN
    RETURN new;
  END IF;

  SELECT id INTO v_plan_id FROM public.plans WHERE slug IN ('starter', 'start') LIMIT 1;
  IF v_plan_id IS NULL THEN
    RETURN new;
  END IF;

  INSERT INTO public.subscriptions (
    organization_id, tenant_id, plan_id, status,
    trial_inicio, trial_ends_at, current_period_start, current_period_end,
    read_only_mode, ai_paused
  )
  VALUES (
    new.organization_id, new.id, v_plan_id, 'trialing',
    now(), now() + interval '3 days', now(), now() + interval '3 days',
    false, false
  )
  ON CONFLICT (organization_id) DO UPDATE SET
    tenant_id = coalesce(public.subscriptions.tenant_id, excluded.tenant_id);

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS tenants_trial ON public.tenants;
CREATE TRIGGER tenants_trial
  AFTER INSERT ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.tenant_start_trial();

-- Backfill existing workspaces that have no subscription yet into a 3-day trial
INSERT INTO public.subscriptions (
  organization_id, tenant_id, plan_id, status,
  trial_inicio, trial_ends_at, current_period_start, current_period_end,
  read_only_mode, ai_paused
)
SELECT
  t.organization_id,
  t.id,
  (SELECT id FROM public.plans WHERE slug IN ('starter', 'start') LIMIT 1),
  'trialing',
  now(),
  now() + interval '3 days',
  now(),
  now() + interval '3 days',
  false,
  false
FROM public.tenants t
WHERE t.organization_id IS NOT NULL
  AND (SELECT id FROM public.plans WHERE slug IN ('starter', 'start') LIMIT 1) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.subscriptions s WHERE s.organization_id = t.organization_id
  )
ON CONFLICT (organization_id) DO NOTHING;

-- Realtime for instant unlock on payment confirmation
ALTER TABLE public.subscriptions REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'subscriptions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.subscriptions;
  END IF;
END $$;

-- 4) Create public.billing_events (webhook idempotency & audit, service_role only)
CREATE TABLE IF NOT EXISTS public.billing_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  event_id text NOT NULL,
  tipo text,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'recebido',
  erro text,
  recebido_em timestamptz NOT NULL DEFAULT now(),
  processado_em timestamptz,
  UNIQUE (provider, event_id)
);

ALTER TABLE public.billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.billing_events FROM public, anon, authenticated;

-- 5) Source-of-truth access functions
CREATE OR REPLACE FUNCTION public.tenant_access(t uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN 'pago'
    ELSE coalesce((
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
      WHERE s.tenant_id = t
         OR (s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = t LIMIT 1))
      LIMIT 1
    ), 'bloqueado')
  END;
$$;

CREATE OR REPLACE FUNCTION public.page_liberada(t uuid, p_slug text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE public.tenant_access(t)
    WHEN 'pago' THEN true
    WHEN 'trial' THEN coalesce((SELECT trial_liberado FROM public.app_pages WHERE slug = p_slug), false)
    ELSE p_slug IN ('billing', 'seguranca', 'configuracoes', 'usuario')
  END;
$$;

CREATE OR REPLACE FUNCTION public.org_page_liberada(p_org_id uuid, p_slug text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant_id uuid;
BEGIN
  IF public.is_super_admin() THEN
    RETURN true;
  END IF;
  SELECT id INTO v_tenant_id FROM public.tenants WHERE organization_id = p_org_id LIMIT 1;
  IF v_tenant_id IS NULL THEN
    RETURN p_slug IN ('billing', 'seguranca', 'configuracoes', 'usuario');
  END IF;
  RETURN public.page_liberada(v_tenant_id, p_slug);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_access_state(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.subscriptions;
  v_org_id uuid;
  v_plan_slug text;
  v_acesso text;
  v_dias_restantes int;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_member(p_tenant) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  SELECT organization_id INTO v_org_id FROM public.tenants WHERE id = p_tenant LIMIT 1;

  SELECT * INTO s
  FROM public.subscriptions
  WHERE tenant_id = p_tenant
     OR (v_org_id IS NOT NULL AND organization_id = v_org_id)
  LIMIT 1;

  IF s.plan_id IS NOT NULL THEN
    SELECT slug INTO v_plan_slug FROM public.plans WHERE id = s.plan_id LIMIT 1;
  END IF;

  v_acesso := public.tenant_access(p_tenant);

  IF s.status IN ('trialing', 'trial') AND s.trial_ends_at IS NOT NULL THEN
    v_dias_restantes := greatest(0, ceil(extract(epoch FROM (s.trial_ends_at - now())) / 86400))::int;
  ELSE
    v_dias_restantes := NULL;
  END IF;

  RETURN jsonb_build_object(
    'acesso', v_acesso,
    'status', s.status,
    'plano', v_plan_slug,
    'trial_inicio', s.trial_inicio,
    'trial_fim', s.trial_ends_at,
    'valido_ate', s.current_period_end,
    'cancelar_no_fim', coalesce(s.cancel_at_period_end, false),
    'dias_restantes', v_dias_restantes,
    'is_super_admin', public.is_super_admin(),
    'paginas', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'slug', p.slug,
            'nome', p.nome,
            'liberada', public.page_liberada(p_tenant, p.slug),
            'titulo_bloqueio', p.titulo_bloqueio,
            'descricao', p.descricao,
            'beneficios', p.beneficios
          ) ORDER BY p.ordem, p.slug
        ),
        '[]'::jsonb
      )
      FROM public.app_pages p
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tenant_access(uuid) FROM public, anon;
REVOKE ALL ON FUNCTION public.page_liberada(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.org_page_liberada(uuid, text) FROM public, anon;
REVOKE ALL ON FUNCTION public.get_access_state(uuid) FROM public, anon;

GRANT EXECUTE ON FUNCTION public.tenant_access(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.page_liberada(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.org_page_liberada(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_access_state(uuid) TO authenticated;

-- 6) Defense-in-depth restrictive write policies
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('contacts', 'leads'),
    ('messages', 'inbox'),
    ('pipeline_stages', 'pipeline'),
    ('appointments', 'agenda'),
    ('products', 'produtos'),
    ('routing_rules', 'fluxos'),
    ('ai_agents', 'assistente'),
    ('agent_knowledge', 'assistente'),
    ('agent_skills', 'assistente'),
    ('human_takeover_config', 'inbox'),
    ('whatsapp_api_configs', 'integracoes')
  ) AS v(tabela, pagina) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_ins', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_upd', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_del', r.tabela);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.page_liberada(tenant_id, %L))',
      r.tabela || '_plano_ins', r.tabela, r.pagina
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.page_liberada(tenant_id, %L)) WITH CHECK (public.page_liberada(tenant_id, %L))',
      r.tabela || '_plano_upd', r.tabela, r.pagina, r.pagina
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (public.page_liberada(tenant_id, %L))',
      r.tabela || '_plano_del', r.tabela, r.pagina
    );
  END LOOP;

  FOR r IN SELECT * FROM (VALUES
    ('leads', 'leads'),
    ('deals', 'pipeline'),
    ('pipelines', 'pipeline'),
    ('activities', 'activities')
  ) AS v(tabela, pagina) LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_ins', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_upd', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.tabela || '_plano_del', r.tabela);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.org_page_liberada(organization_id, %L))',
      r.tabela || '_plano_ins', r.tabela, r.pagina
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.org_page_liberada(organization_id, %L)) WITH CHECK (public.org_page_liberada(organization_id, %L))',
      r.tabela || '_plano_upd', r.tabela, r.pagina, r.pagina
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (public.org_page_liberada(organization_id, %L))',
      r.tabela || '_plano_del', r.tabela, r.pagina
    );
  END LOOP;
END $$;

-- 7) Update ingest_message to return acesso_ativo and ia_permitida for n8n
CREATE OR REPLACE FUNCTION public.ingest_message(
  p_session_name text,
  p_chat_id text,
  p_telefone text,
  p_nome text,
  p_direcao msg_direcao,
  p_remetente msg_remetente,
  p_tipo msg_tipo,
  p_conteudo text,
  p_external_id text,
  p_enviada_em timestamp with time zone DEFAULT now(),
  p_media_url text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s public.whatsapp_sessions;
  c public.contacts;
  m public.messages;
  v_access text;
  v_acesso_ativo boolean;
BEGIN
  SELECT * INTO s
  FROM public.whatsapp_sessions
  WHERE waha_session_name = p_session_name OR session_name = p_session_name
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'sessao_nao_encontrada';
  END IF;

  INSERT INTO public.contacts(tenant_id, session_id, chat_id, telefone, nome)
  VALUES (s.tenant_id, s.id, p_chat_id, nullif(p_telefone, ''), nullif(p_nome, ''))
  ON CONFLICT (tenant_id, chat_id)
  DO UPDATE SET
    telefone = coalesce(nullif(public.contacts.telefone, ''), nullif(excluded.telefone, '')),
    nome = coalesce(nullif(public.contacts.nome, ''), nullif(excluded.nome, ''))
  RETURNING * INTO c;

  INSERT INTO public.messages(tenant_id, contact_id, direcao, remetente, tipo, conteudo, media_url, external_id, enviada_em)
  VALUES (s.tenant_id, c.id, p_direcao, p_remetente, p_tipo, p_conteudo, p_media_url, p_external_id, p_enviada_em)
  ON CONFLICT (tenant_id, external_id) WHERE external_id IS NOT NULL DO NOTHING
  RETURNING * INTO m;

  v_access := public.tenant_access(s.tenant_id);
  v_acesso_ativo := v_access <> 'bloqueado';

  RETURN jsonb_build_object(
    'tenant_id', s.tenant_id,
    'contact_id', c.id,
    'message_id', m.id,
    'duplicada', m.id IS NULL,
    'ia_pausada', c.ia_pausada,
    'acesso', v_access,
    'acesso_ativo', v_acesso_ativo,
    'ia_permitida', v_acesso_ativo AND NOT coalesce(c.ia_pausada, false)
  );
END;
$$;

-- 8) Lock down sync_whatsapp_session_compat from anon/authenticated (fixes advisor warning)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'sync_whatsapp_session_compat'
  ) THEN
    REVOKE ALL ON FUNCTION public.sync_whatsapp_session_compat() FROM public, anon, authenticated;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.sync_subscription_tenant_link() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.tenant_start_trial() FROM public, anon, authenticated;

-- 9) Optional pg_cron expiration job (runs cleanly if pg_cron is enabled in Supabase)
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  PERFORM cron.unschedule('assinaturas-expirar')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'assinaturas-expirar');

  PERFORM cron.schedule(
    'assinaturas-expirar',
    '*/15 * * * *',
    $cron$
      UPDATE public.subscriptions
      SET status = 'expired', read_only_mode = true, ai_paused = true, ai_paused_reason = 'trial_expired'
      WHERE status IN ('trialing', 'trial') AND trial_ends_at IS NOT NULL AND trial_ends_at <= now();

      UPDATE public.subscriptions
      SET status = 'expired', read_only_mode = true, ai_paused = true, ai_paused_reason = 'subscription_expired'
      WHERE status IN ('active', 'ativo', 'past_due')
        AND current_period_end IS NOT NULL
        AND current_period_end + interval '3 days' <= now();

      UPDATE public.subscriptions
      SET status = 'expired', read_only_mode = true, ai_paused = true, ai_paused_reason = 'subscription_canceled'
      WHERE status IN ('canceled', 'cancelado')
        AND current_period_end IS NOT NULL
        AND current_period_end <= now();
    $cron$
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron not enabled or permission denied: %', SQLERRM;
END $$;
