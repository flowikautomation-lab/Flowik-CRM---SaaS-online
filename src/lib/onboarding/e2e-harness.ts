import crypto from "crypto";
import { cookies } from "next/headers";
import { evaluateWorkspaceAccess } from "@config/access";
import {
  ONBOARDING_REWARD_CONFIG,
  ONBOARDING_STEPS,
  computeLevelFromXp,
  getNextStepKey,
  getStepDefinition,
  getVisibleStepsForPlan,
  type OnboardingBadgeKey,
  type OnboardingStepKey,
} from "@config/onboarding";
import { getEffectiveWorkspaceLimits, type CanonicalPlanSlug } from "@config/plans";
import type { OrganizationRole } from "@/types/saas";
import type { OnboardingSnapshot } from "./server";
import { applyExperimentStepOrder, resolveOnboardingExperiments } from "./experiments";

export const E2E_COOKIE_NAME = "flowik_e2e_session";

interface E2ECookiePayload {
  secret: string;
  workspaceId: string;
  planSlug?: CanonicalPlanSlug;
  role?: OrganizationRole;
}

const e2eSnapshots = new Map<string, OnboardingSnapshot>();

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strictly isolated local E2E test harness.
 * Hard-blocked on Vercel/production and requires both FLOWIK_E2E_SANDBOX=1
 * and a runtime secret matching `FLOWIK_E2E_SANDBOX_SECRET`.
 */
export function isE2ESandboxEnvAllowed(): boolean {
  if (process.env.VERCEL === "1") return false;
  if (process.env.FLOWIK_E2E_SANDBOX !== "1") return false;
  const secret = process.env.FLOWIK_E2E_SANDBOX_SECRET;
  return Boolean(secret && secret.length >= 16);
}

export function verifyE2ECookieString(rawCookie: string | undefined): E2ECookiePayload | null {
  if (!isE2ESandboxEnvAllowed() || !rawCookie) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(rawCookie)) as E2ECookiePayload;
    const expectedSecret = process.env.FLOWIK_E2E_SANDBOX_SECRET!;
    if (!parsed.secret || !parsed.workspaceId || !timingSafeMatch(parsed.secret, expectedSecret)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getActiveE2ESessionFromCookies(): Promise<E2ECookiePayload | null> {
  if (!isE2ESandboxEnvAllowed()) return null;
  try {
    const store = await cookies();
    return verifyE2ECookieString(store.get(E2E_COOKIE_NAME)?.value);
  } catch {
    return null;
  }
}

export function getOrCreateE2ESnapshot(session: E2ECookiePayload): OnboardingSnapshot {
  const existing = e2eSnapshots.get(session.workspaceId);
  if (existing) return existing;

  const planSlug: CanonicalPlanSlug = session.planSlug ?? "start";
  const role: OrganizationRole = session.role ?? "owner";
  const experiments = resolveOnboardingExperiments(session.workspaceId);
  const canMutate = evaluateWorkspaceAccess({
    isAuthenticated: true,
    planSlug,
    role,
    subscriptionStatus: "trialing",
    readOnlyMode: false,
    mfaVerifiedAal2: true,
    recentReauthVerified: true,
    resource: "api:onboarding:manage",
  }).allowed;

  const limits = getEffectiveWorkspaceLimits({ planSlug, isTrialing: true });
  const visible = applyExperimentStepOrder(
    getVisibleStepsForPlan(planSlug),
    experiments.orderVariant
  );

  const snap: OnboardingSnapshot = {
    workspaceId: session.workspaceId,
    organizationName: `Workspace ${session.workspaceId}`,
    tenantId: `tenant-${session.workspaceId}`,
    userId: `user-${session.workspaceId}`,
    role,
    canMutate,
    planSlug,
    isTrial: true,
    subscriptionStatus: "trialing",
    onboardingCompleted: false,
    currentStepKey: visible[0].key,
    totalXp: 0,
    level: computeLevelFromXp(0),
    streakDays: 1,
    founderBadgeUnlocked: false,
    personalization: {
      goal: "qualify",
      segment: "saas",
      timezone: "America/Sao_Paulo",
      language: "pt-BR",
    },
    steps: visible.map((def, idx) => ({
      stepKey: def.key,
      status: idx === 0 ? "current" : "locked",
      xp: 0,
      completedAt: null,
      metadata: {},
    })),
    achievements: [],
    limits: {
      maxLeadsPerMonth: limits.maxLeadsPerMonth,
      maxUsers: limits.maxUsers,
      aiCreditsMonthly: limits.aiCreditsMonthly,
      maxPipelines: limits.maxPipelines,
      customStages: limits.customStages,
      maxWhatsappNumbers: limits.maxWhatsappNumbers,
    },
    seatsUsed: 1,
    pendingInvites: [],
    whatsapp: {
      sessionName: `flowik-${session.workspaceId.slice(0, 8)}`,
      status: "STOPPED",
      phoneNumber: null,
      profileName: null,
    },
    knowledge: {
      description: "",
      tone: "consultative",
      faqs: "",
      docs: [],
    },
    qualification: { questions: [] },
    funnel: { pipelineName: "Pipeline Principal", stages: [] },
    sandbox: {
      messagesUsed: 0,
      maxMessages: ONBOARDING_REWARD_CONFIG.sandboxMaxMessagesPerWorkspace,
      creditsUsed: 0,
      maxCredits: ONBOARDING_REWARD_CONFIG.sandboxMaxCreditsPerWorkspace,
    },
    launch: {
      aiDisclosureEnabled: true,
      aiDisclosureText: "Você está falando com a assistente de IA da Flowik.",
      humanHandoffEnabled: true,
      businessHoursConfirmed: true,
    },
    experiments,
  };

  e2eSnapshots.set(session.workspaceId, snap);
  return snap;
}

export function completeE2EStep(
  snap: OnboardingSnapshot,
  stepKey: OnboardingStepKey,
  skipped = false
): OnboardingBadgeKey | null {
  const def = getStepDefinition(stepKey);
  const stepRow = snap.steps.find((s) => s.stepKey === stepKey);
  if (stepRow) {
    stepRow.status = skipped ? "skipped" : "completed";
    stepRow.xp = skipped ? 0 : def.xp;
    stepRow.completedAt = skipped ? null : new Date().toISOString();
  }

  let badge: OnboardingBadgeKey | null = null;
  if (!skipped && def.badgeOnComplete && !snap.achievements.some((a) => a.badgeKey === def.badgeOnComplete)) {
    badge = def.badgeOnComplete;
    snap.achievements.push({
      badgeKey: badge,
      unlockedAt: new Date().toISOString(),
      xpBonus: 0,
    });
  }

  let total = 0;
  for (const s of snap.steps) {
    if (s.status === "completed") {
      const cfg = ONBOARDING_STEPS.find((d) => d.key === s.stepKey);
      total += cfg?.xp ?? 0;
    }
  }
  snap.totalXp = total;
  snap.level = computeLevelFromXp(total);

  const nextKey = getNextStepKey(stepKey, snap.planSlug);
  snap.currentStepKey = nextKey;
  const nextRow = snap.steps.find((s) => s.stepKey === nextKey);
  if (nextRow && nextRow.status === "locked") {
    nextRow.status = "current";
  }
  return badge;
}
