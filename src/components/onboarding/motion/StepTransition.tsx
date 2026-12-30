"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useIsPresent } from "framer-motion";
import { MOTION_VARIANTS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";
import type { StepDirection } from "./useStepDirection";

export interface StepTransitionProps {
  stepKey: string;
  direction: StepDirection;
  announcement?: string;
  focusHeadingOnChange?: boolean;
  children: React.ReactNode;
  className?: string;
}

function EnteringStepFrame({
  shouldFocus,
  custom,
  children,
}: {
  shouldFocus: boolean;
  custom: { direction: StepDirection; reduced: boolean };
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();
  const frameRef = useRef<HTMLDivElement | null>(null);

  // Move focus deterministically when the entering step mounts after AnimatePresence mode="wait" completes exit.
  useEffect(() => {
    if (!shouldFocus || !isPresent) return;

    const raf = window.requestAnimationFrame(() => {
      const heading = frameRef.current?.querySelector("h2, h1") as HTMLElement | null;
      if (heading) {
        if (!heading.hasAttribute("tabindex")) {
          heading.setAttribute("tabindex", "-1");
        }
        heading.focus({ preventScroll: true });
      }
    });

    return () => window.cancelAnimationFrame(raf);
  }, [shouldFocus, isPresent]);

  useEffect(() => {
    if (!isPresent && frameRef.current && typeof document !== "undefined") {
      const active = document.activeElement as HTMLElement | null;
      if (active && frameRef.current.contains(active) && typeof active.blur === "function") {
        active.blur();
      }
    }
  }, [isPresent]);

  return (
    <m.div
      ref={frameRef}
      custom={custom}
      variants={MOTION_VARIANTS.stepSlide}
      initial="initial"
      animate="animate"
      exit="exit"
      inert={!isPresent ? true : undefined}
      className={isPresent ? "pointer-events-auto min-w-0" : "pointer-events-none min-w-0"}
    >
      {children}
    </m.div>
  );
}

export function StepTransition({
  stepKey,
  direction,
  announcement,
  focusHeadingOnChange = true,
  children,
  className = "",
}: StepTransitionProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [hasTransitioned, setHasTransitioned] = useState(false);
  const initialKeyRef = useRef(stepKey);

  useEffect(() => {
    if (initialKeyRef.current !== stepKey) {
      setHasTransitioned(true);
      initialKeyRef.current = stepKey;
    }
  }, [stepKey]);

  const shouldFocus = focusHeadingOnChange && hasTransitioned;
  const custom = { direction, reduced: shouldReduceMotion };

  return (
    <div className={`relative min-w-0 ${className}`}>
      {announcement && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="onboarding-live-region"
          className="sr-only"
        >
          {announcement}
        </div>
      )}

      <AnimatePresence mode="wait" initial={false} custom={custom}>
        <EnteringStepFrame
          key={stepKey}
          shouldFocus={shouldFocus}
          custom={custom}
        >
          {children}
        </EnteringStepFrame>
      </AnimatePresence>
    </div>
  );
}
