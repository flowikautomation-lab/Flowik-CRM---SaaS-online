-- Migration #6: Multi-tenant agent RLS, remove standalone horarios page, create private inbox-media bucket
-- Rollback notes:
--   1. Restore *_plano_* policies to check page_liberada(tenant_id, 'assistente') / 'horarios' if needed.
--   2. Re-insert ('horarios', 'Horários', 8, false, ...) into public.app_pages if needed.
--   3. DELETE FROM storage.buckets WHERE id = 'inbox-media';

-- 1. Allow ai_agents, agent_knowledge, agent_skills writes when EITHER 'agentes' OR 'assistente' is unlocked
DROP POLICY IF EXISTS ai_agents_plano_ins ON public.ai_agents;
DROP POLICY IF EXISTS ai_agents_plano_upd ON public.ai_agents;
DROP POLICY IF EXISTS ai_agents_plano_del ON public.ai_agents;

CREATE POLICY ai_agents_plano_ins ON public.ai_agents
  FOR INSERT TO public
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY ai_agents_plano_upd ON public.ai_agents
  FOR UPDATE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text))
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY ai_agents_plano_del ON public.ai_agents
  FOR DELETE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

DROP POLICY IF EXISTS agent_knowledge_plano_ins ON public.agent_knowledge;
DROP POLICY IF EXISTS agent_knowledge_plano_upd ON public.agent_knowledge;
DROP POLICY IF EXISTS agent_knowledge_plano_del ON public.agent_knowledge;

CREATE POLICY agent_knowledge_plano_ins ON public.agent_knowledge
  FOR INSERT TO public
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY agent_knowledge_plano_upd ON public.agent_knowledge
  FOR UPDATE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text))
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY agent_knowledge_plano_del ON public.agent_knowledge
  FOR DELETE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

DROP POLICY IF EXISTS agent_skills_plano_ins ON public.agent_skills;
DROP POLICY IF EXISTS agent_skills_plano_upd ON public.agent_skills;
DROP POLICY IF EXISTS agent_skills_plano_del ON public.agent_skills;

CREATE POLICY agent_skills_plano_ins ON public.agent_skills
  FOR INSERT TO public
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY agent_skills_plano_upd ON public.agent_skills
  FOR UPDATE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text))
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY agent_skills_plano_del ON public.agent_skills
  FOR DELETE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

-- 2. Remove standalone 'horarios' from app_pages and point business_hours RLS to 'agentes'
DELETE FROM public.app_pages WHERE slug = 'horarios';

DROP POLICY IF EXISTS business_hours_plano_ins ON public.business_hours;
DROP POLICY IF EXISTS business_hours_plano_upd ON public.business_hours;
DROP POLICY IF EXISTS business_hours_plano_del ON public.business_hours;

CREATE POLICY business_hours_plano_ins ON public.business_hours
  FOR INSERT TO public
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text));

CREATE POLICY business_hours_plano_upd ON public.business_hours
  FOR UPDATE TO public
  USING (page_liberada(tenant_id, 'agentes'::text))
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text));

CREATE POLICY business_hours_plano_del ON public.business_hours
  FOR DELETE TO public
  USING (page_liberada(tenant_id, 'agentes'::text));

-- 3. Create private storage bucket inbox-media for inbound/outbound photos, audio, and PDFs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'inbox-media',
  'inbox-media',
  false,
  20971520,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/webm',
    'audio/wav',
    'audio/aac',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO NOTHING;
