"use client";

import React from "react";
import { AnimatePresence, m } from "framer-motion";
import type { OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import { MOTION_VARIANTS } from "@/lib/motion";
import { StepTransition, useMotionPreferences, type StepDirection } from "./motion";

export function StepStage({
  stepKey,
  direction = 1,
  announcement,
  errorBanner,
  readOnlyNotice,
  children,
}: {
  stepKey: OnboardingStepKey;
  reduceMotion?: boolean;
  direction?: StepDirection;
  announcement?: string;
  errorBanner: string | null;
  readOnlyNotice: string | null;
  children: React.ReactNode;
}) {
  const { shouldReduceMotion } = useMotionPreferences();

  return (
    <section
      id="onboarding-stage"
      tabIndex={-1}
      className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 sm:p-8 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
    >
      {readOnlyNotice && (
        <div className="mb-4 rounded-xl border border-[#FFBD4C]/30 bg-[rgba(255,189,76,0.14)] px-4 py-2.5 text-xs text-[#FFBD4C]">
          {readOnlyNotice}
        </div>
      )}

      <AnimatePresence initial={false}>
        {errorBanner && (
          <m.div
            key={errorBanner}
            role="alert"
            variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="mb-4"
          >
            <m.div
              variants={MOTION_VARIANTS.errorShake}
              initial={shouldReduceMotion ? "idle" : "idle"}
              animate={shouldReduceMotion ? "idle" : "shake"}
              className="rounded-xl border border-[#DF1C41]/40 bg-[rgba(223,28,65,0.14)] px-4 py-2.5 text-xs text-[#ED8296]"
            >
              {errorBanner}
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      <StepTransition
        stepKey={stepKey}
        direction={direction}
        announcement={announcement}
      >
        {children}
      </StepTransition>
    </section>
  );
}

export type { OnboardingCopy };
