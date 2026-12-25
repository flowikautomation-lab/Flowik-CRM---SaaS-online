-- Migration 202612250001:
-- 1) Inviolable custom plan ("Plano Sob Medida") columns & billing/privilege triggers
-- 2) Updated plan limits (WhatsApp: Start=2, Professional=7, Business=25; Users: 3/15/50)
-- 3) Suspended member enforcement in is_member / has_role
-- 4) Multi-number named WhatsApp sessions with team/member routing & strict member RLS
-- 5) AI agent pillars (vendas, pos_vendas, atendimento, suporte)
-- 6) Configurable Invoice (NF-e / NFS-e) settings & approval-gated records with FORCE RLS
-- 7) Automatic 24h & 48h follow-up rules seeded for all existing and future workspaces

-- ============================================================================
-- 1. Custom Plan ("Plano Sob Medida") columns & inviolable protection triggers
-- ============================================================================
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS custom_limits jsonb DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_custom_plan boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS custom_plan_name text DEFAULT NULL;

CREATE OR REPLACE FUNCTION public.protect_tenants_billing_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_super_admin() THEN
    IF NEW.plano IS DISTINCT FROM OLD.plano
       OR NEW.custom_limits IS DISTINCT FROM OLD.custom_limits
       OR NEW.is_custom_plan IS DISTINCT FROM OLD.is_custom_plan
       OR NEW.custom_plan_name IS DISTINCT FROM OLD.custom_plan_name
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'forbidden_billing_mutation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_tenants_billing_columns() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_tenants_billing_columns ON public.tenants;
CREATE TRIGGER trg_protect_tenants_billing_columns
  BEFORE UPDATE ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_tenants_billing_columns();

CREATE OR REPLACE FUNCTION public.protect_profiles_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) NOT IN ('service_role', 'postgres', 'supabase_admin')
     AND NOT public.is_super_admin() THEN
    IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
      RAISE EXCEPTION 'forbidden_privilege_escalation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profiles_super_admin() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_profiles_super_admin ON public.profiles;
CREATE TRIGGER trg_protect_profiles_super_admin
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profiles_super_admin();

-- ============================================================================
-- 2. Block suspended members (ativo = false) in is_member / has_role
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_member(t uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = t
      AND user_id = auth.uid()
      AND coalesce(ativo, true) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(t uuid, roles member_role[])
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.tenant_members
    WHERE tenant_id = t
      AND user_id = auth.uid()
      AND coalesce(ativo, true) = true
      AND role = ANY(roles)
  );
$$;

-- ============================================================================
-- 3. Update plan catalog limits (WA: 2 / 7 / 25, Users: 3 / 15 / 50)
--    & custom plan ("Sob Medida") support in tenant_access / entitlements
-- ============================================================================
UPDATE public.plans
SET limits = coalesce(limits, '{}'::jsonb) || jsonb_build_object(
  'max_whatsapp_numbers', 2,
  'max_users', 3
)
WHERE slug IN ('start', 'starter');

UPDATE public.plans
SET limits = coalesce(limits, '{}'::jsonb) || jsonb_build_object(
  'max_whatsapp_numbers', 7,
  'max_users', 15
)
WHERE slug = 'professional';

UPDATE public.plans
SET limits = coalesce(limits, '{}'::jsonb) || jsonb_build_object(
  'max_whatsapp_numbers', 25,
  'max_users', 50
)
WHERE slug = 'business';

CREATE OR REPLACE FUNCTION public.tenant_access(t uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.is_super_admin() THEN 'pago'
    WHEN EXISTS (SELECT 1 FROM public.tenants WHERE id = t AND coalesce(is_custom_plan, false) = true) THEN 'pago'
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

CREATE OR REPLACE FUNCTION public.tenant_access_internal(p_tenant uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.tenants WHERE id = p_tenant AND coalesce(is_custom_plan, false) = true) THEN 'pago'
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
      WHERE s.tenant_id = p_tenant
         OR s.organization_id = (SELECT organization_id FROM public.tenants WHERE id = p_tenant LIMIT 1)
      LIMIT 1
    ), 'bloqueado')
  END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_workspace_entitlements(p_organization_id uuid)
