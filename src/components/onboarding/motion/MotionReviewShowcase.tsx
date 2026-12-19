"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Reorder, m } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  GripVertical,
  Plus,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wind,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { getOnboardingCopy } from "@/i18n/onboarding";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  MOTION_VARIANTS,
} from "@/lib/motion";
import { AnimatedCheck } from "./AnimatedCheck";
import { AnimatedStepper, type StepperItem } from "./AnimatedStepper";
import { CountUp } from "./CountUp";
import { ListReveal } from "./ListReveal";
import { OnboardingMotionProvider } from "./OnboardingMotionProvider";
import { OnboardingStepSkeleton, SkeletonCrossfade } from "./OnboardingSkeleton";
import { ProgressTrack } from "./ProgressTrack";
import { StatusSwap, type StatusSwapTone } from "./StatusSwap";
import { AnimatedField } from "./StepFieldControls";
import { StepTransition } from "./StepTransition";
import { useMotionPreferences } from "./useMotionPreferences";
import { useStepDirection } from "./useStepDirection";

type ReviewStatusKey = "waiting" | "scanned" | "connected";

const STATUS_SEQUENCE: readonly ReviewStatusKey[] = ["waiting", "scanned", "connected"];

const STATUS_META: Record<
  ReviewStatusKey,
  { tone: StatusSwapTone; icon: React.ReactNode }
