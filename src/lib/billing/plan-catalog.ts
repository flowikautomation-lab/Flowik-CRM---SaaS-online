import { getCurrencyForLocale } from "@/i18n/config";
import type { Locale, Plan, PlanSlug, SupportedCurrency } from "@/types/saas";

export type BillingInterval = "monthly" | "annual" | "biennial";

export interface CurrencyPriceSet {
  monthly: number;
  annualTotal: number;
  annualMonthly: number;
  biennialTotal: number;
  biennialMonthly: number;
}

export interface PlanPricingTier {
  name: string;
  maxLeads: number;
  trialDays: number;
  stripeProductId: string;
  stripePrices: Record<BillingInterval, string>;
  prices: Record<SupportedCurrency, CurrencyPriceSet>;
}

export const PLAN_PRICING_MATRIX: Record<PlanSlug, PlanPricingTier> = {
  starter: {
    name: "START",
    maxLeads: 500,
    trialDays: 3,
    stripeProductId: "prod_VoIlhaZJJNNjyt",
    stripePrices: {
      monthly: "price_1UmgAcGLp4Yurzo6MtnlLMU1",
      annual: "price_1UmgAdGLp4Yurzo6ufl5djHv",
      biennial: "price_1UmgAdGLp4Yurzo6XUTOmUav",
    },
    prices: {
      USD: {
        monthly: 150,
        annualTotal: 1500,
        annualMonthly: 125,
        biennialTotal: 2880,
        biennialMonthly: 120,
      },
      BRL: {
        monthly: 825,
        annualTotal: 8250,
        annualMonthly: 688,
        biennialTotal: 15840,
        biennialMonthly: 660,
      },
      EUR: {
        monthly: 138,
        annualTotal: 1380,
        annualMonthly: 115,
        biennialTotal: 2650,
        biennialMonthly: 110,
      },
    },
  },
  professional: {
    name: "PROFESSIONAL",
    maxLeads: 2000,
    trialDays: 3,
    stripeProductId: "prod_VoIl5V6bfKvyzm",
    stripePrices: {
      monthly: "price_1UmgAeGLp4Yurzo6eXgKZjb4",
      annual: "price_1UmgAfGLp4Yurzo6y8PRXv4l",
      biennial: "price_1UmgAfGLp4Yurzo6EaBc2WEz",
    },
    prices: {
      USD: {
        monthly: 499,
        annualTotal: 4990,
        annualMonthly: 416,
        biennialTotal: 9580,
        biennialMonthly: 399,
      },
      BRL: {
        monthly: 2745,
        annualTotal: 27445,
        annualMonthly: 2287,
        biennialTotal: 52690,
        biennialMonthly: 2195,
      },
      EUR: {
        monthly: 459,
        annualTotal: 4591,
        annualMonthly: 383,
        biennialTotal: 8814,
        biennialMonthly: 367,
      },
    },
  },
  business: {
    name: "BUSINESS",
    maxLeads: 6000,
    trialDays: 3,
    stripeProductId: "prod_VoIlRDF4Z8KYga",
    stripePrices: {
      monthly: "price_1UmgAgGLp4Yurzo6i7pQDGtF",
      annual: "price_1UmgAgGLp4Yurzo6PNj1s9Mh",
      biennial: "price_1UmgAhGLp4Yurzo641zSEJv6",
    },
    prices: {
      USD: {
        monthly: 1100,
        annualTotal: 11000,
        annualMonthly: 917,
        biennialTotal: 21120,
        biennialMonthly: 880,
      },
      BRL: {
        monthly: 6050,
        annualTotal: 60500,
        annualMonthly: 5042,
        biennialTotal: 116160,
        biennialMonthly: 4840,
      },
      EUR: {
        monthly: 1012,
        annualTotal: 10120,
        annualMonthly: 843,
        biennialTotal: 19430,
        biennialMonthly: 810,
      },
    },
  },
};

export const PLAN_ORDER: Record<PlanSlug, number> = {
  starter: 0,
  professional: 1,
  business: 2,
};

