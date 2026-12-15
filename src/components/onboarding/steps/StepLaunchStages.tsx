"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Award, CheckCircle2, Flame, Send, ShieldCheck, Sparkles } from "lucide-react";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import type { SandboxReplyData } from "@/app/onboarding/actions";
import { StageSceneSlot } from "@/components/onboarding/StageSceneSlot";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

export interface SandboxMessageItem {
  id: string;
  sender: "lead" | "ai";
  text: string;
  scoreData?: SandboxReplyData;
}

export function StepSandbox({
  snapshot,
  messages,
  onSendSandboxMessage,
  loading,
  copy,
  canMutate,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
  reduceMotion = false,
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
  const [draft, setDraft] = useState("");
  const remaining = Math.max(0, snapshot.sandbox.maxMessages - snapshot.sandbox.messagesUsed);
  const latestScore = [...messages].reverse().find((m) => m.scoreData)?.scoreData;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || loading || remaining <= 0 || !canMutate) return;
    setDraft("");
    await onSendSandboxMessage(text);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.sandbox.title}</h2>
          <p className="text-sm text-white/60 mt-1">{copy.steps.sandbox.subtitle}</p>
        </div>
        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-mono text-white/80">
          {copy.steps.sandbox.budgetLabel}: {remaining}
        </span>
      </div>

      <StageSceneSlot
        scene="chatBubbles"
        quality={quality}
        is3dReady={is3dReady && !reduceMotion}
        dpr={dpr}
        onContextLost={onContextLost}
        leadTemp={latestScore?.leadTemp ?? "warm"}
        a11yLabel={copy.sceneA11y.chatBubbles}
      />

      <div className="rounded-2xl border border-white/10 bg-[#141419] p-4 space-y-3 min-h-[160px] max-h-[240px] overflow-y-auto">
        {messages.length === 0 ? (
          <p className="text-xs text-white/50 text-center py-8">
            {copy.steps.sandbox.minInteractionsHint}
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === "lead" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.sender === "lead"
                    ? "bg-[#246BFF] text-white"
                    : "bg-[#18181F] border border-white/10 text-white/90"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))
        )}
      </div>

      {latestScore && (
        <div
          aria-live="polite"
          className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="text-white/90">{latestScore.intentSummary}</span>
          </div>
          <span className="font-mono font-semibold text-emerald-300">
            {copy.steps.sandbox.liveScoreTitle}: {latestScore.leadScore} ({latestScore.leadTemp.toUpperCase()})
          </span>
        </div>
      )}

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          type="text"
          disabled={!canMutate || remaining <= 0 || loading}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={copy.steps.sandbox.inputPlaceholder}
          className="flex-1 rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
        />
        <button
          type="submit"
          disabled={!canMutate || draft.trim().length < 2 || remaining <= 0 || loading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black hover:bg-white/90 disabled:opacity-45 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{copy.steps.sandbox.sendButton}</span>
        </button>
      </form>
    </div>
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
  reduceMotion,
  canMutate,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
}: {
  aiDisclosureChecked: boolean;
  setAiDisclosureChecked: (v: boolean) => void;
  handoffChecked: boolean;
  setHandoffChecked: (v: boolean) => void;
  hoursChecked: boolean;
  setHoursChecked: (v: boolean) => void;
  founderUnlocked: boolean;
  copy: OnboardingCopy;
  reduceMotion: boolean;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
}) {
  if (founderUnlocked) {
    return (
      <div className="text-center py-4 space-y-5">
        <StageSceneSlot
          scene="celebration"
          quality={quality}
          is3dReady={is3dReady && !reduceMotion}
          dpr={dpr}
          onContextLost={onContextLost}
          a11yLabel={copy.sceneA11y.celebration}
        />
        <div>
          <h2 className="text-2xl font-semibold text-white">{copy.steps.launch.celebrationTitle}</h2>
          <p className="text-sm text-white/65 mt-1">{copy.steps.launch.celebrationSubtitle}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href="/inbox"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#10B981] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{copy.controls.backToCrm}</span>
          </Link>
          <Link
            href="/settings"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
          >
            <span>{copy.controls.backToSettings}</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.launch.title}</h2>
        <p className="text-sm text-white/60 mt-1">{copy.steps.launch.subtitle}</p>
      </div>

      <div className="space-y-3">
        {[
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
        ].map((item) => (
          <label
            key={item.label}
            className="flex items-start gap-3 rounded-xl border border-white/12 bg-[#141419] p-4 text-sm text-white cursor-pointer hover:border-white/25"
          >
            <input
              type="checkbox"
              disabled={!canMutate}
              checked={item.checked}
              onChange={(e) => item.set(e.target.checked)}
              className="mt-1 rounded border-white/30 bg-[#0E0E13] text-emerald-500"
            />
            <span className="leading-relaxed">{item.label}</span>
          </label>
        ))}
      </div>

      <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-3.5 flex items-center gap-2.5 text-xs text-violet-200">
        <ShieldCheck className="w-4 h-4 text-violet-300 shrink-0" />
        <span>{copy.gamification.founderGoal}</span>
      </div>
    </div>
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
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/35 bg-violet-500/15 px-3 py-1 text-xs font-mono text-violet-200">
        <Sparkles className="w-3.5 h-3.5" />
        <span>{copy.timeline.bonusTag}</span>
      </div>

      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{data.title}</h2>
        <p className="text-sm text-white/60 mt-1">{data.subtitle}</p>
      </div>

      <label className="flex items-center gap-3 rounded-xl border border-white/12 bg-[#141419] p-4 text-sm text-white cursor-pointer">
        <input
          type="checkbox"
          disabled={!canMutate}
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="rounded border-white/30 bg-[#0E0E13] text-emerald-500"
        />
        <span>{data.toggleLabel}</span>
      </label>
    </div>
  );
}
