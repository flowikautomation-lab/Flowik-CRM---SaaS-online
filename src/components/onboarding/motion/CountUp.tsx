"use client";

import React, { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { MOTION_DURATIONS, MOTION_EASINGS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export interface CountUpProps {
  value: number;
  from?: number;
  animateOnMount?: boolean;
  prefix?: string;
  suffix?: string;
  className?: string;
  formatter?: (val: number) => string;
}

export function CountUp({
  value,
  from = 0,
  animateOnMount = false,
  prefix = "",
  suffix = "",
  className = "",
  formatter,
}: CountUpProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const initialValue = animateOnMount && !shouldReduceMotion ? from : value;
  const [displayValue, setDisplayValue] = useState<number>(initialValue);
  const currentRef = useRef<number>(initialValue);

  useEffect(() => {
    const start = currentRef.current;
    if (shouldReduceMotion || start === value) {
      currentRef.current = value;
      setDisplayValue(value);
      return;
    }

    const controls = animate(start, value, {
      duration: MOTION_DURATIONS.slow,
      ease: MOTION_EASINGS.standard,
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        currentRef.current = rounded;
        setDisplayValue(rounded);
      },
      onComplete: () => {
        currentRef.current = value;
        setDisplayValue(value);
      },
    });

    return () => controls.stop();
  }, [value, shouldReduceMotion]);

  const rendered = formatter ? formatter(displayValue) : String(displayValue);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {rendered}
      {suffix}
    </span>
  );
}
