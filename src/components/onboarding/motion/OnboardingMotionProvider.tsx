"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { LazyMotion, MotionConfig, domAnimation, domMax, useReducedMotion } from "framer-motion";
import { MOTION_DURATIONS, MOTION_EASINGS } from "@/lib/motion";
import {
  MotionPreferencesContext,
  REDUCE_MOTION_STORAGE_KEY,
  useTabVisibility,
  type MotionPreferencesValue,
} from "./useMotionPreferences";

const DEFAULT_TRANSITION = {
  duration: MOTION_DURATIONS.normal,
  ease: MOTION_EASINGS.standard,
} as const;

export interface OnboardingMotionProviderProps {
  children: React.ReactNode;
  reduceMotion?: boolean;
  onReduceMotionChange?: (next: boolean) => void;
  persistPreference?: boolean;
}

export function OnboardingMotionProvider({
  children,
  reduceMotion: controlledReduceMotion,
  onReduceMotionChange,
  persistPreference = true,
}: OnboardingMotionProviderProps) {
  const osReducedMotion = Boolean(useReducedMotion());
  const isTabVisible = useTabVisibility();
  const [internalManual, setInternalManual] = useState(false);

  useEffect(() => {
    if (controlledReduceMotion !== undefined || !persistPreference || typeof window === "undefined") {
      return;
    }
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (stored === "true") {
      setInternalManual(true);
    }
  }, [controlledReduceMotion, persistPreference]);

  const manualReduceMotion =
    controlledReduceMotion !== undefined ? controlledReduceMotion : internalManual;

  const setManualReduceMotion = useCallback(
    (next: boolean) => {
      if (controlledReduceMotion === undefined) {
        setInternalManual(next);
      }
      if (persistPreference && typeof window !== "undefined") {
        window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
      }
      onReduceMotionChange?.(next);
    },
    [controlledReduceMotion, onReduceMotionChange, persistPreference]
  );

  const toggleReduceMotion = useCallback(() => {
    setManualReduceMotion(!manualReduceMotion);
  }, [manualReduceMotion, setManualReduceMotion]);

  const shouldReduceMotion = osReducedMotion || manualReduceMotion;

  const value = useMemo<MotionPreferencesValue>(
    () => ({
      shouldReduceMotion,
      osReducedMotion,
      manualReduceMotion,
      setManualReduceMotion,
      toggleReduceMotion,
      isTabVisible,
      shouldPauseLoops: shouldReduceMotion || !isTabVisible,
    }),
    [
      isTabVisible,
      manualReduceMotion,
      osReducedMotion,
      setManualReduceMotion,
      shouldReduceMotion,
      toggleReduceMotion,
    ]
  );

  return (
    <MotionPreferencesContext.Provider value={value}>
      <LazyMotion features={shouldReduceMotion ? domAnimation : domMax}>
        <MotionConfig
          reducedMotion={shouldReduceMotion ? "always" : "user"}
          transition={DEFAULT_TRANSITION}
        >
          {children}
        </MotionConfig>
      </LazyMotion>
    </MotionPreferencesContext.Provider>
  );
}
