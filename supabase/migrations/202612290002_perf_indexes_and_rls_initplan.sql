-- Performance optimizations: drop 3 exact duplicate indexes, add covering indexes
-- for hot foreign keys, and fix auth_rls_initplan warnings by wrapping auth.uid().

DROP INDEX IF EXISTS public.idx_audit_logs_tenant_criado_desc;
DROP INDEX IF EXISTS public.idx_n8n_workflow_errors_created_desc;
DROP INDEX IF EXISTS public.idx_security_events_org_created_desc;

CREATE INDEX IF NOT EXISTS idx_offers_auto_ai_outreach_stage_id
  ON public.offers (auto_ai_outreach_stage_id)
  WHERE auto_ai_outreach_stage_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_reminders_appointment_id
  ON public.reminders (appointment_id)
  WHERE appointment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_social_automation_logs_rule_id
  ON public.social_automation_logs (rule_id)
  WHERE rule_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_channel_webhook_events_integration_id
  ON public.channel_webhook_events (integration_id)
  WHERE integration_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_billing_events_organization_id
  ON public.billing_events (organization_id)
  WHERE organization_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_billing_events_tenant_id
  ON public.billing_events (tenant_id)
  WHERE tenant_id IS NOT NULL;

DROP POLICY IF EXISTS lead_forms_member_all ON public.lead_forms;
CREATE POLICY lead_forms_member_all ON public.lead_forms
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = lead_forms.organization_id
      AND om.user_id = (select auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = lead_forms.organization_id
      AND om.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS lead_form_submissions_member_select ON public.lead_form_submissions;
CREATE POLICY lead_form_submissions_member_select ON public.lead_form_submissions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.lead_forms lf
    JOIN public.organization_members om ON om.organization_id = lf.organization_id
    WHERE lf.id = lead_form_submissions.form_id
      AND om.user_id = (select auth.uid())
  ));

DROP POLICY IF EXISTS user_sessions_select_own ON public.user_sessions;
CREATE POLICY user_sessions_select_own ON public.user_sessions
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);
