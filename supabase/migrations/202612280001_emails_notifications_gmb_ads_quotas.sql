-- Migration: 202612280001_emails_notifications_gmb_ads_quotas.sql
-- Adds UI preferences persistence, notificacoes app_pages entry,
-- rich Google Business Profile storefront/media/products/diagnostic columns,
-- Meta Ads catalog offer links, and hardened quota RPCs (custom limits + WhatsApp outbound check).

-- 1. profiles.ui_preferences (email split pane width, read notification ids/timestamps)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS ui_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. app_pages: notificacoes & refreshed display names
INSERT INTO public.app_pages (slug, nome, ordem, trial_liberado, titulo_bloqueio, descricao, beneficios)
VALUES (
  'notificacoes',
  'Notificações',
  90,
  true,
  'Central de Notificações',
  'Acompanhe alertas de Inbox, Agenda, Activities, FollowUp, Tráfego & Funil, Associados e Relatórios Semanais.',
  '["Alertas em tempo real de todos os módulos", "Controle de som e notificações no navegador", "Filtros por categoria e status de leitura"]'::jsonb
)
ON CONFLICT (slug) DO UPDATE
SET nome = EXCLUDED.nome,
    trial_liberado = true;

UPDATE public.app_pages SET nome = 'Redes Sociais' WHERE slug = 'automacoes-sociais';
UPDATE public.app_pages SET nome = 'Tráfego & Funil' WHERE slug = 'ofertas';

-- 3. google_business_profiles: storefront media, categories, hours, products & AI diagnostic
ALTER TABLE public.google_business_profiles
  ADD COLUMN IF NOT EXISTS logo_url text,
  ADD COLUMN IF NOT EXISTS cover_url text,
  ADD COLUMN IF NOT EXISTS maps_url text,
  ADD COLUMN IF NOT EXISTS primary_category text,
  ADD COLUMN IF NOT EXISTS categories jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS regular_hours jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS products jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS ai_diagnostic jsonb;

-- 4. meta_ads_catalog: real-time Offer funnel link & CRM edit tracking
ALTER TABLE public.meta_ads_catalog
  ADD COLUMN IF NOT EXISTS offer_id uuid REFERENCES public.offers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tracking_url text,
  ADD COLUMN IF NOT EXISTS last_edited_in_crm_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_tenant_offer
  ON public.meta_ads_catalog (tenant_id, offer_id);

