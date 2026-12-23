import { planMeetsMinimum, type CanonicalPlanSlug } from "./plans";

export type OnboardingStepKey =
  | "welcome"
  | "whatsapp"
  | "knowledge"
  | "qualification"
  | "funnel"
  | "team"
  | "sandbox"
  | "launch"
  | "bonus_flows"
  | "bonus_hours";

export type OnboardingStepStatus = "locked" | "current" | "completed" | "skipped";

export type OnboardingBadgeKey =
  | "first_contact"
  | "ai_trained"
  | "funnel_built"
  | "team_gathered"
  | "live_founder";

export type OnboardingGoalKey = "attend" | "qualify" | "schedule";
export type OnboardingSegmentKey =
  | "saas"
  | "ecommerce"
  | "clinic"
  | "real_estate"
  | "agency"
  | "education";

export type FloState = "idle" | "curious" | "celebrating" | "pointing";

export interface OnboardingStepDefinition {
  index: number;
  key: OnboardingStepKey;
  xp: number;
  skippable: boolean;
  isBonus: boolean;
  minimumPlan: CanonicalPlanSlug;
  badgeOnComplete?: OnboardingBadgeKey;
  shaderColors: {
    primary: [number, number, number];
    secondary: [number, number, number];
  };
  floDefaultState: FloState;
}

/**
 * Single authoritative configuration of Onboarding Steps, XP, Levels & Rewards.
 * All XP and achievement awards are validated server-side against this file.
 */
export const ONBOARDING_STEPS: readonly OnboardingStepDefinition[] = [
  {
    index: 0,
    key: "welcome",
    xp: 50,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    shaderColors: { primary: [0.545, 0.361, 0.965], secondary: [0.22, 0.14, 0.48] },
    floDefaultState: "idle",
  },
  {
    index: 1,
    key: "whatsapp",
    xp: 150,
    skippable: true,
    isBonus: false,
    minimumPlan: "start",
    badgeOnComplete: "first_contact",
    shaderColors: { primary: [0.49, 0.32, 0.94], secondary: [0.16, 0.28, 0.72] },
    floDefaultState: "pointing",
  },
  {
    index: 2,
    key: "knowledge",
    xp: 150,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    badgeOnComplete: "ai_trained",
    shaderColors: { primary: [0.38, 0.39, 0.96], secondary: [0.14, 0.42, 0.88] },
    floDefaultState: "curious",
  },
  {
    index: 3,
    key: "qualification",
    xp: 125,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    shaderColors: { primary: [0.24, 0.45, 0.98], secondary: [0.18, 0.25, 0.74] },
    floDefaultState: "curious",
  },
  {
    index: 4,
    key: "funnel",
    xp: 125,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    badgeOnComplete: "funnel_built",
    shaderColors: { primary: [0.14, 0.52, 0.98], secondary: [0.28, 0.24, 0.78] },
    floDefaultState: "pointing",
  },
  {
    index: 5,
    key: "team",
    xp: 100,
    skippable: true,
    isBonus: false,
    minimumPlan: "start",
    badgeOnComplete: "team_gathered",
    shaderColors: { primary: [0.12, 0.61, 0.92], secondary: [0.16, 0.38, 0.74] },
    floDefaultState: "idle",
  },
  {
    index: 6,
    key: "sandbox",
    xp: 150,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    shaderColors: { primary: [0.09, 0.69, 0.76], secondary: [0.14, 0.44, 0.78] },
    floDefaultState: "curious",
  },
  {
    index: 7,
    key: "launch",
    xp: 200,
    skippable: false,
    isBonus: false,
    minimumPlan: "start",
    badgeOnComplete: "live_founder",
    shaderColors: { primary: [0.06, 0.72, 0.51], secondary: [0.14, 0.48, 0.78] },
    floDefaultState: "celebrating",
  },
  {
    index: 8,
    key: "bonus_flows",
    xp: 100,
    skippable: true,
    isBonus: true,
    minimumPlan: "professional",
    shaderColors: { primary: [0.06, 0.72, 0.51], secondary: [0.35, 0.28, 0.82] },
    floDefaultState: "pointing",
  },
  {
    index: 9,
    key: "bonus_hours",
    xp: 100,
    skippable: true,
    isBonus: true,
    minimumPlan: "professional",
    shaderColors: { primary: [0.06, 0.72, 0.51], secondary: [0.22, 0.55, 0.78] },
    floDefaultState: "idle",
  },
] as const;

