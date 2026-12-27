-- Migration 202612270004: 2-tier Affiliate tree (20% + 5%), LGPD terms audit, and Flowik Plaques claims

ALTER TABLE public.affiliate_profiles
  ADD COLUMN IF NOT EXISTS parent_affiliate_id uuid REFERENCES public.affiliate_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tier2_commission_rate_bps integer NOT NULL DEFAULT 500 CHECK (tier2_commission_rate_bps >= 0 AND tier2_commission_rate_bps <= 5000),
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS document_number text,
  ADD COLUMN IF NOT EXISTS whatsapp text,
  ADD COLUMN IF NOT EXISTS instagram_or_channel text,
  ADD COLUMN IF NOT EXISTS terms_version text,
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_accepted_ip text,
  ADD COLUMN IF NOT EXISTS terms_accepted_user_agent text;

CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_parent
  ON public.affiliate_profiles (parent_affiliate_id)
  WHERE parent_affiliate_id IS NOT NULL;

ALTER TABLE public.affiliate_commissions
  ADD COLUMN IF NOT EXISTS tier smallint NOT NULL DEFAULT 1 CHECK (tier IN (1, 2));

ALTER TABLE public.affiliate_commissions
  DROP CONSTRAINT IF EXISTS affiliate_commissions_stripe_event_id_key;

DROP INDEX IF EXISTS idx_affiliate_commissions_event_aff_tier;
CREATE UNIQUE INDEX idx_affiliate_commissions_event_aff_tier
  ON public.affiliate_commissions (stripe_event_id, affiliate_id, tier);

CREATE TABLE IF NOT EXISTS public.affiliate_reward_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_profiles(id) ON DELETE CASCADE,
  milestone_slug text NOT NULL CHECK (milestone_slug IN ('plaque_25', 'plaque_50', 'plaque_100')),
  recipient_name text NOT NULL,
  shipping_address text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'in_production', 'shipped', 'delivered')),
  tracking_code text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (affiliate_id, milestone_slug)
);

CREATE INDEX IF NOT EXISTS idx_affiliate_reward_claims_affiliate
  ON public.affiliate_reward_claims (affiliate_id);

DROP TRIGGER IF EXISTS affiliate_reward_claims_updated_at ON public.affiliate_reward_claims;
CREATE TRIGGER affiliate_reward_claims_updated_at
  BEFORE UPDATE ON public.affiliate_reward_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_reward_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.affiliate_reward_claims FROM anon;

DROP POLICY IF EXISTS affiliate_reward_claims_super_admin_all ON public.affiliate_reward_claims;
CREATE POLICY affiliate_reward_claims_super_admin_all
  ON public.affiliate_reward_claims FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS affiliate_reward_claims_own_select ON public.affiliate_reward_claims;
CREATE POLICY affiliate_reward_claims_own_select
  ON public.affiliate_reward_claims FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.affiliate_profiles ap
      WHERE ap.id = affiliate_reward_claims.affiliate_id
        AND ap.user_id = (SELECT auth.uid())
    )
  );
