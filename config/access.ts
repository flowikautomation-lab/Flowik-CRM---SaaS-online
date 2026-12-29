import {
  PLAN_CATALOG,
  PLAN_FEATURES,
  normalizePlanSlug,
  planMeetsMinimum,
  type CanonicalPlanSlug,
  type FeatureKey,
} from "./plans";
import type { OrganizationRole, SubscriptionStatus } from "@/types/saas";

export type ResourceKey =
  | "route:/onboarding"
  | "route:/dashboard"
  | "route:/inbox"
  | "route:/leads"
  | "route:/pipeline"
  | "route:/activities"
  | "route:/flows"
  | "route:/assistant"
  | "route:/team"
  | "route:/reports"
  | "route:/audit"
  | "route:/settings/security"
  | "route:/settings/integrations"
  | "route:/usuario"
  | "route:/notificacoes"
  | "route:/integracoes"
  | "route:/billing"
  | "api:notifications:read"
  | "api:offers:outreach:update"
  | "api:leads:read"
  | "api:leads:write"
  | "api:pipelines:create"
  | "api:pipelines:custom_stages"
  | "api:flows:manage"
  | "api:hours:manage"
  | "api:assistant:ask"
  | "api:assistant:suggest"
  | "api:team:read"
  | "api:team:manage"
  | "api:reports:weekly"
  | "api:reports:export"
  | "api:audit:read"
  | "api:audit:export"
  | "api:security:manage"
  | "api:billing:manage"
  | "api:privacy:export"
  | "api:privacy:delete"
  | "api:integrations:read"
  | "api:integrations:manage"
  | "api:whatsapp:read"
  | "api:whatsapp:manage"
  | "api:onboarding:manage";

export interface ResourceRule {
  resource: ResourceKey;
  minimumPlan: CanonicalPlanSlug;
  requiredFeature: FeatureKey;
  allowedRoles: readonly OrganizationRole[];
  isMutation: boolean;
  requiresMfaForAdmins: boolean;
  requiresRecentReauth?: boolean;
  allowDuringReadOnly: boolean;
}

const ALL_WORKSPACE_ROLES: readonly OrganizationRole[] = [
  "owner",
  "admin",
  "manager",
  "agent",
  "viewer",
  "member",
];

const WRITE_OPS_ROLES: readonly OrganizationRole[] = [
  "owner",
  "admin",
  "manager",
  "agent",
  "member",
];

const MANAGER_AND_ABOVE: readonly OrganizationRole[] = ["owner", "admin", "manager"];
const ADMIN_AND_OWNER: readonly OrganizationRole[] = ["owner", "admin"];
const OWNER_ONLY: readonly OrganizationRole[] = ["owner"];