RETURNS workspace_entitlements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_sub public.subscriptions%rowtype;
  v_db_slug text := 'starter';
  v_canonical text := 'start';
  v_status text := 'pending';
  v_is_trial boolean := false;
  v_read_only boolean := true;
  v_ai_paused boolean := true;
  v_is_custom boolean := false;
  v_custom_limits jsonb := NULL;
  v_limits jsonb;
  v_features text[];
  v_result public.workspace_entitlements%rowtype;
BEGIN
  SELECT coalesce(t.is_custom_plan, false), t.custom_limits
    INTO v_is_custom, v_custom_limits
    FROM public.tenants t
   WHERE t.organization_id = p_organization_id
   ORDER BY t.criado_em ASC
   LIMIT 1;

  SELECT s.*
    INTO v_sub
    FROM public.subscriptions s
   WHERE s.organization_id = p_organization_id;

  IF found THEN
    v_status := v_sub.status;
    SELECT p.slug INTO v_db_slug FROM public.plans p WHERE p.id = v_sub.plan_id;
    v_canonical := CASE coalesce(v_db_slug, 'starter')
      WHEN 'business' THEN 'business'
      WHEN 'professional' THEN 'professional'
      ELSE 'start'
    END;

    v_is_trial := (v_status IN ('trialing', 'trial'));
    IF v_is_trial AND v_sub.trial_ends_at IS NOT NULL AND v_sub.trial_ends_at <= v_now THEN
      v_read_only := true;
      v_ai_paused := true;
    ELSIF v_status IN ('active', 'ativo', 'trialing', 'trial') THEN
      v_read_only := coalesce(v_sub.read_only_mode, false);
      v_ai_paused := coalesce(v_sub.ai_paused, false);
    ELSE
      v_read_only := true;
      v_ai_paused := true;
    END IF;
  END IF;

  IF v_is_custom THEN
    v_is_trial := false;
    v_read_only := false;
    v_ai_paused := false;
    v_status := 'active';
    v_canonical := 'business';
  END IF;

  IF v_is_trial THEN
    v_limits := jsonb_build_object(
      'maxLeadsPerMonth', 50,
      'maxUsers', 3,
      'aiCreditsMonthly', 50,
      'maxWhatsappMessages', 50,
      'maxPipelines', 1,
      'customStages', false,
      'maxWhatsappNumbers', 1,
      'rbacMode', 'basic'
    );
  ELSE
    v_limits := CASE v_canonical
      WHEN 'business' THEN jsonb_build_object(
        'maxLeadsPerMonth', 6000,
        'maxUsers', 50,
        'aiCreditsMonthly', 15000,
        'maxWhatsappMessages', 15000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 25,
        'rbacMode', 'full_audit'
      )
      WHEN 'professional' THEN jsonb_build_object(
        'maxLeadsPerMonth', 2000,
        'maxUsers', 15,
        'aiCreditsMonthly', 3000,
        'maxWhatsappMessages', 5000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 7,
        'rbacMode', 'full'
      )
      ELSE jsonb_build_object(
        'maxLeadsPerMonth', 500,
        'maxUsers', 3,
        'aiCreditsMonthly', 500,
        'maxWhatsappMessages', 1000,
        'maxPipelines', 1,
        'customStages', false,
        'maxWhatsappNumbers', 2,
        'rbacMode', 'basic'
      )
    END;
  END IF;

  IF v_custom_limits IS NOT NULL AND jsonb_typeof(v_custom_limits) = 'object' THEN
    v_limits := v_limits || v_custom_limits;
  END IF;

  SELECT coalesce(array_agg(pf.feature_key), array[]::text[])
    INTO v_features
    FROM public.plan_features pf
   WHERE pf.status = 'enabled'
     AND (
       (NOT v_is_trial AND v_canonical = 'business')
       OR (NOT v_is_trial AND v_canonical = 'professional' AND pf.minimum_plan IN ('start', 'professional'))
       OR (pf.minimum_plan = 'start')
     );

  INSERT INTO public.workspace_entitlements (
    organization_id,
    plan_slug,
    subscription_status,
    effective_limits,
    enabled_features,
    is_trial,
    read_only,
    ai_paused,
    expires_at,
    updated_at
  )
  VALUES (
    p_organization_id,
    v_canonical,
    v_status,
    v_limits,
    v_features,
    v_is_trial,
    v_read_only,
    v_ai_paused,
    v_now + interval '2 minutes',
    v_now
  )
  ON CONFLICT (organization_id) DO UPDATE
    SET plan_slug = excluded.plan_slug,
        subscription_status = excluded.subscription_status,
        effective_limits = excluded.effective_limits,
        enabled_features = excluded.enabled_features,
        is_trial = excluded.is_trial,
        read_only = excluded.read_only,
        ai_paused = excluded.ai_paused,
        expires_at = excluded.expires_at,
        updated_at = v_now
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_access_state(p_tenant uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  s public.subscriptions;
  v_org_id uuid;
  v_plan_slug text;
  v_acesso text;
  v_dias_restantes int;
  v_is_super boolean;
  v_role text;
  v_ativo boolean := true;
  v_allowed_pages text[] := NULL;
  v_is_custom boolean := false;
  v_custom_plan_name text := NULL;
  v_custom_limits jsonb := NULL;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_member(p_tenant) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  v_is_super := public.is_super_admin();

  SELECT tm.role::text, COALESCE(tm.ativo, true), tm.allowed_pages
  INTO v_role, v_ativo, v_allowed_pages
  FROM public.tenant_members tm
  WHERE tm.tenant_id = p_tenant AND tm.user_id = auth.uid()
  LIMIT 1;

  SELECT organization_id, coalesce(is_custom_plan, false), custom_plan_name, custom_limits
  INTO v_org_id, v_is_custom, v_custom_plan_name, v_custom_limits
  FROM public.tenants
  WHERE id = p_tenant
  LIMIT 1;

  SELECT * INTO s
  FROM public.subscriptions
  WHERE tenant_id = p_tenant
     OR (v_org_id IS NOT NULL AND organization_id = v_org_id)
  LIMIT 1;

  IF s.plan_id IS NOT NULL THEN
    SELECT slug INTO v_plan_slug FROM public.plans WHERE id = s.plan_id LIMIT 1;
  END IF;

  v_acesso := public.tenant_access(p_tenant);

  IF v_is_custom THEN
    v_dias_restantes := NULL;
  ELSIF s.status IN ('trialing', 'trial') AND s.trial_ends_at IS NOT NULL THEN
    v_dias_restantes := greatest(0, ceil(extract(epoch FROM (s.trial_ends_at - now())) / 86400))::int;
  ELSE
    v_dias_restantes := NULL;
  END IF;

  RETURN jsonb_build_object(
    'acesso', v_acesso,
    'status', CASE WHEN v_is_custom THEN 'active' ELSE s.status END,
    'plano', CASE WHEN v_is_custom THEN 'sob_medida' ELSE v_plan_slug END,
    'is_custom_plan', v_is_custom,
    'custom_plan_name', v_custom_plan_name,
    'custom_limits', v_custom_limits,
    'trial_inicio', s.trial_inicio,
    'trial_fim', s.trial_ends_at,
    'valido_ate', s.current_period_end,
    'cancelar_no_fim', coalesce(s.cancel_at_period_end, false),
    'dias_restantes', v_dias_restantes,
    'is_super_admin', v_is_super,
    'member_role', v_role,
    'member_ativo', coalesce(v_ativo, true),
    'allowed_pages', v_allowed_pages,
    'paginas', (
      SELECT coalesce(
        jsonb_agg(
          jsonb_build_object(
            'slug', p.slug,
            'nome', p.nome,
            'liberada', (
              public.page_liberada(p_tenant, p.slug)
              AND (
                v_is_super
                OR v_role IN ('owner', 'admin')
                OR p.slug = 'usuario'
                OR (
                  coalesce(v_ativo, true)
                  AND (v_allowed_pages IS NULL OR p.slug = ANY(v_allowed_pages))
                )
              )
            ),
            'restrita_por_admin', (
              NOT v_is_super
              AND coalesce(v_role, 'agente') NOT IN ('owner', 'admin')
              AND p.slug <> 'usuario'
              AND (
                NOT coalesce(v_ativo, true)
                OR (v_allowed_pages IS NOT NULL AND NOT (p.slug = ANY(v_allowed_pages)))
              )
            ),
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
$function$;

-- ============================================================================
-- 4. Multi-number WhatsApp naming, team routing & restricted member RLS
-- ============================================================================
ALTER TABLE public.whatsapp_sessions
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS assigned_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_tenant_team
  ON public.whatsapp_sessions(tenant_id, assigned_team_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_tenant_assigned_user
  ON public.whatsapp_sessions(tenant_id, assigned_user_id);

DROP POLICY IF EXISTS sessions_select ON public.whatsapp_sessions;
CREATE POLICY sessions_select ON public.whatsapp_sessions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (
      workspace_id IS NOT NULL
      AND public.has_org_role(workspace_id, ARRAY['owner'::text, 'admin'::text])
    )
    OR public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role])
    OR (
      public.is_member(tenant_id)
      AND (
        assigned_user_id = (SELECT auth.uid())
        OR created_by_user_id = (SELECT auth.uid())
        OR user_id = (SELECT auth.uid())
        OR (
          assigned_team_id IS NOT NULL
          AND assigned_team_id IN (
            SELECT tm.team_id
            FROM public.team_members tm
            WHERE tm.tenant_id = whatsapp_sessions.tenant_id
              AND tm.user_id = (SELECT auth.uid())
          )
        )
      )
    )
  );

-- ============================================================================
-- 5. AI Agent pillars (Vendas, Pós-vendas, Atendimento, Suporte)
-- ============================================================================
ALTER TABLE public.ai_agents
  ADD COLUMN IF NOT EXISTS pilar text NOT NULL DEFAULT 'atendimento';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ai_agents_pilar_check'
  ) THEN
    ALTER TABLE public.ai_agents
      ADD CONSTRAINT ai_agents_pilar_check
      CHECK (pilar IN ('vendas', 'pos_vendas', 'atendimento', 'suporte'));
  END IF;
END $$;

UPDATE public.ai_agents
SET pilar = CASE WHEN tipo = 'suporte' THEN 'suporte' ELSE 'atendimento' END
WHERE pilar = 'atendimento' AND tipo = 'suporte';

-- ============================================================================
-- 6. Configurable Invoice Emission (NF-e / NFS-e) with Approval Gate
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invoice_settings (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  provider text NOT NULL DEFAULT 'webhook' CHECK (provider IN ('webhook', 'focus_nfe', 'enotas', 'manual')),
  ambiente text NOT NULL DEFAULT 'homologacao' CHECK (ambiente IN ('homologacao', 'producao')),
  cnpj text,
  razao_social text,
  inscricao_municipal text,
  codigo_servico text,
  serie text DEFAULT '1',
  aliquota_iss numeric(5,2) DEFAULT 0,
  webhook_url text,
  api_token_encrypted text,
  api_token_masked text,
  auto_trigger_on_sale boolean NOT NULL DEFAULT true,
  auto_trigger_on_appointment boolean NOT NULL DEFAULT true,
  require_approval boolean NOT NULL DEFAULT true,
  auto_send_whatsapp boolean NOT NULL DEFAULT true,
  auto_send_email boolean NOT NULL DEFAULT false,
  mensagem_envio text NOT NULL DEFAULT 'Olá {nome}! Sua Nota Fiscal #{numero} no valor de {valor} foi emitida. Acesse aqui: {link}',
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  origem text NOT NULL DEFAULT 'venda' CHECK (origem IN ('venda', 'consulta', 'manual')),
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'issued', 'sent', 'rejected', 'failed')),
  cliente_nome text NOT NULL,
  cliente_documento text,
  cliente_email text,
  cliente_telefone text,
  descricao_servico text NOT NULL,
  valor numeric(12,2) NOT NULL CHECK (valor >= 0),
  numero_nf text,
  pdf_url text,
  xml_url text,
  provider_ref text,
  erro text,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  sent_whatsapp_at timestamptz,
  sent_email_at timestamptz,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_records_tenant_status
  ON public.invoice_records(tenant_id, status, criado_em DESC);

ALTER TABLE public.invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_records FORCE ROW LEVEL SECURITY;

-- Never expose api_token_encrypted to browser roles
REVOKE ALL ON TABLE public.invoice_settings FROM anon;
REVOKE SELECT (api_token_encrypted) ON TABLE public.invoice_settings FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.invoice_settings FROM authenticated;

DROP POLICY IF EXISTS invoice_settings_select ON public.invoice_settings;
CREATE POLICY invoice_settings_select ON public.invoice_settings
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role])
  );

