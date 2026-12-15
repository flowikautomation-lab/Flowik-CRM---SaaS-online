import {
  PLAN_CATALOG,
  getPlanPriceForLocale,
  isValidBillingInterval,
  isValidPlanSlug,
  normalizePlanSlug,
  toDbPlanSlug,
  type BillingInterval,
  type CanonicalPlanSlug,
  type CurrencyPriceSet,
} from "@config/plans";
import type { Plan, PlanSlug, SupportedCurrency } from "@/types/saas";

export {
  PLAN_CATALOG,
  getPlanPriceForLocale,
  isValidBillingInterval,
  isValidPlanSlug,
  normalizePlanSlug,
  toDbPlanSlug,
  type BillingInterval,
  type CanonicalPlanSlug,
  type CurrencyPriceSet,
};

export interface PlanPricingTier {
  name: string;
  maxLeads: number;
  trialDays: number;
  stripeProductId: string;
  stripePrices: Record<BillingInterval, string>;
  prices: Record<SupportedCurrency, CurrencyPriceSet>;
}

function mapDefinitionToTier(slug: CanonicalPlanSlug): PlanPricingTier {
  const def = PLAN_CATALOG[slug];
  return {
    name: def.displayName,
    maxLeads: def.limits.maxLeadsPerMonth,
    trialDays: 3,
    stripeProductId: def.stripeProductId,
    stripePrices: def.stripePrices,
    prices: def.prices,
  };
}

export const PLAN_PRICING_MATRIX: Record<
  "starter" | "professional" | "business",
  PlanPricingTier
> = {
  starter: mapDefinitionToTier("start"),
  professional: mapDefinitionToTier("professional"),
  business: mapDefinitionToTier("business"),
};

export const PLAN_ORDER: Record<"start" | "starter" | "professional" | "business", number> = {
  start: 0,
  starter: 0,
  professional: 1,
  business: 2,
};