-- 5. Hardened consume_tenant_automation_quota (respects tenants.custom_limits & syncs usage_counters.leads_used)
CREATE OR REPLACE FUNCTION public.consume_tenant_automation_quota(
  p_tenant_id uuid,
  p_count_lead boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_now timestamptz := timezone('utc', now());
  v_month_key text := to_char(v_now, 'YYYY-MM');
  v_period_start date := date_trunc('month', v_now)::date;
  v_period_end date := (date_trunc('month', v_now) + interval '1 month - 1 day')::date;
  v_access text := 'bloqueado';
  v_plan_slug text := 'starter';
  v_org_id uuid := null;
  v_custom_limits jsonb := null;
  v_is_custom_plan boolean := false;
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

  select t.organization_id,
         coalesce(t.is_custom_plan, false),
         t.custom_limits,
         coalesce(
           p.slug,
           case
             when lower(t.plano) in ('starter', 'professional', 'business') then lower(t.plano)
             else 'starter'
           end
         ),
         coalesce(
           (p.limits ->> 'max_leads')::integer,
           case coalesce(p.slug, lower(t.plano))
             when 'business' then 6000
             when 'professional' then 2000
             else 500
           end
         )
    into v_org_id, v_is_custom_plan, v_custom_limits, v_plan_slug, v_max_leads
    from public.tenants t
    left join public.subscriptions s
      on (s.tenant_id = t.id or s.organization_id = t.organization_id)
     and s.status in ('active', 'ativo', 'past_due', 'canceled', 'cancelado', 'trialing', 'trial')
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

  if v_access = 'trial' and not v_is_custom_plan then
    v_plan_slug := 'trial';
    v_max_leads := 50;
    v_max_rpm := 10;
  else
    v_max_rpm := case v_plan_slug
      when 'business' then 240
      when 'professional' then 90
      else 30
    end;
  end if;

  if v_custom_limits is not null and (v_custom_limits ? 'maxLeadsPerMonth') then
    begin
      if (v_custom_limits ->> 'maxLeadsPerMonth')::integer > 0 then
        v_max_leads := (v_custom_limits ->> 'maxLeadsPerMonth')::integer;
      end if;
    exception when invalid_text_representation then
      null;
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

  if p_count_lead and v_org_id is not null then
    select coalesce(s.current_period_start::date, v_period_start),
           coalesce(s.current_period_end::date, v_period_end)
      into v_period_start, v_period_end
      from public.subscriptions s
     where s.organization_id = v_org_id
     limit 1;

    insert into public.usage_counters (organization_id, period_start, period_end, leads_used, updated_at)
    values (v_org_id, coalesce(v_period_start, date_trunc('month', v_now)::date), coalesce(v_period_end, (date_trunc('month', v_now) + interval '1 month - 1 day')::date), 1, v_now)
    on conflict (organization_id, period_start) do update
      set leads_used = public.usage_counters.leads_used + 1,
          updated_at = v_now;
  end if;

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

-- 6. Hardened resolve_assistant_plan_quota (respects tenants.custom_limits.assistantCharsWeekly)
CREATE OR REPLACE FUNCTION public.resolve_assistant_plan_quota(
  p_tenant_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_tenant_id uuid := p_tenant_id;
  v_org_id uuid := NULL;
  v_tenant_plano text := NULL;
  v_is_custom_plan boolean := false;
  v_custom_limits jsonb := NULL;
  v_is_super_admin boolean := false;
  v_access text := NULL;
  v_plan_slug text := NULL;
  v_plan_name text := NULL;
  v_plan_limits jsonb := NULL;
  v_override_chars int := NULL;
  v_chars_limit int := 1000;
  v_max_msg_chars int := 1000;
BEGIN
  IF p_user_id IS NOT NULL THEN
    SELECT COALESCE(is_super_admin, false)
    INTO v_is_super_admin
    FROM public.profiles
    WHERE id = p_user_id;
  END IF;

  IF v_tenant_id IS NULL AND p_user_id IS NOT NULL THEN
    SELECT tm.tenant_id
    INTO v_tenant_id
    FROM public.tenant_members tm
    WHERE tm.user_id = p_user_id
    ORDER BY tm.criado_em ASC
    LIMIT 1;
  END IF;

  IF v_tenant_id IS NOT NULL THEN
    SELECT t.organization_id, lower(COALESCE(t.plano, '')), COALESCE(t.is_custom_plan, false), t.custom_limits
    INTO v_org_id, v_tenant_plano, v_is_custom_plan, v_custom_limits
    FROM public.tenants t
    WHERE t.id = v_tenant_id;

    BEGIN
      v_access := public.tenant_access_internal(v_tenant_id);
    EXCEPTION WHEN undefined_function THEN
      v_access := NULL;
    END;

    SELECT lower(COALESCE(p.slug, '')), p.name, p.limits
    INTO v_plan_slug, v_plan_name, v_plan_limits
    FROM public.subscriptions s
    JOIN public.plans p ON p.id = s.plan_id
    WHERE (
      s.tenant_id = v_tenant_id
      OR (v_org_id IS NOT NULL AND s.organization_id = v_org_id)
    )
      AND lower(COALESCE(s.status, '')) IN ('active', 'trialing', 'past_due')
    ORDER BY
      CASE WHEN s.tenant_id = v_tenant_id THEN 0 ELSE 1 END,
      s.updated_at DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF v_is_super_admin AND (v_plan_slug IS NULL OR v_plan_slug = '' OR v_access = 'bloqueado') THEN
    v_plan_slug := 'business';
    v_plan_name := 'Business';
    v_access := 'pago';
    v_chars_limit := 100000;
    v_max_msg_chars := 4000;
  ELSIF v_access = 'bloqueado' AND NOT v_is_super_admin THEN
    v_plan_slug := 'blocked';
    v_plan_name := 'Plano inativo';
    v_chars_limit := 0;
    v_max_msg_chars := 0;
  ELSIF v_access = 'trial' AND NOT v_is_custom_plan THEN
    v_plan_slug := 'trial';
    v_plan_name := 'Trial';
    v_chars_limit := 1000;
    v_max_msg_chars := 1000;
  ELSE
    IF v_plan_slug IS NULL OR v_plan_slug = '' THEN
      v_plan_slug := v_tenant_plano;
    END IF;

    IF v_plan_slug = 'business' THEN
      v_plan_slug := 'business';
      v_plan_name := COALESCE(NULLIF(v_plan_name, ''), 'Business');
      v_chars_limit := 100000;
      v_max_msg_chars := 4000;
    ELSIF v_plan_slug = 'professional' THEN
      v_plan_slug := 'professional';
      v_plan_name := COALESCE(NULLIF(v_plan_name, ''), 'Professional');
      v_chars_limit := 25000;
      v_max_msg_chars := 2500;
    ELSIF v_plan_slug IN ('starter', 'start') THEN
      v_plan_slug := 'start';
      v_plan_name := COALESCE(NULLIF(v_plan_name, ''), 'Start');
      v_chars_limit := 5000;
      v_max_msg_chars := 1500;
    ELSE
      v_plan_slug := 'trial';
      v_plan_name := 'Trial';
      v_chars_limit := 1000;
      v_max_msg_chars := 1000;
    END IF;

    IF v_plan_limits IS NOT NULL AND (v_plan_limits ? 'assistant_chars_weekly') THEN
      BEGIN
        v_override_chars := (v_plan_limits->>'assistant_chars_weekly')::int;
        IF v_override_chars >= 0 THEN
          v_chars_limit := v_override_chars;
        END IF;
      EXCEPTION WHEN invalid_text_representation THEN
        NULL;
      END;
    END IF;
  END IF;

  IF v_custom_limits IS NOT NULL AND (v_custom_limits ? 'assistantCharsWeekly') THEN
    BEGIN
      v_override_chars := (v_custom_limits->>'assistantCharsWeekly')::int;
      IF v_override_chars > 0 THEN
        v_chars_limit := v_override_chars;
        v_max_msg_chars := GREATEST(v_max_msg_chars, LEAST(4000, v_override_chars));
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      NULL;
    END;
  END IF;

  RETURN jsonb_build_object(
    'plan_slug', v_plan_slug,
    'plan_name', COALESCE(v_plan_name, 'Trial'),
    'chars_limit', v_chars_limit,
    'max_message_chars', LEAST(v_max_msg_chars, GREATEST(0, v_chars_limit)),
    'access_status', COALESCE(v_access, 'trial')
  );
END;
$function$;

-- 7. WhatsApp outbound quota check RPC
CREATE OR REPLACE FUNCTION public.check_and_record_whatsapp_outbound(p_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_now timestamptz := timezone('utc', now());
  v_period_start timestamptz := date_trunc('month', v_now);
  v_access text := 'bloqueado';
  v_plan_slug text := 'starter';
  v_org_id uuid := null;
  v_is_custom_plan boolean := false;
  v_custom_limits jsonb := null;
  v_limit int := 50;
  v_used int := 0;
BEGIN
  v_access := public.tenant_access_internal(p_tenant_id);

  SELECT t.organization_id, lower(COALESCE(t.plano, 'starter')), COALESCE(t.is_custom_plan, false), t.custom_limits
    INTO v_org_id, v_plan_slug, v_is_custom_plan, v_custom_limits
    FROM public.tenants t
   WHERE t.id = p_tenant_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'tenant_not_found',
      'used', 0,
      'limit', 0,
      'remaining', 0,
      'period_start', v_period_start
    );
  END IF;

  IF v_access = 'bloqueado' THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'subscription_blocked',
      'used', 0,
      'limit', 0,
      'remaining', 0,
      'period_start', v_period_start
    );
  END IF;

  IF v_access = 'trial' AND NOT v_is_custom_plan THEN
    v_limit := 50;
  ELSE
    SELECT COALESCE(lower(p.slug), v_plan_slug)
      INTO v_plan_slug
      FROM public.subscriptions s
      LEFT JOIN public.plans p ON p.id = s.plan_id
     WHERE (s.tenant_id = p_tenant_id OR (v_org_id IS NOT NULL AND s.organization_id = v_org_id))
       AND lower(COALESCE(s.status, '')) IN ('active', 'trialing', 'past_due')
     ORDER BY s.updated_at DESC NULLS LAST
     LIMIT 1;

    v_limit := CASE v_plan_slug
      WHEN 'business' THEN 15000
      WHEN 'professional' THEN 5000
      ELSE 1000
    END;
  END IF;

  IF v_custom_limits IS NOT NULL AND (v_custom_limits ? 'maxWhatsappMessages') THEN
    BEGIN
      IF (v_custom_limits->>'maxWhatsappMessages')::int > 0 THEN
        v_limit := (v_custom_limits->>'maxWhatsappMessages')::int;
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      NULL;
    END;
  END IF;

  SELECT COALESCE(s.current_period_start, v_period_start)
    INTO v_period_start
    FROM public.subscriptions s
   WHERE (s.tenant_id = p_tenant_id OR (v_org_id IS NOT NULL AND s.organization_id = v_org_id))
   ORDER BY s.updated_at DESC NULLS LAST
   LIMIT 1;

  v_period_start := COALESCE(v_period_start, date_trunc('month', v_now));

  SELECT COUNT(*)::int
    INTO v_used
    FROM public.messages m
   WHERE m.tenant_id = p_tenant_id
     AND m.direcao = 'out'
     AND m.criado_em >= v_period_start;

  RETURN jsonb_build_object(
    'allowed', v_used < v_limit,
    'used', v_used,
    'limit', v_limit,
    'remaining', GREATEST(0, v_limit - v_used),
    'period_start', v_period_start
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.check_and_record_whatsapp_outbound(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_and_record_whatsapp_outbound(uuid) TO authenticated, service_role;
