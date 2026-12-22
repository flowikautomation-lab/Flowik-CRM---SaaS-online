-- Migration: 202612220009_trial_enforcement_pages_and_quotas
-- Enforces strict 3-day trial limits (50 leads, 50 AI credits, 50 WhatsApp messages, 1 number),
-- locks requested pages on trial with persuasive PT-BR copy, updates consume_tenant_automation_quota
-- and refresh_workspace_entitlements, syncs organizations.plan_status = 'trialing' on trial start,
-- and cleans up stray admin workspace membership for flowikautomation@gmail.com.

-- 1. Update public.app_pages trial visibility & persuasive lock copy
UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Transbordo Inteligente (Activities)',
    descricao = 'Centralize todos os leads em que a IA precisou de ajuda humana ou não soube responder uma dúvida. Cards coloridos por prioridade e alertas em tempo real garantem que nenhuma venda escape.',
    beneficios = '["Cards diferenciados por cor: ajuda da IA vs pergunta não respondida","Notificações instantâneas no menu e no navegador ao surgir novo transbordo","Assuma a conversa em 1 clique e retome a IA quando finalizar"]'::jsonb
WHERE slug = 'activities';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Fluxos de Automação Visual',
    descricao = 'Desenhe jornadas automáticas sem escrever código. Combine gatilhos, condições e ações para qualificar leads, aplicar tags, disparar follow-ups e mover oportunidades no funil 24/7.',
    beneficios = '["Gatilhos, condições e ações visuais em estilo no-code","Follow-ups, tags e mudanças de etapa automáticas","Modelos prontos para acelerar vendas e suporte no WhatsApp"]'::jsonb
WHERE slug = 'fluxos';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Assistente de IA Flowik',
    descricao = 'Seu copiloto dedicado dentro do CRM. Ele analisa seu funil em tempo real, responde dúvidas operacionais e propõe ajustes em agentes, fluxos e configurações — sempre mediante sua aprovação explícita.',
    beneficios = '["Acesso contextual e isolado ao funil, leads e métricas do seu workspace","Edita agentes, fluxos e regras do CRM somente com sua confirmação","Sugere integrações úteis diretamente no chat para escalar sua operação"]'::jsonb
WHERE slug = 'assistente';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Funil de Vendas com IA',
    descricao = 'Defina cada etapa do seu processo comercial, objetivos e regras de qualificação. Seu agente de IA obedece automaticamente a essas especificações para avançar leads de frios a quentes.',
    beneficios = '["Etapas personalizadas com instruções claras seguidas pelo agente de IA","Avanço automático de oportunidades e temperatura conforme o engajamento","Alinhamento total entre atendimento humano e qualificação automatizada"]'::jsonb
WHERE slug = 'funil';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Relatórios e Performance Comercial',
    descricao = 'Acompanhe taxas de conversão, tempo de resposta, desempenho da IA versus equipe humana e gargalos do funil em tempo real para tomar decisões baseadas em dados.',
    beneficios = '["Métricas completas de conversão, SLA e volume por período","Comparativo de eficiência entre atendimento por IA e humano","Exportação de relatórios gerenciais para análise executiva"]'::jsonb
WHERE slug = 'relatorios';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Equipes, Permissões e Distribuição de Leads',
    descricao = 'Crie equipes personalizadas com missão e identidade própria, convide membros por e-mail via Resend, defina exatamente quais páginas cada pessoa acessa e distribua leads do WhatsApp automaticamente.',
    beneficios = '["Múltiplas equipes com cor, missão, visão e valores personalizados","Convites por e-mail personalizado e controle granular de páginas por usuário","Distribuição automática (round-robin) de novos leads do WhatsApp"]'::jsonb
WHERE slug = 'equipe';

UPDATE public.app_pages
SET trial_liberado = false,
    titulo_bloqueio = 'Trilha de Auditoria',
    descricao = 'Acompanhe o histórico completo de alterações, acessos e eventos de segurança realizados no seu workspace para governança total e conformidade com a LGPD.',
    beneficios = '["Registro detalhado de quem alterou o quê e quando","Filtros por usuário, ação e período","Apoio à conformidade e segurança corporativa"]'::jsonb
WHERE slug = 'auditoria';

UPDATE public.app_pages
SET trial_liberado = true
WHERE slug IN (
  'dashboard',
  'inbox',
  'leads',
  'contatos',
  'pipeline',
  'agenda',
  'agentes',
  'conexoes',
  'integracoes',
  'consumo',
  'configuracoes',
  'seguranca',
  'usuario'
);