export const ACCESS_MATRIX: Record<ResourceKey, ResourceRule> = {
  // Routes
  "route:/onboarding": {
    resource: "route:/onboarding",
    minimumPlan: "start",
    requiredFeature: "google_oauth_workspace_isolation",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "route:/dashboard": {
    resource: "route:/dashboard",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/inbox": {
    resource: "route:/inbox",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/leads": {
    resource: "route:/leads",
    minimumPlan: "start",
    requiredFeature: "lead_scoring_summary",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/pipeline": {
    resource: "route:/pipeline",
    minimumPlan: "start",
    requiredFeature: "pipeline_drag_drop",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/activities": {
    resource: "route:/activities",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/flows": {
    resource: "route:/flows",
    minimumPlan: "professional",
    requiredFeature: "qualification_flows",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/assistant": {
    resource: "route:/assistant",
    minimumPlan: "start",
    requiredFeature: "assistant_questions",
    allowedRoles: WRITE_OPS_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/team": {
    resource: "route:/team",
    minimumPlan: "professional",
    requiredFeature: "rbac_full",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/reports": {
    resource: "route:/reports",
    minimumPlan: "professional",
    requiredFeature: "weekly_reports",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/audit": {
    resource: "route:/audit",
    minimumPlan: "business",
    requiredFeature: "audit_trail",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/settings/security": {
    resource: "route:/settings/security",
    minimumPlan: "start",
    requiredFeature: "security_settings",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "route:/settings/integrations": {
    resource: "route:/settings/integrations",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "route:/usuario": {
    resource: "route:/usuario",
    minimumPlan: "start",
    requiredFeature: "google_oauth_workspace_isolation",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "route:/integracoes": {
    resource: "route:/integracoes",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "route:/billing": {
    resource: "route:/billing",
    minimumPlan: "start",
    requiredFeature: "google_oauth_workspace_isolation",
    allowedRoles: OWNER_ONLY,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },

  // API Resources
  "route:/notificacoes": {
    resource: "route:/notificacoes",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "api:notifications:read": {
    resource: "api:notifications:read",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "api:offers:outreach:update": {
    resource: "api:offers:outreach:update",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: WRITE_OPS_ROLES,
    isMutation: true,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: false,
  },
  "api:leads:read": {
    resource: "api:leads:read",
    minimumPlan: "start",
    requiredFeature: "lead_scoring_summary",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "api:leads:write": {
    resource: "api:leads:write",
    minimumPlan: "start",
    requiredFeature: "lead_scoring_summary",
    allowedRoles: WRITE_OPS_ROLES,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:pipelines:create": {
    resource: "api:pipelines:create",
    minimumPlan: "professional",
    requiredFeature: "multi_pipeline_custom_stages",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:pipelines:custom_stages": {
    resource: "api:pipelines:custom_stages",
    minimumPlan: "professional",
    requiredFeature: "multi_pipeline_custom_stages",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:flows:manage": {
    resource: "api:flows:manage",
    minimumPlan: "professional",
    requiredFeature: "qualification_flows",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:hours:manage": {
    resource: "api:hours:manage",
    minimumPlan: "professional",
    requiredFeature: "business_hours_rules",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:assistant:ask": {
    resource: "api:assistant:ask",
    minimumPlan: "start",
    requiredFeature: "assistant_questions",
    allowedRoles: WRITE_OPS_ROLES,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:assistant:suggest": {
    resource: "api:assistant:suggest",
    minimumPlan: "professional",
    requiredFeature: "assistant_suggestions",
    allowedRoles: WRITE_OPS_ROLES,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:team:read": {
    resource: "api:team:read",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "api:team:manage": {
    resource: "api:team:manage",
    minimumPlan: "professional",
    requiredFeature: "rbac_full",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: false,
  },
  "api:reports:weekly": {
    resource: "api:reports:weekly",
    minimumPlan: "professional",
    requiredFeature: "weekly_reports",
    allowedRoles: MANAGER_AND_ABOVE,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "api:reports:export": {
    resource: "api:reports:export",
    minimumPlan: "business",
    requiredFeature: "advanced_governance_exports",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:audit:read": {
    resource: "api:audit:read",
    minimumPlan: "business",
    requiredFeature: "audit_trail",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: false,
    requiresMfaForAdmins: true,
    allowDuringReadOnly: true,
  },
  "api:audit:export": {
    resource: "api:audit:export",
    minimumPlan: "business",
    requiredFeature: "advanced_governance_exports",
    allowedRoles: OWNER_ONLY,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:security:manage": {
    resource: "api:security:manage",
    minimumPlan: "start",
    requiredFeature: "security_settings",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:billing:manage": {
    resource: "api:billing:manage",
    minimumPlan: "start",
    requiredFeature: "google_oauth_workspace_isolation",
    allowedRoles: OWNER_ONLY,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:privacy:export": {
    resource: "api:privacy:export",
    minimumPlan: "start",
    requiredFeature: "security_settings",
    allowedRoles: OWNER_ONLY,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:privacy:delete": {
    resource: "api:privacy:delete",
    minimumPlan: "start",
    requiredFeature: "security_settings",
    allowedRoles: OWNER_ONLY,
    isMutation: true,
    requiresMfaForAdmins: true,
    requiresRecentReauth: true,
    allowDuringReadOnly: true,
  },
  "api:integrations:read": {
    resource: "api:integrations:read",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ALL_WORKSPACE_ROLES,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "api:integrations:manage": {
    resource: "api:integrations:manage",
    minimumPlan: "start",
    requiredFeature: "shared_inbox",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: false,
  },
  "api:whatsapp:read": {
    resource: "api:whatsapp:read",
    minimumPlan: "start",
    requiredFeature: "whatsapp_ai_24_7",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: false,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
  "api:whatsapp:manage": {
    resource: "api:whatsapp:manage",
    minimumPlan: "start",
    requiredFeature: "whatsapp_ai_24_7",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: false,
  },
  "api:onboarding:manage": {
    resource: "api:onboarding:manage",
    minimumPlan: "start",
    requiredFeature: "google_oauth_workspace_isolation",
    allowedRoles: ADMIN_AND_OWNER,
    isMutation: true,
    requiresMfaForAdmins: false,
    allowDuringReadOnly: true,
  },
};

export type AccessDenialCode =
  | "unauthenticated"
  | "plan_required"
  | "role_forbidden"
  | "feature_coming_soon"
  | "read_only_workspace"
  | "mfa_required"
  | "reauth_required";

export interface WorkspaceAccessDecision {
  allowed: boolean;
  httpStatus: 200 | 401 | 403;
  code?: AccessDenialCode;
  minimumPlan?: CanonicalPlanSlug;
  reason?: string;
}

export interface EvaluateAccessInput {
  isAuthenticated: boolean;
  planSlug: string | null | undefined;
  role: OrganizationRole | null | undefined;
  subscriptionStatus: SubscriptionStatus | null | undefined;
  readOnlyMode?: boolean;
  mfaVerifiedAal2?: boolean;
  recentReauthVerified?: boolean;
  resource: ResourceKey;
}

const READ_ONLY_STATUSES = new Set<SubscriptionStatus>([
  "past_due",
  "canceled",
  "paused",
  "unpaid",
  "incomplete",
  "incomplete_expired",
  "pending",
]);

export function evaluateWorkspaceAccess(input: EvaluateAccessInput): WorkspaceAccessDecision {
  // Default-deny: unauthenticated requests never pass
  if (!input.isAuthenticated) {
    return {
      allowed: false,
      httpStatus: 401,
      code: "unauthenticated",
      reason: "Authentication required.",
    };
  }

  const rule = ACCESS_MATRIX[input.resource];
  if (!rule) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "role_forbidden",
      reason: "Unknown resource denied by default policy.",
    };
  }

  // Coming soon features cannot be bypassed even on Business
  const featureMeta = PLAN_FEATURES[rule.requiredFeature];
  if (featureMeta.status === "coming_soon") {
    return {
      allowed: false,
      httpStatus: 403,
      code: "feature_coming_soon",
      minimumPlan: rule.minimumPlan,
      reason: `Feature "${rule.requiredFeature}" is not yet available (coming_soon).`,
    };
  }

  const canonicalPlan = normalizePlanSlug(input.planSlug);
  if (!canonicalPlan || !planMeetsMinimum(canonicalPlan, rule.minimumPlan)) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "plan_required",
      minimumPlan: rule.minimumPlan,
      reason: `Upgrade to ${PLAN_CATALOG[rule.minimumPlan].displayName} required.`,
    };
  }

  // Check role validity for the workspace plan (Start restricts to owner/member)
  const planDef = PLAN_CATALOG[canonicalPlan];
  if (!input.role || !planDef.limits.allowedRoles.includes(input.role)) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "role_forbidden",
      minimumPlan: input.role && !planDef.limits.allowedRoles.includes(input.role) ? "professional" : rule.minimumPlan,
      reason: "Your role is not permitted on this plan or workspace.",
    };
  }

  if (!rule.allowedRoles.includes(input.role)) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "role_forbidden",
      minimumPlan: rule.minimumPlan,
      reason: `Role "${input.role}" lacks permission for "${input.resource}".`,
    };
  }

  // Mandatory MFA (AAL2) for owner & admin roles
  const isPrivilegedRole = input.role === "owner" || input.role === "admin";
  if (rule.requiresMfaForAdmins && isPrivilegedRole && input.mfaVerifiedAal2 === false) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "mfa_required",
      reason: "TOTP MFA verification (AAL2) is mandatory for owner and admin roles.",
    };
  }

  // Recent re-authentication check for sensitive actions
  if (rule.requiresRecentReauth && input.recentReauthVerified === false) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "reauth_required",
      reason: "Recent reauthentication is required for this sensitive action.",
    };
  }

  // Expired trial or non-active/non-trialing subscription -> read-only workspace
  const status = input.subscriptionStatus;
  const isReadOnly =
    Boolean(input.readOnlyMode) || !status || READ_ONLY_STATUSES.has(status);

  if (isReadOnly && rule.isMutation && !rule.allowDuringReadOnly) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "read_only_workspace",
      reason: "Workspace is in read-only mode until subscription is active.",
    };
  }

  return {
    allowed: true,
    httpStatus: 200,
    minimumPlan: rule.minimumPlan,
  };
}

