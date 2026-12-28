-- Add shipping address on affiliate_profiles for physical plaque shipping,
-- payment receipt attachment fields on affiliate_payouts for Super Admin,
-- private storage bucket for payout receipts, and Google Meu Negócio page entry.

ALTER TABLE public.affiliate_profiles
  ADD COLUMN IF NOT EXISTS shipping_address text;

ALTER TABLE public.affiliate_payouts
  ADD COLUMN IF NOT EXISTS receipt_url text,
  ADD COLUMN IF NOT EXISTS receipt_name text;

INSERT INTO public.app_pages (slug, nome, trial_liberado, ordem)
VALUES ('google-meu-negocio', 'Google Meu Negócio', false, 12)
ON CONFLICT (slug) DO UPDATE
  SET nome = EXCLUDED.nome,
      ordem = EXCLUDED.ordem;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'affiliate-receipts',
  'affiliate-receipts',
  false,
  10485760,
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;
