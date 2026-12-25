"use client";

import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { MOTION_VARIANTS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export type StatusSwapTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<StatusSwapTone, string> = {
  neutral: "border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-[var(--onb-text-muted)]",
  accent: "border-[var(--onb-accent-border)] bg-[var(--onb-accent-soft)] text-[var(--onb-accent-text)]",
  success: "border-[var(--onb-success)]/40 bg-[var(--onb-success-soft)] text-[var(--onb-success-text)]",
  warning: "border-[var(--onb-warning-border)] bg-[var(--onb-warning-soft)] text-[var(--onb-warning-text)]",
  danger: "border-[#DF1C41]/40 bg-[var(--onb-danger-soft)] text-[var(--onb-danger-text)]",
};

export interface StatusSwapProps {
  statusKey: string;
  label: string;
  tone?: StatusSwapTone;
  icon?: React.ReactNode;
  className?: string;
}

export function StatusSwap({
  statusKey,
  label,
  tone = "neutral",
  icon,
  className = "",
}: StatusSwapProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const labelVariant = shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn;
  const iconVariant = shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <m.span
          key={statusKey}
          variants={labelVariant}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="inline-flex items-center gap-1.5"
        >
          {icon && (
            <m.span
              variants={iconVariant}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="inline-flex items-center shrink-0"
              aria-hidden="true"
            >
              {icon}
            </m.span>
          )}
          <span>{label}</span>
        </m.span>
      </AnimatePresence>
    </span>
  );
}
