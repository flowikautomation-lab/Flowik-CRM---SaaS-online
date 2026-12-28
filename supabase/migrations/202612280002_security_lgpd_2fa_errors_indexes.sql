-- Migration: 202612280002_security_lgpd_2fa_errors_indexes.sql
-- Purpose:
--   1. Centralized system_error_logs table (strictly Super ADM readable/manageable)
--   2. Track OTP lockouts (locked_at) on email_verification_codes
--   3. Include auth.users.last_sign_in_at in list_tenant_members for panel access audit
--   4. Add missing FK and high-traffic search indexes across public schema
--   5. Ensure privacy_requests stores LGPD retention & erasure summary metadata

-- 1. Centralized System Error Logs (Super ADM notifications)
CREATE TABLE IF NOT EXISTS public.system_error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT 'api'
    CHECK (source IN ('api', 'frontend', 'edge_function', 'billing', 'auth', 'n8n', 'integration', 'system')),
  severity text NOT NULL DEFAULT 'error'
    CHECK (severity IN ('warning', 'error', 'critical')),
  route text,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  error_code text,
  message text NOT NULL,
  stack_excerpt text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.system_error_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_error_logs_super_admin_select ON public.system_error_logs;
CREATE POLICY system_error_logs_super_admin_select
  ON public.system_error_logs
  FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS system_error_logs_super_admin_update ON public.system_error_logs;
CREATE POLICY system_error_logs_super_admin_update
  ON public.system_error_logs
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- No direct client INSERT/DELETE policies; writes go exclusively through server service_role.
REVOKE ALL ON public.system_error_logs FROM anon;
GRANT SELECT, UPDATE ON public.system_error_logs TO authenticated;
GRANT ALL ON public.system_error_logs TO service_role;

-- 2. OTP lockout column
ALTER TABLE public.email_verification_codes
  ADD COLUMN IF NOT EXISTS locked_at timestamptz;

-- 3. Privacy requests: store erasure execution summary & legal retention metadata
ALTER TABLE public.privacy_requests
  ADD COLUMN IF NOT EXISTS erasure_summary jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 4. Update list_tenant_members to expose last_sign_in_at for panel access audit
DROP FUNCTION IF EXISTS public.list_tenant_members(uuid);
CREATE FUNCTION public.list_tenant_members(p_tenant uuid)
RETURNS TABLE(
  user_id uuid,
  role member_role,
  criado_em timestamp with time zone,
  nome text,
  email text,
  avatar_url text,
  allowed_pages text[],
  recebe_leads boolean,
  ativo boolean,
  team_ids uuid[],
  cargo text,
  especialidade text,
  descricao_atendimento text,
  palavras_chave text[],
  aceita_relotacao boolean,
  last_sign_in_at timestamp with time zone,
  email_confirmed_at timestamp with time zone
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR (NOT public.is_member(p_tenant) AND NOT public.is_super_admin()) THEN
    RAISE EXCEPTION 'sem_permissao';
  END IF;

  RETURN QUERY
  SELECT
    m.user_id,
    m.role,
    m.criado_em,
    coalesce(nullif(p.nome, ''), nullif(p.full_name, ''), split_part(coalesce(p.email, u.email::text, ''), '@', 1)) AS nome,
    coalesce(nullif(p.email, ''), u.email::text) AS email,
    p.avatar_url,
    m.allowed_pages,
    coalesce(m.recebe_leads, true) AS recebe_leads,
    coalesce(m.ativo, true) AS ativo,
    coalesce((
      SELECT array_agg(tm.team_id ORDER BY tm.team_id)
      FROM public.team_members tm
      WHERE tm.tenant_id = p_tenant AND tm.user_id = m.user_id
    ), '{}'::uuid[]) AS team_ids,
    m.cargo,
    m.especialidade,
    m.descricao_atendimento,
    coalesce(m.palavras_chave, '{}'::text[]) AS palavras_chave,
    coalesce(m.aceita_relotacao, true) AS aceita_relotacao,
    u.last_sign_in_at,
    u.email_confirmed_at
  FROM public.tenant_members m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  LEFT JOIN auth.users u ON u.id = m.user_id
  WHERE m.tenant_id = p_tenant
  ORDER BY
    CASE m.role
      WHEN 'owner'::member_role THEN 1
      WHEN 'admin'::member_role THEN 2
      ELSE 3
    END,
    m.criado_em ASC;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_tenant_members(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_tenant_members(uuid) TO authenticated, service_role;

-- 5. Performance indexes on high-traffic foreign keys & search paths
CREATE INDEX IF NOT EXISTS idx_system_error_logs_unresolved
  ON public.system_error_logs (created_at DESC)
  WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_system_error_logs_severity_created
  ON public.system_error_logs (severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_error_logs_source_created
  ON public.system_error_logs (source, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_n8n_workflow_errors_created_desc
  ON public.n8n_workflow_errors (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_email_verification_codes_lookup
  ON public.email_verification_codes (lower(email), purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contacts_tenant_assigned_user
  ON public.contacts (tenant_id, assigned_user_id)
  WHERE assigned_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_contacts_tenant_assigned_team
  ON public.contacts (tenant_id, assigned_team_id)
  WHERE assigned_team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_follow_up_queue_contact
  ON public.follow_up_queue (contact_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_queue_rule
  ON public.follow_up_queue (rule_id);

CREATE INDEX IF NOT EXISTS idx_offer_events_stage
  ON public.offer_events (stage_id)
  WHERE stage_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_offer_sessions_current_stage
  ON public.offer_sessions (current_stage_id)
  WHERE current_stage_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_offer_sessions_contact
  ON public.offer_sessions (contact_id)
  WHERE contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_messages_contact
  ON public.email_messages (contact_id)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_email_threads_contact
  ON public.email_threads (contact_id)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_email_campaign_recipients_contact
  ON public.email_campaign_recipients (contact_id)
  WHERE contact_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON public.audit_logs (user_id)
  WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_criado_desc
  ON public.audit_logs (tenant_id, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_security_events_org_created_desc
  ON public.security_events (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reminders_contact
  ON public.reminders (contact_id)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_reminders_appointment
  ON public.reminders (appointment_id)
  WHERE appointment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_meetings_contact
  ON public.meetings (contact_id)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meetings_user
  ON public.meetings (user_id);

CREATE INDEX IF NOT EXISTS idx_invoice_records_contact
  ON public.invoice_records (contact_id)
  WHERE contact_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoice_records_appointment
  ON public.invoice_records (appointment_id)
  WHERE appointment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trial_fingerprints_user
  ON public.trial_fingerprints (user_id);
CREATE INDEX IF NOT EXISTS idx_trial_fingerprints_org
  ON public.trial_fingerprints (organization_id);

CREATE INDEX IF NOT EXISTS idx_user_sessions_org
  ON public.user_sessions (organization_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user
  ON public.team_members (user_id);

CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_assigned_team
  ON public.whatsapp_sessions (assigned_team_id)
  WHERE assigned_team_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_assigned_user
  ON public.whatsapp_sessions (assigned_user_id)
  WHERE assigned_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_user
  ON public.whatsapp_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_privacy_requests_org_created
  ON public.privacy_requests (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meta_ads_catalog_org
  ON public.meta_ads_catalog (organization_id);
CREATE INDEX IF NOT EXISTS idx_channel_integrations_tenant
  ON public.channel_integrations (tenant_id);
CREATE INDEX IF NOT EXISTS idx_messages_monthly_lead_id
  ON public.messages_monthly (lead_id);
