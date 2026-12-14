import type {
  AccessVerificationResult,
  OrganizationRole,
  Subscription,
  SubscriptionStatus,
} from "@/types/saas";

/**
 * Authoritative list of subscription statuses that grant access to the CRM.
 * Only 'active' grants full CRM access (no free trial, payment required before access).
 */
export const ACCESS_GRANTING_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "active",
]);

/**
 * Statuses that indicate an interrupted or unpaid initial checkout that requires
 * completing payment before accessing the CRM.
 */
export const CHECKOUT_REQUIRED_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "pending",
  "incomplete",
  "incomplete_expired",
]);

/**
 * Statuses that indicate a previously active subscription now suspended or
 * terminated and requiring billing recovery via Stripe Customer Portal or re-checkout.
 */
export const BILLING_RECOVERY_STATUSES: ReadonlySet<SubscriptionStatus> = new Set([
  "past_due",
  "unpaid",
  "canceled",
]);

/**
 * Allowed state transitions in the controlled subscription state machine.
 */
const ALLOWED_TRANSITIONS: Record<SubscriptionStatus, ReadonlySet<SubscriptionStatus>> = {
  pending: new Set(["incomplete", "active", "incomplete_expired", "canceled"]),
  incomplete: new Set(["active", "incomplete_expired", "canceled", "past_due"]),
  active: new Set(["past_due", "canceled", "unpaid", "active"]),
  past_due: new Set(["active", "canceled", "unpaid", "past_due"]),
  unpaid: new Set(["active", "canceled", "unpaid"]),
  canceled: new Set(["active", "canceled"]),
  incomplete_expired: new Set(["pending", "incomplete", "active", "incomplete_expired"]),
};

export function isValidSubscriptionTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus
): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

export function doesSubscriptionGrantAccess(
  status: SubscriptionStatus | null | undefined
): boolean {
  if (!status) return false;
  return ACCESS_GRANTING_STATUSES.has(status);
}

/**
 * Maps Stripe's raw subscription status string to FLOWIK CRM's controlled state machine.
 */
export function mapStripeStatusToLocal(stripeStatus: string): SubscriptionStatus {
  switch (stripeStatus) {
    case "active":
    case "trialing": // We do not offer free trials, but handle safely if configured
      return "active";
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
  subscription: Pick<Subscription, "status"> | null;
}): AccessVerificationResult {
  if (!params.isAuthenticated) {
    return {
      hasAccess: false,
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
      reason: "no_subscription",
      subscriptionStatus: null,
      requiresCheckout: true,
      requiresBillingRecovery: false,
      requiresOnboarding: !params.onboardingCompleted,
    };
  }

  const { status } = params.subscription;

  if (doesSubscriptionGrantAccess(status)) {
    return {
      hasAccess: true,
      reason: "active_subscription",
      subscriptionStatus: status,
      requiresCheckout: false,
      requiresBillingRecovery: false,
      requiresOnboarding: !params.onboardingCompleted,
    };
  }

  if (CHECKOUT_REQUIRED_STATUSES.has(status)) {
    return {
      hasAccess: false,
      reason: status === "incomplete_expired" ? "subscription_expired" : "payment_required",
      subscriptionStatus: status,
      requiresCheckout: true,
      requiresBillingRecovery: false,
      requiresOnboarding: false,
    };
  }

  return {
    hasAccess: false,
    reason: status === "canceled" ? "subscription_canceled" : "subscription_past_due",
    subscriptionStatus: status,
    requiresCheckout: false,
    requiresBillingRecovery: true,
    requiresOnboarding: false,
  };
}

export function canManageBilling(role: OrganizationRole | null | undefined): boolean {
  return role === "owner" || role === "admin";
}

export function canManageOrganization(role: OrganizationRole | null | undefined): boolean {
  return role === "owner";
}
