import { getCurrencyForLocale } from "@/i18n/config";
import type { Locale, OrganizationRole, SupportedCurrency } from "@/types/saas";

export type CanonicalPlanSlug = "start" | "professional" | "business";
export type AnyPlanSlug = CanonicalPlanSlug | "starter";
export type BillingInterval = "monthly" | "annual" | "biennial";
export type FeatureStatus = "enabled" | "coming_soon";
export type RbacMode = "basic" | "full" | "full_audit";

export type CreditActionType =
  | "text"
  | "image"
  | "audio"
  | "pdf"
  | "assistant_question";

export const AI_CREDIT_COSTS: Record<CreditActionType, number> = {
  text: 1,
  image: 2,
  audio: 3,
  pdf: 5,
  assistant_question: 2,
} as const;

export const ASSISTANT_WEEKLY_CHAR_LIMITS = {
  trial: 1000,
  start: 5000,
  professional: 25000,
  business: 100000,
} as const;

export function getAssistantWeeklyCharLimit(
  planSlug: string | null | undefined,
  isTrialing: boolean
): number {
  if (isTrialing) return ASSISTANT_WEEKLY_CHAR_LIMITS.trial;
  const canonical = normalizePlanSlug(planSlug);
  if (!canonical) return ASSISTANT_WEEKLY_CHAR_LIMITS.trial;
  return ASSISTANT_WEEKLY_CHAR_LIMITS[canonical];
}

export const TRIAL_MAX_INVITES = 2;

export const TRIAL_LIMITS = {
  durationDays: 3,
  maxAiCredits: 50,
  maxLeads: 50,
  maxWhatsappMessages: 50,
  maxUsers: 3, // 1 owner + up to 2 invited members
  maxInvites: TRIAL_MAX_INVITES,
  maxPipelines: 1,
  maxWhatsappNumbers: 1,
  onExpireMode: "read_only" as const,
};

export interface CurrencyPriceSet {
  monthly: number;
  annualTotal: number;
  annualMonthly: number;
  biennialTotal: number;
  biennialMonthly: number;
}

export interface PlanDefinition {
  slug: CanonicalPlanSlug;
  dbSlug: "starter" | "professional" | "business";
  order: number;
  displayName: string;
  limits: {
    maxLeadsPerMonth: number;
    maxUsers: number;
    aiCreditsMonthly: number;
    maxPipelines: number | null; // null = multiple / unlimited
    customStages: boolean;
    maxWhatsappNumbers: number;
    rbacMode: RbacMode;
    allowedRoles: readonly OrganizationRole[];
    automationsEnabled: boolean;
    maxRpm: number;
    maxConcurrentRequests: number;
    supportLevel: "standard" | "priority" | "dedicated";
    supportSla: string;
  };
  stripeProductId: string;
  stripePrices: Record<BillingInterval, string>;
  prices: Record<SupportedCurrency, CurrencyPriceSet>;
}