export const DEFAULT_CONFIGURABLE_PLANS: Plan[] = [
  {
    id: "starter",
    name: PLAN_CATALOG.start.displayName,
    slug: "starter",
    description: "Your first AI sales assistant. It answers leads while you sleep.",
    stripe_product_id: PLAN_CATALOG.start.stripeProductId,
    stripe_price_id: PLAN_CATALOG.start.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_CATALOG.start.prices.USD.monthly,
    limits: {
      max_users: PLAN_CATALOG.start.limits.maxUsers,
      max_leads: PLAN_CATALOG.start.limits.maxLeadsPerMonth,
      ai_credits_monthly: PLAN_CATALOG.start.limits.aiCreditsMonthly,
      automations_enabled: PLAN_CATALOG.start.limits.automationsEnabled,
      max_pipelines: PLAN_CATALOG.start.limits.maxPipelines,
      max_whatsapp_numbers: PLAN_CATALOG.start.limits.maxWhatsappNumbers,
      custom_stages: PLAN_CATALOG.start.limits.customStages,
      rbac_mode: PLAN_CATALOG.start.limits.rbacMode,
      support_level: PLAN_CATALOG.start.limits.supportLevel,
      stripe_prices: PLAN_CATALOG.start.stripePrices,
    },
    features: [
      "AI answers every new lead on WhatsApp, day and night",
      "Understands text, voice notes, images and PDFs",
      "Lead score (hot, warm, cold) and intent summary",
      "One shared inbox for the whole team",
      "Sales pipeline with drag-and-drop stages",
      "One-click handoff to a human, with full chat history",
      "Teach the AI your business with FAQs and documents",
      "Google sign-in and an isolated workspace",
      "Standard support (reply within 1 business day)",
    ],
    is_active: true,
    is_recommended: false,
  },
  {
    id: "professional",
    name: PLAN_CATALOG.professional.displayName,
    slug: "professional",
    description:
      "Everything in Start, plus automation that moves leads forward without you.",
    stripe_product_id: PLAN_CATALOG.professional.stripeProductId,
    stripe_price_id: PLAN_CATALOG.professional.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_CATALOG.professional.prices.USD.monthly,
    limits: {
      max_users: PLAN_CATALOG.professional.limits.maxUsers,
      max_leads: PLAN_CATALOG.professional.limits.maxLeadsPerMonth,
      ai_credits_monthly: PLAN_CATALOG.professional.limits.aiCreditsMonthly,
      automations_enabled: PLAN_CATALOG.professional.limits.automationsEnabled,
      max_pipelines: PLAN_CATALOG.professional.limits.maxPipelines,
      max_whatsapp_numbers: PLAN_CATALOG.professional.limits.maxWhatsappNumbers,
      custom_stages: PLAN_CATALOG.professional.limits.customStages,
      rbac_mode: PLAN_CATALOG.professional.limits.rbacMode,
      support_level: PLAN_CATALOG.professional.limits.supportLevel,
      stripe_prices: PLAN_CATALOG.professional.stripePrices,
    },
    features: [
      "Everything in Start",
      "Automated qualification flows: the AI asks, scores and routes",
      "Multiple pipelines and custom stages",
      "Business-hours rules: AI after hours, your team by day",
      "AI Assistant for your CRM: ask \"who needs attention today?\" and get suggestions to improve your funnel",
      "Roles and permissions for up to 15 teammates",
      "Weekly performance report (leads, response time, conversion)",
      "Priority support (first response within 4 business hours)",
    ],
    is_active: true,
    is_recommended: true,
  },
  {
    id: "business",
    name: PLAN_CATALOG.business.displayName,
    slug: "business",
    description: "Everything in Professional, built for large teams and multiple regions.",
    stripe_product_id: PLAN_CATALOG.business.stripeProductId,
    stripe_price_id: PLAN_CATALOG.business.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_CATALOG.business.prices.USD.monthly,
    limits: {
      max_users: PLAN_CATALOG.business.limits.maxUsers,
      max_leads: PLAN_CATALOG.business.limits.maxLeadsPerMonth,
      ai_credits_monthly: PLAN_CATALOG.business.limits.aiCreditsMonthly,
      automations_enabled: PLAN_CATALOG.business.limits.automationsEnabled,
      max_pipelines: PLAN_CATALOG.business.limits.maxPipelines,
      max_whatsapp_numbers: PLAN_CATALOG.business.limits.maxWhatsappNumbers,
      custom_stages: PLAN_CATALOG.business.limits.customStages,
      rbac_mode: PLAN_CATALOG.business.limits.rbacMode,
      support_level: PLAN_CATALOG.business.limits.supportLevel,
      stripe_prices: PLAN_CATALOG.business.stripePrices,
    },
    features: [
      "Everything in Professional",
      "Capacity for 6,000 leads, 50 seats and 15,000 AI credits per month",
      "Multilingual AI for multi-region operations",
      "Audit trail: who did what, and when",
      "Advanced team governance and custom reports (CSV/JSON export)",
      "Dedicated onboarding with a specialist",
      "Priority SLA (critical issues: first response within 1 business hour)",
      "Help with security questionnaires and data processing agreements (DPA)",
    ],
    is_active: true,
    is_recommended: false,
  },
];

export function hydratePlanWithOfficialPricing(plan: Plan): Plan {
  if (!isValidPlanSlug(plan.slug)) return plan;
  const canonical = normalizePlanSlug(plan.slug) ?? "start";
  const def = PLAN_CATALOG[canonical];
  return {
    ...plan,
    name: def.displayName,
    currency: plan.currency || "USD",
    monthly_price: plan.monthly_price ?? def.prices.USD.monthly,
    stripe_product_id: plan.stripe_product_id ?? def.stripeProductId,
    stripe_price_id: plan.stripe_price_id ?? def.stripePrices.monthly,
    limits: {
      ...plan.limits,
      max_users: def.limits.maxUsers,
      max_leads: def.limits.maxLeadsPerMonth,
      ai_credits_monthly: def.limits.aiCreditsMonthly,
      automations_enabled: def.limits.automationsEnabled,
      max_pipelines: def.limits.maxPipelines,
      max_whatsapp_numbers: def.limits.maxWhatsappNumbers,
      custom_stages: def.limits.customStages,
      rbac_mode: def.limits.rbacMode,
      support_level: def.limits.supportLevel,
      stripe_prices: {
        ...def.stripePrices,
        ...(plan.limits?.stripe_prices ?? {}),
      },
    },
  };
}
