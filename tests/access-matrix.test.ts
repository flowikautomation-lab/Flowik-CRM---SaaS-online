import { describe, expect, it } from "vitest";
import {
  evaluateWorkspaceAccess,
  evaluateStaffAccess,
  ACCESS_MATRIX,
  type ResourceKey,
} from "../config/access";
import {
  AI_CREDIT_COSTS,
  PLAN_CATALOG,
  TRIAL_LIMITS,
  getEffectiveWorkspaceLimits,
  normalizePlanSlug,
  toDbPlanSlug,
} from "../config/plans";

describe("Authorization Matrix (Plan × Role × Resource)", () => {
  it("normalizes canonical start <-> db starter slugs while rejecting invalid plans", () => {
    expect(normalizePlanSlug("starter")).toBe("start");
    expect(normalizePlanSlug("start")).toBe("start");
    expect(toDbPlanSlug("start")).toBe("starter");
    expect(normalizePlanSlug("enterprise")).toBeNull();
  });

  it("enforces official plan limits and trial limits from single source of truth", () => {
    expect(PLAN_CATALOG.start.limits.maxLeadsPerMonth).toBe(500);
    expect(PLAN_CATALOG.start.limits.maxUsers).toBe(3);
    expect(PLAN_CATALOG.start.limits.aiCreditsMonthly).toBe(500);

    expect(PLAN_CATALOG.professional.limits.maxLeadsPerMonth).toBe(2000);
    expect(PLAN_CATALOG.professional.limits.maxUsers).toBe(15);
    expect(PLAN_CATALOG.professional.limits.aiCreditsMonthly).toBe(3000);

    expect(PLAN_CATALOG.business.limits.maxLeadsPerMonth).toBe(6000);
    expect(PLAN_CATALOG.business.limits.maxUsers).toBe(50);
    expect(PLAN_CATALOG.business.limits.aiCreditsMonthly).toBe(15000);

    expect(TRIAL_LIMITS.durationDays).toBe(3);
    expect(TRIAL_LIMITS.maxAiCredits).toBe(50);
    expect(TRIAL_LIMITS.maxLeads).toBe(50);
    expect(TRIAL_LIMITS.maxWhatsappNumbers).toBe(1);

    const trialEffective = getEffectiveWorkspaceLimits({ planSlug: "business", isTrialing: true });
    expect(trialEffective.aiCreditsMonthly).toBe(50);
    expect(trialEffective.maxLeadsPerMonth).toBe(50);

    expect(AI_CREDIT_COSTS).toEqual({
      text: 1,
      image: 2,
      audio: 3,
      pdf: 5,
      assistant_question: 2,
    });
  });

  it("removes deprecated SMS/Voice resources (default-deny) and exposes /usuario & /integracoes on all plans", () => {
    const smsDecision = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "business",
      role: "owner",
      resource: "api:channels:sms" as ResourceKey,
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(smsDecision.allowed).toBe(false);
    expect(smsDecision.httpStatus).toBe(403);

    const voiceDecision = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "business",
      role: "owner",
      resource: "api:channels:voice" as ResourceKey,
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(voiceDecision.allowed).toBe(false);
    expect(voiceDecision.httpStatus).toBe(403);

    for (const resource of ["route:/usuario", "route:/integracoes"] as const) {
      const decision = evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "start",
        role: "member",
        resource,
        subscriptionStatus: "active",
        mfaVerifiedAal2: true,
        recentReauthVerified: true,
      });
      expect(decision.allowed).toBe(true);
      expect(decision.httpStatus).toBe(200);
    }
  });

  it("enforces minimum plan across Start, Professional, and Business routes", () => {
    const startProFlow = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "start",
      role: "owner",
      resource: "route:/flows",
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(startProFlow.allowed).toBe(false);
    expect(startProFlow.code).toBe("plan_required");
    expect(startProFlow.minimumPlan).toBe("professional");

    const proAudit = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "professional",
      role: "owner",
      resource: "route:/audit",
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(proAudit.allowed).toBe(false);
    expect(proAudit.code).toBe("plan_required");
    expect(proAudit.minimumPlan).toBe("business");

    const bizAudit = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "business",
      role: "admin",
      resource: "route:/audit",
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(bizAudit.allowed).toBe(true);
  });

  it("restricts route:/billing strictly to owner role and blocks admin/manager/agent/viewer", () => {
    for (const role of ["admin", "manager", "agent", "viewer", "member"] as const) {
      const res = evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "business",
        role,
        resource: "route:/billing",
        subscriptionStatus: "active",
        mfaVerifiedAal2: true,
        recentReauthVerified: true,
      });
      expect(res.allowed).toBe(false);
      expect(res.code).toBe("role_forbidden");
    }

    const ownerBilling = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "start",
      role: "owner",
      resource: "route:/billing",
      subscriptionStatus: "canceled",
      readOnlyMode: true,
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(ownerBilling.allowed).toBe(true);
  });

  it("locks mutations to read-only when workspace subscription expires while keeping reads open", () => {
    const expiredWrite = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "professional",
      role: "owner",
      resource: "api:leads:write",
      subscriptionStatus: "trialing",
      readOnlyMode: true,
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(expiredWrite.allowed).toBe(false);
    expect(expiredWrite.code).toBe("read_only_workspace");

    const viewerRead = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "professional",
      role: "viewer",
      resource: "route:/dashboard",
      subscriptionStatus: "canceled",
      readOnlyMode: true,
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(viewerRead.allowed).toBe(true);
  });

  it("default-denies unknown resources and verifies complete ACCESS_MATRIX coverage", () => {
    const unknown = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: "business",
      role: "owner",
      resource: "route:/unknown-admin-route" as ResourceKey,
      subscriptionStatus: "active",
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    expect(unknown.allowed).toBe(false);
    expect(unknown.httpStatus).toBe(403);
    expect(Object.keys(ACCESS_MATRIX).length).toBeGreaterThanOrEqual(20);
  });

  it("isolates platform staff path and enforces mandatory MFA + impersonation reason & TTL", () => {
    const noMfa = evaluateStaffAccess({
      isAuthenticatedStaff: true,
      staffRole: "platform_security_admin",
      mfaVerifiedAal2: false,
      action: "view_metrics",
    });
    expect(noMfa.allowed).toBe(false);
    expect(noMfa.reason).toContain("MFA");

    const shortReason = evaluateStaffAccess({
      isAuthenticatedStaff: true,
      staffRole: "platform_support",
      mfaVerifiedAal2: true,
      action: "impersonate_workspace",
      impersonationReason: "help",
      impersonationMinutes: 15,
    });
    expect(shortReason.allowed).toBe(false);

    const longTtl = evaluateStaffAccess({
      isAuthenticatedStaff: true,
      staffRole: "platform_support",
      mfaVerifiedAal2: true,
      action: "impersonate_workspace",
      impersonationReason: "Investigating webhook 500 error reported on ticket #4812",
      impersonationMinutes: 120,
    });
    expect(longTtl.allowed).toBe(false);

    const validImp = evaluateStaffAccess({
      isAuthenticatedStaff: true,
      staffRole: "platform_security_admin",
      mfaVerifiedAal2: true,
      action: "impersonate_workspace",
      impersonationReason: "Customer consent ticket #4812 troubleshooting",
      impersonationMinutes: 15,
    });
    expect(validImp.allowed).toBe(true);
  });
});
