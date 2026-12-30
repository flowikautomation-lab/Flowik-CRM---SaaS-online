-- Allow PDF and document attachments inside quick funnels
ALTER TABLE public.quick_funnel_items
  DROP CONSTRAINT IF EXISTS quick_funnel_items_tipo_check;

ALTER TABLE public.quick_funnel_items
  ADD CONSTRAINT quick_funnel_items_tipo_check
  CHECK (tipo = ANY (ARRAY['texto'::text, 'imagem'::text, 'audio'::text, 'pdf'::text, 'documento'::text]));
