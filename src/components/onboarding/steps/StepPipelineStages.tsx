"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, Reorder, m } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Trash2, Users } from "lucide-react";
import type { OnboardingSegmentKey } from "@config/onboarding";
import type { CanonicalPlanSlug } from "@config/plans";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  MOTION_VARIANTS,
  clampStaggerIndex,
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

export function StepQualification({
  segment,
  selectedQuestions,
  setSelectedQuestions,
  copy,
  canMutate,
}: {
  segment: OnboardingSegmentKey;
  selectedQuestions: string[];
  setSelectedQuestions: (q: string[]) => void;
  copy: OnboardingCopy;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  reduceMotion?: boolean;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [customQ, setCustomQ] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const [customShakeKey, setCustomShakeKey] = useState(0);
  const templateList = copy.segmentQuestions[segment];
  const allOptions = Array.from(new Set([...templateList, ...selectedQuestions]));

  const toggleQuestion = (q: string) => {
    if (!canMutate) return;
    setCustomError(null);
    if (selectedQuestions.includes(q)) {
      if (selectedQuestions.length <= 1) return;
      setSelectedQuestions(selectedQuestions.filter((item) => item !== q));
    } else if (selectedQuestions.length < 5) {
      setSelectedQuestions([...selectedQuestions, q]);
    } else {
      setCustomError(copy.steps.qualification.maxReachedHint);
      setCustomShakeKey((k) => k + 1);
    }
  };

  const addCustom = () => {
    const clean = customQ.trim();
    if (selectedQuestions.length >= 5) {
      setCustomError(copy.steps.qualification.maxReachedHint);
      setCustomShakeKey((k) => k + 1);
      return;
    }
    if (clean.length < 4 || selectedQuestions.includes(clean)) {
      setCustomError(copy.steps.qualification.customMinHint);
      setCustomShakeKey((k) => k + 1);
      return;
    }
    setCustomError(null);
    setSelectedQuestions([...selectedQuestions, clean]);
    setCustomQ("");
  };

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[var(--onb-text)] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
              {copy.steps.qualification.title}
            </h2>
            <p className="text-sm text-[var(--onb-text-muted)] mt-1">{copy.steps.qualification.subtitle}</p>
          </div>
          <span className="rounded-full border border-[var(--onb-accent-border)] bg-[var(--onb-accent-soft)] px-3 py-1 text-xs font-mono tabular-nums text-[var(--onb-accent-text)]">
            {copy.steps.qualification.questionsHint}: <CountUp value={selectedQuestions.length} />/5
          </span>
        </div>
        <ProgressTrack
          progress={selectedQuestions.length / 5}
          tone={selectedQuestions.length >= 3 ? "success" : "accent"}
          ariaLabel={copy.steps.qualification.questionsHint}
        />
      </StepBlockItem>

      <StepBlockItem index={1} className="space-y-2">
        {allOptions.map((q) => {
          const active = selectedQuestions.includes(q);
          return (
            <m.button
              key={q}
              type="button"
              disabled={!canMutate}
              onClick={() => toggleQuestion(q)}
              whileHover={canMutate ? hoverAnim : undefined}
              whileTap={canMutate ? tapAnim : undefined}
              transition={microTransition}
              className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                active
                  ? "border-[var(--onb-accent-border)] bg-[var(--onb-accent-soft)] text-[var(--onb-text)] font-medium"
                  : "border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-[var(--onb-text-muted)] hover:border-[var(--onb-border-strong)] hover:text-[var(--onb-text)]"
              }`}
            >
              <span>{q}</span>
              <span className="w-4 h-4 flex items-center justify-center shrink-0">
                <AnimatePresence initial={false}>
                  {active && (
                    <m.span
                      key="q-check"
                      variants={
                        shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn
                      }
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                    >
                      <AnimatedCheck size={14} strokeWidth={2.5} className="text-[var(--onb-success)]" />
                    </m.span>
                  )}
                </AnimatePresence>
              </span>
            </m.button>
          );
        })}
      </StepBlockItem>

      <StepBlockItem index={2}>
        <div className="flex flex-col sm:flex-row gap-2 items-start">
          <AnimatedField
            className="flex-1 w-full"
            errorMessage={customError}
            shakeKey={customShakeKey}
          >
            <input
              type="text"
              disabled={!canMutate}
              value={customQ}
              onChange={(e) => {
                setCustomQ(e.target.value);
                if (customError) setCustomError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustom();
                }
              }}
              placeholder={copy.steps.qualification.addCustomPlaceholder}
              className="w-full bg-transparent px-3.5 py-2.5 text-xs text-[var(--onb-text)] placeholder:text-[var(--onb-text-subtle)] focus:outline-none"
            />
          </AnimatedField>
          <m.button
            type="button"
            disabled={!canMutate}
            onClick={addCustom}
            whileHover={canMutate ? hoverAnim : undefined}
            whileTap={canMutate ? tapAnim : undefined}
            transition={microTransition}
            className="rounded-lg border border-[var(--onb-pill-bg)] bg-[var(--onb-pill-bg)] hover:bg-[var(--onb-pill-hover)] px-4 py-2.5 text-xs font-medium text-[var(--onb-pill-fg)] disabled:opacity-45 cursor-pointer shrink-0 transition-colors"
          >
            {copy.steps.qualification.addCustomButton}
          </m.button>
        </div>
      </StepBlockItem>

      {/* Sober Fintech Live Lead Scoring Preview Card */}
      <StepBlockItem index={3}>
        <div className="rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] p-4 space-y-3">
          <p className="text-xs font-medium text-[var(--onb-text-subtle)]">
            {copy.steps.qualification.previewTitle}
          </p>
          <div className="flex flex-wrap gap-2 text-xs font-mono tabular-nums">
            <m.span
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
              initial="hidden"
              animate="visible"
              className="rounded-full border border-[var(--onb-success)]/40 bg-[var(--onb-success-soft)] px-2.5 py-0.5 text-[var(--onb-success-text)]"
            >
              {copy.steps.qualification.scores.hot}
            </m.span>
            <m.span
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
              initial="hidden"
              animate="visible"
              className="rounded-full border border-[var(--onb-warning-border)] bg-[var(--onb-warning-soft)] px-2.5 py-0.5 text-[var(--onb-warning-text)]"
            >
              {copy.steps.qualification.scores.warm}
            </m.span>
            <m.span
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
              initial="hidden"
              animate="visible"
              className="rounded-full border border-[var(--onb-accent-border)] bg-[var(--onb-accent-soft)] px-2.5 py-0.5 text-[var(--onb-accent-text)]"
            >
              {copy.steps.qualification.scores.cold}
            </m.span>
          </div>
          <p className="text-xs text-[var(--onb-text-muted)] leading-relaxed">
            {copy.steps.qualification.previewSummary}
          </p>
        </div>
      </StepBlockItem>
    </StepBlockStagger>
  );
}

export interface FunnelStageItem {
  id: string;
  name: string;
  color: string;
}

const FINTECH_STAGE_COLORS = ["#2563EB", "#33CFFF", "#40C4AA"] as const;

function normalizeStageColor(color: string, index: number): string {
  if (!color || /^#(?:8b5cf6|7c3aed|a78bfa)$/i.test(color)) {
    return FINTECH_STAGE_COLORS[index % FINTECH_STAGE_COLORS.length];
  }
  return color;
}

export function StepFunnel({
  pipelineName,
  setPipelineName,
  stages,
  setStages,
  planSlug,
  copy,
  canMutate,
}: {
  pipelineName: string;
  setPipelineName: (v: string) => void;
  stages: FunnelStageItem[];
  setStages: (s: FunnelStageItem[]) => void;
  planSlug: CanonicalPlanSlug;
  copy: OnboardingCopy;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  reduceMotion?: boolean;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [newStageName, setNewStageName] = useState("");
  const [stageError, setStageError] = useState<string | null>(null);
  const [stageShakeKey, setStageShakeKey] = useState(0);
  const allowCustomExpansion = planSlug !== "start";

  const moveStage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stages.length) return;
    const copyArr = [...stages];
    const [removed] = copyArr.splice(index, 1);
    copyArr.splice(target, 0, removed);
    setStages(copyArr);
  };

  const addStage = () => {
    if (!allowCustomExpansion) return;
    if (newStageName.trim().length < 2) {
      setStageError(copy.steps.funnel.stageMinHint);
      setStageShakeKey((k) => k + 1);
      return;
    }
    setStageError(null);
    setStages([
      ...stages,
      {
        id: `custom-${Date.now()}`,
        name: newStageName.trim(),
        color: FINTECH_STAGE_COLORS[stages.length % FINTECH_STAGE_COLORS.length],
      },
    ]);
    setNewStageName("");
  };

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0}>
        <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
          {copy.steps.funnel.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.funnel.subtitle}</p>
      </StepBlockItem>

      {/* Compact 2D flow preview (replaces 3D funnel scene) */}
      <StepBlockItem index={1}>
        <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5 space-y-2">
          <p className="text-xs font-medium text-[#808897]">
            {copy.steps.funnel.flowPreviewLabel}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {stages.map((st, idx) => (
              <m.span
                key={st.id}
                layout={!shouldReduceMotion}
                transition={MOTION_SPRINGS.light}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#353849] bg-[#14161F] px-2.5 py-1 text-[11px] font-medium text-[#F8F9FB]"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: normalizeStageColor(st.color, idx) }}
                />
                <span className="truncate max-w-[140px]">{st.name}</span>
              </m.span>
            ))}
          </div>
        </div>
      </StepBlockItem>

      <StepBlockItem index={2}>
        <AnimatedField label={copy.steps.funnel.funnelNameLabel} htmlFor="onb-funnel-name">
          <input
            id="onb-funnel-name"
            type="text"
            disabled={!canMutate}
            value={pipelineName}
            onChange={(e) => setPipelineName(e.target.value)}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] focus:outline-none"
          />
        </AnimatedField>
      </StepBlockItem>

      <StepBlockItem index={3}>
        <Reorder.Group axis="y" values={stages} onReorder={setStages} className="space-y-2">
          {stages.map((st, idx) => (
            <Reorder.Item
              key={st.id}
              value={st}
              dragListener={canMutate && !shouldReduceMotion}
              layout={shouldReduceMotion ? undefined : "position"}
              transition={
                shouldReduceMotion
                  ? { duration: MOTION_DURATIONS.reduced }
                  : MOTION_SPRINGS.light
              }
              whileDrag={
                shouldReduceMotion
                  ? undefined
                  : {
                      scale: MOTION_DISTANCES.dragScale,
                      backgroundColor: "#272835",
                      borderColor: "#353849",
                      zIndex: 20,
                    }
              }
              className="relative flex items-center justify-between gap-2 rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 text-sm text-[#F8F9FB] select-none"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GripVertical
                  className={`w-4 h-4 text-[#808897] shrink-0 ${
                    canMutate && !shouldReduceMotion ? "cursor-grab active:cursor-grabbing" : "opacity-50"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: normalizeStageColor(st.color, idx) }}
                />
                <span className="truncate font-medium">{st.name}</span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <m.button
                  type="button"
                  aria-label={copy.steps.funnel.moveUp}
                  disabled={!canMutate || idx === 0}
                  onClick={() => moveStage(idx, -1)}
                  whileTap={!canMutate || idx === 0 ? undefined : tapAnim}
                  transition={microTransition}
                  className="p-1.5 rounded-lg border border-[#353849] bg-[#14161F] text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#272835] disabled:opacity-30 cursor-pointer transition-colors"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </m.button>
                <m.button
                  type="button"
                  aria-label={copy.steps.funnel.moveDown}
                  disabled={!canMutate || idx === stages.length - 1}
                  onClick={() => moveStage(idx, 1)}
                  whileTap={!canMutate || idx === stages.length - 1 ? undefined : tapAnim}
                  transition={microTransition}
                  className="p-1.5 rounded-lg border border-[#353849] bg-[#14161F] text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#272835] disabled:opacity-30 cursor-pointer transition-colors"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </m.button>
                {allowCustomExpansion && stages.length > 3 && (
                  <m.button
                    type="button"
                    aria-label={copy.steps.funnel.removeStage}
                    disabled={!canMutate}
                    onClick={() => setStages(stages.filter((item) => item.id !== st.id))}
                    whileTap={canMutate ? tapAnim : undefined}
                    transition={microTransition}
                    className="p-1.5 rounded-lg border border-[#DF1C41]/35 bg-[#14161F] text-[#ED8296] hover:bg-[rgba(223,28,65,0.14)] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </m.button>
                )}
              </div>
            </Reorder.Item>
          ))}
        </Reorder.Group>
      </StepBlockItem>

      <StepBlockItem index={4}>
        {allowCustomExpansion ? (
          <div className="flex flex-col sm:flex-row gap-2 items-start">
            <AnimatedField
              className="flex-1 w-full"
              errorMessage={stageError}
              shakeKey={stageShakeKey}
            >
              <input
                type="text"
                disabled={!canMutate}
                value={newStageName}
                onChange={(e) => {
                  setNewStageName(e.target.value);
                  if (stageError) setStageError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addStage();
                  }
                }}
                placeholder={copy.steps.funnel.addStagePlaceholder}
                className="w-full bg-transparent px-3.5 py-2.5 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none"
              />
            </AnimatedField>
            <m.button
              type="button"
              disabled={!canMutate}
              onClick={addStage}
              whileHover={canMutate ? hoverAnim : undefined}
              whileTap={canMutate ? tapAnim : undefined}
              transition={microTransition}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-4 py-2.5 text-xs font-medium text-[#F8F9FB] disabled:opacity-45 cursor-pointer shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.steps.funnel.addStageButton}</span>
            </m.button>
          </div>
        ) : (
          <div className="rounded-xl border border-[#272835] bg-[#1A1B25] px-4 py-3 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs">
              <Lock className="w-4 h-4 text-[#808897] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium text-[#F8F9FB]">{copy.steps.funnel.multiFunnelLockedTitle}</p>
                <p className="text-[#A4ABB8] mt-0.5">{copy.steps.funnel.multiFunnelLockedBody}</p>
              </div>
            </div>
            <Link
              href="/billing"
              className="shrink-0 text-xs font-medium text-[#33CFFF] hover:underline"
            >
              {copy.steps.funnel.upgradeDiscreteLink}
            </Link>
          </div>
        )}
      </StepBlockItem>
    </StepBlockStagger>
  );
}

