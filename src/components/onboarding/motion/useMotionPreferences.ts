"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

export const REDUCE_MOTION_STORAGE_KEY = "flowik_reduce_motion";

export interface MotionPreferencesValue {
  shouldReduceMotion: boolean;
  osReducedMotion: boolean;
  manualReduceMotion: boolean;
  setManualReduceMotion: (next: boolean) => void;
  toggleReduceMotion: () => void;
  isTabVisible: boolean;
  shouldPauseLoops: boolean;
}

export const MotionPreferencesContext = createContext<MotionPreferencesValue | null>(null);

export function useTabVisibility(): boolean {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setIsVisible(!document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  return isVisible;
}

/**
 * Resolves effective motion preferences by combining OS prefers-reduced-motion,
 * user's persisted toggle (flowik_reduce_motion), and tab visibility state
 * (used to pause infinite animations when the tab is hidden).
 */
export function useMotionPreferences(): MotionPreferencesValue {
  const ctx = useContext(MotionPreferencesContext);
  const osPref = Boolean(useReducedMotion());
  const isTabVisible = useTabVisibility();
  const [localManual, setLocalManual] = useState(false);

  useEffect(() => {
    if (ctx || typeof window === "undefined") return;
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (stored === "true") {
      setLocalManual(true);
    }
  }, [ctx]);

  if (ctx) {
    return ctx;
  }

  const setManual = (next: boolean) => {
    setLocalManual(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
    }
  };

  const shouldReduceMotion = osPref || localManual;

  return {
    shouldReduceMotion,
    osReducedMotion: osPref,
    manualReduceMotion: localManual,
    setManualReduceMotion: setManual,
    toggleReduceMotion: () => setManual(!localManual),
    isTabVisible,
    shouldPauseLoops: shouldReduceMotion || !isTabVisible,
  };
}
