-- Security hardening for SECURITY DEFINER RPCs and covering indexes for unindexed foreign keys.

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
  IF auth.uid() IS NOT NULL AND NOT public.is_member(p_tenant_id) AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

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

REVOKE ALL ON FUNCTION public.check_and_record_whatsapp_outbound(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_record_whatsapp_outbound(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.get_ai_monthly_usage(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ai_monthly_usage(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_ai_weekly_usage(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_ai_weekly_usage(uuid) TO authenticated, service_role;

-- Covering indexes for foreign keys reported by Supabase Performance Advisor.
CREATE INDEX IF NOT EXISTS idx_agency_clients_client_tenant_id
  ON public.agency_clients (client_tenant_id);
CREATE INDEX IF NOT EXISTS idx_channel_integrations_created_by
  ON public.channel_integrations (created_by);
CREATE INDEX IF NOT EXISTS idx_channel_integrations_updated_by
  ON public.channel_integrations (updated_by);
CREATE INDEX IF NOT EXISTS idx_contacts_assigned_team_id_fk
  ON public.contacts (assigned_team_id);
CREATE INDEX IF NOT EXISTS idx_contacts_assigned_user_id_fk
  ON public.contacts (assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_google_business_profiles_org_id
  ON public.google_business_profiles (organization_id);
CREATE INDEX IF NOT EXISTS idx_google_business_reviews_org_id
  ON public.google_business_reviews (organization_id);
CREATE INDEX IF NOT EXISTS idx_proposals_created_by
  ON public.proposals (created_by);
CREATE INDEX IF NOT EXISTS idx_staff_impersonation_staff_user_id
  ON public.staff_impersonation_sessions (staff_user_id);
CREATE INDEX IF NOT EXISTS idx_staff_impersonation_target_org_id
  ON public.staff_impersonation_sessions (target_organization_id);
CREATE INDEX IF NOT EXISTS idx_staff_impersonation_target_user_id
  ON public.staff_impersonation_sessions (target_user_id);
CREATE INDEX IF NOT EXISTS idx_term_acceptances_ext_slug_versao
  ON public.term_acceptances (extension_slug, versao);
