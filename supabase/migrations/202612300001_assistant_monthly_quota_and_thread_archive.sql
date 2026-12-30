-- Migration: Monthly quota for Flowy AI assistant + archive support for ai_chat_threads

ALTER TABLE public.ai_chat_threads
  ADD COLUMN IF NOT EXISTS arquivada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS arquivada_em timestamptz;

CREATE INDEX IF NOT EXISTS idx_ai_chat_threads_user_active
  ON public.ai_chat_threads (tenant_id, user_id, arquivada, atualizado_em DESC);

CREATE TABLE IF NOT EXISTS public.ai_usage_monthly (
  user_id uuid NOT NULL,
  month_start date NOT NULL,
  chars_used integer NOT NULL DEFAULT 0,
  requests_count integer NOT NULL DEFAULT 0,
  atualizado_em timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (user_id, month_start)
);

ALTER TABLE public.ai_usage_monthly ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_usage_monthly_select_own ON public.ai_usage_monthly;
CREATE POLICY ai_usage_monthly_select_own
  ON public.ai_usage_monthly
  FOR SELECT
  USING (user_id = (SELECT auth.uid()));

-- Seed current month's usage from ai_usage_weekly so no usage is lost mid-month
INSERT INTO public.ai_usage_monthly (user_id, month_start, chars_used, requests_count, atualizado_em)
SELECT
  w.user_id,
  date_trunc('month', w.week_start::timestamp)::date AS month_start,
  SUM(w.chars_used)::int AS chars_used,
  SUM(w.requests_count)::int AS requests_count,
  MAX(w.atualizado_em) AS atualizado_em
FROM public.ai_usage_weekly w
GROUP BY w.user_id, date_trunc('month', w.week_start::timestamp)::date
ON CONFLICT (user_id, month_start) DO NOTHING;

-- Update resolve_assistant_plan_quota to check monthly override keys first
CREATE OR REPLACE FUNCTION public.resolve_assistant_plan_quota(p_tenant_id uuid, p_user_id uuid)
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

    IF v_plan_limits IS NOT NULL AND (v_plan_limits ? 'assistant_chars_monthly') THEN
      BEGIN
        v_override_chars := (v_plan_limits->>'assistant_chars_monthly')::int;
        IF v_override_chars >= 0 THEN
          v_chars_limit := v_override_chars;
        END IF;
      EXCEPTION WHEN invalid_text_representation THEN
        NULL;
      END;
    ELSIF v_plan_limits IS NOT NULL AND (v_plan_limits ? 'assistant_chars_weekly') THEN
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

  IF v_custom_limits IS NOT NULL AND (v_custom_limits ? 'assistantCharsMonthly') THEN
    BEGIN
      v_override_chars := (v_custom_limits->>'assistantCharsMonthly')::int;
      IF v_override_chars > 0 THEN
        v_chars_limit := v_override_chars;
        v_max_msg_chars := GREATEST(v_max_msg_chars, LEAST(4000, v_override_chars));
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      NULL;
    END;
  ELSIF v_custom_limits IS NOT NULL AND (v_custom_limits ? 'assistantCharsWeekly') THEN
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