export const DEFAULT_CONFIGURABLE_PLANS: Plan[] = [
  {
    id: "starter",
    name: "START",
    slug: "starter",
    description:
      "Your first AI sales assistant. It answers leads while you sleep.",
    stripe_product_id: PLAN_PRICING_MATRIX.starter.stripeProductId,
    stripe_price_id: PLAN_PRICING_MATRIX.starter.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_PRICING_MATRIX.starter.prices.USD.monthly,
    limits: {
      max_users: 3,
      max_leads: PLAN_PRICING_MATRIX.starter.maxLeads,
      ai_credits_monthly: 500,
      automations_enabled: false,
      max_pipelines: 1,
      support_level: "standard",
      stripe_prices: PLAN_PRICING_MATRIX.starter.stripePrices,
    },
    features: [
      "AI answers and qualifies every new lead on WhatsApp, SMS and calls, day and night",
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
    name: "PROFESSIONAL",
    slug: "professional",
    description:
      "Everything in Start, plus automation that moves leads forward without you.",
    stripe_product_id: PLAN_PRICING_MATRIX.professional.stripeProductId,
    stripe_price_id: PLAN_PRICING_MATRIX.professional.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_PRICING_MATRIX.professional.prices.USD.monthly,
    limits: {
      max_users: 15,
      max_leads: PLAN_PRICING_MATRIX.professional.maxLeads,
      ai_credits_monthly: 3000,
      automations_enabled: true,
      max_pipelines: 5,
      support_level: "priority",
      stripe_prices: PLAN_PRICING_MATRIX.professional.stripePrices,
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
    name: "BUSINESS",
    slug: "business",
    description:
      "Everything in Professional, built for large teams and multiple regions.",
    stripe_product_id: PLAN_PRICING_MATRIX.business.stripeProductId,
    stripe_price_id: PLAN_PRICING_MATRIX.business.stripePrices.monthly,
    currency: "USD",
    monthly_price: PLAN_PRICING_MATRIX.business.prices.USD.monthly,
    limits: {
      max_users: 50,
      max_leads: PLAN_PRICING_MATRIX.business.maxLeads,
      ai_credits_monthly: 15000,
      automations_enabled: true,
      max_pipelines: 20,
      support_level: "dedicated",
      stripe_prices: PLAN_PRICING_MATRIX.business.stripePrices,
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

export function isValidPlanSlug(slug: string | null | undefined): slug is PlanSlug {
  return slug === "starter" || slug === "professional" || slug === "business";
}

export function isValidBillingInterval(
  interval: string | null | undefined
): interval is BillingInterval {
  return interval === "monthly" || interval === "annual" || interval === "biennial";
}

export function getPlanPriceForLocale(
  slug: PlanSlug,
  interval: BillingInterval,
  locale: Locale
): {
  currency: SupportedCurrency;
  monthlyEquivalent: number;
  totalAmount: number;
  lookupKey: string;
  trialDays: number;
} {
  const currency = getCurrencyForLocale(locale);
  const tier = PLAN_PRICING_MATRIX[slug];
  const priceSet = tier.prices[currency];

  const monthlyEquivalent =
    interval === "annual"
      ? priceSet.annualMonthly
      : interval === "biennial"
      ? priceSet.biennialMonthly
      : priceSet.monthly;

  const totalAmount =
    interval === "annual"
      ? priceSet.annualTotal
      : interval === "biennial"
      ? priceSet.biennialTotal
      : priceSet.monthly;

  return {
    currency,
    monthlyEquivalent,
    totalAmount,
    lookupKey: `flowik_${slug}_${interval}`,
    trialDays: tier.trialDays,
  };
}

export function hydratePlanWithOfficialPricing(plan: Plan): Plan {
  if (!isValidPlanSlug(plan.slug)) return plan;
  const official = PLAN_PRICING_MATRIX[plan.slug];
  return {
    ...plan,
    name: official.name,
    currency: plan.currency || "USD",
    monthly_price: plan.monthly_price ?? official.prices.USD.monthly,
    stripe_product_id: plan.stripe_product_id ?? official.stripeProductId,
    stripe_price_id: plan.stripe_price_id ?? official.stripePrices.monthly,
    limits: {
      ...plan.limits,
      max_leads: official.maxLeads,
      stripe_prices: {
        ...official.stripePrices,
        ...(plan.limits?.stripe_prices ?? {}),
      },
    },
  };
}
