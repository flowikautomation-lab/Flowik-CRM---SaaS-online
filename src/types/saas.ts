import type { AnyPlanSlug, CanonicalPlanSlug, FeatureKey } from "@config/plans";

export type Locale = "en" | "es" | "pt-BR";

export type SupportedCurrency = "USD" | "EUR" | "BRL";

export type OrganizationRole =
  | "owner"
  | "admin"
  | "manager"
  | "agent"
  | "viewer"
  | "member";

export type SubscriptionStatus =
  | "pending"
  | "trialing"
  | "incomplete"
  | "active"
  | "past_due"
  | "paused"
  | "canceled"
  | "unpaid"
  | "incomplete_expired";

export type PlanSlug = AnyPlanSlug;
export type CanonicalPlan = CanonicalPlanSlug;

export interface PlanLimits {
  max_users: number;
  max_leads: number;
  ai_credits_monthly: number;
  automations_enabled: boolean;
  max_pipelines: number | null;
  max_whatsapp_numbers?: number;
  custom_stages?: boolean;
  rbac_mode?: "basic" | "full" | "full_audit";
  support_level: "standard" | "priority" | "dedicated";
  stripe_prices?: {
    monthly?: string;
    annual?: string;
    biennial?: string;
  };
}

export interface Plan {
  id: string;
  name: string;
  slug: PlanSlug;
  description: string;
  stripe_product_id: string | null;
  stripe_price_id: string | null;
  currency: string;
  monthly_price: number | null; // null = configurable placeholder until owner sets final price
  limits: PlanLimits;
  features: string[];
  is_active: boolean;
  is_recommended?: boolean;
}

export interface Profile {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
  preferred_language: Locale;
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  owner_id: string;
  business_segment: string | null;
  team_size: string | null;
  onboarding_completed: boolean;
  onboarding_step: number;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrganizationRole;
  created_at: string;
}

export interface Subscription {
  id: string;
  organization_id: string;
  plan_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  status: SubscriptionStatus;
  trial_ends_at?: string | null;
  read_only_mode?: boolean;
  ai_paused?: boolean;
  ai_paused_reason?: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  created_at: string;
  updated_at: string;
  plan?: Plan;
}

export interface WorkspaceEntitlementsSnapshot {
  organization_id: string;
  plan_slug: CanonicalPlanSlug;
  subscription_status: SubscriptionStatus;
  effective_limits: {
    maxLeadsPerMonth: number;
    maxUsers: number;
    aiCreditsMonthly: number;
    maxPipelines: number | null;
    customStages: boolean;
    maxWhatsappNumbers: number;
    rbacMode: "basic" | "full" | "full_audit";
  };
  enabled_features: FeatureKey[];
  is_trial: boolean;
  read_only: boolean;
  ai_paused: boolean;
  expires_at: string;
}

export type LeadStatus = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";

export interface Lead {
  id: string;
  organization_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company?: string | null;
  source: string;
  status: LeadStatus;
  qualification_score: number;
  ai_summary?: string | null;
  suggested_action?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Pipeline {
  id: string;
  organization_id: string;
  name: string;
  created_at: string;
}

export interface Deal {
  id: string;
  organization_id: string;
  lead_id: string | null;
  pipeline_id: string;
  title?: string;
  stage: string;
  value: number;
  created_at: string;
  updated_at: string;
  lead?: Lead;
}

export interface Activity {
  id: string;
  organization_id: string;
  lead_id: string | null;
  user_id: string | null;
  activity_type: string;
  description: string;
  created_at: string;
}

export interface AIUsage {
  id: string;
  organization_id: string;
  usage_type: string;
  quantity: number;
  created_at: string;
}

export interface AccessVerificationResult {
  hasAccess: boolean;
  isReadOnly?: boolean;
  isTrialing?: boolean;
  aiPaused?: boolean;
  reason:
    | "active_subscription"
    | "trialing_subscription"
    | "unauthenticated"
    | "no_organization"
    | "no_subscription"
    | "payment_required"
    | "trial_expired_read_only"
    | "subscription_past_due"
    | "subscription_paused"
    | "subscription_canceled"
    | "subscription_expired";
  subscriptionStatus: SubscriptionStatus | null;
  requiresCheckout: boolean;
  requiresBillingRecovery: boolean;
  requiresOnboarding: boolean;
}
