-- ============================================================================
-- Migration 009: Roteadores de IA, APIs Não Oficiais e Campos Extras de Leads
-- Aplicar no Supabase SQL Editor:
-- https://supabase.com/dashboard/project/huvmpcabllbvswdsbcoa/sql/new
-- ============================================================================

-- 1. Campos extras nativos em contacts (Canal, Custo, Empresa)
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS canal text,
  ADD COLUMN IF NOT EXISTS custo numeric(12,2),
  ADD COLUMN IF NOT EXISTS empresa text;

-- 2. Agentes de IA por TenantQ
CREATE TABLE IF NOT EXISTS public.ai_agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('suporte', 'atendimento')),
  nome text NOT NULL DEFAULT 'Agente',
  ativo boolean NOT NULL DEFAULT true,
  personalidade text NOT NULL DEFAULT '',
  prompt text NOT NULL DEFAULT '',
  transferir_apos_minutos int NOT NULL DEFAULT 10,
  horarios jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- 3. Base de Conhecimento (RAG) dos Agentes
CREATE TABLE IF NOT EXISTS public.agent_knowledge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  titulo text NOT NULL,
  conteudo text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 4. Skills dos Agentes
CREATE TABLE IF NOT EXISTS public.agent_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.ai_agents(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text NOT NULL DEFAULT '',
  webhook_url text,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 5. Regras de Roteamento
CREATE TABLE IF NOT EXISTS public.routing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  condicao text NOT NULL CHECK (condicao IN ('palavra_chave', 'primeiro_contato', 'horario', 'sempre')),
  valor text NOT NULL DEFAULT '',
  destino text NOT NULL CHECK (destino IN ('suporte', 'atendimento', 'humano')),
  agente_id uuid REFERENCES public.ai_agents(id) ON DELETE SET NULL,
  ordem int NOT NULL DEFAULT 0,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- 6. Configuração de Transferência para Humano
CREATE TABLE IF NOT EXISTS public.human_takeover_config (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  mensagem text NOT NULL DEFAULT 'Estou transferindo você para um atendente humano. Aguarde um momento.',
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- 7. Conexões de APIs Não Oficiais (W-API, Z-API, Evolution, Outra)
CREATE TABLE IF NOT EXISTS public.whatsapp_api_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('w-api', 'z-api', 'evolution', 'custom')),
  nome text NOT NULL,
  base_url text NOT NULL,
  instance_id text NOT NULL DEFAULT '',
  token text NOT NULL,
  client_token text NOT NULL DEFAULT '',
  ativo boolean NOT NULL DEFAULT true,
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_ai_agents_tenant ON public.ai_agents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_agent_knowledge_agent ON public.agent_knowledge(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_skills_agent ON public.agent_skills(agent_id);
CREATE INDEX IF NOT EXISTS idx_routing_rules_tenant ON public.routing_rules(tenant_id, ordem);
CREATE INDEX IF NOT EXISTS idx_whatsapp_api_configs_tenant ON public.whatsapp_api_configs(tenant_id);

-- RLS
ALTER TABLE public.ai_agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.human_takeover_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_api_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members_all_ai_agents" ON public.ai_agents;
CREATE POLICY "members_all_ai_agents" ON public.ai_agents
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS "members_all_agent_knowledge" ON public.agent_knowledge;
CREATE POLICY "members_all_agent_knowledge" ON public.agent_knowledge
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS "members_all_agent_skills" ON public.agent_skills;
CREATE POLICY "members_all_agent_skills" ON public.agent_skills
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS "members_all_routing_rules" ON public.routing_rules;
CREATE POLICY "members_all_routing_rules" ON public.routing_rules
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS "members_all_human_takeover" ON public.human_takeover_config;
CREATE POLICY "members_all_human_takeover" ON public.human_takeover_config
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

DROP POLICY IF EXISTS "members_all_whatsapp_api_configs" ON public.whatsapp_api_configs;
CREATE POLICY "members_all_whatsapp_api_configs" ON public.whatsapp_api_configs
  FOR ALL USING (public.is_member(tenant_id)) WITH CHECK (public.is_member(tenant_id));

-- Grants para authenticated
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.ai_agents,
  public.agent_knowledge,
  public.agent_skills,
  public.routing_rules,
  public.human_takeover_config,
  public.whatsapp_api_configs
TO authenticated;
