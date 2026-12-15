import crypto from "crypto";
import type { OnboardingStepKey } from "@config/onboarding";

export type OnboardingCopyVariant = "control" | "action_focused";
export type OnboardingOrderVariant = "standard" | "knowledge_first";

export interface OnboardingExperiments {
  copyVariant: OnboardingCopyVariant;
  orderVariant: OnboardingOrderVariant;
}

function deterministicBit(workspaceId: string, salt: string): number {
  const digest = crypto.createHash("sha256").update(`${salt}:${workspaceId}`).digest();
  return digest[0] % 2;
}

/**
 * Resolves A/B experiment flags deterministically per workspace.
 * Defaults strictly to `control` + `standard` unless `FLOWIK_ONBOARDING_AB_ENABLED=true`
 * or an explicit override env is configured.
 */
export function resolveOnboardingExperiments(
  workspaceId: string,
  options?: {
    enabled?: boolean;
    forceCopy?: OnboardingCopyVariant;
    forceOrder?: OnboardingOrderVariant;
  }
): OnboardingExperiments {
  const enabled =
    options?.enabled ?? process.env.FLOWIK_ONBOARDING_AB_ENABLED === "true";

  const envCopy = options?.forceCopy ?? process.env.FLOWIK_ONBOARDING_AB_COPY;
  const envOrder = options?.forceOrder ?? process.env.FLOWIK_ONBOARDING_AB_ORDER;

  const validCopy: OnboardingCopyVariant | undefined =
    envCopy === "control" || envCopy === "action_focused" ? envCopy : undefined;
  const validOrder: OnboardingOrderVariant | undefined =
    envOrder === "standard" || envOrder === "knowledge_first" ? envOrder : undefined;

  if (!enabled) {
    return {
      copyVariant: validCopy ?? "control",
      orderVariant: validOrder ?? "standard",
    };
  }

  return {
    copyVariant:
      validCopy ??
      (deterministicBit(workspaceId, "copy") === 1 ? "action_focused" : "control"),
    orderVariant:
      validOrder ??
      (deterministicBit(workspaceId, "order") === 1 ? "knowledge_first" : "standard"),
  };
}

/**
 * Orders visible onboarding steps according to A/B order variant while keeping
 * `welcome` first and `launch` right after the 6 core activation steps.
 */
export function applyExperimentStepOrder<T extends { stepKey?: OnboardingStepKey; key?: OnboardingStepKey }>(
  steps: readonly T[],
  orderVariant: OnboardingOrderVariant
): T[] {
  const arr = [...steps];
  if (orderVariant !== "knowledge_first") {
    return arr;
  }

  const getKey = (item: T) => item.stepKey ?? item.key;
  const waIdx = arr.findIndex((s) => getKey(s) === "whatsapp");
  const knIdx = arr.findIndex((s) => getKey(s) === "knowledge");

  if (waIdx !== -1 && knIdx !== -1 && waIdx < knIdx) {
    const tmp = arr[waIdx];
    arr[waIdx] = arr[knIdx];
    arr[knIdx] = tmp;
  }

  return arr;
}
