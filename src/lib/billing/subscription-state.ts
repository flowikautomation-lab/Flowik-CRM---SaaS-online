import type {
  AccessVerificationResult,
  OrganizationRole,
  Subscription,
  SubscriptionStatus,
} from "@/types/saas";

/**
 * Authoritative subscription statuses that grant workspace operation.
 * - active: full paid plan limits & AI active
 * - trialing: 3-day free trial (50 AI credits, 50 leads, 1 WhatsApp number)
 */
export const ACCESS_GRANTING_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "active",
  "trialing",
]);

/**
 * Statuses requiring initial checkout completion.
 */
export const CHECKOUT_REQUIRED_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "pending",
  "incomplete",
  "incomplete_expired",
]);

/**
 * Statuses indicating subscription is suspended or canceled -> workspace enters read-only mode.
 */
export const BILLING_RECOVERY_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "past_due",
  "paused",
  "unpaid",
  "canceled",
]);

const ALLOWED_TRANSITIONS: Record<SubscriptionStatus, ReadonlySet<SubscriptionStatus>> = {
  pending: new Set(["trialing", "incomplete", "active", "incomplete_expired", "canceled"]),
  trialing: new Set(["active", "past_due", "paused", "canceled", "incomplete_expired"]),
  incomplete: new Set(["trialing", "active", "incomplete_expired", "canceled", "past_due"]),
  active: new Set(["past_due", "paused", "canceled", "unpaid", "active"]),
  past_due: new Set(["active", "paused", "canceled", "unpaid", "past_due"]),
  paused: new Set(["active", "canceled", "paused"]),
  unpaid: new Set(["active", "canceled", "unpaid"]),
  canceled: new Set(["active", "canceled"]),
  incomplete_expired: new Set(["pending", "trialing", "incomplete", "active", "incomplete_expired"]),
};

export function isValidSubscriptionTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus
): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export function doesSubscriptionGrantAccess(
  status: SubscriptionStatus | null | undefined,
  trialEndsAt?: string | null
): boolean {
  if (!status || !ACCESS_GRANTING_STATUSES.has(status)) return false;
  if (status === "trialing" && trialEndsAt) {
    const expiryMs = new Date(trialEndsAt).getTime();
    if (!Number.isNaN(expiryMs) && expiryMs <= Date.now()) {
      return false;
    }
  }
  return true;
}

/**
 * Maps Stripe's raw subscription status string to FLOWIK CRM's controlled state machine.
 */
export function mapStripeStatusToLocal(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "paused":
      return "paused";
    case "incomplete":
      return "incomplete";
    case "incomplete_expired":
      return "incomplete_expired";
    case "past_due":
      return "past_due";
    case "unpaid":
      return "unpaid";
    case "canceled":
      return "canceled";
    default:
      return "pending";
  }
}

export function evaluateOrganizationAccess(params: {
  isAuthenticated: boolean;
  hasOrganization: boolean;
  onboardingCompleted: boolean;
  subscription: Pick<
    Subscription,
    "status" | "trial_ends_at" | "read_only_mode" | "ai_paused"
  > | null;
}): AccessVerificationResult {
  if (!params.isAuthenticated) {
    return {
      hasAccess: false,
      isReadOnly: true,
      isTrialing: false,
      aiPaused: true,
      reason: "unauthenticated",
      subscriptionStatus: null,
      requiresCheckout: false,
      requiresBillingRecovery: false,
      requiresOnboarding: false,
    };
  }

  if (!params.hasOrganization) {
    return {
      hasAccess: false,
      isReadOnly: true,
      isTrialing: false,
      aiPaused: true,
      reason: "no_organization",
      subscriptionStatus: null,
      requiresCheckout: true,
      requiresBillingRecovery: false,
      requiresOnboarding: true,
    };
  }

  if (!params.subscription) {
    return {
      hasAccess: false,
      isReadOnly: true,
      isTrialing: false,
      aiPaused: true,
      reason: "no_subscription",
      subscriptionStatus: null,
      requiresCheckout: true,
      requiresBillingRecovery: false,
      requiresOnboarding: !params.onboardingCompleted,
    };
  }

  const { status, trial_ends_at, read_only_mode, ai_paused } = params.subscription;

  // Trial expiration check -> workspace switches to read-only, data preserved, AI off
  if (status === "trialing" && trial_ends_at) {
    const expiryMs = new Date(trial_ends_at).getTime();
    if (!Number.isNaN(expiryMs) && expiryMs <= Date.now()) {
      return {
        hasAccess: false,
        isReadOnly: true,
        isTrialing: false,
        aiPaused: true,
        reason: "trial_expired_read_only",
        subscriptionStatus: status,
        requiresCheckout: false,
        requiresBillingRecovery: true,
        requiresOnboarding: false,
      };
    }
  }

  if (doesSubscriptionGrantAccess(status, trial_ends_at)) {
    const isTrialing = status === "trialing";
    return {
      hasAccess: true,
      isReadOnly: Boolean(read_only_mode),
      isTrialing,
      aiPaused: Boolean(ai_paused),
      reason: isTrialing ? "trialing_subscription" : "active_subscription",
      subscriptionStatus: status,
      requiresCheckout: false,
      requiresBillingRecovery: false,
      requiresOnboarding: !params.onboardingCompleted,
    };
  }

  if (CHECKOUT_REQUIRED_STATUSES.has(status)) {
    return {
      hasAccess: false,
      isReadOnly: true,
      isTrialing: false,
      aiPaused: true,
      reason: status === "incomplete_expired" ? "subscription_expired" : "payment_required",
      subscriptionStatus: status,
      requiresCheckout: true,
      requiresBillingRecovery: false,
      requiresOnboarding: false,
    };
  }

  return {
    hasAccess: false,
    isReadOnly: true,
    isTrialing: false,
    aiPaused: true,
    reason:
      status === "canceled"
        ? "subscription_canceled"
        : status === "paused"
        ? "subscription_paused"
        : "subscription_past_due",
    subscriptionStatus: status,
    requiresCheckout: false,
    requiresBillingRecovery: true,
    requiresOnboarding: false,
  };
}

export function canManageBilling(role: OrganizationRole | null | undefined): boolean {
  return role === "owner";
}

export function canManageOrganization(role: OrganizationRole | null | undefined): boolean {
  return role === "owner";
}
