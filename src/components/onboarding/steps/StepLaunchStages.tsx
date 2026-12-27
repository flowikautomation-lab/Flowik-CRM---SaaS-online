"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, Award, Flame, Send, ShieldCheck } from "lucide-react";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import type { SandboxReplyData } from "@/app/onboarding/actions";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_VARIANTS,
} from "@/lib/motion";
import {
  AnimatedCheck,
  AnimatedField,
  CountUp,
  ProgressTrack,
  StepBlockItem,
  StepBlockStagger,
  useMotionPreferences,
} from "@/components/onboarding/motion";

export interface SandboxMessageItem {
  id: string;
  sender: "lead" | "ai";
  text: string;
  scoreData?: SandboxReplyData;
}

const SCORE_TONES = {
  hot: "border-[#40C4AA]/40 bg-[rgba(64,196,170,0.14)] text-[#40C4AA]",
  warm: "border-[#FFBD4C]/40 bg-[rgba(255,189,76,0.14)] text-[#FFBD4C]",
  cold: "border-[#33CFFF]/40 bg-[rgba(51,207,255,0.12)] text-[#33CFFF]",
} as const;

export function StepSandbox({
  snapshot,
  messages,
  onSendSandboxMessage,
  loading,
  copy,
  canMutate,
}: {
  snapshot: OnboardingSnapshot;
  messages: SandboxMessageItem[];
  onSendSandboxMessage: (text: string) => Promise<void>;
  loading: boolean;
  copy: OnboardingCopy;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  reduceMotion?: boolean;
}) {
  const { shouldReduceMotion, shouldPauseLoops } = useMotionPreferences();
  const [draft, setDraft] = useState("");
  const remaining = Math.max(0, snapshot.sandbox.maxMessages - snapshot.sandbox.messagesUsed);
  const latestScore = [...messages].reverse().find((msg) => msg.scoreData)?.scoreData;
  const tempKey =
    latestScore?.leadTemp === "hot" || latestScore?.leadTemp === "cold"
      ? latestScore.leadTemp
      : "warm";

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || loading || remaining <= 0 || !canMutate) return;
    setDraft("");
    await onSendSandboxMessage(text);
  };

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0} className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
            {copy.steps.sandbox.title}
          </h2>
          <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.sandbox.subtitle}</p>
        </div>
        <span className="rounded-full border border-[#272835] bg-[#1A1B25] px-3 py-1 text-xs font-mono tabular-nums text-[#F8F9FB]">
          {copy.steps.sandbox.budgetLabel}: <CountUp value={remaining} />
        </span>
      </StepBlockItem>

      <StepBlockItem index={1}>
        <div className="rounded-xl border border-[#272835] bg-[#0D0D12] p-4 space-y-3 min-h-[180px] max-h-[250px] overflow-y-auto">
          {messages.length === 0 && !loading ? (
            <p className="text-xs text-[#808897] text-center py-10">
              {copy.steps.sandbox.minInteractionsHint}
            </p>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <m.div
                  key={msg.id}
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className={`flex ${msg.sender === "lead" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.sender === "lead"
                        ? "bg-[#2563EB] text-white"
                        : "bg-[#1A1B25] border border-[#272835] text-[#F8F9FB]"
                    }`}
                  >
                    {msg.text}
                  </div>
                </m.div>
              ))}

              {loading && (
                <m.div
                  key="ai-typing"
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex justify-start"
                >
                  <div
                    role="status"
                    aria-live="polite"
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-[#1A1B25] border border-[#272835] px-4 py-3"
                  >
                    <span className="sr-only">{copy.steps.sandbox.typingLabel}</span>
                    {[0, 1, 2].map((dot) => (
                      <m.span
                        key={dot}
                        aria-hidden="true"
                        animate={shouldPauseLoops ? undefined : { y: [0, -4, 0] }}
                        transition={
                          shouldPauseLoops
                            ? undefined
                            : {
                                duration: MOTION_DURATIONS.slow,
                                repeat: Infinity,
                                delay: dot * 0.12,
                                ease: "easeInOut",
                              }
                        }
                        className="w-1.5 h-1.5 rounded-full bg-[#A4ABB8]"
                      />
                    ))}
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </StepBlockItem>

      <AnimatePresence mode="wait" initial={false}>
        {latestScore && (
          <m.div
            key={`${latestScore.leadScore}-${latestScore.leadTemp}`}
            aria-live="polite"
            variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
            initial="hidden"
            animate="visible"
            exit="exit"
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs ${SCORE_TONES[tempKey]}`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[#F8F9FB] truncate">{latestScore.intentSummary}</span>
            </div>
            <span className="font-mono font-semibold tabular-nums shrink-0">
              {copy.steps.sandbox.liveScoreTitle}:{" "}
              <CountUp
                value={latestScore.leadScore}
                from={0}
                animateOnMount
                suffix={` (${latestScore.leadTemp.toUpperCase()})`}
              />
            </span>
          </m.div>
        )}
      </AnimatePresence>

      <StepBlockItem index={2}>
        <form onSubmit={handleSend} className="flex gap-2 items-center">
          <AnimatedField className="flex-1">
            <input
              type="text"
              disabled={!canMutate || remaining <= 0 || loading}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={copy.steps.sandbox.inputPlaceholder}
              className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none"
            />
          </AnimatedField>
          <m.button
            type="submit"
            disabled={!canMutate || draft.trim().length < 2 || remaining <= 0 || loading}
            whileHover={
              !canMutate || draft.trim().length < 2 || remaining <= 0 || loading
                ? undefined
                : hoverAnim
            }
            whileTap={
              !canMutate || draft.trim().length < 2 || remaining <= 0 || loading
                ? undefined
                : tapAnim
            }
            transition={microTransition}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer shrink-0 transition-colors"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{copy.steps.sandbox.sendButton}</span>
          </m.button>
        </form>
      </StepBlockItem>
    </StepBlockStagger>
  );
}

export function StepLaunch({
  aiDisclosureChecked,
  setAiDisclosureChecked,
  handoffChecked,
  setHandoffChecked,
  hoursChecked,
  setHoursChecked,
  founderUnlocked,
  copy,
  canMutate,
  totalXp,
  validationShakeKey = 0,
}: {
  aiDisclosureChecked: boolean;
  setAiDisclosureChecked: (v: boolean) => void;
  handoffChecked: boolean;
  setHandoffChecked: (v: boolean) => void;
  hoursChecked: boolean;
  setHoursChecked: (v: boolean) => void;
  founderUnlocked: boolean;
  copy: OnboardingCopy;
  reduceMotion?: boolean;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  totalXp?: number;
  validationShakeKey?: number;
}) {
  const { shouldReduceMotion } = useMotionPreferences();

  // Single coordinated completion sequence capped at <= 1.2s
  if (founderUnlocked) {
    const t = (delay: number, duration: number = MOTION_DURATIONS.normal) =>
      shouldReduceMotion
        ? { duration: MOTION_DURATIONS.reduced, delay: 0 }
        : { duration, delay, ease: MOTION_EASINGS.standard };

    const summaryRows = [
      {
        label: copy.steps.launch.summaryStatusLabel,
        value: copy.steps.launch.summaryStatusValue,
      },
      {
        label: copy.steps.launch.summaryComplianceLabel,
        value: copy.steps.launch.summaryComplianceValue,
      },
      {
        label: copy.steps.launch.summaryRewardLabel,
        value:
          typeof totalXp === "number"
            ? `${copy.gamification.founderUnlocked} · ${totalXp} ${copy.gamification.xpLabel}`
            : copy.gamification.founderUnlocked,
      },
    ];

    return (
      <div className="space-y-6 py-2">
        {/* 1) Rail completes (0.00s - 0.35s) + Final check node draws */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <ProgressTrack progress={1} tone="success" ariaLabel={copy.steps.launch.title} />
            </div>
            <m.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={t(0, MOTION_DURATIONS.normal)}
              className="w-10 h-10 rounded-full border border-[#40C4AA]/50 bg-[rgba(64,196,170,0.16)] flex items-center justify-center shrink-0"
            >
              <AnimatedCheck size={20} strokeWidth={2.6} className="text-[#40C4AA]" />
            </m.div>
          </div>

          {/* 2) Title & subtitle fadeUp (0.18s - 0.53s) */}
          <m.div
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={t(0.18, MOTION_DURATIONS.normal)}
          >
            <h2 tabIndex={-1} className="text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
              {copy.steps.launch.celebrationTitle}
            </h2>
            <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.launch.celebrationSubtitle}</p>
          </m.div>
        </div>

        {/* 3) Summary card staggers in (0.35s - 0.80s) */}
        <m.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={t(0.35, MOTION_DURATIONS.normal)}
          className="rounded-xl border border-[#272835] bg-[#1A1B25] divide-y divide-[#272835]"
        >
          {summaryRows.map((row, idx) => (
            <m.div
              key={row.label}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={t(0.42 + idx * 0.08, MOTION_DURATIONS.fast)}
              className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="text-[#808897]">{row.label}</span>
              <span className="text-[#F8F9FB] font-medium inline-flex items-center gap-1.5">
                {idx === 2 && <Award className="w-3.5 h-3.5 text-[#40C4AA]" aria-hidden="true" />}
                <span>{row.value}</span>
              </span>
            </m.div>
          ))}
        </m.div>

        {/* 4) Primary Dashboard CTA finishes cleanly <= 1.15s */}
        <m.div
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={t(0.75, MOTION_DURATIONS.normal)}
          className="flex flex-wrap items-center gap-3 pt-1"
        >
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            <span>{copy.steps.launch.goToDashboardCta}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-4 py-2.5 text-sm font-medium text-[#F8F9FB] transition-colors"
          >
            <span>{copy.controls.backToSettings}</span>
          </Link>
        </m.div>
      </div>
    );
  }

  const checklist = [
    {
      checked: aiDisclosureChecked,
      set: setAiDisclosureChecked,
      label: copy.steps.launch.checkAiDisclosure,
    },
    {
      checked: handoffChecked,
      set: setHandoffChecked,
      label: copy.steps.launch.checkHumanHandoff,
    },
    {
      checked: hoursChecked,
      set: setHoursChecked,
      label: copy.steps.launch.checkBusinessHours,
    },
  ];

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0}>
        <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
          {copy.steps.launch.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.launch.subtitle}</p>
      </StepBlockItem>

      <StepBlockItem index={1} className="space-y-3">
        {checklist.map((item) => {
          const shouldShake = !shouldReduceMotion && validationShakeKey > 0 && !item.checked;
          return (
            <m.label
              key={`${item.label}-${shouldShake ? validationShakeKey : 0}`}
              variants={MOTION_VARIANTS.errorShake}
              initial="idle"
              animate={shouldShake ? "shake" : "idle"}
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-sm cursor-pointer transition-colors ${
                item.checked
                  ? "border-[#40C4AA]/40 bg-[rgba(64,196,170,0.08)] text-[#F8F9FB]"
                  : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8] hover:border-[#353849] hover:text-[#F8F9FB]"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  disabled={!canMutate}
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="mt-0.5 rounded border-[#353849] bg-[#14161F] accent-[#40C4AA]"
                />
                <span className="leading-relaxed">{item.label}</span>
              </div>
              <span className="w-4 h-4 shrink-0 mt-0.5 flex items-center justify-center">
                {item.checked && (
                  <AnimatedCheck size={14} strokeWidth={2.5} className="text-[#40C4AA]" />
                )}
              </span>
            </m.label>
          );
        })}
      </StepBlockItem>

      <StepBlockItem index={2}>
        <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5 flex items-center gap-2.5 text-xs text-[#A4ABB8]">
          <ShieldCheck className="w-4 h-4 text-[#40C4AA] shrink-0" aria-hidden="true" />
          <span>{copy.gamification.founderGoal}</span>
        </div>
      </StepBlockItem>

      <StepBlockItem index={3}>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-4 flex items-start gap-3 text-xs">
          <Award className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-emerald-700 dark:text-emerald-300">
              Bônus liberado para assinantes: Programa de Associados Flowik CRM
            </p>
            <p className="text-zinc-600 dark:text-[#A4ABB8] leading-relaxed">
              Depois de ativar seu plano, acesse a aba <strong>Associados</strong> no CRM para gerar
              seu link exclusivo e ganhar <strong>20% por venda direta + 5% na rede</strong>,
              medalhas (Bronze a Diamante) e placas oficiais Flowik.
            </p>
          </div>
        </div>
      </StepBlockItem>
    </StepBlockStagger>
  );
}

export function StepBonus({
  stepKey,
  enabled,
  setEnabled,
  copy,
  canMutate,
}: {
  stepKey: "bonus_flows" | "bonus_hours";
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  copy: OnboardingCopy;
  canMutate: boolean;
}) {
  const data = copy.steps[stepKey];

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0}>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2563EB]/40 bg-[rgba(37,99,235,0.14)] px-2.5 py-0.5 text-[11px] font-mono font-semibold text-[#EFF8FF]">
          PRO · {copy.timeline.bonusTag}
        </span>
      </StepBlockItem>

      <StepBlockItem index={1}>
        <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
          {data.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">{data.subtitle}</p>
      </StepBlockItem>

      <StepBlockItem index={2}>
        <label className="flex items-center justify-between gap-3 rounded-xl border border-[#272835] bg-[#1A1B25] p-4 text-sm text-[#F8F9FB] cursor-pointer hover:border-[#353849] transition-colors">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              disabled={!canMutate}
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-[#353849] bg-[#14161F] accent-[#2563EB]"
            />
            <span>{data.toggleLabel}</span>
          </div>
          {enabled && <AnimatedCheck size={14} strokeWidth={2.5} className="text-[#40C4AA]" />}
        </label>
      </StepBlockItem>
    </StepBlockStagger>
  );
}