-- Monthly quota RPCs
CREATE OR REPLACE FUNCTION public.get_ai_monthly_usage(p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_month_start date := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_resets_at timestamptz := ((v_month_start + interval '1 month')::timestamp AT TIME ZONE 'America/Sao_Paulo');
  v_chars int := 0;
  v_reqs int := 0;
  v_quota jsonb;
  v_limit int;
  v_max_msg int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;

  IF p_tenant_id IS NOT NULL AND NOT public.is_member(p_tenant_id) THEN
    RAISE EXCEPTION 'Sem permissão neste workspace';
  END IF;

  v_quota := public.resolve_assistant_plan_quota(p_tenant_id, v_uid);
  v_limit := COALESCE((v_quota->>'chars_limit')::int, 1000);
  v_max_msg := COALESCE((v_quota->>'max_message_chars')::int, 1000);

  SELECT COALESCE(chars_used, 0), COALESCE(requests_count, 0)
  INTO v_chars, v_reqs
  FROM public.ai_usage_monthly
  WHERE user_id = v_uid AND month_start = v_month_start;

  v_chars := COALESCE(v_chars, 0);
  v_reqs := COALESCE(v_reqs, 0);

  RETURN jsonb_build_object(
    'chars_used', v_chars,
    'chars_limit', v_limit,
    'chars_remaining', GREATEST(0, v_limit - v_chars),
    'max_message_chars', v_max_msg,
    'plan_slug', v_quota->>'plan_slug',
    'plan_name', v_quota->>'plan_name',
    'requests_count', v_reqs,
    'month_start', v_month_start,
    'period_start', v_month_start,
    'resets_at', v_resets_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.consume_ai_monthly_quota(p_user_id uuid, p_chars integer, p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_month_start date := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_resets_at timestamptz := ((v_month_start + interval '1 month')::timestamp AT TIME ZONE 'America/Sao_Paulo');
  v_current_chars int := 0;
  v_current_reqs int := 0;
  v_quota jsonb;
  v_limit int;
  v_max_msg int;
BEGIN
  v_quota := public.resolve_assistant_plan_quota(p_tenant_id, p_user_id);
  v_limit := COALESCE((v_quota->>'chars_limit')::int, 1000);
  v_max_msg := COALESCE((v_quota->>'max_message_chars')::int, 1000);

  IF p_user_id IS NULL OR p_chars IS NULL OR p_chars <= 0 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'error', 'Quantidade de caracteres inválida',
      'chars_used', 0,
      'chars_limit', v_limit,
      'chars_remaining', v_limit,
      'max_message_chars', v_max_msg,
      'plan_slug', v_quota->>'plan_slug',
      'plan_name', v_quota->>'plan_name',
      'requests_count', 0,
      'month_start', v_month_start,
      'period_start', v_month_start,
      'resets_at', v_resets_at
    );
  END IF;

  INSERT INTO public.ai_usage_monthly (user_id, month_start, chars_used, requests_count)
  VALUES (p_user_id, v_month_start, 0, 0)
  ON CONFLICT (user_id, month_start) DO NOTHING;

  SELECT chars_used, requests_count
  INTO v_current_chars, v_current_reqs
  FROM public.ai_usage_monthly
  WHERE user_id = p_user_id AND month_start = v_month_start
  FOR UPDATE;

  IF v_limit <= 0 OR p_chars > v_max_msg OR (v_current_chars + p_chars) > v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'chars_used', v_current_chars,
      'chars_limit', v_limit,
      'chars_remaining', GREATEST(0, v_limit - v_current_chars),
      'max_message_chars', v_max_msg,
      'plan_slug', v_quota->>'plan_slug',
      'plan_name', v_quota->>'plan_name',
      'requests_count', v_current_reqs,
      'month_start', v_month_start,
      'period_start', v_month_start,
      'resets_at', v_resets_at
    );
  END IF;

  UPDATE public.ai_usage_monthly
  SET
    chars_used = v_current_chars + p_chars,
    requests_count = v_current_reqs + 1,
    atualizado_em = timezone('utc', now())
  WHERE user_id = p_user_id AND month_start = v_month_start;

  RETURN jsonb_build_object(
    'allowed', true,
    'chars_used', v_current_chars + p_chars,
    'chars_limit', v_limit,
    'chars_remaining', GREATEST(0, v_limit - (v_current_chars + p_chars)),
    'max_message_chars', v_max_msg,
    'plan_slug', v_quota->>'plan_slug',
    'plan_name', v_quota->>'plan_name',
    'requests_count', v_current_reqs + 1,
    'month_start', v_month_start,
    'period_start', v_month_start,
    'resets_at', v_resets_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.refund_ai_monthly_quota(p_user_id uuid, p_chars integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_month_start date := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_user_id IS NULL OR p_chars IS NULL OR p_chars <= 0 THEN
    RETURN;
  END IF;

  UPDATE public.ai_usage_monthly
  SET
    chars_used = GREATEST(0, chars_used - p_chars),
    requests_count = GREATEST(0, requests_count - 1),
    atualizado_em = timezone('utc', now())
  WHERE user_id = p_user_id AND month_start = v_month_start;
END;
$function$;

-- Backwards-compatible wrappers so any cached client still gets monthly quota
CREATE OR REPLACE FUNCTION public.get_ai_weekly_usage(p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.get_ai_monthly_usage(p_tenant_id);
$function$;

CREATE OR REPLACE FUNCTION public.consume_ai_weekly_quota(p_user_id uuid, p_chars integer, p_tenant_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.consume_ai_monthly_quota(p_user_id, p_chars, p_tenant_id);
$function$;

CREATE OR REPLACE FUNCTION public.refund_ai_weekly_quota(p_user_id uuid, p_chars integer)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.refund_ai_monthly_quota(p_user_id, p_chars);
$function$;

-- Lock down EXECUTE on internal quota mutators to service_role only
REVOKE ALL ON FUNCTION public.consume_ai_monthly_quota(uuid, integer, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_monthly_quota(uuid, integer, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.refund_ai_monthly_quota(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_ai_monthly_quota(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_ai_monthly_usage(uuid) TO authenticated;