export const PLAN_CATALOG: Record<CanonicalPlanSlug, PlanDefinition> = {
  start: {
    slug: "start",
    dbSlug: "starter",
    order: 1,
    displayName: "START",
    limits: {
      maxLeadsPerMonth: 500,
      maxUsers: 3,
      aiCreditsMonthly: 500,
      maxPipelines: 1,
      customStages: false,
      maxWhatsappNumbers: 1,
      rbacMode: "basic",
      allowedRoles: ["owner", "member"],
      automationsEnabled: false,
      maxRpm: 30,
      maxConcurrentRequests: 10,
      supportLevel: "standard",
      supportSla: "1 business day",
    },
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
    slug: "professional",
    dbSlug: "professional",
    order: 2,
    displayName: "PROFESSIONAL",
    limits: {
      maxLeadsPerMonth: 2000,
      maxUsers: 15,
      aiCreditsMonthly: 3000,
      maxPipelines: null,
      customStages: true,
      maxWhatsappNumbers: 3,
      rbacMode: "full",
      allowedRoles: ["owner", "admin", "manager", "agent", "viewer"],
      automationsEnabled: true,
      maxRpm: 90,
      maxConcurrentRequests: 30,
      supportLevel: "priority",
      supportSla: "4 business hours",
    },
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
    slug: "business",
    dbSlug: "business",
    order: 3,
    displayName: "BUSINESS",
    limits: {
      maxLeadsPerMonth: 6000,
      maxUsers: 50,
      aiCreditsMonthly: 15000,
      maxPipelines: null,
      customStages: true,
      maxWhatsappNumbers: 10,
      rbacMode: "full_audit",
      allowedRoles: ["owner", "admin", "manager", "agent", "viewer"],
      automationsEnabled: true,
      maxRpm: 240,
      maxConcurrentRequests: 100,
      supportLevel: "dedicated",
      supportSla: "1 business hour",
    },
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
} as const;

export type FeatureKey =
  | "whatsapp_ai_24_7"
  | "multimodal_understanding"
  | "lead_scoring_summary"
  | "shared_inbox"
  | "pipeline_drag_drop"
  | "human_handoff_1click"
  | "knowledge_base"
  | "google_oauth_workspace_isolation"
  | "standard_support"
  | "assistant_questions"
  | "security_settings"
  | "qualification_flows"
  | "multi_pipeline_custom_stages"
  | "business_hours_rules"
  | "assistant_suggestions"
  | "rbac_full"
  | "weekly_reports"
  | "priority_support"
  | "multilingual_ai"
  | "audit_trail"
  | "advanced_governance_exports"
  | "dedicated_onboarding"
  | "priority_sla"
  | "security_dpa_support";

export interface PlanFeatureDefinition {
  key: FeatureKey;
  minimumPlan: CanonicalPlanSlug;
  status: FeatureStatus;
  description: string;
}

export const PLAN_FEATURES: Record<FeatureKey, PlanFeatureDefinition> = {
  // Start (Included in all plans)
  whatsapp_ai_24_7: {
    key: "whatsapp_ai_24_7",
    minimumPlan: "start",
    status: "enabled",
    description: "IA responde 24/7 no WhatsApp",
  },
  multimodal_understanding: {
    key: "multimodal_understanding",
    minimumPlan: "start",
    status: "enabled",
    description: "Compreende texto, áudio, imagem e PDF",
  },
  lead_scoring_summary: {
    key: "lead_scoring_summary",
    minimumPlan: "start",
    status: "enabled",
    description: "Nota do lead (quente, morno, frio) e resumo de intenção",
  },
  shared_inbox: {
    key: "shared_inbox",
    minimumPlan: "start",
    status: "enabled",
    description: "Caixa de entrada compartilhada para a equipe",
  },
  pipeline_drag_drop: {
    key: "pipeline_drag_drop",
    minimumPlan: "start",
    status: "enabled",
    description: "Funil de vendas com arrastar e soltar",
  },
  human_handoff_1click: {
    key: "human_handoff_1click",
    minimumPlan: "start",
    status: "enabled",
    description: "Passagem para humano em 1 clique com histórico",
  },
  knowledge_base: {
    key: "knowledge_base",
    minimumPlan: "start",
    status: "enabled",
    description: "Base de conhecimento com FAQs e documentos",
  },
  google_oauth_workspace_isolation: {
    key: "google_oauth_workspace_isolation",
    minimumPlan: "start",
    status: "enabled",
    description: "Login com Google e ambiente isolado",
  },
  standard_support: {
    key: "standard_support",
    minimumPlan: "start",
    status: "enabled",
    description: "Suporte padrão (até 1 dia útil)",
  },
  assistant_questions: {
    key: "assistant_questions",
    minimumPlan: "start",
    status: "enabled",
    description: "Assistente de IA do CRM em modo perguntas",
  },
  security_settings: {
    key: "security_settings",
    minimumPlan: "start",
    status: "enabled",
    description: "Configurações de segurança, MFA e privacidade",
  },

  // Professional+
  qualification_flows: {
    key: "qualification_flows",
    minimumPlan: "professional",
    status: "enabled",
    description: "Fluxos automáticos de qualificação",
  },
  multi_pipeline_custom_stages: {
    key: "multi_pipeline_custom_stages",
    minimumPlan: "professional",
    status: "enabled",
    description: "Vários funis e etapas personalizadas",
  },
  business_hours_rules: {
    key: "business_hours_rules",
    minimumPlan: "professional",
    status: "enabled",
    description: "Regras de horário comercial",
  },
  assistant_suggestions: {
    key: "assistant_suggestions",
    minimumPlan: "professional",
    status: "enabled",
    description: "Assistente do CRM com sugestões proativas",
  },
  rbac_full: {
    key: "rbac_full",
    minimumPlan: "professional",
    status: "enabled",
    description: "Funções e permissões RBAC para até 15/50 usuários",
  },
  weekly_reports: {
    key: "weekly_reports",
    minimumPlan: "professional",
    status: "enabled",
    description: "Relatório semanal de desempenho",
  },
  priority_support: {
    key: "priority_support",
    minimumPlan: "professional",
    status: "enabled",
    description: "Suporte prioritário (até 4 horas úteis)",
  },

  // Business only
  multilingual_ai: {
    key: "multilingual_ai",
    minimumPlan: "business",
    status: "enabled",
    description: "IA multilíngue para operações multirregionais",
  },
  audit_trail: {
    key: "audit_trail",
    minimumPlan: "business",
    status: "enabled",
    description: "Trilha de auditoria (/audit)",
  },
  advanced_governance_exports: {
    key: "advanced_governance_exports",
    minimumPlan: "business",
    status: "enabled",
    description: "Governança avançada e relatórios personalizados (CSV/JSON)",
  },
  dedicated_onboarding: {
    key: "dedicated_onboarding",
    minimumPlan: "business",
    status: "enabled",
    description: "Onboarding dedicado com especialista",
  },
  priority_sla: {
    key: "priority_sla",
    minimumPlan: "business",
    status: "enabled",
    description: "SLA prioritário (1 hora útil em incidentes críticos)",
  },
  security_dpa_support: {
    key: "security_dpa_support",
    minimumPlan: "business",
    status: "enabled",
    description: "Apoio com questionários de segurança e DPA",
  },
} as const;

export function normalizePlanSlug(rawSlug: string | null | undefined): CanonicalPlanSlug | null {
  if (!rawSlug) return null;
  const cleaned = rawSlug.trim().toLowerCase();
  if (cleaned === "start" || cleaned === "starter") return "start";
  if (cleaned === "professional") return "professional";
  if (cleaned === "business") return "business";
  return null;
}

export function toDbPlanSlug(rawSlug: string | null | undefined): "starter" | "professional" | "business" {
  const canonical = normalizePlanSlug(rawSlug) ?? "start";
  return PLAN_CATALOG[canonical].dbSlug;
}

export function getPlanDefinition(rawSlug: string | null | undefined): PlanDefinition {
  const canonical = normalizePlanSlug(rawSlug) ?? "start";
  return PLAN_CATALOG[canonical];
}

export function planMeetsMinimum(
  currentSlug: string | null | undefined,
  minimumPlan: CanonicalPlanSlug
): boolean {
  const current = normalizePlanSlug(currentSlug);
  if (!current) return false;
  return PLAN_CATALOG[current].order >= PLAN_CATALOG[minimumPlan].order;
}

export function isFeatureEnabledForPlan(
  planSlug: string | null | undefined,
  featureKey: FeatureKey
): { allowed: boolean; status: FeatureStatus; minimumPlan: CanonicalPlanSlug } {
  const feat = PLAN_FEATURES[featureKey];
  if (feat.status === "coming_soon") {
    return { allowed: false, status: "coming_soon", minimumPlan: feat.minimumPlan };
  }
  return {
    allowed: planMeetsMinimum(planSlug, feat.minimumPlan),
    status: "enabled",
    minimumPlan: feat.minimumPlan,
  };
}

export function getEffectiveWorkspaceLimits(params: {
  planSlug: string | null | undefined;
  isTrialing: boolean;
}) {
  const plan = getPlanDefinition(params.planSlug);
  if (params.isTrialing) {
    return {
      maxLeadsPerMonth: TRIAL_LIMITS.maxLeads,
      maxUsers: Math.min(plan.limits.maxUsers, TRIAL_LIMITS.maxUsers),
      aiCreditsMonthly: TRIAL_LIMITS.maxAiCredits,
      maxWhatsappMessages: TRIAL_LIMITS.maxWhatsappMessages,
      maxPipelines: TRIAL_LIMITS.maxPipelines,
      customStages: false,
      maxWhatsappNumbers: TRIAL_LIMITS.maxWhatsappNumbers,
      rbacMode: "basic" as const,
      allowedRoles: ["owner", "member"] as readonly OrganizationRole[],
      automationsEnabled: false,
      maxRpm: 10,
      maxConcurrentRequests: 5,
      supportLevel: "standard" as const,
      supportSla: "1 business day",
    };
  }
  return { ...plan.limits };
}

export function isValidPlanSlug(slug: string | null | undefined): slug is AnyPlanSlug {
  return normalizePlanSlug(slug) !== null;
}

export function isValidBillingInterval(
  interval: string | null | undefined
): interval is BillingInterval {
  return interval === "monthly" || interval === "annual" || interval === "biennial";
}

export function getPlanPriceForLocale(
  slug: AnyPlanSlug,
  interval: BillingInterval,
  locale: Locale
): {
  currency: SupportedCurrency;
  monthlyEquivalent: number;
  totalAmount: number;
  lookupKey: string;
  trialDays: number;
} {
  const canonical = normalizePlanSlug(slug) ?? "start";
  const currency = getCurrencyForLocale(locale);
  const tier = PLAN_CATALOG[canonical];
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
    lookupKey: `flowik_${tier.dbSlug}_${interval}`,
    trialDays: TRIAL_LIMITS.durationDays,
  };
}
