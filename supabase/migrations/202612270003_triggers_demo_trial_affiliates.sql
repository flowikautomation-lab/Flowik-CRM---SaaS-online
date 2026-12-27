-- Etapa 1: Corrigir triggers updated_at em 9 tabelas + demo_bookings + trial_fingerprints + programa de associados + advisory_promo_seen_at

-- 1) Rebind BEFORE UPDATE triggers on the 9 tables that have updated_at (and NO atualizado_em)
DROP TRIGGER IF EXISTS email_campaigns_updated_at ON public.email_campaigns;
CREATE TRIGGER email_campaigns_updated_at
  BEFORE UPDATE ON public.email_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS email_domains_updated_at ON public.email_domains;
CREATE TRIGGER email_domains_updated_at
  BEFORE UPDATE ON public.email_domains
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS email_templates_updated_at ON public.email_templates;
CREATE TRIGGER email_templates_updated_at
  BEFORE UPDATE ON public.email_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS email_threads_updated_at ON public.email_threads;
CREATE TRIGGER email_threads_updated_at
  BEFORE UPDATE ON public.email_threads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS google_business_profiles_updated_at ON public.google_business_profiles;
CREATE TRIGGER google_business_profiles_updated_at
  BEFORE UPDATE ON public.google_business_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS google_business_reviews_updated_at ON public.google_business_reviews;
CREATE TRIGGER google_business_reviews_updated_at
  BEFORE UPDATE ON public.google_business_reviews
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS offer_stages_updated_at ON public.offer_stages;
CREATE TRIGGER offer_stages_updated_at
  BEFORE UPDATE ON public.offer_stages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS offers_updated_at ON public.offers;
CREATE TRIGGER offers_updated_at
  BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS social_automation_rules_updated_at ON public.social_automation_rules;
CREATE TRIGGER social_automation_rules_updated_at
  BEFORE UPDATE ON public.social_automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2) One-time post-onboarding/post-tour advisory promo flag
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS advisory_promo_seen_at timestamptz;

-- 3) Anti-abuse trial fingerprints (service_role only)
CREATE TABLE IF NOT EXISTS public.trial_fingerprints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text,
  device_hash text,
  email_hash text,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  source text NOT NULL DEFAULT 'signup',
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_trial_fingerprints_ip_hash ON public.trial_fingerprints (ip_hash) WHERE ip_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_trial_fingerprints_device_hash ON public.trial_fingerprints (device_hash) WHERE device_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_trial_fingerprints_email_hash ON public.trial_fingerprints (email_hash) WHERE email_hash IS NOT NULL;

ALTER TABLE public.trial_fingerprints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.trial_fingerprints FROM anon, authenticated;

-- 4) Demo bookings from Landing Page & one-time CRM Advisory Promo
CREATE TABLE IF NOT EXISTS public.demo_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  email text,
  company_name text NOT NULL,
  role text NOT NULL,
  niche text NOT NULL,
  pain_point text NOT NULL,
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  google_event_id text,
  google_event_link text,
  source text NOT NULL DEFAULT 'landing_page' CHECK (source IN ('landing_page', 'crm_advisory_promo')),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  whatsapp_notified_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_demo_bookings_scheduled_start ON public.demo_bookings (scheduled_start);
CREATE INDEX IF NOT EXISTS idx_demo_bookings_status ON public.demo_bookings (status);

DROP TRIGGER IF EXISTS demo_bookings_updated_at ON public.demo_bookings;
CREATE TRIGGER demo_bookings_updated_at
  BEFORE UPDATE ON public.demo_bookings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.demo_bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.demo_bookings FROM anon;

DROP POLICY IF EXISTS demo_bookings_super_admin_select ON public.demo_bookings;
CREATE POLICY demo_bookings_super_admin_select
  ON public.demo_bookings FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS demo_bookings_super_admin_update ON public.demo_bookings;
CREATE POLICY demo_bookings_super_admin_update
  ON public.demo_bookings FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 5) Affiliate / Associados program (strictly multi-tenant)
