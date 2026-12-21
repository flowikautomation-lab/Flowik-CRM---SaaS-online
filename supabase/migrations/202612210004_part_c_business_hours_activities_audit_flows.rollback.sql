-- Rollback: 202612210004_part_c_business_hours_activities_audit_flows.rollback.sql

-- Restore tenant_members policies to owner-only
DROP POLICY IF EXISTS tenant_members_plano_ins ON public.tenant_members;
DROP POLICY IF EXISTS tenant_members_plano_upd ON public.tenant_members;
DROP POLICY IF EXISTS tenant_members_plano_del ON public.tenant_members;

DROP POLICY IF EXISTS members_insert ON public.tenant_members;
CREATE POLICY members_insert ON public.tenant_members
  FOR INSERT TO authenticated
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role]));

DROP POLICY IF EXISTS members_update ON public.tenant_members;
CREATE POLICY members_update ON public.tenant_members
  FOR UPDATE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role]))
  WITH CHECK (public.has_role(tenant_id, ARRAY['owner'::member_role]));

DROP POLICY IF EXISTS members_delete ON public.tenant_members;
CREATE POLICY members_delete ON public.tenant_members
  FOR DELETE TO authenticated
  USING (public.has_role(tenant_id, ARRAY['owner'::member_role]));

DROP FUNCTION IF EXISTS public.list_tenant_members(uuid);

-- Remove audit triggers and table
DO $$
DECLARE
  v_tbl text;
  v_tables text[] := ARRAY[
    'contacts',
    'pipeline_stages',
    'products',
    'appointments',
    'tenant_members',
    'automation_flows',
    'business_hours',
    'ai_agents'
  ];
BEGIN
  FOREACH v_tbl IN ARRAY v_tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', 'trg_audit_' || v_tbl, v_tbl);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.fn_audit_log_trigger();
DROP TABLE IF EXISTS public.audit_logs;

-- Revert activities policies and trigger
DROP TRIGGER IF EXISTS trg_sync_activity_tenant_org ON public.activities;
DROP FUNCTION IF EXISTS public.sync_activity_tenant_org();
DROP POLICY IF EXISTS activities_select ON public.activities;
DROP POLICY IF EXISTS activities_insert ON public.activities;
DROP POLICY IF EXISTS activities_update ON public.activities;
DROP POLICY IF EXISTS activities_delete ON public.activities;
CREATE POLICY activities_select_active_member ON public.activities
  FOR SELECT USING (public.is_org_member(organization_id) AND public.has_active_subscription(organization_id));
CREATE POLICY activities_insert_active_member ON public.activities
  FOR INSERT WITH CHECK (public.is_org_member(organization_id) AND public.has_active_subscription(organization_id));

DROP POLICY IF EXISTS activities_plano_ins ON public.activities;
DROP POLICY IF EXISTS activities_plano_upd ON public.activities;
DROP POLICY IF EXISTS activities_plano_del ON public.activities;
CREATE POLICY activities_plano_ins ON public.activities
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.org_page_liberada(organization_id, 'activities'));
CREATE POLICY activities_plano_upd ON public.activities
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.org_page_liberada(organization_id, 'activities'))
  WITH CHECK (public.org_page_liberada(organization_id, 'activities'));
CREATE POLICY activities_plano_del ON public.activities
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.org_page_liberada(organization_id, 'activities'));

DROP INDEX IF EXISTS public.idx_activities_tenant_created;
DROP INDEX IF EXISTS public.idx_activities_contact;
ALTER TABLE public.activities
  DROP COLUMN IF EXISTS completed_at,
  DROP COLUMN IF EXISTS completed,
  DROP COLUMN IF EXISTS due_at,
  DROP COLUMN IF EXISTS title,
  DROP COLUMN IF EXISTS contact_id,
  DROP COLUMN IF EXISTS tenant_id;

-- Drop automation_flows & business_hours
DROP TABLE IF EXISTS public.automation_flows;
DROP TABLE IF EXISTS public.business_hours;
