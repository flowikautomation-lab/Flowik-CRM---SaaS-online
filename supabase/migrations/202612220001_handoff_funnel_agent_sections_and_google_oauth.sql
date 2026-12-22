-- Migration #7: AI handoff (Activities), Funnel rules, Agent extra sections (Empresa/FAQ/Objeções/Integrações/Planilhas/Delay),
-- Google OAuth calendar/sheets support, auto-cooling leads function, and removal of standalone produtos/billing from app_pages.

-- 1. ai_agents new configuration columns
ALTER TABLE public.ai_agents
  ADD COLUMN IF NOT EXISTS delay_resposta_segundos integer NOT NULL DEFAULT 2
    CHECK (delay_resposta_segundos >= 0 AND delay_resposta_segundos <= 120),
  ADD COLUMN IF NOT EXISTS empresa_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS faq jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS objecoes jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS integracoes_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS planilhas_conhecimento jsonb NOT NULL DEFAULT '[]'::jsonb;

-- 2. pipeline_stages new AI funnel rules columns
ALTER TABLE public.pipeline_stages
  ADD COLUMN IF NOT EXISTS objetivo text,
  ADD COLUMN IF NOT EXISTS regras_ia text,
  ADD COLUMN IF NOT EXISTS criterio_avanco text,
  ADD COLUMN IF NOT EXISTS dias_esfriar integer NOT NULL DEFAULT 7,
  ADD COLUMN IF NOT EXISTS temperatura_padrao text NOT NULL DEFAULT 'morno';

-- 3. activities handoff columns
ALTER TABLE public.activities
  ADD COLUMN IF NOT EXISTS transbordo_tipo text,
  ADD COLUMN IF NOT EXISTS pergunta_lead text,
  ADD COLUMN IF NOT EXISTS motivo_ia text,
  ADD COLUMN IF NOT EXISTS resolvido_em timestamptz;

-- 4. contacts purchase tracking
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS comprou boolean NOT NULL DEFAULT false;

-- 5. app_pages: add 'funil', remove standalone 'produtos' and 'billing'
INSERT INTO public.app_pages (slug, nome, ordem, trial_liberado, titulo_bloqueio, descricao, beneficios)
VALUES (
  'funil',
  'Funil',
  4,
  true,
  'Funil de vendas com IA',
  'Configure etapas, objetivos e regras que o agente de IA segue automaticamente.',
  '["Etapas personalizadas com regras para a IA","Avanço automático no funil","Controle de temperatura e esfriamento"]'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  ordem = EXCLUDED.ordem,
  trial_liberado = true,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;

DELETE FROM public.app_pages WHERE slug IN ('produtos', 'billing');

-- Update products RLS so managing Products inside Agentes always succeeds
DROP POLICY IF EXISTS products_plano_ins ON public.products;
DROP POLICY IF EXISTS products_plano_upd ON public.products;
DROP POLICY IF EXISTS products_plano_del ON public.products;

CREATE POLICY products_plano_ins ON public.products
  FOR INSERT TO public
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY products_plano_upd ON public.products
  FOR UPDATE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text))
  WITH CHECK (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

CREATE POLICY products_plano_del ON public.products
  FOR DELETE TO public
  USING (page_liberada(tenant_id, 'agentes'::text) OR page_liberada(tenant_id, 'assistente'::text));

-- 6. Auto-cooling function for leads without purchase after dias_esfriar days of inactivity
CREATE OR REPLACE FUNCTION public.refresh_cold_leads(p_tenant_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer := 0;
BEGIN
  WITH to_cool AS (
    SELECT c.id
    FROM public.contacts c
    LEFT JOIN public.pipeline_stages ps
      ON ps.id = c.stage_id AND ps.tenant_id = c.tenant_id
    WHERE c.tenant_id = p_tenant_id
      AND coalesce(c.comprou, false) = false
      AND c.ultima_msg_em IS NOT NULL
      AND coalesce(ps.tipo, 'aberto') <> 'ganho'
      AND coalesce(c.lead_temperature, 'morno') <> 'frio'
      AND c.ultima_msg_em < now() - make_interval(days => greatest(1, coalesce(ps.dias_esfriar, 7)))
  )
  UPDATE public.contacts c
  SET
    lead_temperature = 'frio',
    tags = array_append(
      array_remove(array_remove(array_remove(coalesce(c.tags, ARRAY[]::text[]), 'temp:quente'), 'temp:morno'), 'temp:frio'),
      'temp:frio'
    )
  FROM to_cool
  WHERE c.id = to_cool.id;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_cold_leads(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_cold_leads(uuid) TO service_role;