CREATE TABLE IF NOT EXISTS public.affiliate_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  referral_code text NOT NULL UNIQUE,
  commission_rate_bps integer NOT NULL DEFAULT 2000 CHECK (commission_rate_bps >= 0 AND commission_rate_bps <= 10000),
  pix_key text,
  pix_key_type text CHECK (pix_key_type IS NULL OR pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'suspended')),
  total_clicks integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_org ON public.affiliate_profiles (organization_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_code ON public.affiliate_profiles (referral_code);

DROP TRIGGER IF EXISTS affiliate_profiles_updated_at ON public.affiliate_profiles;
CREATE TRIGGER affiliate_profiles_updated_at
  BEFORE UPDATE ON public.affiliate_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.affiliate_profiles FROM anon;

DROP POLICY IF EXISTS affiliate_profiles_super_admin_all ON public.affiliate_profiles;
CREATE POLICY affiliate_profiles_super_admin_all
  ON public.affiliate_profiles FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS affiliate_profiles_own_select ON public.affiliate_profiles;
CREATE POLICY affiliate_profiles_own_select
  ON public.affiliate_profiles FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS public.affiliate_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_profiles(id) ON DELETE CASCADE,
  referred_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  referred_organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  referral_code text NOT NULL,
  status text NOT NULL DEFAULT 'signed_up' CHECK (status IN ('clicked', 'signed_up', 'trialing', 'converted', 'refunded')),
  source_url text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_affiliate ON public.affiliate_referrals (affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_referrals_org ON public.affiliate_referrals (referred_organization_id) WHERE referred_organization_id IS NOT NULL;

DROP TRIGGER IF EXISTS affiliate_referrals_updated_at ON public.affiliate_referrals;
CREATE TRIGGER affiliate_referrals_updated_at
  BEFORE UPDATE ON public.affiliate_referrals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_referrals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.affiliate_referrals FROM anon, authenticated;

DROP POLICY IF EXISTS affiliate_referrals_super_admin_all ON public.affiliate_referrals;
CREATE POLICY affiliate_referrals_super_admin_all
  ON public.affiliate_referrals FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TABLE IF NOT EXISTS public.affiliate_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_profiles(id) ON DELETE CASCADE,
  referral_id uuid REFERENCES public.affiliate_referrals(id) ON DELETE SET NULL,
  stripe_event_id text NOT NULL UNIQUE,
  stripe_object_id text,
  plan_slug text,
  currency text NOT NULL DEFAULT 'brl',
  sale_amount_cents integer NOT NULL CHECK (sale_amount_cents >= 0),
  commission_rate_bps integer NOT NULL CHECK (commission_rate_bps >= 0 AND commission_rate_bps <= 10000),
  commission_amount_cents integer NOT NULL CHECK (commission_amount_cents >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'paid', 'cancelled')),
  available_at timestamptz NOT NULL DEFAULT (timezone('utc', now()) + interval '14 days'),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_affiliate ON public.affiliate_commissions (affiliate_id);
CREATE INDEX IF NOT EXISTS idx_affiliate_commissions_status ON public.affiliate_commissions (status);

DROP TRIGGER IF EXISTS affiliate_commissions_updated_at ON public.affiliate_commissions;
CREATE TRIGGER affiliate_commissions_updated_at
  BEFORE UPDATE ON public.affiliate_commissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_commissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.affiliate_commissions FROM anon;

DROP POLICY IF EXISTS affiliate_commissions_super_admin_all ON public.affiliate_commissions;
CREATE POLICY affiliate_commissions_super_admin_all
  ON public.affiliate_commissions FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS affiliate_commissions_own_select ON public.affiliate_commissions;
CREATE POLICY affiliate_commissions_own_select
  ON public.affiliate_commissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.affiliate_profiles ap
      WHERE ap.id = affiliate_commissions.affiliate_id
        AND ap.user_id = (SELECT auth.uid())
    )
  );

CREATE TABLE IF NOT EXISTS public.affiliate_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.affiliate_profiles(id) ON DELETE CASCADE,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'brl',
  pix_key text NOT NULL,
  pix_key_type text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'processing', 'paid', 'rejected')),
  notes text,
  requested_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_affiliate_payouts_affiliate ON public.affiliate_payouts (affiliate_id);

DROP TRIGGER IF EXISTS affiliate_payouts_updated_at ON public.affiliate_payouts;
CREATE TRIGGER affiliate_payouts_updated_at
  BEFORE UPDATE ON public.affiliate_payouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.affiliate_payouts FROM anon;

DROP POLICY IF EXISTS affiliate_payouts_super_admin_all ON public.affiliate_payouts;
CREATE POLICY affiliate_payouts_super_admin_all
  ON public.affiliate_payouts FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS affiliate_payouts_own_select ON public.affiliate_payouts;
CREATE POLICY affiliate_payouts_own_select
  ON public.affiliate_payouts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.affiliate_profiles ap
      WHERE ap.id = affiliate_payouts.affiliate_id
        AND ap.user_id = (SELECT auth.uid())
    )
  );

-- 6) Atomic click counter RPC (service_role only)
CREATE OR REPLACE FUNCTION public.increment_affiliate_clicks(p_referral_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated boolean := false;
BEGIN
  UPDATE public.affiliate_profiles
  SET total_clicks = total_clicks + 1,
      updated_at = timezone('utc', now())
  WHERE referral_code = upper(trim(p_referral_code))
    AND status = 'active';
  v_updated := FOUND;
  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_affiliate_clicks(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_affiliate_clicks(text) TO service_role;

-- 7) Register 'associados' in app_pages (paid plans only)
INSERT INTO public.app_pages (slug, nome, ordem, trial_liberado, titulo_bloqueio, descricao, beneficios)
VALUES (
  'associados',
  'Associados',
  19,
  false,
  'Programa de Associados Flowik',
  'Indique o Flowik CRM com seu link exclusivo e receba comissões recorrentes de 20% por cada venda confirmada via Stripe, com painel em tempo real e saque via PIX.',
  '["Link exclusivo de indicação com rastreio automático por cookie","Comissão de 20% creditada automaticamente a cada venda confirmada","Acompanhamento de cliques, cadastros e conversões em tempo real","Solicitação de saque via PIX direto pelo painel"]'::jsonb
)
ON CONFLICT (slug) DO UPDATE SET
  nome = EXCLUDED.nome,
  ordem = EXCLUDED.ordem,
  trial_liberado = EXCLUDED.trial_liberado,
  titulo_bloqueio = EXCLUDED.titulo_bloqueio,
  descricao = EXCLUDED.descricao,
  beneficios = EXCLUDED.beneficios;
