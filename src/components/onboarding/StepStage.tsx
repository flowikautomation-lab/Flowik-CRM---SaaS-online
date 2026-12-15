"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";

export function StepStage({
  stepKey,
  reduceMotion,
  errorBanner,
  readOnlyNotice,
  children,
}: {
  stepKey: OnboardingStepKey;
  reduceMotion: boolean;
  errorBanner: string | null;
  readOnlyNotice: string | null;
  children: React.ReactNode;
}) {
  return (
    <section
      id="onboarding-stage"
      tabIndex={-1}
      aria-live="polite"
      className="rounded-2xl border border-white/10 bg-[#0E0E13]/85 backdrop-blur-xl p-5 sm:p-7 shadow-2xl min-w-0 focus:outline-none"
    >
      {readOnlyNotice && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {readOnlyNotice}
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200"
        >
          {errorBanner}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={stepKey}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
          transition={
            reduceMotion
              ? { duration: 0.12 }
              : { type: "spring", stiffness: 260, damping: 24 }
          }
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

export type { OnboardingCopy };
