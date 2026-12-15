"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, Lock, SkipForward, Sparkles } from "lucide-react";
import type { OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingStepState } from "@/lib/onboarding/server";

export function Timeline({
  steps,
  currentStepKey,
  onSelectStep,
  copy,
  bonusMap,
  reduceMotion,
}: {
  steps: OnboardingStepState[];
  currentStepKey: OnboardingStepKey;
  onSelectStep: (stepKey: OnboardingStepKey) => void;
  copy: OnboardingCopy;
  bonusMap: Record<OnboardingStepKey, boolean>;
  reduceMotion: boolean;
}) {
  const completedCount = steps.filter((s) => s.status === "completed").length;
  const progressRatio = steps.length > 0 ? completedCount / steps.length : 0;

  return (
    <>
      {/* Desktop Left Column Vertical Timeline */}
      <aside
        aria-label={copy.timeline.heading}
        className="hidden lg:flex flex-col rounded-2xl border border-white/10 bg-[#0E0E13]/85 backdrop-blur-xl p-5 h-fit sticky top-6"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-mono uppercase tracking-wider text-white/75">
            {copy.timeline.heading}
          </h2>
          <span className="text-xs font-mono text-violet-300">
            {completedCount}/{steps.length}
          </span>
        </div>

        <div className="relative pl-7 space-y-2.5">
          {/* SVG Animated Path Rail */}
          <svg
            aria-hidden="true"
            className="absolute left-3 top-3 bottom-3 w-1 h-[calc(100%-24px)] overflow-visible"
            preserveAspectRatio="none"
            viewBox="0 0 4 100"
          >
            <line
              x1="2"
              y1="0"
              x2="2"
              y2="100"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <motion.line
              x1="2"
              y1="0"
              x2="2"
              y2="100"
              stroke="#8B5CF6"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
              initial={false}
              animate={{ pathLength: Math.max(0.05, progressRatio) }}
              transition={reduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 120, damping: 20 }}
            />
          </svg>

          {steps.map((step, index) => {
            const isCurrent = step.stepKey === currentStepKey;
            const isCompleted = step.status === "completed";
            const isSkipped = step.status === "skipped";
            const isClickable = isCurrent || isCompleted || isSkipped || step.status !== "locked";
            const stepLabel = copy.steps[step.stepKey].navTitle;
            const isBonus = bonusMap[step.stepKey];

            return (
              <button
                key={step.stepKey}
                type="button"
                onClick={() => isClickable && onSelectStep(step.stepKey)}
                disabled={!isClickable}
                aria-current={isCurrent ? "step" : undefined}
                className={`group relative w-full text-left flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                  isCurrent
                    ? "bg-violet-500/15 border border-violet-500/35 text-white font-medium"
                    : isCompleted
                      ? "text-white/90 hover:bg-white/5 cursor-pointer"
                      : isClickable
                        ? "text-white/75 hover:bg-white/5 cursor-pointer"
                        : "text-white/60 cursor-not-allowed"
                }`}
              >
                {/* Node Circle */}
                <span className="absolute -left-[22px] flex items-center justify-center">
                  {isCurrent && !reduceMotion && (
                    <motion.span
                      className="absolute w-6 h-6 rounded-full bg-violet-500/30"
                      animate={{ scale: [1, 1.4, 1], opacity: [0.6, 0, 0.6] }}
                      transition={{ duration: 2, repeat: Infinity }}
                    />
                  )}
                  <motion.span
                    initial={false}
                    animate={isCompleted && !reduceMotion ? { scale: [1, 1.2, 1] } : { scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className={`relative z-10 w-4 h-4 rounded-full border flex items-center justify-center text-[9px] font-mono ${
                      isCompleted
                        ? "bg-emerald-500 border-emerald-400 text-black font-bold"
                        : isCurrent
                          ? "bg-violet-500 border-violet-300 text-white"
                          : isSkipped
                            ? "bg-white/10 border-white/25 text-white/80"
                            : "bg-[#0E0E13] border-white/25 text-white/75"
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    ) : isSkipped ? (
                      <SkipForward className="w-2 h-2" />
                    ) : (
                      <span>{index}</span>
                    )}
                  </motion.span>
                </span>

                <span className="truncate flex items-center gap-1.5">
                  {isBonus && <Sparkles className="w-3 h-3 text-violet-300 shrink-0" />}
                  <span className="truncate">{stepLabel}</span>
                </span>

                <span className="text-[10px] font-mono shrink-0 text-white/70">
                  {step.status === "locked" ? (
                    <Lock className="w-3 h-3 text-white/60" />
                  ) : isCompleted ? (
                    <span className="text-emerald-300">+{step.xp}</span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Mobile Top Horizontal Stepper */}
      <div className="lg:hidden rounded-2xl border border-white/10 bg-[#0E0E13]/85 backdrop-blur-xl px-4 py-3">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-medium text-white">
            {copy.steps[currentStepKey].navTitle}
          </span>
          <span className="font-mono text-violet-300">
            {completedCount}/{steps.length} {copy.timeline.progressLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5" role="list" aria-label={copy.timeline.heading}>
          {steps.map((s) => {
            const isCurrent = s.stepKey === currentStepKey;
            const isCompleted = s.status === "completed";
            return (
              <button
                key={s.stepKey}
                type="button"
                aria-label={copy.steps[s.stepKey].navTitle}
                onClick={() => (isCompleted || isCurrent || s.status !== "locked") && onSelectStep(s.stepKey)}
                className={`h-2 flex-1 rounded-full transition-all ${
                  isCompleted
                    ? "bg-emerald-400"
                    : isCurrent
                      ? "bg-violet-500"
                      : s.status === "skipped"
                        ? "bg-white/25"
                        : "bg-white/10"
                }`}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}