export const CORE_ONBOARDING_STEPS = ONBOARDING_STEPS.filter((s) => !s.isBonus);

export interface OnboardingLevelDefinition {
  level: 1 | 2 | 3 | 4;
  key: "explorer" | "connector" | "strategist" | "closer";
  minXp: number;
  nextLevelXp: number;
}

export const ONBOARDING_LEVELS: readonly OnboardingLevelDefinition[] = [
  { level: 1, key: "explorer", minXp: 0, nextLevelXp: 200 },
  { level: 2, key: "connector", minXp: 200, nextLevelXp: 500 },
  { level: 3, key: "strategist", minXp: 500, nextLevelXp: 800 },
  { level: 4, key: "closer", minXp: 800, nextLevelXp: 1050 },
] as const;

export function computeLevelFromXp(totalXp: number): OnboardingLevelDefinition {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let matched = ONBOARDING_LEVELS[0];
  for (const lvl of ONBOARDING_LEVELS) {
    if (safeXp >= lvl.minXp) {
      matched = lvl;
    }
  }
  return matched;
}

export const ONBOARDING_BADGE_META: Record<
  OnboardingBadgeKey,
  { xpBonus: number; stepKey: OnboardingStepKey; iconName: string }
> = {
  first_contact: { xpBonus: 0, stepKey: "whatsapp", iconName: "MessageSquare" },
  ai_trained: { xpBonus: 0, stepKey: "knowledge", iconName: "BrainCircuit" },
  funnel_built: { xpBonus: 0, stepKey: "funnel", iconName: "Kanban" },
  team_gathered: { xpBonus: 0, stepKey: "team", iconName: "Users" },
  live_founder: { xpBonus: 0, stepKey: "launch", iconName: "Award" },
};

/**
 * Reward & Cost Guardrails:
 * Cost-bearing AI credit bonuses default to DISABLED (false / 0) and are capped per workspace.
 */
export const ONBOARDING_REWARD_CONFIG = {
  extraAiCreditsEnabled: process.env.FLOWIK_ONBOARDING_EXTRA_CREDITS_ENABLED === "true",
  extraAiCreditsAmount:
    process.env.FLOWIK_ONBOARDING_EXTRA_CREDITS_ENABLED === "true"
      ? Math.min(50, Math.max(0, Number(process.env.FLOWIK_ONBOARDING_EXTRA_CREDITS_AMOUNT || 0)))
      : 0,
  maxExtraAiCreditsPerWorkspace: 50,
  sandboxMaxMessagesPerWorkspace: 12,
  sandboxMaxCreditsPerWorkspace: 10,
} as const;

/**
 * Streamlined active onboarding wizard steps (6 steps total: welcome -> whatsapp -> knowledge -> qualification -> funnel -> team).
 * Removed sandbox & launch screens so completing or skipping `team` sends users straight to `/crm/dashboard`.
 */
export const ACTIVE_ONBOARDING_STEP_KEYS: readonly OnboardingStepKey[] = [
  "welcome",
  "whatsapp",
  "knowledge",
  "qualification",
  "funnel",
  "team",
] as const;

export function getVisibleStepsForPlan(_planSlug: CanonicalPlanSlug): OnboardingStepDefinition[] {
  return ACTIVE_ONBOARDING_STEP_KEYS.map((key) => getStepDefinition(key));
}

export function getStepDefinition(stepKey: OnboardingStepKey): OnboardingStepDefinition {
  return ONBOARDING_STEPS.find((s) => s.key === stepKey) ?? ONBOARDING_STEPS[0];
}

export function getNextStepKey(
  currentStepKey: OnboardingStepKey,
  planSlug: CanonicalPlanSlug
): OnboardingStepKey {
  const visible = getVisibleStepsForPlan(planSlug);
  const idx = visible.findIndex((s) => s.key === currentStepKey);
  if (idx === -1) return visible[0].key;
  if (idx + 1 < visible.length) return visible[idx + 1].key;
  return visible[visible.length - 1].key;
}
