"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Loader2, SkipForward, Trophy } from "lucide-react";
import type { OnboardingLevelDefinition } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";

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
  reduceMotion,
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
  reduceMotion: boolean;
}) {
  const span = Math.max(1, level.nextLevelXp - level.minXp);
  const pct = founderUnlocked
    ? 100
    : Math.min(100, Math.max(4, Math.round(((totalXp - level.minXp) / span) * 100)));

  return (
    <footer className="sticky bottom-0 z-30 border-t border-white/10 bg-[#060609]/90 backdrop-blur-2xl px-4 sm:px-6 py-3.5">
      <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* XP + Level Progress */}
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-500/35 bg-violet-500/15 px-2.5 py-0.5 font-mono text-[11px] text-violet-200">
                <Trophy className="w-3 h-3 text-violet-300" />
                {copy.gamification.levelPrefix} {level.level} · {copy.gamification.levels[level.key]}
              </span>
              <span className="font-mono text-white/80 font-semibold">
                {totalXp} {copy.gamification.xpLabel}
              </span>
            </div>
            <span className="hidden md:inline text-[11px] text-white/75 truncate">
              {founderUnlocked ? copy.gamification.founderUnlocked : copy.gamification.founderGoal}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={copy.gamification.xpLabel}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative h-2.5 w-full rounded-full bg-white/10 overflow-hidden"
          >
            <motion.div
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={reduceMotion ? { duration: 0.1 } : { type: "spring", stiffness: 110, damping: 18 }}
              className="relative h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#6366F1] to-[#10B981]"
            >
              {!reduceMotion && (
                <motion.span
                  aria-hidden="true"
                  animate={{ x: ["-100%", "200%"] }}
                  transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
                  className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                />
              )}
            </motion.div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-end gap-2.5 shrink-0">
          {canSkip && canMutate && (
            <button
              type="button"
              disabled={loading}
              onClick={onSkip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-medium text-white/75 hover:bg-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{copy.controls.skipStep}</span>
            </button>
          )}

          <button
            type="button"
            disabled={loading || !canMutate}
            onClick={onPrimaryAction}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#1D4ED8] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-violet-500/20 hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50 touch-manipulation"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{copy.controls.saving}</span>
              </>
            ) : (
              <>
                <span>{primaryLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
