"use client";

import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { Award, BrainCircuit, Kanban, MessageSquare, Users } from "lucide-react";
import type { OnboardingBadgeKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import { MOTION_VARIANTS } from "@/lib/motion";
import { AnimatedCheck, useMotionPreferences } from "./motion";

function BadgeIcon({ badgeKey }: { badgeKey: OnboardingBadgeKey }) {
  switch (badgeKey) {
    case "first_contact":
      return <MessageSquare className="w-4 h-4 text-[#40C4AA]" aria-hidden="true" />;
    case "ai_trained":
      return <BrainCircuit className="w-4 h-4 text-[#33CFFF]" aria-hidden="true" />;
    case "funnel_built":
      return <Kanban className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />;
    case "team_gathered":
      return <Users className="w-4 h-4 text-[#F8F9FB]" aria-hidden="true" />;
    case "live_founder":
      return <Award className="w-4 h-4 text-[#FFBD4C]" aria-hidden="true" />;
  }
}

export function BadgeToast({
  event,
  copy,
}: {
  event: { id: string; xpAwarded: number; badgeKey: OnboardingBadgeKey | null } | null;
  copy: OnboardingCopy;
  reduceMotion?: boolean;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const variant = shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn;

  return (
    <div aria-live="polite" className="fixed top-20 right-4 z-50 pointer-events-none">
      <AnimatePresence mode="wait">
        {event && (
          <m.div
            key={event.id}
            variants={variant}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="pointer-events-auto rounded-xl border border-[#40C4AA]/35 bg-[#14161F] px-4 py-3 flex items-center gap-3 min-w-[260px]"
          >
            <div className="w-9 h-9 rounded-lg bg-[rgba(64,196,170,0.14)] border border-[#40C4AA]/35 flex items-center justify-center shrink-0">
              {event.badgeKey ? (
                <BadgeIcon badgeKey={event.badgeKey} />
              ) : (
                <AnimatedCheck size={16} strokeWidth={2.5} className="text-[#40C4AA]" />
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#F8F9FB]">
                {event.badgeKey
                  ? copy.gamification.badges[event.badgeKey].title
                  : copy.gamification.stepCompletedToast}
              </p>
              <p className="text-[11px] font-mono tabular-nums text-[#40C4AA]">
                +{event.xpAwarded} {copy.gamification.xpLabel}
                {event.badgeKey ? ` · ${copy.gamification.badgeUnlockedToast}` : ""}
              </p>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