// ============================================================================
// Platform Staff Access (Completely isolated from customer organization paths)
// ============================================================================
export type PlatformStaffRole = "platform_security_admin" | "platform_support";

export interface StaffAccessInput {
  isAuthenticatedStaff: boolean;
  staffRole: PlatformStaffRole | null | undefined;
  mfaVerifiedAal2: boolean;
  action: "view_metrics" | "view_security_events" | "impersonate_workspace";
  impersonationReason?: string;
  impersonationMinutes?: number;
}

export function evaluateStaffAccess(input: StaffAccessInput): {
  allowed: boolean;
  reason?: string;
} {
  if (!input.isAuthenticatedStaff || !input.staffRole) {
    return { allowed: false, reason: "Staff authentication required." };
  }
  if (!input.mfaVerifiedAal2) {
    return { allowed: false, reason: "MFA (AAL2) is strictly mandatory for Flowik staff." };
  }
  if (input.action === "impersonate_workspace") {
    if (!input.impersonationReason || input.impersonationReason.trim().length < 10) {
      return { allowed: false, reason: "Impersonation requires a detailed reason (min 10 chars)." };
    }
    const mins = input.impersonationMinutes ?? 30;
    if (mins < 5 || mins > 30) {
      return { allowed: false, reason: "Impersonation duration must be between 5 and 30 minutes." };
    }
  }
  return { allowed: true };
}

