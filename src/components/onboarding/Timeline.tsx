"use client";

import React, { useMemo } from "react";
import type { OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingStepState } from "@/lib/onboarding/server";
import { AnimatedStepper, type StepperItem } from "./motion";

export function Timeline({
  steps,
  currentStepKey,
  onSelectStep,
  copy,
  bonusMap,
}: {
  steps: OnboardingStepState[];
  currentStepKey: OnboardingStepKey;
  onSelectStep: (stepKey: OnboardingStepKey) => void;
  copy: OnboardingCopy;
  bonusMap: Record<OnboardingStepKey, boolean>;
  reduceMotion?: boolean;
}) {
  const stepperItems = useMemo<StepperItem[]>(
    () =>
      steps.map((s) => ({
        key: s.stepKey,
        label: copy.steps[s.stepKey].navTitle,
        status: s.status,
        xp: s.xp,
        isBonus: Boolean(bonusMap[s.stepKey]),
      })),
    [bonusMap, copy, steps]
  );

  return (
    <AnimatedStepper
      heading={copy.timeline.heading}
      progressLabel={copy.timeline.progressLabel}
      steps={stepperItems}
      currentStepKey={currentStepKey}
      onSelectStep={(key) => onSelectStep(key as OnboardingStepKey)}
      statusLabels={{
        completed: copy.a11yLive.stepCompletedLabel,
        current: copy.a11yLive.stepCurrentLabel,
        locked: copy.a11yLive.stepLockedLabel,
      }}
    />
  );
}
