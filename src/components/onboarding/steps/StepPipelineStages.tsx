"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Reorder } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical, Lock, Plus, Trash2, Users } from "lucide-react";
import type { OnboardingSegmentKey } from "@config/onboarding";
import type { CanonicalPlanSlug } from "@config/plans";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import { StageSceneSlot } from "@/components/onboarding/StageSceneSlot";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

export function StepQualification({
  segment,
  selectedQuestions,
  setSelectedQuestions,
  copy,
  canMutate,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
  reduceMotion = false,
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
  const [customQ, setCustomQ] = useState("");
  const templateList = copy.segmentQuestions[segment];
  const allOptions = Array.from(new Set([...templateList, ...selectedQuestions]));

  const toggleQuestion = (q: string) => {
    if (!canMutate) return;
    if (selectedQuestions.includes(q)) {
      if (selectedQuestions.length <= 1) return;
      setSelectedQuestions(selectedQuestions.filter((item) => item !== q));
    } else if (selectedQuestions.length < 5) {
      setSelectedQuestions([...selectedQuestions, q]);
    }
  };

  const addCustom = () => {
    const clean = customQ.trim();
    if (clean.length >= 4 && selectedQuestions.length < 5 && !selectedQuestions.includes(clean)) {
      setSelectedQuestions([...selectedQuestions, clean]);
      setCustomQ("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.qualification.title}</h2>
          <p className="text-sm text-white/60 mt-1">{copy.steps.qualification.subtitle}</p>
        </div>
        <span className="rounded-full border border-violet-500/35 bg-violet-500/15 px-3 py-1 text-xs font-mono text-violet-200">
          {copy.steps.qualification.questionsHint}: {selectedQuestions.length}/5
        </span>
      </div>

      <div className="space-y-2">
        {allOptions.map((q) => {
          const active = selectedQuestions.includes(q);
          return (
            <button
              key={q}
              type="button"
              disabled={!canMutate}
              onClick={() => toggleQuestion(q)}
              className={`w-full text-left rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition-colors cursor-pointer ${
                active
                  ? "border-violet-400 bg-violet-500/15 text-white font-medium"
                  : "border-white/10 bg-[#141419] text-white/65 hover:border-white/25"
              }`}
            >
              {q}
            </button>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          disabled={!canMutate || selectedQuestions.length >= 5}
          value={customQ}
          onChange={(e) => setCustomQ(e.target.value)}
          placeholder={copy.steps.qualification.addCustomPlaceholder}
          className="flex-1 rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
        />
        <button
          type="button"
          disabled={!canMutate || customQ.trim().length < 4 || selectedQuestions.length >= 5}
          onClick={addCustom}
          className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
        >
          {copy.steps.qualification.addCustomButton}
        </button>
      </div>

      {/* Live Lead Scoring Preview Card + Deferred 3D Lead Orbit */}
      <div className="rounded-2xl border border-white/10 bg-[#141419] p-4 grid sm:grid-cols-[170px_1fr] items-center gap-4">
        <StageSceneSlot
          scene="leadOrbit"
          quality={quality}
          is3dReady={is3dReady && !reduceMotion}
          dpr={dpr}
          onContextLost={onContextLost}
          questionCount={selectedQuestions.length}
          a11yLabel={copy.sceneA11y.leadOrbit}
        />
        <div className="space-y-3">
          <p className="text-[11px] font-mono uppercase tracking-wider text-white/50">
            {copy.steps.qualification.previewTitle}
          </p>
          <div className="flex flex-wrap gap-2 text-xs font-mono">
            <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
              {copy.steps.qualification.scores.hot}
            </span>
            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-amber-300">
              {copy.steps.qualification.scores.warm}
            </span>
            <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-sky-300">
              {copy.steps.qualification.scores.cold}
            </span>
          </div>
          <p className="text-xs text-white/75">{copy.steps.qualification.previewSummary}</p>
        </div>
      </div>
    </div>
  );
}

export interface FunnelStageItem {
  id: string;
  name: string;
  color: string;
}

export function StepFunnel({
  pipelineName,
  setPipelineName,
  stages,
  setStages,
  planSlug,
  copy,
  canMutate,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
  reduceMotion = false,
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
  const [newStageName, setNewStageName] = useState("");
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
    if (!allowCustomExpansion || newStageName.trim().length < 2) return;
    setStages([
      ...stages,
      { id: `custom-${Date.now()}`, name: newStageName.trim(), color: "#8B5CF6" },
    ]);
    setNewStageName("");
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.funnel.title}</h2>
        <p className="text-sm text-white/60 mt-1">{copy.steps.funnel.subtitle}</p>
      </div>

      <StageSceneSlot
        scene="funnel"
        quality={quality}
        is3dReady={is3dReady && !reduceMotion}
        dpr={dpr}
        onContextLost={onContextLost}
        stageColors={stages.map((s) => s.color)}
        a11yLabel={copy.sceneA11y.funnel}
      />

      <div className="space-y-2">
        <label htmlFor="onb-funnel-name" className="block text-xs font-mono uppercase tracking-wider text-white/55">
          {copy.steps.funnel.funnelNameLabel}
        </label>
        <input
          id="onb-funnel-name"
          type="text"
          disabled={!canMutate}
          value={pipelineName}
          onChange={(e) => setPipelineName(e.target.value)}
          className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
        />
      </div>

      <Reorder.Group axis="y" values={stages} onReorder={setStages} className="space-y-2">
        {stages.map((st, idx) => (
          <Reorder.Item
            key={st.id}
            value={st}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-[#141419] px-3.5 py-2.5 text-sm text-white"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <GripVertical className="w-4 h-4 text-white/35 shrink-0 cursor-grab" />
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: st.color }} />
              <span className="truncate font-medium">{st.name}</span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label={copy.steps.funnel.moveUp}
                disabled={!canMutate || idx === 0}
                onClick={() => moveStage(idx, -1)}
                className="p-1.5 rounded-lg border border-white/10 text-white/60 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={copy.steps.funnel.moveDown}
                disabled={!canMutate || idx === stages.length - 1}
                onClick={() => moveStage(idx, 1)}
                className="p-1.5 rounded-lg border border-white/10 text-white/60 hover:text-white disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              {allowCustomExpansion && stages.length > 3 && (
                <button
                  type="button"
                  aria-label={copy.steps.funnel.removeStage}
                  disabled={!canMutate}
                  onClick={() => setStages(stages.filter((item) => item.id !== st.id))}
                  className="p-1.5 rounded-lg border border-white/10 text-rose-300/70 hover:text-rose-200 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </Reorder.Item>
        ))}
      </Reorder.Group>

      {allowCustomExpansion ? (
        <div className="flex gap-2">
          <input
            type="text"
            disabled={!canMutate}
            value={newStageName}
            onChange={(e) => setNewStageName(e.target.value)}
            placeholder={copy.steps.funnel.addStagePlaceholder}
            className="flex-1 rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
          />
          <button
            type="button"
            disabled={!canMutate || newStageName.trim().length < 2}
            onClick={addStage}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{copy.steps.funnel.addStageButton}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 px-4 py-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <Lock className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-white">{copy.steps.funnel.multiFunnelLockedTitle}</p>
              <p className="text-white/65 mt-0.5">{copy.steps.funnel.multiFunnelLockedBody}</p>
            </div>
          </div>
          <Link
            href="/billing"
            className="shrink-0 text-[11px] font-medium text-violet-300 hover:text-violet-200 underline"
          >
            {copy.steps.funnel.upgradeDiscreteLink}
          </Link>
        </div>
      )}
    </div>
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
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<PendingInviteDraft["role"]>(
    snapshot.planSlug === "start" ? "member" : "agent"
  );

  const usedTotal = snapshot.seatsUsed + invites.length;
  const maxSeats = snapshot.limits.maxUsers;
  const hasRoom = usedTotal < maxSeats;

  const addInvite = () => {
    const clean = email.trim().toLowerCase();
    if (!clean.includes("@") || !hasRoom) return;
    if (invites.some((i) => i.email === clean)) return;
    setInvites([...invites, { email: clean, role }]);
    setEmail("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.team.title}</h2>
          <p className="text-sm text-white/60 mt-1">{copy.steps.team.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-mono text-white">
          <Users className="w-3.5 h-3.5 text-violet-300" />
          {copy.steps.team.seatsLabel}: {usedTotal} / {maxSeats}
        </span>
      </div>

      {snapshot.planSlug === "start" && (
        <p className="rounded-xl border border-white/10 bg-[#141419] px-3.5 py-2.5 text-xs text-white/65">
          {copy.steps.team.rbacStartNotice}
        </p>
      )}

      <div className="grid sm:grid-cols-[1fr_140px_auto] gap-2">
        <input
          type="email"
          disabled={!canMutate || !hasRoom}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={copy.steps.team.emailPlaceholder}
          className="rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2 text-sm text-white focus:outline-none focus:border-violet-400"
        />
        <select
          disabled={!canMutate || snapshot.planSlug === "start"}
          value={snapshot.planSlug === "start" ? "member" : role}
          onChange={(e) => setRole(e.target.value as PendingInviteDraft["role"])}
          aria-label={copy.steps.team.roleLabel}
          className="rounded-xl border border-white/15 bg-[#141419] px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
        >
          {snapshot.planSlug === "start" ? (
            <option value="member">{copy.steps.team.roles.member}</option>
          ) : (
            <>
              <option value="agent">{copy.steps.team.roles.agent}</option>
              <option value="manager">{copy.steps.team.roles.manager}</option>
              <option value="admin">{copy.steps.team.roles.admin}</option>
            </>
          )}
        </select>
        <button
          type="button"
          disabled={!canMutate || !hasRoom || !email.includes("@")}
          onClick={addInvite}
          className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
        >
          {copy.steps.team.inviteButton}
        </button>
      </div>

      {(invites.length > 0 || snapshot.pendingInvites.length > 0) && (
        <div className="space-y-2">
          {snapshot.pendingInvites.map((inv) => (
            <div
              key={inv.id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#141419] px-3.5 py-2 text-xs"
            >
              <span className="text-white">{inv.email}</span>
              <span className="font-mono text-white/50 capitalize">{inv.role} · {inv.status}</span>
            </div>
          ))}
          {invites.map((inv) => (
            <div
              key={inv.email}
              className="flex items-center justify-between rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 py-2 text-xs"
            >
              <span className="text-white">{inv.email}</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-violet-200 capitalize">{inv.role}</span>
                <button
                  type="button"
                  onClick={() => setInvites(invites.filter((x) => x.email !== inv.email))}
                  className="text-white/60 hover:text-white cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
