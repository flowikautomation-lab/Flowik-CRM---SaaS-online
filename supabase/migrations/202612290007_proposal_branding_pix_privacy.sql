-- Proposal branding, Pix/payment settings, custom slug, AI consent and payment verification handoff
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS payment_settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS proposal_settings jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.proposals
  ADD COLUMN IF NOT EXISTS custom_slug text,
  ADD COLUMN IF NOT EXISTS allow_discount boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS branding jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pix_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS accepted_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS idx_proposals_custom_slug
  ON public.proposals(custom_slug)
  WHERE custom_slug IS NOT NULL;
