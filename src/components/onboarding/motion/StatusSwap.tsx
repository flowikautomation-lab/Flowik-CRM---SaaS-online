"use client";

import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { MOTION_VARIANTS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export type StatusSwapTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<StatusSwapTone, string> = {
  neutral: "border-[#272835] bg-[#1A1B25] text-[#A4ABB8]",
  accent: "border-[#2563EB]/35 bg-[rgba(37,99,235,0.14)] text-[#EFF8FF]",
  success: "border-[#40C4AA]/35 bg-[rgba(64,196,170,0.14)] text-[#40C4AA]",
  warning: "border-[#FFBD4C]/35 bg-[rgba(255,189,76,0.14)] text-[#FFBD4C]",
  danger: "border-[#DF1C41]/40 bg-[rgba(223,28,65,0.14)] text-[#ED8296]",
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
