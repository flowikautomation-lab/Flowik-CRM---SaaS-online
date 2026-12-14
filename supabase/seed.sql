-- ============================================================================
-- FLOWIK CRM — Live Stripe Commercial Plans Seed
-- Synced with Stripe Live Account (Flowik Automation / acct_1Uk2ZpGLp4Yurzo6)
-- ============================================================================

insert into public.plans (
  name,
  slug,
  description,
  stripe_product_id,
  stripe_price_id,
  currency,
  monthly_price,
  limits,
  features,
  is_active,
  is_recommended
) values
(
  'START',
  'starter',
  'Essential AI-assisted CRM for lean sales teams launching structured lead management.',
  'prod_VoIlhaZJJNNjyt',
  'price_1UmgAcGLp4Yurzo6MtnlLMU1',
  'USD',
  150,
  '{"max_users": 3, "max_leads": 500, "ai_credits_monthly": 500, "automations_enabled": false, "max_pipelines": 1, "support_level": "standard", "stripe_prices": {"monthly": "price_1UmgAcGLp4Yurzo6MtnlLMU1", "annual": "price_1UmgAdGLp4Yurzo6ufl5djHv", "biennial": "price_1UmgAdGLp4Yurzo6XUTOmUav"}}'::jsonb,
  '["Centralized lead capture & inbox", "AI lead scoring & intent summary", "Core sales pipeline management", "Google OAuth & workspace isolation"]'::jsonb,
  true,
  false
),
(
  'PROFESSIONAL',
  'professional',
  'Full AI qualification and automated pipeline orchestration for scaling commercial teams.',
  'prod_VoIl5V6bfKvyzm',
  'price_1UmgAeGLp4Yurzo6eXgKZjb4',
  'USD',
  499,
  '{"max_users": 15, "max_leads": 2000, "ai_credits_monthly": 3000, "automations_enabled": true, "max_pipelines": 5, "support_level": "priority", "stripe_prices": {"monthly": "price_1UmgAeGLp4Yurzo6eXgKZjb4", "annual": "price_1UmgAfGLp4Yurzo6y8PRXv4l", "biennial": "price_1UmgAfGLp4Yurzo6EaBc2WEz"}}'::jsonb,
  '["Everything in Start", "Automated qualification workflows", "Multiple pipelines & custom stages", "Role-based team permissions & priority support"]'::jsonb,
  true,
  true
),
(
  'BUSINESS',
  'business',
  'High-capacity revenue infrastructure for multi-region organizations and large sales floors.',
  'prod_VoIlRDF4Z8KYga',
  'price_1UmgAgGLp4Yurzo6i7pQDGtF',
  'USD',
  1100,
  '{"max_users": 50, "max_leads": 6000, "ai_credits_monthly": 15000, "automations_enabled": true, "max_pipelines": 20, "support_level": "dedicated", "stripe_prices": {"monthly": "price_1UmgAgGLp4Yurzo6i7pQDGtF", "annual": "price_1UmgAgGLp4Yurzo6PNj1s9Mh", "biennial": "price_1UmgAhGLp4Yurzo641zSEJv6"}}'::jsonb,
  '["Everything in Professional", "Expanded AI credit allocation", "Advanced team governance & audit trails", "Dedicated onboarding & priority SLA"]'::jsonb,
  true,
  false
)
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  stripe_product_id = excluded.stripe_product_id,
  stripe_price_id = excluded.stripe_price_id,
  currency = excluded.currency,
  monthly_price = excluded.monthly_price,
  limits = excluded.limits,
  features = excluded.features,
  is_recommended = excluded.is_recommended,
  is_active = excluded.is_active;
