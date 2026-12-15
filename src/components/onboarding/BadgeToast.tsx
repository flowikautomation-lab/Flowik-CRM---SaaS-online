"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Award, BrainCircuit, CheckCircle2, Kanban, MessageSquare, Users } from "lucide-react";
import type { OnboardingBadgeKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";

function BadgeIcon({ badgeKey }: { badgeKey: OnboardingBadgeKey }) {
  switch (badgeKey) {
    case "first_contact":
      return <MessageSquare className="w-5 h-5 text-emerald-300" />;
    case "ai_trained":
      return <BrainCircuit className="w-5 h-5 text-violet-300" />;
    case "funnel_built":
      return <Kanban className="w-5 h-5 text-sky-300" />;
    case "team_gathered":
      return <Users className="w-5 h-5 text-indigo-300" />;
    case "live_founder":
      return <Award className="w-5 h-5 text-amber-300" />;
  }
}

export function BadgeToast({
  event,
  copy,
  reduceMotion,
}: {
  event: { id: string; xpAwarded: number; badgeKey: OnboardingBadgeKey | null } | null;
  copy: OnboardingCopy;
  reduceMotion: boolean;
}) {
  return (
    <div aria-live="polite" className="fixed top-20 right-4 z-50 pointer-events-none">
      <AnimatePresence>
        {event && (
          <motion.div
            key={event.id}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.92 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.95 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-auto relative rounded-2xl border border-emerald-400/35 bg-[#0E0E13]/95 backdrop-blur-xl px-4 py-3 shadow-2xl flex items-center gap-3 min-w-[260px]"
          >
            {/* Subtle particle bursts (suppressed when reducedMotion=true) */}
            {!reduceMotion && (
              <div aria-hidden="true" className="absolute -inset-2 pointer-events-none overflow-visible">
                {[0, 1, 2, 3, 4].map((p) => (
                  <motion.span
                    key={p}
                    initial={{ opacity: 0.9, scale: 0, x: 24, y: 18 }}
                    animate={{
                      opacity: 0,
                      scale: 1.2,
                      x: 24 + Math.cos((p / 5) * Math.PI * 2) * 34,
                      y: 18 + Math.sin((p / 5) * Math.PI * 2) * 28,
                    }}
                    transition={{ duration: 0.7, ease: "easeOut" }}
                    className="absolute w-1.5 h-1.5 rounded-full bg-violet-400"
                  />
                ))}
              </div>
            )}

            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              {event.badgeKey ? (
                <BadgeIcon badgeKey={event.badgeKey} />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-300" />
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-white">
                {event.badgeKey
                  ? copy.gamification.badges[event.badgeKey].title
                  : copy.gamification.stepCompletedToast}
              </p>
              <p className="text-[11px] font-mono text-emerald-300">
                +{event.xpAwarded} {copy.gamification.xpLabel}
                {event.badgeKey ? ` · ${copy.gamification.badgeUnlockedToast}` : ""}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
