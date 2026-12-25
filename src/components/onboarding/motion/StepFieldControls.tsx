"use client";

import React, { useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_VARIANTS,
  clampStaggerIndex,
  getStaggerDelay,
} from "@/lib/motion";
import { AnimatedCheck } from "./AnimatedCheck";
import { useMotionPreferences } from "./useMotionPreferences";

export interface StepBlockStaggerProps {
  children: React.ReactNode;
  className?: string;
}

export function StepBlockStagger({
  children,
  className = "space-y-5",
}: StepBlockStaggerProps) {
  const { shouldReduceMotion } = useMotionPreferences();

  return (
    <m.div
      variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.stagger}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </m.div>
  );
}

export interface StepBlockItemProps {
  index?: number;
  children: React.ReactNode;
  className?: string;
}

export function StepBlockItem({
  index = 0,
  children,
  className = "",
}: StepBlockItemProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const safeIndex = clampStaggerIndex(index);

  return (
    <m.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion
          ? { duration: MOTION_DURATIONS.reduced }
          : {
              duration: MOTION_DURATIONS.normal,
              ease: MOTION_EASINGS.standard,
              delay: getStaggerDelay(safeIndex, false),
            }
      }
      className={className}
    >
      {children}
    </m.div>
  );
}

export interface AnimatedFieldProps {
  label?: string;
  htmlFor?: string;
  errorMessage?: string | null;
  shakeKey?: number;
  isValid?: boolean;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Sober Fintech field wrapper using semantic onboarding theme tokens (--onb-*),
 * animated focus ring, 4px error shake (0.25s), fadeIn alert copy, and AnimatedCheck when valid.
 */
export function AnimatedField({
  label,
  htmlFor,
  errorMessage,
  shakeKey = 0,
  isValid = false,
  hint,
  className = "",
  children,
}: AnimatedFieldProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [isFocused, setIsFocused] = useState(false);
  const hasError = Boolean(errorMessage);

  const ringBorderColor = hasError
    ? "#DF1C41"
    : isFocused
      ? "#2563EB"
      : isValid
        ? "var(--onb-success)"
        : "var(--onb-border)";

  const ringHalo = hasError
    ? "0 0 0 3px rgba(223, 28, 65, 0.14)"
    : isFocused
      ? "0 0 0 3px rgba(37, 99, 235, 0.14)"
      : "0 0 0 0 rgba(37, 99, 235, 0)";

  return (
    <div className={`space-y-2 ${className}`}>
      {label && (
        <div className="flex items-center justify-between gap-2">
          {htmlFor ? (
            <label
              htmlFor={htmlFor}
              className="block text-xs font-medium text-[var(--onb-text-muted)]"
            >
              {label}
            </label>
          ) : (
            <span className="block text-xs font-medium text-[var(--onb-text-muted)]">{label}</span>
          )}

          <AnimatePresence initial={false}>
            {isValid && !hasError && (
              <m.span
                key="valid-check"
                variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="inline-flex items-center"
              >
                <AnimatedCheck size={14} strokeWidth={2.5} className="text-[var(--onb-success)]" />
              </m.span>
            )}
          </AnimatePresence>
        </div>
      )}

      <m.div
        key={`shake-${shakeKey}-${hasError ? "err" : "ok"}`}
        variants={MOTION_VARIANTS.errorShake}
        initial="idle"
        animate={!shouldReduceMotion && (hasError || shakeKey > 0) ? "shake" : "idle"}
        onFocusCapture={() => setIsFocused(true)}
        onBlurCapture={() => setIsFocused(false)}
      >
        <m.div
          animate={{
            borderColor: ringBorderColor,
            boxShadow: shouldReduceMotion ? "0 0 0 0 rgba(0,0,0,0)" : ringHalo,
          }}
          transition={{
            duration: shouldReduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.instant,
            ease: MOTION_EASINGS.standard,
          }}
          className="rounded-lg border bg-[var(--onb-surface-2)] overflow-hidden"
        >
          {children}
        </m.div>
      </m.div>

      <AnimatePresence mode="wait" initial={false}>
        {hasError ? (
          <m.p
            key="field-error"
            role="alert"
            variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="text-xs text-[var(--onb-danger-text)]"
          >
            {errorMessage}
          </m.p>
        ) : hint ? (
          <m.p
            key="field-hint"
            variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="text-xs text-[var(--onb-text-subtle)]"
          >
            {hint}
          </m.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
