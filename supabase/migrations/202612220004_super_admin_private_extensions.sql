-- Migration #10: Private Flowik super-admin unlimited quotas & frictionless dispatch for Chrome extensions
-- Never edits applied migrations. Preserves service_role-only execution grants.

CREATE OR REPLACE FUNCTION public.import_prospects(p_tenant uuid, p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acesso text;
  v_is_super_admin boolean := false;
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

  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.tenant_id = p_tenant AND tm.ativo = true AND p.is_super_admin = true
  ) INTO v_is_super_admin;

  v_acesso := public.tenant_access_internal(p_tenant);
  IF NOT v_is_super_admin AND v_acesso = 'bloqueado' THEN
    RAISE EXCEPTION 'acesso_bloqueado';
  END IF;

  IF v_is_super_admin THEN
    v_limite := 50000;
  ELSIF v_acesso = 'pago' AND EXISTS (
    SELECT 1 FROM public.subscription_addons
    WHERE tenant_id = p_tenant
      AND addon = 'leads_500'
      AND status IN ('ativo', 'cancelado')
      AND valido_ate > now()
  ) THEN
    v_limite := 500;
  END IF;

  IF v_acesso = 'trial' AND NOT v_is_super_admin THEN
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
    IF NOT v_is_super_admin AND EXISTS (SELECT 1 FROM public.opt_outs WHERE tenant_id = p_tenant AND telefone = v_tel) THEN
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

REVOKE ALL ON FUNCTION public.import_prospects(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.import_prospects(uuid, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_meet_minutes(p_tenant uuid, p_minutes integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acesso text;
  v_is_super_admin boolean := false;
  v_limite int;
  v_periodo date;
  v_usado int;
  v_delta int := greatest(0, coalesce(p_minutes, 0));
  v_plan_limit int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('meet:' || p_tenant::text));

  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.tenant_id = p_tenant AND tm.ativo = true AND p.is_super_admin = true
  ) INTO v_is_super_admin;

  v_acesso := public.tenant_access_internal(p_tenant);
  IF NOT v_is_super_admin AND v_acesso = 'bloqueado' THEN
    RAISE EXCEPTION 'acesso_bloqueado';
  END IF;

  IF v_is_super_admin THEN
    v_limite := 99999;
    v_periodo := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  ELSE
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
  v_is_super_admin boolean := false;
  v_local timestamp;
  v_dow int;
  v_hour int;
  v_sent_today int;
  v_last_sent timestamptz;
  v_item record;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.tenant_members tm
    JOIN public.profiles p ON p.id = tm.user_id
    WHERE tm.tenant_id = p_tenant AND tm.ativo = true AND p.is_super_admin = true
  ) INTO v_is_super_admin;

  IF NOT v_is_super_admin THEN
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
  END IF;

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
