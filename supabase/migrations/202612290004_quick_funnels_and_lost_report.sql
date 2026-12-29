-- Quick funnels (disparo manual no Inbox + envio automático pela IA durante qualificação)
CREATE TABLE IF NOT EXISTS public.quick_funnels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  nome text NOT NULL,
  descricao text,
  cor text NOT NULL DEFAULT '#2563EB',
  emoji text NOT NULL DEFAULT '🚀',
  ordem integer NOT NULL DEFAULT 0,
  ai_enabled boolean NOT NULL DEFAULT false,
  ai_trigger_hint text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quick_funnel_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  funnel_id uuid NOT NULL REFERENCES public.quick_funnels(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('texto', 'imagem', 'audio')),
  conteudo text,
  media_url text,
  media_mimetype text,
  file_name text,
  delay_ms integer NOT NULL DEFAULT 800,
  ordem integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quick_funnels_tenant_ordem ON public.quick_funnels (tenant_id, ordem);
CREATE INDEX IF NOT EXISTS idx_quick_funnel_items_funnel_ordem ON public.quick_funnel_items (funnel_id, ordem);
CREATE INDEX IF NOT EXISTS idx_quick_funnel_items_tenant ON public.quick_funnel_items (tenant_id);

DROP TRIGGER IF EXISTS quick_funnels_updated_at ON public.quick_funnels;
CREATE TRIGGER quick_funnels_updated_at
  BEFORE UPDATE ON public.quick_funnels
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.quick_funnels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quick_funnel_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quick_funnels_member_all ON public.quick_funnels;
CREATE POLICY quick_funnels_member_all ON public.quick_funnels
  FOR ALL TO authenticated
  USING (is_member(tenant_id) OR is_super_admin())
  WITH CHECK (is_member(tenant_id) OR is_super_admin());

DROP POLICY IF EXISTS quick_funnel_items_member_all ON public.quick_funnel_items;
CREATE POLICY quick_funnel_items_member_all ON public.quick_funnel_items
  FOR ALL TO authenticated
  USING (is_member(tenant_id) OR is_super_admin())
  WITH CHECK (is_member(tenant_id) OR is_super_admin());

-- Lost-lead AI post-mortem report on contacts
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS relatorio_perda text,
  ADD COLUMN IF NOT EXISTS relatorio_perda_em timestamptz;
