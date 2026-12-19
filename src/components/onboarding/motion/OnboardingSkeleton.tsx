"use client";

import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { MOTION_DURATIONS, MOTION_EASINGS } from "@/lib/motion";
import { useMotionPreferences } from "./useMotionPreferences";

export function OnboardingSkeletonBlock({
  className = "h-4 w-full rounded-lg",
}: {
  className?: string;
}) {
  return <div aria-hidden="true" className={`crm-skeleton ${className}`} />;
}

export function OnboardingStepSkeleton({
  className = "",
}: {
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`min-h-[320px] space-y-5 ${className}`}
    >
      <div className="space-y-2.5">
        <OnboardingSkeletonBlock className="h-7 w-2/3 max-w-sm rounded-lg" />
        <OnboardingSkeletonBlock className="h-4 w-5/6 max-w-md rounded-md" />
      </div>

      <OnboardingSkeletonBlock className="h-20 w-full rounded-xl" />

      <div className="space-y-2.5">
        <OnboardingSkeletonBlock className="h-12 w-full rounded-xl" />
        <OnboardingSkeletonBlock className="h-12 w-full rounded-xl" />
        <OnboardingSkeletonBlock className="h-12 w-full rounded-xl" />
      </div>

      <div className="grid sm:grid-cols-2 gap-4 pt-1">
        <OnboardingSkeletonBlock className="h-11 w-full rounded-lg" />
        <OnboardingSkeletonBlock className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function OnboardingPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading onboarding"
      className="crm-theme min-h-screen bg-[#0D0D12] text-[#F8F9FB] flex flex-col"
    >
      <header className="border-b border-[#272835] bg-[#090A0F] px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <OnboardingSkeletonBlock className="h-7 w-28 rounded-lg" />
            <OnboardingSkeletonBlock className="hidden sm:block h-5 w-24 rounded-full" />
          </div>
          <div className="flex items-center gap-2">
            <OnboardingSkeletonBlock className="h-8 w-20 rounded-lg" />
            <OnboardingSkeletonBlock className="h-8 w-24 rounded-lg" />
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] gap-5 items-start">
        {/* Desktop Timeline Skeleton */}
        <div className="hidden lg:block rounded-2xl border border-[#272835] bg-[#14161F] p-5 space-y-3">
          <div className="flex justify-between items-center mb-2">
            <OnboardingSkeletonBlock className="h-3.5 w-20 rounded-md" />
            <OnboardingSkeletonBlock className="h-3.5 w-10 rounded-md" />
          </div>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
            <OnboardingSkeletonBlock key={idx} className="h-8 w-full rounded-[10px]" />
          ))}
        </div>

        {/* Center Stage Skeleton */}
        <div className="space-y-4">
          <div className="lg:hidden rounded-2xl border border-[#272835] bg-[#14161F] px-4 py-3 space-y-2">
            <div className="flex justify-between">
              <OnboardingSkeletonBlock className="h-3.5 w-28 rounded-md" />
              <OnboardingSkeletonBlock className="h-3.5 w-12 rounded-md" />
            </div>
            <OnboardingSkeletonBlock className="h-2 w-full rounded-full" />
          </div>

          <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 sm:p-8">
            <OnboardingStepSkeleton />
          </section>
        </div>

        {/* Right Companion Card Skeleton */}
        <div className="hidden lg:block rounded-2xl border border-[#272835] bg-[#14161F] p-5 space-y-4">
          <OnboardingSkeletonBlock className="h-5 w-24 rounded-md" />
          <OnboardingSkeletonBlock className="h-6 w-28 rounded-full" />
          <OnboardingSkeletonBlock className="h-24 w-full rounded-xl" />
        </div>
      </main>

      <footer className="border-t border-[#272835] bg-[#090A0F] px-4 sm:px-6 py-3.5">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex-1 space-y-2">
            <OnboardingSkeletonBlock className="h-4 w-44 rounded-full" />
            <OnboardingSkeletonBlock className="h-2 w-full rounded-full" />
          </div>
          <OnboardingSkeletonBlock className="h-10 w-44 rounded-lg" />
        </div>
      </footer>
    </div>
  );
}

export interface SkeletonCrossfadeProps {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Transitions from a reserved-geometry shimmer skeleton to real content
 * with a clean 0.2s fadeIn (0.15s under reduced motion) and zero layout shift.
 */
export function SkeletonCrossfade({
  isLoading,
  skeleton,
  children,
  className = "",
}: SkeletonCrossfadeProps) {
  const { shouldReduceMotion } = useMotionPreferences();
  const duration = shouldReduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.fast;

  return (
    <div className={className} data-reduce-motion={shouldReduceMotion ? "true" : "false"}>
      <AnimatePresence mode="wait" initial={false}>
        {isLoading ? (
          <m.div
            key="skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: MOTION_EASINGS.standard }}
          >
            {skeleton}
          </m.div>
        ) : (
          <m.div
            key="content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration, ease: MOTION_EASINGS.enter }}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
