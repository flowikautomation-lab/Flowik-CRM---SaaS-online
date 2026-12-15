import { describe, it, expect } from "vitest";
import {
  doesSubscriptionGrantAccess,
  evaluateOrganizationAccess,
  isValidSubscriptionTransition,
  mapStripeStatusToLocal,
  canManageBilling,
  canManageOrganization,
} from "@/lib/billing/subscription-state";

describe("Subscription State Machine & Access Control", () => {
  it("grants CRM access ONLY for active or non-expired trialing subscriptions", () => {
    expect(doesSubscriptionGrantAccess("active")).toBe(true);
    expect(doesSubscriptionGrantAccess("trialing")).toBe(true);
    expect(
      doesSubscriptionGrantAccess("trialing", new Date(Date.now() - 60_000).toISOString())
    ).toBe(false);
    expect(doesSubscriptionGrantAccess("pending")).toBe(false);
    expect(doesSubscriptionGrantAccess("incomplete")).toBe(false);
    expect(doesSubscriptionGrantAccess("past_due")).toBe(false);
    expect(doesSubscriptionGrantAccess("paused")).toBe(false);
    expect(doesSubscriptionGrantAccess("canceled")).toBe(false);
    expect(doesSubscriptionGrantAccess("unpaid")).toBe(false);
    expect(doesSubscriptionGrantAccess("incomplete_expired")).toBe(false);
    expect(doesSubscriptionGrantAccess(null)).toBe(false);
  });

  it("never grants access simply because a user is authenticated", () => {
    const res = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: false,
      subscription: null,
    });
    expect(res.hasAccess).toBe(false);
    expect(res.isReadOnly).toBe(true);
    expect(res.aiPaused).toBe(true);
    expect(res.requiresCheckout).toBe(true);
    expect(res.reason).toBe("no_subscription");
  });

  it("switches workspace to read-only and pauses AI when 3-day trial expires", () => {
    const res = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: true,
      subscription: {
        status: "trialing",
        trial_ends_at: new Date(Date.now() - 3600_000).toISOString(),
      },
    });
    expect(res.hasAccess).toBe(false);
    expect(res.isReadOnly).toBe(true);
    expect(res.aiPaused).toBe(true);
    expect(res.requiresBillingRecovery).toBe(true);
    expect(res.reason).toBe("trial_expired_read_only");
  });

  it("requires billing recovery for past_due, paused, unpaid, and canceled subscriptions", () => {
    for (const status of ["past_due", "paused", "unpaid", "canceled"] as const) {
      const res = evaluateOrganizationAccess({
        isAuthenticated: true,
        hasOrganization: true,
        onboardingCompleted: true,
        subscription: { status },
      });
      expect(res.hasAccess).toBe(false);
      expect(res.isReadOnly).toBe(true);
      expect(res.requiresBillingRecovery).toBe(true);
      expect(res.requiresCheckout).toBe(false);
    }
  });

  it("grants access and tracks onboarding for active and valid trialing subscriptions", () => {
    const active = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: false,
      subscription: { status: "active" },
    });
    expect(active.hasAccess).toBe(true);
    expect(active.isReadOnly).toBe(false);
    expect(active.requiresOnboarding).toBe(true);
    expect(active.reason).toBe("active_subscription");

    const trialing = evaluateOrganizationAccess({
      isAuthenticated: true,
      hasOrganization: true,
      onboardingCompleted: true,
      subscription: {
        status: "trialing",
        trial_ends_at: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
    expect(trialing.hasAccess).toBe(true);
    expect(trialing.isTrialing).toBe(true);
    expect(trialing.reason).toBe("trialing_subscription");
  });

  it("enforces valid subscription state transitions", () => {
    expect(isValidSubscriptionTransition("pending", "trialing")).toBe(true);
    expect(isValidSubscriptionTransition("trialing", "active")).toBe(true);
    expect(isValidSubscriptionTransition("active", "past_due")).toBe(true);
    expect(isValidSubscriptionTransition("active", "paused")).toBe(true);
    expect(isValidSubscriptionTransition("past_due", "active")).toBe(true);
    expect(isValidSubscriptionTransition("canceled", "past_due")).toBe(false);
  });

  it("maps Stripe subscription statuses accurately", () => {
    expect(mapStripeStatusToLocal("active")).toBe("active");
    expect(mapStripeStatusToLocal("trialing")).toBe("trialing");
    expect(mapStripeStatusToLocal("paused")).toBe("paused");
    expect(mapStripeStatusToLocal("past_due")).toBe("past_due");
    expect(mapStripeStatusToLocal("canceled")).toBe("canceled");
    expect(mapStripeStatusToLocal("incomplete_expired")).toBe("incomplete_expired");
    expect(mapStripeStatusToLocal("unknown_status")).toBe("pending");
  });

  it("enforces strict owner-only organization permissions for billing and ownership", () => {
    expect(canManageBilling("owner")).toBe(true);
    expect(canManageBilling("admin")).toBe(false);
    expect(canManageBilling("member")).toBe(false);
    expect(canManageOrganization("owner")).toBe(true);
    expect(canManageOrganization("admin")).toBe(false);
  });
});