// ============================================================================
// Integrations Catalog Access Matrix (Start vs Professional/Business)
// ============================================================================
export type IntegrationAppKey =
  | "google_calendar"
  | "google_sheets"
  | "google_business"
  | "custom_email"
  | "whatsapp_waha"
  | "whatsapp_meta"
  | "notion"
  | "webhooks"
  | "telegram"
  | "instagram_direct"
  | "facebook_messenger"
  | "meta_ads"
  | "tiktok_business"
  | "olx"
  | "webmotors";

export interface IntegrationPlanRule {
  minimumPlan: CanonicalPlanSlug;
  availability: "active" | "coming_soon";
}

export const INTEGRATION_PLAN_ACCESS: Record<IntegrationAppKey, IntegrationPlanRule> = {
  // Start plan (available on all plans)
  google_calendar: { minimumPlan: "start", availability: "active" },
  google_sheets: { minimumPlan: "start", availability: "active" },
  google_business: { minimumPlan: "start", availability: "active" },
  custom_email: { minimumPlan: "start", availability: "active" },
  whatsapp_waha: { minimumPlan: "start", availability: "active" },
  whatsapp_meta: { minimumPlan: "start", availability: "active" },
  meta_ads: { minimumPlan: "start", availability: "active" },

  // Professional & Business plans
  notion: { minimumPlan: "professional", availability: "active" },
  webhooks: { minimumPlan: "professional", availability: "active" },
  telegram: { minimumPlan: "professional", availability: "active" },
  instagram_direct: { minimumPlan: "professional", availability: "active" },
  facebook_messenger: { minimumPlan: "professional", availability: "active" },
  tiktok_business: { minimumPlan: "professional", availability: "active" },

  // Coming soon
  olx: { minimumPlan: "professional", availability: "coming_soon" },
  webmotors: { minimumPlan: "professional", availability: "coming_soon" },
};

export const TRIAL_ALLOWED_INTEGRATIONS: ReadonlySet<IntegrationAppKey> = new Set([
  "whatsapp_waha",
  "whatsapp_meta",
  "google_calendar",
  "google_sheets",
  "google_business",
  "custom_email",
  "meta_ads",
  "webhooks",
]);

export function evaluateIntegrationAccess(input: {
  planSlug: string | null | undefined;
  role: OrganizationRole | null | undefined;
  channel: IntegrationAppKey;
  isMutation: boolean;
  isTrial?: boolean;
}): WorkspaceAccessDecision {
  const rule = INTEGRATION_PLAN_ACCESS[input.channel];
  if (!rule) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "role_forbidden",
      reason: "Integração desconhecida.",
    };
  }

  if (rule.availability === "coming_soon") {
    return {
      allowed: false,
      httpStatus: 403,
      code: "feature_coming_soon",
      minimumPlan: rule.minimumPlan,
      reason: "Esta integração ainda está em desenvolvimento (em breve).",
    };
  }

  if (input.isTrial === true) {
    if (!TRIAL_ALLOWED_INTEGRATIONS.has(input.channel)) {
      return {
        allowed: false,
        httpStatus: 403,
        code: "plan_required",
        minimumPlan: rule.minimumPlan,
        reason:
          "Durante o período de teste gratuito, WhatsApp, Google Calendar, Google Sheets e Webhooks estão liberados. Assine um plano para conectar esta integração.",
      };
    }

    if (input.isMutation && input.role !== "owner" && input.role !== "admin") {
      return {
        allowed: false,
        httpStatus: 403,
        code: "role_forbidden",
        minimumPlan: rule.minimumPlan,
        reason: "Somente Owner e Admin podem conectar, editar ou desconectar integrações.",
      };
    }

    return {
      allowed: true,
      httpStatus: 200,
      minimumPlan: rule.minimumPlan,
    };
  }

  if (input.isMutation && input.role !== "owner" && input.role !== "admin") {
    return {
      allowed: false,
      httpStatus: 403,
      code: "role_forbidden",
      minimumPlan: rule.minimumPlan,
      reason: "Somente Owner e Admin podem conectar, editar ou desconectar integrações.",
    };
  }

  const canonicalPlan = normalizePlanSlug(input.planSlug);
  if (!canonicalPlan || !planMeetsMinimum(canonicalPlan, rule.minimumPlan)) {
    return {
      allowed: false,
      httpStatus: 403,
      code: "plan_required",
      minimumPlan: rule.minimumPlan,
      reason: `Esta integração requer o plano ${PLAN_CATALOG[rule.minimumPlan].displayName} ou superior.`,
    };
  }

  return {
    allowed: true,
    httpStatus: 200,
    minimumPlan: rule.minimumPlan,
  };
}
