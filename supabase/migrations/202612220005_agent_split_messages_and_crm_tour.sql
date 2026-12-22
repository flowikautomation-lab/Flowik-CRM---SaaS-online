-- 202612220005_agent_split_messages_and_crm_tour.sql
-- Adiciona preferência de mensagens picadas no agente de IA e rastreio de conclusão do tour guiado pós-onboarding.

ALTER TABLE public.ai_agents
  ADD COLUMN IF NOT EXISTS mensagens_picadas boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.ai_agents.mensagens_picadas IS
  'Quando true, o workflow aguarda brevemente mensagens seguidas do lead (debounce) e divide a resposta em balões curtos no WhatsApp.';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS crm_tour_completed_at timestamptz;

COMMENT ON COLUMN public.profiles.crm_tour_completed_at IS
  'Timestamp em que o usuário concluiu ou dispensou o tour guiado inicial do CRM pós-onboarding.';
