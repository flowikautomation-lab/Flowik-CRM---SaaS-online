"use client";

import { useCallback, useRef } from "react";

export type StepDirection = 1 | -1;

/**
 * Tracks directional movement across ordered step keys.
 * Moving forward returns 1 (exit left, enter right).
 * Moving backward returns -1 (exit right, enter left).
 */
export function computeStepDirection<K extends string>(
  stepKeys: readonly K[],
  previousKey: K,
  nextKey: K
): StepDirection {
  const prevIdx = stepKeys.indexOf(previousKey);
  const nextIdx = stepKeys.indexOf(nextKey);
  if (prevIdx === -1 || nextIdx === -1 || nextIdx >= prevIdx) {
    return 1;
  }
  return -1;
}

export function useStepDirection<K extends string>(
  stepKeys: readonly K[],
  currentStepKey: K
) {
  const prevKeyRef = useRef<K>(currentStepKey);
  const directionRef = useRef<StepDirection>(1);
  const explicitOverrideRef = useRef<StepDirection | null>(null);

  if (prevKeyRef.current !== currentStepKey) {
    if (explicitOverrideRef.current !== null) {
      directionRef.current = explicitOverrideRef.current;
      explicitOverrideRef.current = null;
    } else {
      directionRef.current = computeStepDirection(
        stepKeys,
        prevKeyRef.current,
        currentStepKey
      );
    }
    prevKeyRef.current = currentStepKey;
  }

  const setExplicitDirection = useCallback((dir: StepDirection) => {
    explicitOverrideRef.current = dir;
    directionRef.current = dir;
  }, []);

  const currentIndex = Math.max(0, stepKeys.indexOf(currentStepKey));

  return {
    direction: directionRef.current,
    currentIndex,
    totalSteps: stepKeys.length,
    setExplicitDirection,
  };
}