> = {
  waiting: { tone: "warning", icon: <Clock className="w-3.5 h-3.5" /> },
  scanned: { tone: "accent", icon: <Smartphone className="w-3.5 h-3.5" /> },
  connected: { tone: "success", icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
};

const PROGRESS_TARGETS = [0, 0.35, 0.75, 1] as const;

function ReviewCard({
  title,
  description,
  replayLabel,
  onReplay,
  children,
}: {
  title: string;
  description: string;
  replayLabel: string;
  onReplay: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#F8F9FB]">{title}</h2>
          <p className="text-xs text-[#A4ABB8] mt-1 leading-relaxed">{description}</p>
        </div>
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#1A1B25] px-2.5 py-1.5 text-xs font-medium text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#272835] transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{replayLabel}</span>
        </button>
      </div>
      <div className="rounded-xl border border-[#272835] bg-[#0D0D12] p-4 min-h-[120px] flex flex-col justify-center">
        {children}
      </div>
    </section>
  );
}

function MotionReviewContent({
  reduceMotion,
  setReduceMotion,
}: {
  reduceMotion: boolean;
  setReduceMotion: (next: boolean) => void;
}) {
  const { locale } = useI18n();
  const { shouldPauseLoops } = useMotionPreferences();
  const copy = useMemo(() => getOnboardingCopy(locale), [locale]);
  const r = copy.motionReview;

  const [globalSeed, setGlobalSeed] = useState(0);
  const [cardSeeds, setCardSeeds] = useState({
    transition: 0,
    stepper: 0,
    check: 0,
    progress: 0,
    status: 0,
    list: 0,
    qr: 0,
    field: 0,
    funnel: 0,
    sandbox: 0,
    launch: 0,
    skeleton: 0,
  });

  // Phase 2 demo state
  const [qrConnected, setQrConnected] = useState(false);
  const [sampleFieldVal, setSampleFieldVal] = useState("Flowik CRM");
  const [sampleFieldErr, setSampleFieldErr] = useState<string | null>(null);
  const [sampleFieldShake, setSampleFieldShake] = useState(0);

  // Phase 3 demo state
  const [demoStages, setDemoStages] = useState([
    { id: "st-1", name: "Novo lead", color: "#2563EB" },
    { id: "st-2", name: "Qualificado IA", color: "#33CFFF" },
    { id: "st-3", name: "Proposta enviada", color: "#40C4AA" },
  ]);
  const [demoTyping, setDemoTyping] = useState(false);
  const [demoScore, setDemoScore] = useState<number | null>(91);
  const [showSkeletonDemo, setShowSkeletonDemo] = useState(true);

  // 1) StepTransition demo
  const sampleKeys = useMemo(() => ["s0", "s1", "s2", "s3"] as const, []);
  const [activeSampleKey, setActiveSampleKey] = useState<(typeof sampleKeys)[number]>("s0");
  const { direction, currentIndex } = useStepDirection(sampleKeys, activeSampleKey);

  // 2) AnimatedStepper demo
  const [stepperIndex, setStepperIndex] = useState(1);
  const demoSteps = useMemo<StepperItem[]>(
    () =>
      r.sampleSteps.map((label, idx) => ({
        key: `demo-step-${idx}`,
        label,
        status:
          idx < stepperIndex
            ? "completed"
            : idx === stepperIndex
              ? "current"
              : "locked",
        xp: 100 + idx * 50,
      })),
    [r.sampleSteps, stepperIndex]
  );

  // 3) AnimatedCheck demo
  const [checked, setChecked] = useState(true);

  // 4) ProgressTrack + CountUp demo
  const [progressIdx, setProgressIdx] = useState(2);
  const progressValue = PROGRESS_TARGETS[progressIdx];
  const xpValue = Math.round(progressValue * 1050);

  // 5) StatusSwap demo
  const [statusIdx, setStatusIdx] = useState(0);
  const statusKey = STATUS_SEQUENCE[statusIdx];

  // 6) ListReveal demo
  const [listItems, setListItems] = useState<string[]>([
    "item-1",
    "item-2",
    "item-3",
    "item-4",
  ]);
  const [nextItemId, setNextItemId] = useState(5);

  const bumpCard = (key: keyof typeof cardSeeds) => {
    setCardSeeds((prev) => ({ ...prev, [key]: prev[key] + 1 }));
  };

  const handleReplayAll = () => {
    setGlobalSeed((s) => s + 1);
    setChecked(false);
    window.setTimeout(() => setChecked(true), 80);
  };

  const hoverAnim = reduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = reduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const btnTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <div className="crm-theme min-h-screen bg-[#0D0D12] text-[#F8F9FB] flex flex-col">
      <header className="sticky top-0 z-20 border-b border-[#272835] bg-[#090A0F]/95 px-4 sm:px-6 py-3.5">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FlowikLogo href="/dashboard" size="sm" />
            <span className="inline-flex items-center rounded-full border border-[#FFBD4C]/35 bg-[rgba(255,189,76,0.14)] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-[#FFBD4C]">
              {r.devOnlyBadge}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#40C4AA]/35 bg-[rgba(64,196,170,0.14)] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-[#40C4AA]">
              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
              {r.adminBadge}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReduceMotion(!reduceMotion)}
              aria-pressed={reduceMotion}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                reduceMotion
                  ? "border-[#FFBD4C]/40 bg-[rgba(255,189,76,0.14)] text-[#FFBD4C]"
                  : "border-[#353849] bg-[#1A1B25] text-[#F8F9FB] hover:bg-[#272835]"
              }`}
            >
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{r.reduceMotionToggle}</span>
            </button>

            <m.button
              type="button"
              onClick={handleReplayAll}
              whileHover={hoverAnim}
              whileTap={tapAnim}
              transition={btnTransition}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{r.replayAll}</span>
            </m.button>

            <LanguageSelector compact />

            <Link
              href="/onboarding"
              className="inline-flex items-center gap-1 rounded-lg border border-[#272835] bg-[#14161F] px-3 py-1.5 text-xs font-medium text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#1A1B25] transition-colors"
            >
              <span>{r.backToOnboarding}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl w-full px-4 sm:px-6 py-8 space-y-6 flex-1">
        <m.div
          variants={reduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
          initial="hidden"
          animate="visible"
          className="flex flex-wrap items-end justify-between gap-4 border-b border-[#272835] pb-5"
        >
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#F8F9FB]">
              {r.title}
            </h1>
            <p className="text-sm text-[#A4ABB8] mt-1">{r.subtitle}</p>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${
              reduceMotion
                ? "border-[#FFBD4C]/35 bg-[rgba(255,189,76,0.14)] text-[#FFBD4C]"
                : "border-[#40C4AA]/35 bg-[rgba(64,196,170,0.14)] text-[#40C4AA]"
            }`}
          >
            {reduceMotion ? r.reduceMotionActiveBadge : r.normalMotionActiveBadge}
          </span>
        </m.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. StepTransition */}
          <ReviewCard
            title={r.stepTransitionTitle}
            description={r.stepTransitionDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("transition")}
          >
            <div className="space-y-4">
              <StepTransition
                key={`${globalSeed}-${cardSeeds.transition}`}
                stepKey={activeSampleKey}
                direction={direction}
                focusHeadingOnChange={false}
              >
                <div className="rounded-lg border border-[#272835] bg-[#1A1B25] p-4">
                  <p className="text-[11px] font-mono tabular-nums text-[#808897]">
                    {currentIndex + 1}/{sampleKeys.length}
                  </p>
                  <p className="text-base font-semibold text-[#F8F9FB] mt-1">
                    {r.sampleSteps[currentIndex]}
                  </p>
                </div>
              </StepTransition>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setActiveSampleKey(sampleKeys[Math.max(0, currentIndex - 1)])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#1A1B25] px-3 py-1.5 text-xs text-[#F8F9FB] hover:bg-[#272835] disabled:opacity-45 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{r.prevStepBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={currentIndex === sampleKeys.length - 1}
                  onClick={() =>
                    setActiveSampleKey(
                      sampleKeys[Math.min(sampleKeys.length - 1, currentIndex + 1)]
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                >
                  <span>{r.nextStepBtn}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </ReviewCard>

          {/* 2. AnimatedCheck */}
          <ReviewCard
            title={r.checkTitle}
            description={r.checkDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("check")}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full border border-[#40C4AA]/40 bg-[rgba(64,196,170,0.14)] flex items-center justify-center">
                  <AnimatedCheck
                    key={`${globalSeed}-${cardSeeds.check}-${String(checked)}`}
                    size={24}
                    strokeWidth={2.6}
                    checked={checked}
                    className="text-[#40C4AA]"
                  />
                </div>
                <span className="text-sm font-medium text-[#F8F9FB]">
                  {checked ? copy.a11yLive.stepCompletedLabel : copy.a11yLive.stepCurrentLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChecked((c) => !c)}
                className="rounded-lg border border-[#353849] bg-[#1A1B25] px-3 py-1.5 text-xs font-medium text-[#F8F9FB] hover:bg-[#272835] cursor-pointer"
              >
                {r.toggleCheckBtn}
              </button>
            </div>
          </ReviewCard>

          {/* 3. ProgressTrack + CountUp */}
          <ReviewCard
            title={r.progressTitle}
            description={r.progressDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("progress")}
          >
            <div key={`${globalSeed}-${cardSeeds.progress}`} className="space-y-4">
              <div className="flex items-baseline justify-between">
                <CountUp
                  value={xpValue}
                  from={0}
                  animateOnMount
                  suffix={` ${copy.gamification.xpLabel}`}
                  className="text-2xl font-semibold font-mono text-[#F8F9FB]"
                />
                <span className="text-xs font-mono tabular-nums text-[#40C4AA]">
                  {Math.round(progressValue * 100)}%
                </span>
              </div>
              <ProgressTrack
                progress={progressValue}
                tone={progressValue === 1 ? "success" : "accent"}
                ariaLabel={copy.gamification.xpLabel}
              />
              <div className="flex flex-wrap gap-2">
                {PROGRESS_TARGETS.map((val, idx) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setProgressIdx(idx)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-mono tabular-nums cursor-pointer transition-colors ${
                      idx === progressIdx
                        ? "border-[#2563EB] bg-[rgba(37,99,235,0.14)] text-[#F8F9FB]"
                        : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8] hover:text-[#F8F9FB]"
                    }`}
                  >
                    {Math.round(val * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </ReviewCard>

          {/* 4. StatusSwap */}
          <ReviewCard
            title={r.statusSwapTitle}
            description={r.statusSwapDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("status")}
          >
            <div key={`${globalSeed}-${cardSeeds.status}`} className="flex items-center justify-between gap-4">
              <StatusSwap
                statusKey={statusKey}
                label={r.statusLabels[statusKey]}
                tone={STATUS_META[statusKey].tone}
                icon={STATUS_META[statusKey].icon}
              />
              <button
                type="button"
                onClick={() => setStatusIdx((i) => (i + 1) % STATUS_SEQUENCE.length)}
                className="rounded-lg border border-[#353849] bg-[#1A1B25] px-3 py-1.5 text-xs font-medium text-[#F8F9FB] hover:bg-[#272835] cursor-pointer"
              >
                {r.cycleStatusBtn}
              </button>
            </div>
          </ReviewCard>
        </div>

        {/* 5. AnimatedStepper (Desktop + Mobile) */}
        <ReviewCard
          title={r.stepperTitle}
          description={r.stepperDesc}
          replayLabel={r.replayCard}
          onReplay={() => bumpCard("stepper")}
        >
          <div key={`${globalSeed}-${cardSeeds.stepper}`} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              <AnimatedStepper
                heading={copy.timeline.heading}
                progressLabel={copy.timeline.progressLabel}
                steps={demoSteps}
                currentStepKey={`demo-step-${Math.min(stepperIndex, demoSteps.length - 1)}`}
                onSelectStep={(k) => {
                  const idx = Number(k.replace("demo-step-", ""));
                  if (Number.isFinite(idx)) setStepperIndex(idx);
                }}
                layoutIdPrefix="review-desktop"
                mode="desktop"
                statusLabels={{
                  completed: copy.a11yLive.stepCompletedLabel,
                  current: copy.a11yLive.stepCurrentLabel,
                  locked: copy.a11yLive.stepLockedLabel,
                }}
              />
              <div className="space-y-3">
                <AnimatedStepper
                  heading={copy.timeline.heading}
                  progressLabel={copy.timeline.progressLabel}
                  steps={demoSteps}
                  currentStepKey={`demo-step-${Math.min(stepperIndex, demoSteps.length - 1)}`}
                  onSelectStep={(k) => {
                    const idx = Number(k.replace("demo-step-", ""));
                    if (Number.isFinite(idx)) setStepperIndex(idx);
                  }}
                  layoutIdPrefix="review-mobile"
                  mode="mobile"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={stepperIndex >= demoSteps.length}
                    onClick={() => setStepperIndex((i) => Math.min(demoSteps.length, i + 1))}
                    className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                  >
                    {r.completeCurrentBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStepperIndex(0)}
                    className="rounded-lg border border-[#353849] bg-[#1A1B25] px-3 py-1.5 text-xs font-medium text-[#A4ABB8] hover:text-[#F8F9FB] cursor-pointer"
                  >
                    {r.resetStepperBtn}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ReviewCard>

        {/* 6. ListReveal */}
        <ReviewCard
          title={r.listRevealTitle}
          description={r.listRevealDesc}
          replayLabel={r.replayCard}
          onReplay={() => bumpCard("list")}
        >
          <div key={`${globalSeed}-${cardSeeds.list}`} className="space-y-3">
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  setListItems((prev) => [...prev, `item-${nextItemId}`]);
                  setNextItemId((n) => n + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{r.addItemBtn}</span>
              </button>
            </div>
            <ListReveal
              items={listItems}
              getKey={(item) => item}
              className="space-y-2"
              renderItem={(item, idx) => (
                <div className="flex items-center justify-between rounded-lg border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 text-xs">
                  <span className="text-[#F8F9FB] font-medium">
                    {r.sampleListItem} #{idx + 1}{" "}
                    <span className="font-mono text-[#808897]">({item})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setListItems((prev) => prev.filter((x) => x !== item))}
                    aria-label={r.removeItemBtn}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[#ED8296] hover:bg-[rgba(223,28,65,0.14)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{r.removeItemBtn}</span>
                  </button>
                </div>
              )}
            />
          </div>
        </ReviewCard>

        {/* Phase 2 Micro-interactions Preview */}
        <div className="pt-2 border-t border-[#272835]">
          <h2 className="text-base font-semibold text-[#F8F9FB]">{r.phase2Title}</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 7. QR Scan 2s glow-free */}
          <ReviewCard
            title={r.qrScanTitle}
            description={r.qrScanDesc}
            replayLabel={r.replayCard}
            onReplay={() => {
              setQrConnected(false);
              bumpCard("qr");
            }}
          >
            <div key={`${globalSeed}-${cardSeeds.qr}`} className="flex flex-col sm:flex-row items-center gap-4">
              <m.div
                animate={{ borderColor: qrConnected ? "#40C4AA" : "#353849" }}
                transition={{ duration: reduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.normal }}
                className="relative w-28 h-28 rounded-xl border bg-[#F8F9FB] p-2 flex items-center justify-center overflow-hidden shrink-0"
              >
                <QrCode className="w-16 h-16 text-[#0D0D12]" aria-hidden="true" />
                {!shouldPauseLoops && !qrConnected && (
                  <m.div
                    aria-hidden="true"
                    initial={{ y: -44 }}
                    animate={{ y: 44 }}
                    transition={{
                      duration: MOTION_DURATIONS.scanLoop,
                      repeat: Infinity,
                      repeatType: "reverse",
                      ease: "linear",
                    }}
                    className="pointer-events-none absolute inset-x-1.5 h-[2px] bg-[#2563EB]"
                  />
                )}
                {qrConnected && (
                  <div className="absolute inset-0 bg-[#14161F]/90 flex items-center justify-center">
                    <AnimatedCheck size={24} strokeWidth={2.6} className="text-[#40C4AA]" />
                  </div>
                )}
              </m.div>

              <div className="space-y-3 text-center sm:text-left">
                <StatusSwap
                  statusKey={qrConnected ? "connected" : "waiting"}
                  label={qrConnected ? r.statusLabels.connected : r.statusLabels.waiting}
                  tone={qrConnected ? "success" : "warning"}
                  icon={
                    qrConnected ? (
                      <AnimatedCheck size={12} strokeWidth={2.6} className="text-[#40C4AA]" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )
                  }
                />
                <div>
                  <button
                    type="button"
                    onClick={() => setQrConnected((c) => !c)}
                    className="rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-3 py-1.5 text-xs font-medium text-[#F8F9FB] cursor-pointer"
                  >
                    {r.simulateConnectBtn}
                  </button>
                </div>
              </div>
            </div>
          </ReviewCard>

          {/* 8. AnimatedField focus + 4px shake */}
          <ReviewCard
            title={r.fieldValidationTitle}
            description={r.fieldValidationDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("field")}
          >
            <div key={`${globalSeed}-${cardSeeds.field}`} className="space-y-3">
              <AnimatedField
                label={r.fieldSampleLabel}
                htmlFor="review-sample-field"
                errorMessage={sampleFieldErr}
                shakeKey={sampleFieldShake}
                isValid={!sampleFieldErr && sampleFieldVal.trim().length >= 10}
              >
                <input
                  id="review-sample-field"
                  type="text"
                  value={sampleFieldVal}
                  onChange={(e) => {
                    setSampleFieldVal(e.target.value);
                    if (sampleFieldErr) setSampleFieldErr(null);
                  }}
                  className="w-full bg-transparent px-3.5 py-2.5 text-xs text-[#F8F9FB] focus:outline-none"
                />
              </AnimatedField>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSampleFieldErr(r.fieldSampleError);
                    setSampleFieldShake((k) => k + 1);
                  }}
                  className="rounded-lg border border-[#DF1C41]/40 bg-[rgba(223,28,65,0.14)] px-3 py-1.5 text-xs font-medium text-[#ED8296] cursor-pointer"
                >
                  {r.triggerErrorBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSampleFieldVal("CRM com IA no WhatsApp para equipes comerciais");
                    setSampleFieldErr(null);
                  }}
                  className="rounded-lg border border-[#40C4AA]/40 bg-[rgba(64,196,170,0.14)] px-3 py-1.5 text-xs font-medium text-[#40C4AA] cursor-pointer"
                >
                  {r.triggerValidBtn}
                </button>
              </div>
            </div>
          </ReviewCard>
        </div>

        {/* Phase 3 Preview */}
        <div className="pt-2 border-t border-[#272835]">
          <h2 className="text-base font-semibold text-[#F8F9FB]">{r.phase3Title}</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 9. Funnel Reorder drag */}
          <ReviewCard
            title={r.funnelDragTitle}
            description={r.funnelDragDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("funnel")}
          >
            <Reorder.Group
              key={`${globalSeed}-${cardSeeds.funnel}`}
              axis="y"
              values={demoStages}
              onReorder={setDemoStages}
              className="space-y-2"
            >
              {demoStages.map((st) => (
                <Reorder.Item
                  key={st.id}
                  value={st}
                  dragListener={!reduceMotion}
                  layout={reduceMotion ? undefined : "position"}
                  transition={MOTION_SPRINGS.light}
                  whileDrag={
                    reduceMotion
                      ? undefined
                      : {
                          scale: MOTION_DISTANCES.dragScale,
                          backgroundColor: "#272835",
                          borderColor: "#353849",
                          zIndex: 20,
                        }
                  }
                  className="flex items-center gap-2.5 rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 text-xs text-[#F8F9FB] select-none cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-3.5 h-3.5 text-[#808897] shrink-0" aria-hidden="true" />
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: st.color }}
                  />
                  <span className="font-medium">{st.name}</span>
                </Reorder.Item>
              ))}
            </Reorder.Group>
          </ReviewCard>

          {/* 10. Sandbox typing + popIn score */}
          <ReviewCard
            title={r.sandboxChatTitle}
            description={r.sandboxChatDesc}
            replayLabel={r.replayCard}
            onReplay={() => {
              setDemoScore(null);
              setDemoTyping(true);
              window.setTimeout(() => {
                setDemoTyping(false);
                setDemoScore(91);
              }, 700);
              bumpCard("sandbox");
            }}
          >
            <div key={`${globalSeed}-${cardSeeds.sandbox}`} className="space-y-3">
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-[#272835] bg-[#1A1B25] px-4 py-2.5">
                  {demoTyping ? (
                    [0, 1, 2].map((dot) => (
                      <m.span
                        key={dot}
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
                    ))
                  ) : (
                    <span className="text-xs text-[#F8F9FB]">
                      {copy.steps.sandbox.liveScoreTitle}
                    </span>
                  )}
                </div>
              </div>

              {demoScore !== null && (
                <m.div
                  variants={reduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
                  initial="hidden"
                  animate="visible"
                  className="rounded-xl border border-[#40C4AA]/40 bg-[rgba(64,196,170,0.14)] px-3.5 py-2 flex items-center justify-between text-xs text-[#40C4AA]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copy.steps.sandbox.liveScoreTitle}</span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    <CountUp value={demoScore} from={0} animateOnMount suffix=" (HOT)" />
                  </span>
                </m.div>
              )}

              <button
                type="button"
                onClick={() => {
                  setDemoTyping(true);
                  setDemoScore(null);
                  window.setTimeout(() => {
                    setDemoTyping(false);
                    setDemoScore((prev) => (prev === 91 ? 74 : 91));
                  }, 600);
                }}
                className="rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-3 py-1.5 text-xs font-medium text-[#F8F9FB] cursor-pointer"
              >
                {r.simulateReplyBtn}
              </button>
            </div>
          </ReviewCard>

          {/* 11. Launch sequence <= 1.2s */}
          <ReviewCard
            title={r.launchSeqTitle}
            description={r.launchSeqDesc}
            replayLabel={r.replayCard}
            onReplay={() => bumpCard("launch")}
          >
            <div key={`${globalSeed}-${cardSeeds.launch}`} className="space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex-1">
                  <ProgressTrack progress={1} tone="success" />
                </div>
                <span className="w-7 h-7 rounded-full border border-[#40C4AA]/50 bg-[rgba(64,196,170,0.16)] flex items-center justify-center">
                  <AnimatedCheck size={14} strokeWidth={2.6} className="text-[#40C4AA]" />
                </span>
              </div>
              <m.p
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.normal, delay: reduceMotion ? 0 : 0.18 }}
                className="text-sm font-semibold text-[#F8F9FB]"
              >
                {copy.steps.launch.celebrationTitle}
              </m.p>
              <m.div
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.normal, delay: reduceMotion ? 0 : 0.65 }}
              >
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <span>{copy.steps.launch.goToDashboardCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </m.div>
            </div>
          </ReviewCard>

          {/* 12. Skeleton shimmer 1.4s -> fadeIn 0.2s */}
          <ReviewCard
            title={r.skeletonTitle}
            description={r.skeletonDesc}
            replayLabel={r.replayCard}
            onReplay={() => {
              setShowSkeletonDemo(true);
              bumpCard("skeleton");
            }}
          >
            <div key={`${globalSeed}-${cardSeeds.skeleton}`} className="space-y-3">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowSkeletonDemo((s) => !s)}
                  className="rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-3 py-1.5 text-xs font-medium text-[#F8F9FB] cursor-pointer"
                >
                  {r.toggleSkeletonBtn}
                </button>
              </div>
              <SkeletonCrossfade
                isLoading={showSkeletonDemo}
                skeleton={<OnboardingStepSkeleton className="!min-h-[160px]" />}
              >
                <div className="min-h-[160px] rounded-xl border border-[#272835] bg-[#1A1B25] p-4 flex flex-col justify-center gap-2">
                  <p className="text-sm font-semibold text-[#F8F9FB]">
                    {copy.steps.welcome.title}
                  </p>
                  <p className="text-xs text-[#A4ABB8]">{copy.steps.welcome.subtitle}</p>
                </div>
              </SkeletonCrossfade>
            </div>
          </ReviewCard>
        </div>
      </main>
    </div>
  );
}

export function MotionReviewShowcase() {
  const [reduceMotion, setReduceMotion] = useState(false);

  return (
    <OnboardingMotionProvider
      reduceMotion={reduceMotion}
      onReduceMotionChange={setReduceMotion}
      persistPreference={false}
    >
      <MotionReviewContent
        reduceMotion={reduceMotion}
        setReduceMotion={setReduceMotion}
      />
    </OnboardingMotionProvider>
  );
}