-- 2. Harden consume_tenant_automation_quota with strict trial & expired checks
CREATE OR REPLACE FUNCTION public.consume_tenant_automation_quota(p_tenant_id uuid, p_count_lead boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_now timestamptz := timezone('utc', now());
  v_month_key text := to_char(v_now, 'YYYY-MM');
  v_access text := 'bloqueado';
  v_plan_slug text := 'starter';
  v_max_leads integer := 50;
  v_max_rpm integer := 10;
  v_quota public.tenant_automation_quotas%rowtype;
  v_next_window_start timestamptz;
  v_next_window_reqs integer;
  v_next_leads integer;
  v_usage_percent numeric;
  v_hit_80 boolean := false;
  v_hit_100 boolean := false;
begin
  v_access := public.tenant_access_internal(p_tenant_id);

  if v_access = 'bloqueado' then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'trial_expired_or_inactive',
      'leads_processed', 0,
      'max_leads', 0,
      'window_requests', 0,
      'max_rpm', 0,
      'usage_percent', 100,
      'hit_80_threshold', false,
      'hit_100_threshold', false
    );
  end if;

  if v_access = 'trial' then
    v_plan_slug := 'trial';
    v_max_leads := 50;
    v_max_rpm := 10;
  else
    select coalesce(p.slug, case when lower(t.plano) in ('starter', 'professional', 'business') then lower(t.plano) else 'starter' end),
           coalesce((p.limits ->> 'max_leads')::integer,
             case coalesce(p.slug, lower(t.plano))
               when 'business' then 6000
               when 'professional' then 2000
               else 500
             end
           )
      into v_plan_slug, v_max_leads
      from public.tenants t
      left join public.subscriptions s
        on (s.tenant_id = t.id or s.organization_id = t.organization_id)
       and s.status in ('active', 'ativo', 'past_due', 'canceled', 'cancelado')
      left join public.plans p on p.id = s.plan_id
     where t.id = p_tenant_id
     limit 1;

    if not found then
      return jsonb_build_object(
        'allowed', false,
        'reason', 'tenant_not_found',
        'leads_processed', 0,
        'max_leads', 0,
        'window_requests', 0,
        'max_rpm', 0,
        'usage_percent', 0,
        'hit_80_threshold', false,
        'hit_100_threshold', false
      );
    end if;

    v_max_rpm := case v_plan_slug
      when 'business' then 240
      when 'professional' then 90
      else 30
    end;
  end if;

  insert into public.tenant_automation_quotas (tenant_id, month_key)
  values (p_tenant_id, v_month_key)
  on conflict (tenant_id, month_key) do nothing;

  select *
    into v_quota
    from public.tenant_automation_quotas
   where tenant_id = p_tenant_id
     and month_key = v_month_key
   for update;

  if v_quota.window_started_at + interval '1 minute' <= v_now then
    v_next_window_start := v_now;
    v_next_window_reqs := 1;
  else
    v_next_window_start := v_quota.window_started_at;
    v_next_window_reqs := v_quota.window_requests + 1;
  end if;

  if v_next_window_reqs > v_max_rpm then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'rate_limit_exceeded',
      'leads_processed', v_quota.leads_processed,
      'max_leads', v_max_leads,
      'window_requests', v_quota.window_requests,
      'max_rpm', v_max_rpm,
      'usage_percent', round((v_quota.leads_processed::numeric / greatest(1, v_max_leads)) * 100, 1),
      'hit_80_threshold', false,
      'hit_100_threshold', false
    );
  end if;

  v_next_leads := v_quota.leads_processed + (case when p_count_lead then 1 else 0 end);

  if p_count_lead and v_next_leads > v_max_leads then
    if not v_quota.alert_100_sent then
      v_hit_100 := true;
    end if;

    update public.tenant_automation_quotas
       set alert_100_sent = true,
           updated_at = v_now
     where tenant_id = p_tenant_id
       and month_key = v_month_key;

    return jsonb_build_object(
      'allowed', false,
      'reason', 'monthly_lead_quota_exceeded',
      'leads_processed', v_quota.leads_processed,
      'max_leads', v_max_leads,
      'window_requests', v_quota.window_requests,
      'max_rpm', v_max_rpm,
      'usage_percent', 100,
      'hit_80_threshold', false,
      'hit_100_threshold', v_hit_100
    );
  end if;

  v_usage_percent := round((v_next_leads::numeric / greatest(1, v_max_leads)) * 100, 1);

  if v_usage_percent >= 80 and not v_quota.alert_80_sent then
    v_hit_80 := true;
  end if;
  if v_usage_percent >= 100 and not v_quota.alert_100_sent then
    v_hit_100 := true;
  end if;

  update public.tenant_automation_quotas
     set leads_processed = v_next_leads,
         executions_count = v_quota.executions_count + 1,
         window_started_at = v_next_window_start,
         window_requests = v_next_window_reqs,
         alert_80_sent = v_quota.alert_80_sent or v_hit_80,
         alert_100_sent = v_quota.alert_100_sent or v_hit_100,
         updated_at = v_now
   where tenant_id = p_tenant_id
     and month_key = v_month_key;

  return jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'leads_processed', v_next_leads,
    'max_leads', v_max_leads,
    'window_requests', v_next_window_reqs,
    'max_rpm', v_max_rpm,
    'usage_percent', v_usage_percent,
    'hit_80_threshold', v_hit_80,
    'hit_100_threshold', v_hit_100
  );
