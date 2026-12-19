"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
} from "lucide-react";
import type { OnboardingGoalKey, OnboardingSegmentKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Locale } from "@/types/saas";
import {
  MOTION_DISTANCES,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  MOTION_VARIANTS,
  clampStaggerIndex,
  getStaggerDelay,
} from "@/lib/motion";
import {
  AnimatedCheck,
  AnimatedField,
  CountUp,
  ProgressTrack,
  StatusSwap,
  StepBlockItem,
  StepBlockStagger,
  useMotionPreferences,
  type StatusSwapTone,
} from "@/components/onboarding/motion";

const MAX_PDF_BYTES = 5 * 1024 * 1024;

export function StepWelcome({
  goal,
  setGoal,
  segment,
  setSegment,
  timezone,
  setTimezone,
  language,
  setLanguage,
  copy,
  canMutate,
  subtitleOverride,
}: {
  goal: OnboardingGoalKey;
  setGoal: (v: OnboardingGoalKey) => void;
  segment: OnboardingSegmentKey;
  setSegment: (v: OnboardingSegmentKey) => void;
  timezone: string;
  setTimezone: (v: string) => void;
  language: Locale;
  setLanguage: (v: Locale) => void;
  copy: OnboardingCopy;
  canMutate: boolean;
  subtitleOverride?: string;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const goalKeys: OnboardingGoalKey[] = ["attend", "qualify", "schedule"];
  const segmentKeys: OnboardingSegmentKey[] = [
    "saas",
    "ecommerce",
    "clinic",
    "real_estate",
    "agency",
    "education",
  ];

  const hoverAnim = shouldReduceMotion ? undefined : { y: MOTION_DISTANCES.hoverLiftY };
  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-6">
      <StepBlockItem index={0}>
        <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
          {copy.steps.welcome.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">
          {subtitleOverride || copy.steps.welcome.subtitle}
        </p>
      </StepBlockItem>

      <StepBlockItem index={1} className="space-y-2.5">
        <span className="block text-xs font-medium text-[#A4ABB8]">
          {copy.steps.welcome.goalLabel}
        </span>
        <div className="grid gap-2.5">
          {goalKeys.map((g) => {
            const active = goal === g;
            return (
              <m.button
                key={g}
                type="button"
                disabled={!canMutate}
                onClick={() => setGoal(g)}
                whileHover={canMutate ? hoverAnim : undefined}
                whileTap={canMutate ? tapAnim : undefined}
                transition={microTransition}
                className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  active
                    ? "border-[#2563EB] bg-[rgba(37,99,235,0.14)] text-[#F8F9FB] font-medium"
                    : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8] hover:border-[#353849] hover:text-[#F8F9FB]"
                }`}
              >
                <span>{copy.steps.welcome.goals[g]}</span>
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <AnimatePresence initial={false}>
                    {active && (
                      <m.span
                        key="goal-check"
                        variants={
                          shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn
                        }
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                      >
                        <AnimatedCheck size={14} strokeWidth={2.5} className="text-[#40C4AA]" />
                      </m.span>
                    )}
                  </AnimatePresence>
                </span>
              </m.button>
            );
          })}
        </div>
      </StepBlockItem>

      <StepBlockItem index={2} className="grid sm:grid-cols-2 gap-4">
        <AnimatedField label={copy.steps.welcome.segmentLabel} htmlFor="onb-segment">
          <select
            id="onb-segment"
            disabled={!canMutate}
            value={segment}
            onChange={(e) => setSegment(e.target.value as OnboardingSegmentKey)}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            {segmentKeys.map((seg) => (
              <option key={seg} value={seg} className="bg-[#14161F]">
                {copy.steps.welcome.segments[seg]}
              </option>
            ))}
          </select>
        </AnimatedField>

        <AnimatedField label={copy.steps.welcome.languageLabel} htmlFor="onb-lang">
          <select
            id="onb-lang"
            disabled={!canMutate}
            value={language}
            onChange={(e) => setLanguage(e.target.value as Locale)}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            <option value="pt-BR" className="bg-[#14161F]">Português (BR)</option>
            <option value="en" className="bg-[#14161F]">English</option>
            <option value="es" className="bg-[#14161F]">Español</option>
          </select>
        </AnimatedField>
      </StepBlockItem>

      <StepBlockItem index={3}>
        <AnimatedField label={copy.steps.welcome.timezoneLabel} htmlFor="onb-tz">
          <select
            id="onb-tz"
            disabled={!canMutate}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            <option value="America/Sao_Paulo" className="bg-[#14161F]">America/Sao_Paulo (GMT-3)</option>
            <option value="America/New_York" className="bg-[#14161F]">America/New_York (EST/EDT)</option>
            <option value="Europe/Madrid" className="bg-[#14161F]">Europe/Madrid (CET)</option>
            <option value="Europe/Lisbon" className="bg-[#14161F]">Europe/Lisbon (WET)</option>
            <option value="UTC" className="bg-[#14161F]">UTC</option>
          </select>
        </AnimatedField>
      </StepBlockItem>
    </StepBlockStagger>
  );
}

export function StepWhatsapp({
  snapshot,
  riskAcknowledged,
  setRiskAcknowledged,
  qrDataUrl,
  onRequestQr,
  onVerifyStatus,
  loading,
  copy,
  canMutate,
}: {
  snapshot: OnboardingSnapshot;
  riskAcknowledged: boolean;
  setRiskAcknowledged: (v: boolean) => void;
  qrDataUrl: string | null;
  onRequestQr: () => Promise<void>;
  onVerifyStatus: () => Promise<void>;
  loading: boolean;
  copy: OnboardingCopy;
  reduceMotion?: boolean;
  canMutate: boolean;
}) {
  const { shouldReduceMotion, shouldPauseLoops } = useMotionPreferences();
  const [liveStatus, setLiveStatus] = useState(snapshot.whatsapp.status);
  const [showOfficialNotice, setShowOfficialNotice] = useState(false);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);
  const [riskShakeKey, setRiskShakeKey] = useState(0);

  useEffect(() => {
    setLiveStatus(snapshot.whatsapp.status);
  }, [snapshot.whatsapp.status]);

  // Real-time subscription on whatsapp_sessions for immediate QR scan feedback
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`wa-onboarding-${snapshot.tenantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "whatsapp_sessions",
          filter: `tenant_id=eq.${snapshot.tenantId}`,
        },
        (payload) => {
          const next = (payload.new as { status?: typeof liveStatus } | null)?.status;
          if (next) {
            setLiveStatus(next);
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [snapshot.tenantId]);

  const isConnected = liveStatus === "WORKING";
  const statusText = copy.steps.whatsapp.statusLabels[liveStatus] || liveStatus;

  const statusMeta = useMemo<{ tone: StatusSwapTone; icon: React.ReactNode }>(() => {
    switch (liveStatus) {
      case "WORKING":
        return {
          tone: "success",
          icon: <AnimatedCheck size={12} strokeWidth={2.6} className="text-[#40C4AA]" />,
        };
      case "SCAN_QR_CODE":
        return { tone: "accent", icon: <Smartphone className="w-3.5 h-3.5" /> };
      case "FAILED":
        return { tone: "danger", icon: <AlertTriangle className="w-3.5 h-3.5" /> };
      default:
        return { tone: "warning", icon: <Clock className="w-3.5 h-3.5" /> };
    }
  }, [liveStatus]);

  const handleSafeGenerateQr = async () => {
    if (!riskAcknowledged) {
      setRiskError(copy.steps.whatsapp.riskRequiredHint);
      setRiskShakeKey((k) => k + 1);
      return;
    }
    setRiskError(null);
    await onRequestQr();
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
          {copy.steps.whatsapp.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.whatsapp.subtitle}</p>
      </StepBlockItem>

      {/* Mandatory Unofficial Connection Transparency Notice */}
      <StepBlockItem index={1}>
        <m.div
          key={`risk-card-${riskShakeKey}`}
          variants={MOTION_VARIANTS.errorShake}
          initial="idle"
          animate={!shouldReduceMotion && riskShakeKey > 0 ? "shake" : "idle"}
          className="rounded-xl border border-[#FFBD4C]/30 bg-[rgba(255,189,76,0.10)] p-4 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-[#FFBD4C] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-[#F8F9FB]/90 space-y-1">
              <p className="font-semibold text-[#FFBD4C]">{copy.steps.whatsapp.riskTitle}</p>
              <p className="leading-relaxed text-[#A4ABB8]">{copy.steps.whatsapp.riskBody}</p>
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#F8F9FB] cursor-pointer">
            <input
              type="checkbox"
              checked={riskAcknowledged}
              disabled={!canMutate}
              onChange={(e) => {
                setRiskAcknowledged(e.target.checked);
                if (e.target.checked) setRiskError(null);
              }}
              className="mt-0.5 rounded border-[#353849] bg-[#14161F] accent-[#2563EB] focus:ring-2 focus:ring-[#2563EB]"
            />
            <span>{copy.steps.whatsapp.riskCheckbox}</span>
          </label>

          <AnimatePresence initial={false}>
            {riskError && (
              <m.p
                key="risk-error"
                role="alert"
                variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="text-xs text-[#ED8296]"
              >
                {riskError}
              </m.p>
            )}
          </AnimatePresence>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowOfficialNotice((v) => !v)}
              className="text-xs font-medium text-[#33CFFF] hover:underline cursor-pointer"
            >
              {copy.steps.whatsapp.officialApiLink}
            </button>
            <div aria-live="polite">
              <StatusSwap
                statusKey={liveStatus}
                label={statusText}
                tone={statusMeta.tone}
                icon={statusMeta.icon}
              />
            </div>
          </div>

          <AnimatePresence initial={false}>
            {showOfficialNotice && (
              <m.p
                key="official-notice"
                variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="rounded-lg border border-[#272835] bg-[#14161F] px-3 py-2 text-xs text-[#A4ABB8]"
              >
                {copy.steps.whatsapp.officialApiNotice}
              </m.p>
            )}
          </AnimatePresence>
        </m.div>
      </StepBlockItem>

      {/* QR Display Card with 2s Glow-free Scan Line & Success Border Transition */}
      <StepBlockItem index={2}>
        <m.div
          animate={{
            borderColor: isConnected ? "#40C4AA" : "#272835",
          }}
          transition={{
            duration: shouldReduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.normal,
            ease: MOTION_EASINGS.standard,
          }}
          className="rounded-2xl border bg-[#1A1B25] p-5 flex flex-col sm:flex-row items-center gap-5"
        >
          <div className="relative w-36 h-36 rounded-xl border border-[#353849] bg-[#F8F9FB] p-2 flex items-center justify-center shrink-0 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              {qrDataUrl ? (
                <m.img
                  key="qr-live"
                  src={qrDataUrl}
                  alt="WhatsApp QR Code"
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="w-full h-full object-contain"
                />
              ) : (
                <m.div
                  key="qr-placeholder"
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex items-center justify-center w-full h-full"
                >
                  <QrCode className="w-20 h-20 text-[#0D0D12]" aria-hidden="true" />
                </m.div>
              )}
            </AnimatePresence>

            {/* Simple thin scan line (2s loop, zero glow) */}
            {!shouldPauseLoops && !isConnected && (
              <m.div
                aria-hidden="true"
                initial={{ y: -62 }}
                animate={{ y: 62 }}
                transition={{
                  duration: MOTION_DURATIONS.scanLoop,
                  repeat: Infinity,
                  repeatType: "reverse",
                  ease: "linear",
                }}
                className="pointer-events-none absolute inset-x-1.5 h-[2px] bg-[#2563EB]"
              />
            )}

            {/* Connected overlay check */}
            <AnimatePresence>
              {isConnected && (
                <m.div
                  key="qr-connected"
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="absolute inset-0 bg-[#14161F]/90 flex flex-col items-center justify-center gap-1.5"
                >
                  <span className="w-10 h-10 rounded-full border border-[#40C4AA]/50 bg-[rgba(64,196,170,0.16)] flex items-center justify-center">
                    <AnimatedCheck size={20} strokeWidth={2.6} className="text-[#40C4AA]" />
                  </span>
                  <span className="text-[11px] font-medium text-[#40C4AA]">{statusText}</span>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex-1 space-y-3 text-center sm:text-left">
            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <m.button
                type="button"
                disabled={loading || !canMutate}
                onClick={() => void handleSafeGenerateQr()}
                whileHover={loading || !canMutate ? undefined : hoverAnim}
                whileTap={loading || !canMutate ? undefined : tapAnim}
                transition={microTransition}
                className="inline-flex items-center gap-2 rounded-lg border border-[#353849] bg-[#14161F] px-3.5 py-2 text-xs font-medium text-[#F8F9FB] hover:bg-[#272835] disabled:opacity-45 cursor-pointer transition-colors"
              >
                <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0" aria-hidden="true">
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                </span>
                <span>{copy.steps.whatsapp.generateQrButton}</span>
              </m.button>

              <m.button
                type="button"
                disabled={loading || !canMutate}
                onClick={onVerifyStatus}
                whileHover={loading || !canMutate ? undefined : hoverAnim}
                whileTap={loading || !canMutate ? undefined : tapAnim}
                transition={microTransition}
                className="inline-flex items-center gap-2 rounded-lg border border-[#40C4AA]/40 bg-[rgba(64,196,170,0.14)] px-3.5 py-2 text-xs font-medium text-[#40C4AA] hover:bg-[rgba(64,196,170,0.22)] disabled:opacity-45 cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copy.steps.whatsapp.verifyButton}</span>
              </m.button>
            </div>

            <button
              type="button"
              onClick={() => setTroubleshootOpen((v) => !v)}
              aria-expanded={troubleshootOpen}
              className="inline-flex items-center gap-1 text-xs text-[#A4ABB8] hover:text-[#F8F9FB] cursor-pointer transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{copy.steps.whatsapp.troubleshootTitle}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${troubleshootOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence initial={false}>
              {troubleshootOpen && (
                <m.ul
                  key="wa-troubleshoot"
                  variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="space-y-1 text-xs text-[#A4ABB8] list-disc list-inside text-left"
                >
                  {copy.steps.whatsapp.troubleshootItems.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </m.ul>
              )}
            </AnimatePresence>
          </div>
        </m.div>
      </StepBlockItem>
    </StepBlockStagger>
  );
}

interface UploadQueueItem {
  id: string;
  title: string;
  progress: number;
  status: "uploading" | "done";
}

export function StepKnowledge({
  description,
  setDescription,
  tone,
  setTone,
  faqs,
  setFaqs,
  docs,
  onUploadPdf,
  uploadingPdf,
  copy,
  canMutate,
  validationShakeKey = 0,
}: {
  description: string;
  setDescription: (v: string) => void;
  tone: "consultative" | "friendly" | "executive";
  setTone: (v: "consultative" | "friendly" | "executive") => void;
  faqs: string;
  setFaqs: (v: string) => void;
  docs: OnboardingSnapshot["knowledge"]["docs"];
  onUploadPdf: (file: File) => Promise<void>;
  uploadingPdf: boolean;
  copy: OnboardingCopy;
  reduceMotion?: boolean;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  validationShakeKey?: number;
}) {
  const { shouldReduceMotion } = useMotionPreferences();
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [dismissedDocIds, setDismissedDocIds] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadShakeKey, setUploadShakeKey] = useState(0);

  const visibleDocs = useMemo(
    () => docs.filter((d) => !dismissedDocIds.includes(d.id)),
    [dismissedDocIds, docs]
  );
  const sourceCount =
    visibleDocs.length + (faqs.trim() ? 1 : 0) + (description.trim().length >= 10 ? 1 : 0);
  const isDescriptionValid = description.trim().length >= 10;

  const handleFileChange = async (file: File) => {
    const isPdf =
      file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf || file.size <= 0 || file.size > MAX_PDF_BYTES) {
      setUploadError(copy.steps.knowledge.pdfInvalidError);
      setUploadShakeKey((k) => k + 1);
      return;
    }

    setUploadError(null);
    const tempId = `upload-${Date.now()}`;
    setUploadQueue((prev) => [
      { id: tempId, title: file.name, progress: 0.25, status: "uploading" },
      ...prev,
    ]);

    const ticker = window.setInterval(() => {
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === tempId && item.status === "uploading"
            ? { ...item, progress: Math.min(0.88, item.progress + 0.18) }
            : item
        )
      );
    }, 180);

    try {
      await onUploadPdf(file);
      setUploadQueue((prev) =>
        prev.map((item) =>
          item.id === tempId ? { ...item, progress: 1, status: "done" } : item
        )
      );
      window.setTimeout(() => {
        setUploadQueue((prev) => prev.filter((item) => item.id !== tempId));
      }, 650);
    } finally {
      window.clearInterval(ticker);
    }
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0}>
        <h2 tabIndex={-1} className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]">
          {copy.steps.knowledge.title}
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">{copy.steps.knowledge.subtitle}</p>
      </StepBlockItem>

      {/* Sober Fintech Knowledge Index Summary Card (replaces 3D Orb in live shell) */}
      <StepBlockItem index={1}>
        <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#A4ABB8]">
                {copy.steps.knowledge.orbLabel}
              </p>
              <p className="text-lg font-semibold text-[#F8F9FB] mt-0.5 tabular-nums">
                <CountUp value={sourceCount} />{" "}
                <span className="text-xs font-normal text-[#808897]">
                  {copy.steps.knowledge.docsCountLabel}
                </span>
              </p>
            </div>

            <StatusSwap
              statusKey={sourceCount > 0 ? "ready" : "empty"}
              label={
                sourceCount > 0
                  ? copy.steps.knowledge.orbReady
                  : copy.steps.knowledge.orbEmpty
              }
              tone={sourceCount > 0 ? "success" : "neutral"}
              icon={
                sourceCount > 0 ? (
                  <AnimatedCheck size={12} strokeWidth={2.6} className="text-[#40C4AA]" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )
              }
            />
          </div>

          <ProgressTrack
            progress={Math.min(1, sourceCount / 3)}
            tone={sourceCount > 0 ? "success" : "accent"}
            ariaLabel={copy.steps.knowledge.orbLabel}
          />
        </div>
      </StepBlockItem>

      {/* Animated File Queue & Indexed Documents List */}
      {(uploadQueue.length > 0 || visibleDocs.length > 0) && (
        <StepBlockItem index={2}>
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {uploadQueue.map((item, idx) => (
                <m.li
                  key={item.id}
                  layout={!shouldReduceMotion}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1 }
                      : {
                          opacity: 1,
                          y: 0,
                          transition: {
                            duration: MOTION_DURATIONS.normal,
                            ease: MOTION_EASINGS.standard,
                            delay: getStaggerDelay(clampStaggerIndex(idx), false),
                          },
                        }
                  }
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0, transition: { duration: MOTION_DURATIONS.reduced } }
                      : {
                          opacity: 0,
                          height: 0,
                          transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASINGS.exit },
                        }
                  }
                  className="overflow-hidden rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 min-w-0 text-[#F8F9FB]">
                      <FileText className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.title}</span>
                    </span>
                    <span className="shrink-0 inline-flex items-center gap-1.5 text-[#A4ABB8]">
                      {item.status === "done" ? (
                        <AnimatedCheck size={14} strokeWidth={2.5} className="text-[#40C4AA]" />
                      ) : (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">
                        {item.status === "done"
                          ? copy.steps.knowledge.indexedFileStatus
                          : copy.steps.knowledge.uploadingFileStatus}
                      </span>
                    </span>
                  </div>
                  <ProgressTrack
                    progress={item.progress}
                    tone={item.status === "done" ? "success" : "accent"}
                  />
                </m.li>
              ))}

              {visibleDocs.map((doc, idx) => (
                <m.li
                  key={doc.id}
                  layout={!shouldReduceMotion}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1 }
                      : {
                          opacity: 1,
                          y: 0,
                          transition: MOTION_SPRINGS.smooth,
                        }
                  }
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0, transition: { duration: MOTION_DURATIONS.reduced } }
                      : {
                          opacity: 0,
                          height: 0,
                          transition: { duration: MOTION_DURATIONS.fast, ease: MOTION_EASINGS.exit },
                        }
                  }
                  custom={{ index: clampStaggerIndex(idx), reduced: shouldReduceMotion }}
                  className="overflow-hidden rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="inline-flex items-center gap-2 min-w-0 text-[#F8F9FB]">
                    <AnimatedCheck size={14} strokeWidth={2.5} className="text-[#40C4AA] shrink-0" />
                    <span className="truncate">{doc.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDismissedDocIds((prev) => [...prev, doc.id])}
                    aria-label={copy.steps.knowledge.removeDocLabel}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[#808897] hover:text-[#ED8296] hover:bg-[rgba(223,28,65,0.14)] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </m.li>
              ))}
            </AnimatePresence>
          </ul>
        </StepBlockItem>
      )}

      <StepBlockItem index={3}>
        <AnimatedField
          label={copy.steps.knowledge.descriptionLabel}
          htmlFor="onb-desc"
          isValid={isDescriptionValid}
          shakeKey={validationShakeKey}
          errorMessage={
            validationShakeKey > 0 && !isDescriptionValid
              ? copy.steps.knowledge.descriptionMinHint
              : null
          }
        >
          <textarea
            id="onb-desc"
            rows={3}
            disabled={!canMutate}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={copy.steps.knowledge.descriptionPlaceholder}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none resize-y"
          />
        </AnimatedField>
      </StepBlockItem>

      <StepBlockItem index={4} className="grid sm:grid-cols-2 gap-4">
        <AnimatedField label={copy.steps.knowledge.toneLabel} htmlFor="onb-tone">
          <select
            id="onb-tone"
            disabled={!canMutate}
            value={tone}
            onChange={(e) => setTone(e.target.value as "consultative" | "friendly" | "executive")}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            <option value="consultative" className="bg-[#14161F]">
              {copy.steps.knowledge.tones.consultative}
            </option>
            <option value="friendly" className="bg-[#14161F]">
              {copy.steps.knowledge.tones.friendly}
            </option>
            <option value="executive" className="bg-[#14161F]">
              {copy.steps.knowledge.tones.executive}
            </option>
          </select>
        </AnimatedField>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#A4ABB8]">
            {copy.steps.knowledge.uploadLabel}
          </span>
          <m.div
            key={`upload-shake-${uploadShakeKey}`}
            variants={MOTION_VARIANTS.errorShake}
            initial="idle"
            animate={!shouldReduceMotion && uploadShakeKey > 0 ? "shake" : "idle"}
          >
            <label className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] px-3.5 py-2.5 text-xs font-medium text-[#F8F9FB] cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#2563EB]">
              {uploadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" aria-hidden="true" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
              )}
              <span>{uploadingPdf ? copy.controls.saving : copy.steps.knowledge.uploadButton}</span>
              <input
                type="file"
                accept="application/pdf"
                disabled={!canMutate || uploadingPdf}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleFileChange(file);
                    e.target.value = "";
                  }
                }}
              />
            </label>
          </m.div>
          <AnimatePresence initial={false}>
            {uploadError && (
              <m.p
                key="upload-err"
                role="alert"
                variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="text-xs text-[#ED8296]"
              >
                {uploadError}
              </m.p>
            )}
          </AnimatePresence>
        </div>
      </StepBlockItem>

      <StepBlockItem index={5}>
        <AnimatedField label={copy.steps.knowledge.faqLabel} htmlFor="onb-faqs">
          <textarea
            id="onb-faqs"
            rows={3}
            disabled={!canMutate}
            value={faqs}
            onChange={(e) => setFaqs(e.target.value)}
            placeholder={copy.steps.knowledge.faqPlaceholder}
            className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none resize-y"
          />
        </AnimatedField>
      </StepBlockItem>
    </StepBlockStagger>
  );
}