export interface PendingInviteDraft {
  email: string;
  role: "admin" | "manager" | "agent" | "viewer" | "member";
}

export function StepTeam({
  snapshot,
  invites,
  setInvites,
  copy,
  canMutate,
}: {
  snapshot: OnboardingSnapshot;
  invites: PendingInviteDraft[];
  setInvites: (v: PendingInviteDraft[]) => void;
  copy: OnboardingCopy;
  canMutate: boolean;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PendingInviteDraft["role"]>(
    snapshot.planSlug === "start" ? "member" : "agent"
  );
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteShakeKey, setInviteShakeKey] = useState(0);

  const usedTotal = snapshot.seatsUsed + invites.length;
  const maxSeats = snapshot.limits.maxUsers;
  const hasRoom = usedTotal < maxSeats;

  const addInvite = () => {
    const clean = email.trim().toLowerCase();
    if (!hasRoom) {
      setInviteError(copy.steps.team.seatsLimitHint);
      setInviteShakeKey((k) => k + 1);
      return;
    }
    if (!clean.includes("@") || !clean.includes(".") || invites.some((i) => i.email === clean)) {
      setInviteError(copy.steps.team.invalidEmailHint);
      setInviteShakeKey((k) => k + 1);
      return;
    }
    setInviteError(null);
    setInvites([...invites, { email: clean, role }]);
    setEmail("");
  };

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[var(--onb-text)] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
              {copy.steps.team.title}
            </h2>
            <p className="text-sm text-[var(--onb-text-muted)] mt-1">{copy.steps.team.subtitle}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--onb-border)] bg-[var(--onb-surface-2)] px-3 py-1 text-xs font-mono tabular-nums text-[var(--onb-text)]">
            <Users className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>
              {copy.steps.team.seatsLabel}: <CountUp value={usedTotal} /> / {maxSeats}
            </span>
          </span>
        </div>

        <ProgressTrack
          progress={maxSeats > 0 ? usedTotal / maxSeats : 0}
          tone={hasRoom ? "accent" : "warning"}
          ariaLabel={copy.steps.team.seatsLabel}
        />
      </StepBlockItem>

      {snapshot.planSlug === "start" && (
        <StepBlockItem index={1}>
          <p className="rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] px-3.5 py-2.5 text-xs text-[var(--onb-text-muted)]">
            {copy.steps.team.rbacStartNotice}
          </p>
        </StepBlockItem>
      )}

      <StepBlockItem index={2}>
        <div className="grid sm:grid-cols-[1fr_140px_auto] gap-2 items-start">
          <AnimatedField
            errorMessage={inviteError}
            shakeKey={inviteShakeKey}
          >
            <input
              type="email"
              disabled={!canMutate || !hasRoom}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (inviteError) setInviteError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addInvite();
                }
              }}
              placeholder={copy.steps.team.emailPlaceholder}
              className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[var(--onb-text)] placeholder:text-[var(--onb-text-subtle)] focus:outline-none"
            />
          </AnimatedField>

          <AnimatedField>
            <select
              disabled={!canMutate || snapshot.planSlug === "start"}
              value={snapshot.planSlug === "start" ? "member" : role}
              onChange={(e) => setRole(e.target.value as PendingInviteDraft["role"])}
              aria-label={copy.steps.team.roleLabel}
              className="w-full bg-transparent px-3 py-2.5 text-xs text-[var(--onb-text)] focus:outline-none cursor-pointer"
            >
              {snapshot.planSlug === "start" ? (
                <option value="member" className="bg-[var(--onb-surface)] text-[var(--onb-text)]">{copy.steps.team.roles.member}</option>
              ) : (
                <>
                  <option value="agent" className="bg-[var(--onb-surface)] text-[var(--onb-text)]">{copy.steps.team.roles.agent}</option>
                  <option value="manager" className="bg-[var(--onb-surface)] text-[var(--onb-text)]">{copy.steps.team.roles.manager}</option>
                  <option value="admin" className="bg-[var(--onb-surface)] text-[var(--onb-text)]">{copy.steps.team.roles.admin}</option>
                </>
              )}
            </select>
          </AnimatedField>

          <m.button
            type="button"
            disabled={!canMutate || !hasRoom}
            onClick={addInvite}
            whileHover={!canMutate || !hasRoom ? undefined : hoverAnim}
            whileTap={!canMutate || !hasRoom ? undefined : tapAnim}
            transition={microTransition}
            className="rounded-lg border border-[var(--onb-pill-bg)] bg-[var(--onb-pill-bg)] hover:bg-[var(--onb-pill-hover)] px-4 py-2.5 text-xs font-medium text-[var(--onb-pill-fg)] disabled:opacity-45 cursor-pointer transition-colors"
          >
            {copy.steps.team.inviteButton}
          </m.button>
        </div>
      </StepBlockItem>

      {(invites.length > 0 || snapshot.pendingInvites.length > 0) && (
        <StepBlockItem index={3} className="space-y-2">
          <AnimatePresence initial={false}>
            {snapshot.pendingInvites.map((inv, idx) => (
              <m.div
                key={inv.id}
                layout={!shouldReduceMotion}
                custom={{ index: clampStaggerIndex(idx), reduced: shouldReduceMotion }}
                variants={MOTION_VARIANTS.listItem}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="overflow-hidden flex items-center justify-between rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] px-3.5 py-2.5 text-xs"
              >
                <span className="text-[var(--onb-text)]">{inv.email}</span>
                <span className="font-mono text-[var(--onb-text-subtle)] capitalize">
                  {inv.role} · {inv.status}
                </span>
              </m.div>
            ))}

            {invites.map((inv, idx) => (
              <m.div
                key={inv.email}
                layout={!shouldReduceMotion}
                custom={{ index: clampStaggerIndex(idx), reduced: shouldReduceMotion }}
                variants={MOTION_VARIANTS.listItem}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="overflow-hidden flex items-center justify-between rounded-xl border border-[var(--onb-accent-border)] bg-[var(--onb-accent-soft)] px-3.5 py-2.5 text-xs"
              >
                <span className="text-[var(--onb-text)] font-medium">{inv.email}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[var(--onb-accent-text)] capitalize">{inv.role}</span>
                  <button
                    type="button"
                    aria-label={copy.steps.team.removeInviteLabel}
                    onClick={() => setInvites(invites.filter((x) => x.email !== inv.email))}
                    className="rounded-md p-1 text-[var(--onb-text-muted)] hover:text-[var(--onb-danger-text)] hover:bg-[var(--onb-danger-soft)] cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </m.div>
            ))}
          </AnimatePresence>
        </StepBlockItem>
      )}
    </StepBlockStagger>
  );
}