DROP POLICY IF EXISTS invoice_records_select ON public.invoice_records;
CREATE POLICY invoice_records_select ON public.invoice_records
  FOR SELECT TO authenticated
  USING (public.is_member(tenant_id) OR public.is_super_admin());

DROP POLICY IF EXISTS invoice_records_manage ON public.invoice_records;
CREATE POLICY invoice_records_manage ON public.invoice_records
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR (
      public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role])
      AND public.tenant_has_active_subscription(tenant_id)
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.has_role(tenant_id, ARRAY['owner'::member_role, 'admin'::member_role])
      AND public.tenant_has_active_subscription(tenant_id)
    )
  );

-- ============================================================================
-- 7. Seed default 24h & 48h automatic follow-up rules for all workspaces
-- ============================================================================
INSERT INTO public.follow_up_rules (
  tenant_id, nome, ativo, gatilho, atraso_horas, temperatura_alvo,
  mensagem_template, instrucao_ia, usar_ia, horario_inicio, horario_fim, dias_semana
)
SELECT
  t.id,
  'Follow-up automático 24h',
  true,
  'sem_resposta',
  24,
  'todos',
  'Oi {nome}! Passando para saber se ficou alguma dúvida sobre o que conversamos ontem. Posso te ajudar com algum detalhe?',
  'Envie um follow-up curto, educado e consultivo após 24h sem resposta, retomando o último assunto do lead.',
  true,
  '09:00',
  '18:00',
  ARRAY[1,2,3,4,5]