end;
$function$;

-- 3. Update refresh_workspace_entitlements to include maxWhatsappMessages and strict trial caps
CREATE OR REPLACE FUNCTION public.refresh_workspace_entitlements(p_organization_id uuid)
 RETURNS workspace_entitlements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_now timestamptz := timezone('utc', now());
  v_sub public.subscriptions%rowtype;
  v_db_slug text := 'starter';
  v_canonical text := 'start';
  v_status text := 'pending';
  v_is_trial boolean := false;
  v_read_only boolean := true;
  v_ai_paused boolean := true;
  v_limits jsonb;
  v_features text[];
  v_result public.workspace_entitlements%rowtype;
begin
  select s.*
    into v_sub
    from public.subscriptions s
   where s.organization_id = p_organization_id;

  if found then
    v_status := v_sub.status;
    select p.slug into v_db_slug from public.plans p where p.id = v_sub.plan_id;
    v_canonical := case coalesce(v_db_slug, 'starter')
      when 'business' then 'business'
      when 'professional' then 'professional'
      else 'start'
    end;

    v_is_trial := (v_status in ('trialing', 'trial'));
    if v_is_trial and v_sub.trial_ends_at is not null and v_sub.trial_ends_at <= v_now then
      v_read_only := true;
      v_ai_paused := true;
    elsif v_status in ('active', 'ativo', 'trialing', 'trial') then
      v_read_only := coalesce(v_sub.read_only_mode, false);
      v_ai_paused := coalesce(v_sub.ai_paused, false);
    else
      v_read_only := true;
      v_ai_paused := true;
    end if;
  end if;

  if v_is_trial then
    v_limits := jsonb_build_object(
      'maxLeadsPerMonth', 50,
      'maxUsers', 2,
      'aiCreditsMonthly', 50,
      'maxWhatsappMessages', 50,
      'maxPipelines', 1,
      'customStages', false,
      'maxWhatsappNumbers', 1,
      'rbacMode', 'basic'
    );
  else
    v_limits := case v_canonical
      when 'business' then jsonb_build_object(
        'maxLeadsPerMonth', 6000,
        'maxUsers', 50,
        'aiCreditsMonthly', 15000,
        'maxWhatsappMessages', 15000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 10,
        'rbacMode', 'full_audit'
      )
      when 'professional' then jsonb_build_object(
        'maxLeadsPerMonth', 2000,
        'maxUsers', 15,
        'aiCreditsMonthly', 3000,
        'maxWhatsappMessages', 5000,
        'maxPipelines', null,
        'customStages', true,
        'maxWhatsappNumbers', 3,
        'rbacMode', 'full'
      )
      else jsonb_build_object(
        'maxLeadsPerMonth', 500,
        'maxUsers', 3,
        'aiCreditsMonthly', 500,
        'maxWhatsappMessages', 1000,
        'maxPipelines', 1,
        'customStages', false,
        'maxWhatsappNumbers', 1,
        'rbacMode', 'basic'
      )
    end;
  end if;

  select coalesce(array_agg(pf.feature_key), array[]::text[])
    into v_features
    from public.plan_features pf
   where pf.status = 'enabled'
     and (
       (not v_is_trial and v_canonical = 'business')
       or (not v_is_trial and v_canonical = 'professional' and pf.minimum_plan in ('start', 'professional'))
       or (pf.minimum_plan = 'start')
     );

  insert into public.workspace_entitlements (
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
  values (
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
  on conflict (organization_id) do update
    set plan_slug = excluded.plan_slug,
        subscription_status = excluded.subscription_status,
        effective_limits = excluded.effective_limits,
        enabled_features = excluded.enabled_features,
        is_trial = excluded.is_trial,
        read_only = excluded.read_only,
        ai_paused = excluded.ai_paused,
        expires_at = excluded.expires_at,
        updated_at = v_now
  returning * into v_result;

  return v_result;
end;
$function$;

-- 4. Keep organizations.plan_status = 'trialing' on trial start
CREATE OR REPLACE FUNCTION public.tenant_start_trial()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  UPDATE public.organizations
     SET plan_status = 'trialing'
   WHERE id = new.organization_id
     AND coalesce(plan_status, 'pending') = 'pending';

  RETURN new;
END;
$function$;

-- 5. Remove stray agente membership of flowikautomation@gmail.com from FLOWIK Admin Workspace
--    and sync its own trial organization plan_status + entitlements
DELETE FROM public.tenant_members
 WHERE user_id = '2ed35a84-db1f-4233-a061-95cecb93a742'
   AND tenant_id = '7366b7c8-3f9c-4250-8f07-acef4f631669'
   AND role = 'agente';

UPDATE public.organizations
   SET plan_status = 'trialing'
 WHERE id = '142e758e-776b-47e0-a323-37e23590f1fa'
   AND coalesce(plan_status, 'pending') = 'pending';

SELECT public.refresh_workspace_entitlements('142e758e-776b-47e0-a323-37e23590f1fa');
