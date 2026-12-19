"use client";

import React from "react";
import { m } from "framer-motion";
import { ArrowRight, Loader2, SkipForward, Trophy } from "lucide-react";
import type { OnboardingLevelDefinition } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import { MOTION_DISTANCES, MOTION_DURATIONS, MOTION_EASINGS } from "@/lib/motion";
import { CountUp, ProgressTrack, useMotionPreferences } from "./motion";

export function XPBar({
  totalXp,
  level,
  founderUnlocked,
  canSkip,
  onSkip,
  primaryLabel,
  onPrimaryAction,
  loading,
  canMutate,
  copy,
}: {
  totalXp: number;
  level: OnboardingLevelDefinition;
  founderUnlocked: boolean;
  canSkip: boolean;
  onSkip: () => void;
  primaryLabel: string;
  onPrimaryAction: () => void;
  loading: boolean;
  canMutate: boolean;
  copy: OnboardingCopy;
  reduceMotion?: boolean;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const span = Math.max(1, level.nextLevelXp - level.minXp);
  const ratio = founderUnlocked
    ? 1
    : Math.min(1, Math.max(0.04, (totalXp - level.minXp) / span));

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <footer className="sticky bottom-0 z-30 border-t border-[#272835] bg-[#090A0F]/95 px-4 sm:px-6 py-3.5">
      <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* XP + Level Progress */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                  founderUnlocked
                    ? "border-[#40C4AA]/35 bg-[rgba(64,196,170,0.14)] text-[#40C4AA]"
                    : "border-[#272835] bg-[#1A1B25] text-[#F8F9FB]"
                }`}
              >
                <Trophy
                  className={`w-3 h-3 ${founderUnlocked ? "text-[#40C4AA]" : "text-[#2563EB]"}`}
                  aria-hidden="true"
                />
                {copy.gamification.levelPrefix} {level.level} · {copy.gamification.levels[level.key]}
              </span>
              <span className="font-mono text-[#F8F9FB] font-semibold">
                <CountUp value={totalXp} suffix={` ${copy.gamification.xpLabel}`} />
              </span>
            </div>
            <span className="hidden md:inline text-[11px] text-[#A4ABB8] truncate">
              {founderUnlocked ? copy.gamification.founderUnlocked : copy.gamification.founderGoal}
            </span>
          </div>

          <ProgressTrack
            progress={ratio}
            tone={founderUnlocked ? "success" : "accent"}
            ariaLabel={copy.gamification.xpLabel}
          />
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-end gap-2.5 shrink-0">
          {canSkip && canMutate && (
            <m.button
              type="button"
              disabled={loading}
              onClick={onSkip}
              whileHover={loading ? undefined : hoverAnim}
              whileTap={loading ? undefined : tapAnim}
              transition={microTransition}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#1A1B25] px-3.5 py-2.5 text-xs font-medium text-[#A4ABB8] hover:bg-[#272835] hover:text-[#F8F9FB] transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.controls.skipStep}</span>
            </m.button>
          )}

          <m.button
            type="button"
            disabled={loading || !canMutate}
            onClick={onPrimaryAction}
            whileHover={loading || !canMutate ? undefined : hoverAnim}
            whileTap={loading || !canMutate ? undefined : tapAnim}
            transition={microTransition}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#090A0F]"
          >
            <span>{loading ? copy.controls.saving : primaryLabel}</span>
            <span className="inline-flex w-4 h-4 items-center justify-center shrink-0" aria-hidden="true">
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowRight className="w-4 h-4" />
              )}
            </span>
          </m.button>
        </div>
      </div>
    </footer>
  );
}
