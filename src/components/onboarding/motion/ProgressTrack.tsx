"use client";

import React from "react";
import { m } from "framer-motion";
import { MOTION_DURATIONS, MOTION_SPRINGS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export type ProgressTrackTone = "accent" | "success" | "warning";

const TONE_FILL: Record<ProgressTrackTone, string> = {
  accent: "bg-[#2563EB]",
  success: "bg-[#40C4AA]",
  warning: "bg-[#FFBD4C]",
};

export interface ProgressTrackProps {
  /** Normalized progress value from 0 to 1 */
  progress: number;
  orientation?: "horizontal" | "vertical";
  tone?: ProgressTrackTone;
  ariaLabel?: string;
  className?: string;
  fillClassName?: string;
}

export function ProgressTrack({
  progress,
  orientation = "horizontal",
  tone = "accent",
  ariaLabel,
  className = "",
  fillClassName = "",
}: ProgressTrackProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const clamped = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const pct = Math.round(clamped * 100);
  const isVertical = orientation === "vertical";

  const transition = shouldReduceMotion
    ? { duration: MOTION_DURATIONS.reduced }
    : MOTION_SPRINGS.smooth;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`relative overflow-hidden rounded-full bg-[var(--onb-track)] ${
        isVertical ? "h-full w-1" : "h-2 w-full"
      } ${className}`}
    >
      <m.div
        initial={false}
        animate={isVertical ? { scaleY: clamped } : { scaleX: clamped }}
        transition={transition}
        style={{
          transformOrigin: isVertical ? "top" : "left",
        }}
        className={`h-full w-full rounded-full ${TONE_FILL[tone]} ${fillClassName}`}
      />
    </div>
  );
}
