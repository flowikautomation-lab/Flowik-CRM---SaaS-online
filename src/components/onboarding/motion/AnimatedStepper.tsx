"use client";

import React from "react";
import { m } from "framer-motion";
import { Lock, SkipForward } from "lucide-react";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  MOTION_VARIANTS,
  clampStaggerIndex,
} from "@/lib/motion";
import { AnimatedCheck } from "./AnimatedCheck";
import { useMotionPreferences } from "./useMotionPreferences";

export interface StepperItem {
  key: string;
  label: string;
  status: "locked" | "current" | "completed" | "skipped";
  xp?: number;
  isBonus?: boolean;
}

export interface AnimatedStepperProps {
  heading: string;
  progressLabel: string;
  steps: readonly StepperItem[];
  currentStepKey: string;
  onSelectStep: (stepKey: string) => void;
  layoutIdPrefix?: string;
  statusLabels?: {
    completed: string;
    current: string;
    locked: string;
  };
  /** Optional override for isolated preview page to show both views cleanly */
  mode?: "responsive" | "desktop" | "mobile";
}

export function AnimatedStepper({
  heading,
  progressLabel,
  steps,
  currentStepKey,
  onSelectStep,
  layoutIdPrefix = "onboarding-stepper",
  statusLabels,
  mode = "responsive",
}: AnimatedStepperProps) {
  const { shouldReduceMotion, shouldPauseLoops } = useMotionPreferences();
  const completedCount = steps.filter((s) => s.status === "completed").length;
  const currentIndex = Math.max(
    0,
    steps.findIndex((s) => s.key === currentStepKey)
  );
  const progressRatio =
    steps.length > 1
      ? Math.max(completedCount, currentIndex) / (steps.length - 1)
      : completedCount > 0
        ? 1
        : 0;

  const railTransition = shouldReduceMotion
    ? { duration: MOTION_DURATIONS.reduced }
    : MOTION_SPRINGS.smooth;

  const desktopVisibility =
    mode === "desktop" ? "flex" : mode === "mobile" ? "hidden" : "hidden lg:flex";
  const mobileVisibility =
    mode === "mobile" ? "block" : mode === "desktop" ? "hidden" : "lg:hidden";

  return (
    <>
      {/* Desktop Vertical Timeline */}
      <aside
        aria-label={heading}
        className={`${desktopVisibility} flex-col rounded-2xl border border-[#272835] bg-[#14161F] p-5 h-fit ${
          mode === "responsive" ? "sticky top-6" : ""
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-medium uppercase tracking-wider text-[#808897]">
            {heading}
          </h2>
          <span className="text-xs font-mono tabular-nums text-[#F8F9FB]">
            {completedCount}/{steps.length}
          </span>
        </div>

        <div className="relative pl-7 space-y-2">
          {/* SVG Animated Progress Rail */}
          <svg
            aria-hidden="true"
            className="absolute left-[11px] top-3 bottom-3 w-1 h-[calc(100%-24px)] overflow-visible"
            preserveAspectRatio="none"
            viewBox="0 0 4 100"
          >
            <line
              x1="2"
              y1="0"
              x2="2"
              y2="100"
              stroke="#272835"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            <m.line
              x1="2"
              y1="0"
              x2="2"
              y2="100"
              stroke="#40C4AA"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: Math.min(1, Math.max(0.02, progressRatio)) }}
              transition={railTransition}
            />
          </svg>

          {steps.map((step, index) => {
            const isCurrent = step.key === currentStepKey;
            const isCompleted = step.status === "completed";
            const isSkipped = step.status === "skipped";
            const isLocked = step.status === "locked" && !isCurrent;
            const isClickable = !isLocked;
            const stateText = isCompleted
              ? statusLabels?.completed
              : isCurrent
                ? statusLabels?.current
                : isLocked
                  ? statusLabels?.locked
                  : undefined;

            return (
              <m.div
                key={step.key}
                custom={{
                  index: clampStaggerIndex(index),
                  reduced: shouldReduceMotion,
                }}
                variants={MOTION_VARIANTS.listItem}
                initial="hidden"
                animate="visible"
                className="relative"
              >
                <button
                  type="button"
                  onClick={() => isClickable && onSelectStep(step.key)}
                  disabled={!isClickable}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`group relative w-full text-left flex items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    isCurrent
                      ? "text-[#F8F9FB] font-medium"
                      : isCompleted
                        ? "text-[#F8F9FB] hover:bg-[#1A1B25] cursor-pointer"
                        : isClickable
                          ? "text-[#A4ABB8] hover:bg-[#1A1B25] hover:text-[#F8F9FB] cursor-pointer"
                          : "text-[#808897] opacity-55 cursor-not-allowed"
                  }`}
                >
                  {/* Sliding active background highlight */}
                  {isCurrent && (
                    <m.span
                      layoutId={`${layoutIdPrefix}-active-desktop`}
                      transition={
                        shouldReduceMotion
                          ? { duration: MOTION_DURATIONS.reduced }
                          : MOTION_SPRINGS.light
                      }
                      aria-hidden="true"
                      className="absolute inset-0 rounded-[10px] border border-[#353849] bg-[#1A1B25]"
                    />
                  )}

                  {/* Timeline Node */}
                  <span className="absolute -left-[22px] z-10 flex items-center justify-center">
                    <m.span
                      initial={false}
                      animate={{
                        scale:
                          isCurrent && !shouldPauseLoops
                            ? [1, MOTION_DISTANCES.pulseScale, 1]
                            : 1,
                        backgroundColor: isCompleted
                          ? "rgba(64, 196, 170, 0.16)"
                          : isCurrent
                            ? "#2563EB"
                            : isSkipped
                              ? "#272835"
                              : "#14161F",
                        borderColor: isCompleted
                          ? "#40C4AA"
                          : isCurrent
                            ? "#2563EB"
                            : isSkipped
                              ? "#353849"
                              : "#353849",
                      }}
                      transition={
                        isCurrent && !shouldPauseLoops
                          ? {
                              scale: {
                                duration: MOTION_DURATIONS.pulseLoop,
                                repeat: Infinity,
                                ease: "easeInOut",
                              },
                              backgroundColor: {
                                duration: MOTION_DURATIONS.fast,
                                ease: MOTION_EASINGS.standard,
                              },
                              borderColor: {
                                duration: MOTION_DURATIONS.fast,
                                ease: MOTION_EASINGS.standard,
                              },
                            }
                          : {
                              duration: shouldReduceMotion
                                ? MOTION_DURATIONS.reduced
                                : MOTION_DURATIONS.fast,
                              ease: MOTION_EASINGS.standard,
                            }
                      }
                      className="relative w-4 h-4 rounded-full border flex items-center justify-center text-[9px] font-mono tabular-nums"
                    >
                      {isCompleted ? (
                        <AnimatedCheck size={10} strokeWidth={2.8} className="text-[#40C4AA]" />
                      ) : isSkipped ? (
                        <SkipForward className="w-2.5 h-2.5 text-[#A4ABB8]" />
                      ) : (
                        <span className={isCurrent ? "text-white font-semibold" : "text-[#A4ABB8]"}>
                          {index}
                        </span>
                      )}
                    </m.span>
                  </span>

                  <span className="relative z-10 truncate flex items-center gap-1.5">
                    {step.isBonus && (
                      <span className="rounded-full border border-[#2563EB]/40 bg-[rgba(37,99,235,0.14)] px-1.5 py-0.5 text-[9px] font-mono font-semibold text-[#EFF8FF] shrink-0">
                        PRO
                      </span>
                    )}
                    <span className="truncate">{step.label}</span>
                    {stateText && <span className="sr-only"> ({stateText})</span>}
                  </span>

                  <span className="relative z-10 text-[10px] font-mono tabular-nums shrink-0 text-[#808897]">
                    {isLocked ? (
                      <Lock className="w-3 h-3 text-[#808897]" aria-hidden="true" />
                    ) : isCompleted && typeof step.xp === "number" ? (
                      <span className="text-[#40C4AA]">+{step.xp}</span>
                    ) : null}
                  </span>
                </button>
              </m.div>
            );
          })}
        </div>
      </aside>

      {/* Mobile Top Horizontal Stepper */}
      <nav
        aria-label={heading}
        className={`${mobileVisibility} rounded-2xl border border-[#272835] bg-[#14161F] px-4 py-3`}
      >
        <div className="flex items-center justify-between text-xs mb-2.5">
          <span className="font-medium text-[#F8F9FB] truncate">
            {steps[currentIndex]?.label ?? heading}
          </span>
          <span className="font-mono tabular-nums text-[#A4ABB8] shrink-0 ml-2">
            {completedCount}/{steps.length} {progressLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {steps.map((s, idx) => {
            const isCurrent = s.key === currentStepKey;
            const isCompleted = s.status === "completed";
            const isLocked = s.status === "locked" && !isCurrent;

            return (
              <button
                key={s.key}
                type="button"
                disabled={isLocked}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`${idx + 1}. ${s.label}`}
                onClick={() => !isLocked && onSelectStep(s.key)}
                className="relative h-2 flex-1 rounded-full bg-[#272835] overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-60"
              >
                {isCompleted && (
                  <m.span
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={railTransition}
                    style={{ transformOrigin: "left" }}
                    className="absolute inset-0 rounded-full bg-[#40C4AA]"
                  />
                )}
                {isCurrent && (
                  <m.span
                    layoutId={`${layoutIdPrefix}-active-mobile`}
                    transition={
                      shouldReduceMotion
                        ? { duration: MOTION_DURATIONS.reduced }
                        : MOTION_SPRINGS.light
                    }
                    className="absolute inset-0 rounded-full bg-[#2563EB]"
                  />
                )}
                {!isCompleted && !isCurrent && s.status === "skipped" && (
                  <span className="absolute inset-0 rounded-full bg-[#353849]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
