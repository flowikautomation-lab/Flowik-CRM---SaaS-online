"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export type QualityTier = "high" | "medium" | "low";
export type QualityPreference = "auto" | QualityTier;

export const REDUCE_MOTION_STORAGE_KEY = "flowik_reduce_motion";
export const QUALITY_OVERRIDE_STORAGE_KEY = "flowik_quality_tier";

export interface QualityResolutionInput {
  reduceMotion: boolean;
  webglSupported: boolean;
  manualPreference: QualityPreference;
  gpuTier: number;
  isMobile: boolean;
  hardwareConcurrency: number;
}

/**
 * Pure deterministic quality-tier resolver:
 * - LOW: No WebGL, reduced motion, weak/unknown hardware -> 2D CSS + SVG only.
 * - MEDIUM: Mid-tier mobile/desktop GPU -> lightweight procedural 3D, no postprocessing.
 * - HIGH: Desktop GPU tier >= 3 & >= 6 CPU threads -> procedural 3D + custom GLSL + light Bloom.
 */
export function resolveQualityTier(input: QualityResolutionInput): QualityTier {
  if (input.reduceMotion || !input.webglSupported) {
    return "low";
  }

  if (input.manualPreference !== "auto") {
    return input.manualPreference;
  }

  if (input.gpuTier >= 3 && !input.isMobile && input.hardwareConcurrency >= 6) {
    return "high";
  }

  if (input.gpuTier >= 2 || (input.gpuTier >= 1 && input.hardwareConcurrency >= 4)) {
    return "medium";
  }

  return "low";
}

/**
 * Enforces mobile DPR <= 1.5 and scales pixel ratio cleanly per quality tier.
 */
export function computeSafeDpr(
  tier: QualityTier,
  isMobile: boolean,
  devicePixelRatio = 1
): [number, number] {
  const safeDeviceDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (isMobile) {
    return [1, Math.min(1.5, safeDeviceDpr)];
  }
  if (tier === "high") {
    return [1, Math.min(1.75, safeDeviceDpr)];
  }
  if (tier === "medium") {
    return [1, Math.min(1.25, safeDeviceDpr)];
  }
  return [1, 1];
}

export function isWebGLSupported(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true }) ||
      canvas.getContext("experimental-webgl");

    if (!gl) return false;
    const ext = (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    ext?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function readStoredQualityPreference(): QualityPreference {
  if (typeof window === "undefined") return "auto";
  const raw = window.localStorage.getItem(QUALITY_OVERRIDE_STORAGE_KEY);
  if (raw === "high" || raw === "medium" || raw === "low" || raw === "auto") {
    return raw;
  }
  return "auto";
}

export interface OnboardingQualityState {
  tier: QualityTier;
  preference: QualityPreference;
  setPreference: (pref: QualityPreference) => void;
  webglSupported: boolean;
  isMobile: boolean;
  dpr: [number, number];
  is3dDeferredReady: boolean;
  downgradeToLow: () => void;
}

/**
 * Detects GPU tier via `detect-gpu` + hardwareConcurrency and defers 3D chunk hydration
 * until after first meaningful paint so onboarding UI is interactive immediately.
 */
export function useOnboardingQuality(reduceMotion: boolean): OnboardingQualityState {
  const [preference, setPreferenceState] = useState<QualityPreference>("auto");
  const [webglSupported, setWebglSupported] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [gpuTier, setGpuTier] = useState<number>(1);
  const [hardwareConcurrency, setHardwareConcurrency] = useState<number>(4);
  const [deviceDpr, setDeviceDpr] = useState<number>(1);
  const [is3dDeferredReady, setIs3dDeferredReady] = useState<boolean>(false);
  const [contextLostFallback, setContextLostFallback] = useState<boolean>(false);

  useEffect(() => {
    setPreferenceState(readStoredQualityPreference());
    const hasGl = isWebGLSupported();
    setWebglSupported(hasGl);

    const mobileViewport = window.innerWidth < 1024;
    setIsMobile(mobileViewport);
    setHardwareConcurrency(navigator.hardwareConcurrency || 4);
    setDeviceDpr(window.devicePixelRatio || 1);

    let cancelled = false;

    if (hasGl && !reduceMotion) {
      void import("detect-gpu")
        .then(({ getGPUTier }) => getGPUTier())
        .then((res) => {
          if (!cancelled) {
            setGpuTier(res.tier ?? 1);
            if (typeof res.isMobile === "boolean") {
              setIsMobile(res.isMobile || window.innerWidth < 1024);
            }
          }
        })
        .catch(() => {
          // Offline / blocked benchmark fallback based strictly on CPU cores
          if (!cancelled) {
            const cores = navigator.hardwareConcurrency || 4;
            setGpuTier(cores >= 8 && !mobileViewport ? 3 : cores >= 4 ? 2 : 1);
          }
        });
    }

    const scheduleDeferred = () => {
      if (!cancelled) setIs3dDeferredReady(true);
    };

    if ("requestIdleCallback" in window) {
      const idleId = (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
        scheduleDeferred,
        { timeout: 350 }
      );
      return () => {
        cancelled = true;
        (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleId);
      };
    }

    const timer = setTimeout(scheduleDeferred, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reduceMotion]);

  const setPreference = useCallback((pref: QualityPreference) => {
    setPreferenceState(pref);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(QUALITY_OVERRIDE_STORAGE_KEY, pref);
    }
    if (pref !== "low") {
      setContextLostFallback(false);
    }
  }, []);

  const downgradeToLow = useCallback(() => {
    setContextLostFallback(true);
  }, []);

  const tier = useMemo<QualityTier>(() => {
    if (contextLostFallback) return "low";
    return resolveQualityTier({
      reduceMotion,
      webglSupported,
      manualPreference: preference,
      gpuTier,
      isMobile,
      hardwareConcurrency,
    });
  }, [contextLostFallback, reduceMotion, webglSupported, preference, gpuTier, isMobile, hardwareConcurrency]);

  const dpr = useMemo(() => computeSafeDpr(tier, isMobile, deviceDpr), [tier, isMobile, deviceDpr]);

  return {
    tier,
    preference,
    setPreference,
    webglSupported,
    isMobile,
    dpr,
    is3dDeferredReady,
    downgradeToLow,
  };
}
