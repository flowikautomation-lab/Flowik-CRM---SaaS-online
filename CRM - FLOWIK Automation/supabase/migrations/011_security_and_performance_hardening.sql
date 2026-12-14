-- ============================================================================
-- Migration 011: Hardening de Segurança (RLS, search_path, grants)
-- + Criação de índices faltantes em chaves estrangeiras
-- ============================================================================

-- 1. Corrigir search_path mutável
ALTER FUNCTION public.set_updated_at() SET search_path = public;

-- 2. Revogar execução pública/anon de triggers SECURITY DEFINER
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seed_tenant_defaults() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.contact_default_stage() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.session_create_secret() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.messages_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_org_to_tenant() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_subscription_to_tenant() FROM PUBLIC, anon, authenticated;

-- 3. Revogar anon de helpers/RPCs SECURITY DEFINER (manter authenticated + service_role)
REVOKE ALL ON FUNCTION public.create_tenant(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_tenant(text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_member(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_role(uuid, public.member_role[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.member_role[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_org_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_member(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_org_role(uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_org_role(uuid, text[]) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.has_active_subscription(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_subscription(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.tenant_has_active_subscription(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_has_active_subscription(uuid) TO authenticated, service_role;

-- 4. Corrigir policies auth_rls_initplan usando (SELECT auth.uid())
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id AND is_super_admin = public.is_super_admin());

DROP POLICY IF EXISTS "organizations_select_member" ON public.organizations;
CREATE POLICY "organizations_select_member" ON public.organizations
  FOR SELECT TO authenticated
  USING (public.is_org_member(id) OR (owner_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "organizations_insert_owner" ON public.organizations;
CREATE POLICY "organizations_insert_owner" ON public.organizations
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = owner_id);

DROP POLICY IF EXISTS "org_members_insert_admin" ON public.organization_members;
CREATE POLICY "org_members_insert_admin" ON public.organization_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner'::text, 'admin'::text])
    OR (
      (user_id = (SELECT auth.uid()))
      AND (role = 'owner'::text)
      AND (EXISTS (
        SELECT 1
        FROM public.organizations o
        WHERE o.id = organization_members.organization_id
          AND o.owner_id = (SELECT auth.uid())
      ))
    )
  );

-- 5. Criar índices para todas as Foreign Keys sem cobertura
CREATE INDEX IF NOT EXISTS idx_activities_lead_id ON public.activities(lead_id);
CREATE INDEX IF NOT EXISTS idx_activities_user_id ON public.activities(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_knowledge_agent_id ON public.agent_knowledge(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_knowledge_tenant_id ON public.agent_knowledge(tenant_id);
CREATE INDEX IF NOT EXISTS idx_agent_skills_agent_id ON public.agent_skills(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_skills_tenant_id ON public.agent_skills(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ai_agents_tenant_id ON public.ai_agents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_tenant_id ON public.ai_chat_messages(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ai_chat_messages_user_id ON public.ai_chat_messages(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_chat_threads_user_id ON public.ai_chat_threads(user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_contact_tenant ON public.appointments(contact_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_contacts_session_tenant ON public.contacts(session_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_contacts_stage_tenant ON public.contacts(stage_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_deals_lead_id ON public.deals(lead_id);
CREATE INDEX IF NOT EXISTS idx_messages_contact_tenant ON public.messages(contact_id, tenant_id);
CREATE INDEX IF NOT EXISTS idx_platform_ai_settings_atualizado_por ON public.platform_ai_settings(atualizado_por);
CREATE INDEX IF NOT EXISTS idx_routing_rules_agente_id ON public.routing_rules(agente_id);
CREATE INDEX IF NOT EXISTS idx_routing_rules_tenant_id ON public.routing_rules(tenant_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan_id ON public.subscriptions(plan_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_api_configs_tenant_id ON public.whatsapp_api_configs(tenant_id);
