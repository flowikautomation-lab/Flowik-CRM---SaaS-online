"use client";

import React from "react";
import { m } from "framer-motion";
import { MOTION_DURATIONS, MOTION_EASINGS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export interface AnimatedCheckProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
  checked?: boolean;
  label?: string;
}

export function AnimatedCheck({
  size = 14,
  strokeWidth = 2.4,
  className = "text-[#40C4AA]",
  checked = true,
  label,
}: AnimatedCheckProps) {
  const { shouldReduceMotion } = useMotionPreferences();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={className}
    >
      <m.path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={
          shouldReduceMotion
            ? { pathLength: checked ? 1 : 0, opacity: 0 }
            : { pathLength: 0, opacity: 0 }
        }
        animate={
          checked
            ? { pathLength: 1, opacity: 1 }
            : { pathLength: 0, opacity: 0 }
        }
        transition={
          shouldReduceMotion
            ? { duration: MOTION_DURATIONS.reduced }
            : {
                duration: MOTION_DURATIONS.normal,
                ease: MOTION_EASINGS.standard,
              }
        }
      />
    </svg>
  );
}
