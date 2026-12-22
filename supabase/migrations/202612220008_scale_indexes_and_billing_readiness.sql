-- Scale & multi-tenant performance composite indexes + billing lookup indexes
CREATE INDEX IF NOT EXISTS idx_activities_tenant_completed_created
  ON public.activities (tenant_id, completed, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_tenant_status_inicio
  ON public.appointments (tenant_id, status, inicio);

CREATE INDEX IF NOT EXISTS idx_appointments_tenant_unsynced_google
  ON public.appointments (tenant_id, inicio)
  WHERE google_event_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_messages_tenant_direcao_criado
  ON public.messages (tenant_id, direcao, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_automation_flows_tenant_ativo_gatilho
  ON public.automation_flows (tenant_id, ativo, gatilho);

CREATE INDEX IF NOT EXISTS idx_products_tenant_ativo_criado
  ON public.products (tenant_id, ativo, criado_em DESC);

CREATE INDEX IF NOT EXISTS idx_ai_agents_tenant_ativo_criado
  ON public.ai_agents (tenant_id, ativo, criado_em);

CREATE INDEX IF NOT EXISTS idx_agent_knowledge_tenant_agent
  ON public.agent_knowledge (tenant_id, agent_id);

CREATE INDEX IF NOT EXISTS idx_agent_skills_tenant_agent
  ON public.agent_skills (tenant_id, agent_id);

CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_id
  ON public.subscriptions (tenant_id)
  WHERE tenant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_sub_id
  ON public.subscriptions (stripe_subscription_id)
  WHERE stripe_subscription_id IS NOT NULL;