FROM public.tenants t
WHERE NOT EXISTS (
  SELECT 1 FROM public.follow_up_rules r
  WHERE r.tenant_id = t.id AND r.atraso_horas = 24
);

INSERT INTO public.follow_up_rules (
  tenant_id, nome, ativo, gatilho, atraso_horas, temperatura_alvo,
  mensagem_template, instrucao_ia, usar_ia, horario_inicio, horario_fim, dias_semana
)
SELECT
  t.id,
  'Follow-up automático 48h',
  true,
  'sem_resposta',
  48,
  'todos',
  'Olá {nome}! Queria checar se ainda faz sentido avançarmos com o seu atendimento. Se preferir, podemos retomar quando for melhor para você.',
  'Envie um segundo follow-up cordial após 48h sem resposta, focado em reabrir a conversa ou oferecer um agendamento rápido.',
  true,
  '09:00',
  '18:00',
  ARRAY[1,2,3,4,5]
FROM public.tenants t
WHERE NOT EXISTS (
  SELECT 1 FROM public.follow_up_rules r
  WHERE r.tenant_id = t.id AND r.atraso_horas = 48
);

CREATE OR REPLACE FUNCTION public.fn_seed_default_followups()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.follow_up_rules (
    tenant_id, nome, ativo, gatilho, atraso_horas, temperatura_alvo,
    mensagem_template, instrucao_ia, usar_ia, horario_inicio, horario_fim, dias_semana
  ) VALUES
  (
    NEW.id,
    'Follow-up automático 24h',
    true,
    'sem_resposta',
    24,
    'todos',
    'Oi {nome}! Passando para saber se ficou alguma dúvida sobre o que conversamos ontem. Posso te ajudar com algum detalhe?',
    'Envie um follow-up curto, educado e consultivo após 24h sem resposta, retomando o último assunto do lead.',
    true,
    '09:00',
    '18:00',
    ARRAY[1,2,3,4,5]
  ),
  (
    NEW.id,
    'Follow-up automático 48h',
    true,
    'sem_resposta',
    48,
    'todos',
    'Olá {nome}! Queria checar se ainda faz sentido avançarmos com o seu atendimento. Se preferir, podemos retomar quando for melhor para você.',
    'Envie um segundo follow-up cordial após 48h sem resposta, focado em reabrir a conversa ou oferecer um agendamento rápido.',
    true,
    '09:00',
    '18:00',
    ARRAY[1,2,3,4,5]
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_seed_default_followups() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS trg_seed_default_followups ON public.tenants;
CREATE TRIGGER trg_seed_default_followups
  AFTER INSERT ON public.tenants
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_seed_default_followups();
