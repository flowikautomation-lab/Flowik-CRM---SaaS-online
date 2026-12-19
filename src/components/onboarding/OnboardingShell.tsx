"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Flame, Gauge, Volume2, VolumeX, Wind } from "lucide-react";
import {
  useOnboardingQuality,
  type QualityPreference,
} from "@/lib/onboarding/quality-tier";
import {
  ONBOARDING_STEPS,
  getStepDefinition,
  type FloState,
  type OnboardingBadgeKey,
  type OnboardingGoalKey,
  type OnboardingSegmentKey,
  type OnboardingStepKey,
} from "@config/onboarding";
import { useI18n } from "@/i18n/provider";
import { getOnboardingCopy } from "@/i18n/onboarding";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import type { Locale } from "@/types/saas";
import {
  activateOnboardingAction,
  requestWhatsappQrAction,
  saveBonusStepAction,
  saveFunnelStepAction,
  saveKnowledgeStepAction,
  saveQualificationStepAction,
  saveTeamStepAction,
  saveWelcomeStepAction,
  selectOnboardingStepAction,
  sendSandboxChatAction,
  skipOnboardingStepAction,
  verifyWhatsappStepAction,
} from "@/app/onboarding/actions";
import { BackgroundShader } from "./BackgroundShader";
import { Timeline } from "./Timeline";
import { FloMascot } from "./FloMascot";
import { XPBar } from "./XPBar";
import { BadgeToast } from "./BadgeToast";
import { StepStage } from "./StepStage";
import { OnboardingWebVitals } from "./OnboardingWebVitals";
import { StepKnowledge, StepWelcome, StepWhatsapp } from "./steps/StepEarlyStages";
import {
  StepFunnel,
  StepQualification,
  StepTeam,
  type FunnelStageItem,
  type PendingInviteDraft,
} from "./steps/StepPipelineStages";
import { StepBonus, StepLaunch, StepSandbox, type SandboxMessageItem } from "./steps/StepLaunchStages";
import { playRewardSound } from "./sound-fx";

const REDUCE_MOTION_STORAGE_KEY = "flowik_reduce_motion";

export function OnboardingShell({ initialSnapshot }: { initialSnapshot: OnboardingSnapshot }) {
  const { locale, setLocale } = useI18n();
  const [snapshot, setSnapshot] = useState<OnboardingSnapshot>(initialSnapshot);
  const [currentStepKey, setCurrentStepKey] = useState<OnboardingStepKey>(
    initialSnapshot.currentStepKey
  );
  const [loading, setLoading] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Audio strictly muted by default (user opt-in)
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Respect prefers-reduced-motion + persisted user setting
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    if (stored === "true" || mq.matches) {
      setReduceMotion(true);
    }
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setReduceMotion(true);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const toggleReduceMotion = () => {
    const next = !reduceMotion;
    setReduceMotion(next);
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
  };

  const qualityState = useOnboardingQuality(reduceMotion);

  // Track step view duration, `step_viewed`, `time_per_step`, and `drop_off`
  const stepEnterTsRef = useRef<number>(typeof performance !== "undefined" ? performance.now() : Date.now());
  const prevStepRef = useRef<OnboardingStepKey | null>(null);

  useEffect(() => {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (prevStepRef.current && prevStepRef.current !== currentStepKey) {
      const elapsedMs = Math.max(0, Math.round(now - stepEnterTsRef.current));
      void fetch("/api/onboarding/analytics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: "time_per_step",
          stepKey: prevStepRef.current,
          durationMs: elapsedMs,
          qualityTier: qualityState.tier,
        }),
        keepalive: true,
      }).catch(() => undefined);
    }

    prevStepRef.current = currentStepKey;
    stepEnterTsRef.current = now;

    void fetch("/api/onboarding/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventName: "step_viewed",
        stepKey: currentStepKey,
        qualityTier: qualityState.tier,
      }),
    }).catch(() => undefined);
  }, [currentStepKey, qualityState.tier]);

  useEffect(() => {
    const onPageHide = () => {
      if (snapshot.onboardingCompleted || typeof navigator === "undefined" || !navigator.sendBeacon) {
        return;
      }
      const elapsedMs = Math.max(
        0,
        Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - stepEnterTsRef.current)
      );
      const blob = new Blob(
        [
          JSON.stringify({
            eventName: "drop_off",
            stepKey: currentStepKey,
            durationMs: elapsedMs,
            qualityTier: qualityState.tier,
          }),
        ],
        { type: "application/json" }
      );
      navigator.sendBeacon("/api/onboarding/analytics", blob);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [currentStepKey, qualityState.tier, snapshot.onboardingCompleted]);

  const copy = useMemo(() => getOnboardingCopy(locale), [locale]);
  const activeDef = getStepDefinition(currentStepKey);
  const [floState, setFloState] = useState<FloState>(activeDef.floDefaultState);
  const [toastEvent, setToastEvent] = useState<{
    id: string;
    xpAwarded: number;
    badgeKey: OnboardingBadgeKey | null;
  } | null>(null);

  useEffect(() => {
    setFloState(getStepDefinition(currentStepKey).floDefaultState);
  }, [currentStepKey]);

  const triggerReward = useCallback(
    (xpAwarded: number, badgeKey: OnboardingBadgeKey | null, celebrate = false) => {
      if (xpAwarded > 0 || badgeKey) {
        setToastEvent({
          id: `${Date.now()}-${Math.random()}`,
          xpAwarded,
          badgeKey,
        });
        playRewardSound(celebrate ? "celebrate" : badgeKey ? "badge" : "step", soundEnabled);
        setTimeout(() => setToastEvent(null), 4000);
      }
    },
    [soundEnabled]
  );

  // Step 0 State
  const [goal, setGoal] = useState<OnboardingGoalKey>(initialSnapshot.personalization.goal);
  const [segment, setSegment] = useState<OnboardingSegmentKey>(initialSnapshot.personalization.segment);
  const [timezone, setTimezone] = useState(initialSnapshot.personalization.timezone);
  const [prefLang, setPrefLang] = useState<Locale>(locale);

  // Step 1 State
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Step 2 State
  const [description, setDescription] = useState(initialSnapshot.knowledge.description);
  const [tone, setTone] = useState(initialSnapshot.knowledge.tone);
  const [faqs, setFaqs] = useState(initialSnapshot.knowledge.faqs);

  // Step 3 State
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>(() =>
    initialSnapshot.qualification.questions.length >= 3
      ? initialSnapshot.qualification.questions
      : copy.segmentQuestions[initialSnapshot.personalization.segment].slice(0, 3)
  );

  // Step 4 State
  const [pipelineName, setPipelineName] = useState(initialSnapshot.funnel.pipelineName);
  const [stages, setStages] = useState<FunnelStageItem[]>(() =>
    initialSnapshot.funnel.stages.length >= 3
      ? initialSnapshot.funnel.stages.map((s, idx) => ({
          id: s.id || `st-${idx}`,
          name: s.name,
          color: s.color || "#2563EB",
        }))
      : copy.segmentFunnelStages[initialSnapshot.personalization.segment].map((name, idx) => ({
          id: `tpl-${idx}`,
          name,
          color: idx === 4 ? "#10B981" : "#2563EB",
        }))
  );

  // Step 5 State
  const [invitesDraft, setInvitesDraft] = useState<PendingInviteDraft[]>([]);

  // Step 6 State
  const [sandboxMessages, setSandboxMessages] = useState<SandboxMessageItem[]>([]);

  // Step 7 State
  const [aiDisclosureChecked, setAiDisclosureChecked] = useState(
    initialSnapshot.launch.aiDisclosureEnabled
  );
  const [handoffChecked, setHandoffChecked] = useState(initialSnapshot.launch.humanHandoffEnabled);
  const [hoursChecked, setHoursChecked] = useState(initialSnapshot.launch.businessHoursConfirmed);

  // Bonus State
  const [bonusFlowsEnabled, setBonusFlowsEnabled] = useState(true);
  const [bonusHoursEnabled, setBonusHoursEnabled] = useState(true);

  const bonusMap = useMemo(() => {
    const map = {} as Record<OnboardingStepKey, boolean>;
    for (const s of ONBOARDING_STEPS) map[s.key] = s.isBonus;
    return map;
  }, []);

  const syncAfterServerUpdate = (nextSnap: OnboardingSnapshot | undefined, xpDelta: number, badge: OnboardingBadgeKey | null = null) => {
    if (!nextSnap) return;
    setSnapshot(nextSnap);
    setCurrentStepKey(nextSnap.currentStepKey);
    if (xpDelta > 0 || badge) {
      setFloState("celebrating");
      triggerReward(xpAwardedValue(xpDelta), badge, nextSnap.founderBadgeUnlocked);
    }
  };

  const xpAwardedValue = (delta: number) => (delta > 0 ? delta : 0);

  const handleSelectStep = async (stepKey: OnboardingStepKey) => {
    setErrorBanner(null);
    setCurrentStepKey(stepKey);
    const res = await selectOnboardingStepAction(stepKey);
    if (res.ok && res.snapshot) {
      setSnapshot(res.snapshot);
    }
  };

  const handleSkipStep = async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await skipOnboardingStepAction(currentStepKey);
      if (!res.ok) {
        setErrorBanner(res.error || copy.controls.retry);
      } else if (res.snapshot) {
        setSnapshot(res.snapshot);
        setCurrentStepKey(res.snapshot.currentStepKey);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestQr = async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await requestWhatsappQrAction({ riskAcknowledged: true });
      if (!res.ok) {
        setErrorBanner(res.error || copy.controls.retry);
        return;
      }
      if (res.data?.qrDataUrl) setQrDataUrl(res.data.qrDataUrl);
      if (res.snapshot) setSnapshot(res.snapshot);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyWhatsapp = async () => {
    setLoading(true);
    setErrorBanner(null);
    const prevXp = snapshot.totalXp;
    try {
      const res = await verifyWhatsappStepAction();
      if (!res.ok) {
        setErrorBanner(copy.steps.whatsapp.notConnectedError);
        if (res.snapshot) setSnapshot(res.snapshot);
        return;
      }
      syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadPdf = async (file: File) => {
    setUploadingPdf(true);
    setErrorBanner(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/onboarding/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setErrorBanner(json.error || "Failed to upload PDF");
        return;
      }
      setSnapshot((prev) => ({
        ...prev,
        knowledge: {
          ...prev.knowledge,
          docs: [json.doc, ...prev.knowledge.docs],
        },
      }));
      setFloState("celebrating");
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSendSandbox = async (text: string) => {
    setLoading(true);
    setErrorBanner(null);
    const prevXp = snapshot.totalXp;
    const msgId = `lead-${Date.now()}`;
    setSandboxMessages((prev) => [...prev, { id: msgId, sender: "lead", text }]);
    try {
      const res = await sendSandboxChatAction({ message: text });
      if (!res.ok || !res.data) {
        setErrorBanner(res.error || "Sandbox request failed");
        return;
      }
      setSandboxMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: "ai",
          text: res.data!.reply,
          scoreData: res.data,
        },
      ]);
      if (res.snapshot) {
        setSnapshot(res.snapshot);
        const xpDelta = res.snapshot.totalXp - prevXp;
        if (xpDelta > 0) {
          triggerReward(xpDelta, res.unlockedBadge ?? null);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePrimaryAction = async () => {
    setLoading(true);
    setErrorBanner(null);
    const prevXp = snapshot.totalXp;

    try {
      switch (currentStepKey) {
        case "welcome": {
          const res = await saveWelcomeStepAction({
            goal,
            segment,
            timezone,
            language: prefLang,
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          setLocale(prefLang);
          // Refresh default segment templates if user changed segment before configuring Q&A/Funnel
          setSelectedQuestions(copy.segmentQuestions[segment].slice(0, 3));
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "whatsapp": {
          await handleVerifyWhatsapp();
          break;
        }
        case "knowledge": {
          const res = await saveKnowledgeStepAction({ description, tone, faqs });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "qualification": {
          const res = await saveQualificationStepAction({ questions: selectedQuestions });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "funnel": {
          const res = await saveFunnelStepAction({
            pipelineName,
            stages: stages.map((s) => ({ name: s.name, color: s.color })),
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "team": {
          const res = await saveTeamStepAction({ invites: invitesDraft });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          setInvitesDraft([]);
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "sandbox": {
          if (snapshot.sandbox.messagesUsed === 0) {
            return setErrorBanner(copy.steps.sandbox.minInteractionsHint);
          }
          const next = await selectOnboardingStepAction("launch");
          if (next.ok && next.snapshot) {
            setSnapshot(next.snapshot);
            setCurrentStepKey("launch");
          }
          break;
        }
        case "launch": {
          if (!aiDisclosureChecked || !handoffChecked || !hoursChecked) {
            return setErrorBanner("Confirme os 3 itens do checklist antes de ativar.");
          }
          const res = await activateOnboardingAction({
            aiDisclosureEnabled: true,
            humanHandoffEnabled: true,
            businessHoursConfirmed: true,
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp, res.unlockedBadge ?? null);
          break;
        }
        case "bonus_flows":
        case "bonus_hours": {
          const enabled = currentStepKey === "bonus_flows" ? bonusFlowsEnabled : bonusHoursEnabled;
          const res = await saveBonusStepAction({ stepKey: currentStepKey, enabled });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(res.snapshot, (res.snapshot?.totalXp ?? prevXp) - prevXp);
          break;
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const getPrimaryButtonLabel = (): string => {
    switch (currentStepKey) {
      case "welcome":
        return copy.steps.welcome.primaryAction;
      case "whatsapp":
        return copy.steps.whatsapp.verifyButton;
      case "knowledge":
        return copy.steps.knowledge.primaryAction;
      case "qualification":
        return copy.steps.qualification.primaryAction;
      case "funnel":
        return copy.steps.funnel.primaryAction;
      case "team":
        return copy.steps.team.primaryAction;
      case "sandbox":
        return copy.steps.sandbox.primaryAction;
      case "launch":
        return copy.steps.launch.primaryAction;
      case "bonus_flows":
        return copy.steps.bonus_flows.primaryAction;
      case "bonus_hours":
        return copy.steps.bonus_hours.primaryAction;
    }
  };

  return (
    <div className="crm-theme crm-grid-bg relative min-h-screen bg-[#0D0D12] text-[#F8F9FB] flex flex-col">
      <OnboardingWebVitals qualityTier={qualityState.tier} />
      <a
        href="#onboarding-stage"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-blue-600 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        {copy.sceneA11y.skipToStage}
      </a>
      <BackgroundShader
        primaryColor={activeDef.shaderColors.primary}
        secondaryColor={activeDef.shaderColors.secondary}
        reduceMotion={reduceMotion}
        quality={qualityState.tier}
      />

      <BadgeToast event={toastEvent} copy={copy} reduceMotion={reduceMotion} />

      {/* Top Bar */}
      <header className="relative z-20 border-b border-[#272835] bg-[#0D0D12]/70  px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <FlowikLogo href="/dashboard" size="sm" />
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#272835] bg-white/5 px-2.5 py-0.5 text-[11px] font-mono text-white/80">
              <CheckCircle2 className="w-3 h-3 text-[#40C4AA]" />
              {copy.meta.title}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {snapshot.isTrial && snapshot.streakDays > 0 && (
              <span
                title={copy.gamification.streakLabel}
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-[rgba(255,189,76,0.12)] px-2.5 py-1 text-[11px] font-mono text-[#FFBD4C]"
              >
                <Flame className="w-3 h-3 text-[#FFBD4C]" />
                {snapshot.streakDays} {copy.gamification.streakDays}
              </span>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? copy.controls.soundOn : copy.controls.soundOff}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#272835] bg-white/5 px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#40C4AA]" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">
                {soundEnabled ? copy.controls.soundOn : copy.controls.soundOff}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleReduceMotion}
              aria-pressed={reduceMotion}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#272835] bg-white/5 px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5 text-blue-300" />
              <span className="hidden md:inline">
                {reduceMotion ? copy.controls.reduceMotionOn : copy.controls.reduceMotionOff}
              </span>
            </button>

            <label className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#272835] bg-white/5 px-2.5 py-1.5 text-xs text-white/75">
              <Gauge className="w-3.5 h-3.5 text-sky-300" />
              <select
                aria-label={copy.quality.label}
                value={qualityState.preference}
                onChange={(e) => qualityState.setPreference(e.target.value as QualityPreference)}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer"
              >
                <option value="auto" className="bg-[#14161F]">{copy.quality.auto}</option>
                <option value="high" className="bg-[#14161F]">{copy.quality.high}</option>
                <option value="medium" className="bg-[#14161F]">{copy.quality.medium}</option>
                <option value="low" className="bg-[#14161F]">{copy.quality.low}</option>
              </select>
            </label>

            <LanguageSelector compact />

            <Link
              href="/settings"
              className="rounded-xl border border-[#272835] px-3 py-1.5 text-xs font-medium text-white/75 hover:text-white hover:bg-white/10"
            >
              {copy.controls.backToSettings}
            </Link>
          </div>
        </div>
      </header>

      {/* Main 3-Column Desktop / Responsive Mobile Layout */}
      <main className="relative z-10 flex-1 mx-auto max-w-7xl w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_260px] gap-5 items-start">
        <Timeline
          steps={snapshot.steps}
          currentStepKey={currentStepKey}
          onSelectStep={handleSelectStep}
          copy={copy}
          bonusMap={bonusMap}
          reduceMotion={reduceMotion}
        />

        <div className="space-y-4 min-w-0">
          {/* Mobile Flo Tip Bubble sits right above stage cleanly */}
          <div className="lg:hidden">
            <FloMascot
              stepKey={currentStepKey}
              state={floState}
              copy={copy}
              reduceMotion={reduceMotion}
            />
          </div>

          <StepStage
            stepKey={currentStepKey}
            reduceMotion={reduceMotion}
            errorBanner={errorBanner}
            readOnlyNotice={snapshot.canMutate ? null : copy.meta.readOnlyBanner}
          >
            {currentStepKey === "welcome" && (
              <StepWelcome
                goal={goal}
                setGoal={setGoal}
                segment={segment}
                setSegment={setSegment}
                timezone={timezone}
                setTimezone={setTimezone}
                language={prefLang}
                setLanguage={(l) => {
                  setPrefLang(l);
                  setLocale(l);
                }}
                copy={copy}
                canMutate={snapshot.canMutate}
                subtitleOverride={
                  snapshot.experiments?.copyVariant === "action_focused"
                    ? copy.abVariants.action_focused.welcomeSubtitle
                    : undefined
                }
              />
            )}

            {currentStepKey === "whatsapp" && (
              <StepWhatsapp
                snapshot={snapshot}
                riskAcknowledged={riskAcknowledged}
                setRiskAcknowledged={setRiskAcknowledged}
                qrDataUrl={qrDataUrl}
                onRequestQr={handleRequestQr}
                onVerifyStatus={handleVerifyWhatsapp}
                loading={loading}
                copy={copy}
                reduceMotion={reduceMotion}
                canMutate={snapshot.canMutate}
              />
            )}

            {currentStepKey === "knowledge" && (
              <StepKnowledge
                description={description}
                setDescription={setDescription}
                tone={tone}
                setTone={setTone}
                faqs={faqs}
                setFaqs={setFaqs}
                docs={snapshot.knowledge.docs}
                onUploadPdf={handleUploadPdf}
                uploadingPdf={uploadingPdf}
                copy={copy}
                reduceMotion={reduceMotion}
                canMutate={snapshot.canMutate}
                quality={qualityState.tier}
                is3dReady={qualityState.is3dDeferredReady}
                dpr={qualityState.dpr}
                onContextLost={qualityState.downgradeToLow}
              />
            )}

            {currentStepKey === "qualification" && (
              <StepQualification
                segment={segment}
                selectedQuestions={selectedQuestions}
                setSelectedQuestions={setSelectedQuestions}
                copy={copy}
                canMutate={snapshot.canMutate}
                quality={qualityState.tier}
                is3dReady={qualityState.is3dDeferredReady}
                dpr={qualityState.dpr}
                onContextLost={qualityState.downgradeToLow}
                reduceMotion={reduceMotion}
              />
            )}

            {currentStepKey === "funnel" && (
              <StepFunnel
                pipelineName={pipelineName}
                setPipelineName={setPipelineName}
                stages={stages}
                setStages={setStages}
                planSlug={snapshot.planSlug}
                copy={copy}
                canMutate={snapshot.canMutate}
                quality={qualityState.tier}
                is3dReady={qualityState.is3dDeferredReady}
                dpr={qualityState.dpr}
                onContextLost={qualityState.downgradeToLow}
                reduceMotion={reduceMotion}
              />
            )}

            {currentStepKey === "team" && (
              <StepTeam
                snapshot={snapshot}
                invites={invitesDraft}
                setInvites={setInvitesDraft}
                copy={copy}
                canMutate={snapshot.canMutate}
              />
            )}

            {currentStepKey === "sandbox" && (
              <StepSandbox
                snapshot={snapshot}
                messages={sandboxMessages}
                onSendSandboxMessage={handleSendSandbox}
                loading={loading}
                copy={copy}
                canMutate={snapshot.canMutate}
                quality={qualityState.tier}
                is3dReady={qualityState.is3dDeferredReady}
                dpr={qualityState.dpr}
                onContextLost={qualityState.downgradeToLow}
                reduceMotion={reduceMotion}
              />
            )}

            {currentStepKey === "launch" && (
              <StepLaunch
                aiDisclosureChecked={aiDisclosureChecked}
                setAiDisclosureChecked={setAiDisclosureChecked}
                handoffChecked={handoffChecked}
                setHandoffChecked={setHandoffChecked}
                hoursChecked={hoursChecked}
                setHoursChecked={setHoursChecked}
                founderUnlocked={snapshot.founderBadgeUnlocked}
                copy={copy}
                reduceMotion={reduceMotion}
                canMutate={snapshot.canMutate}
                quality={qualityState.tier}
                is3dReady={qualityState.is3dDeferredReady}
                dpr={qualityState.dpr}
                onContextLost={qualityState.downgradeToLow}
              />
            )}

            {(currentStepKey === "bonus_flows" || currentStepKey === "bonus_hours") && (
              <StepBonus
                stepKey={currentStepKey}
                enabled={currentStepKey === "bonus_flows" ? bonusFlowsEnabled : bonusHoursEnabled}
                setEnabled={
                  currentStepKey === "bonus_flows" ? setBonusFlowsEnabled : setBonusHoursEnabled
                }
                copy={copy}
                canMutate={snapshot.canMutate}
              />
            )}
          </StepStage>
        </div>

        <div className="hidden lg:block">
          <FloMascot
            stepKey={currentStepKey}
            state={floState}
            copy={copy}
            reduceMotion={reduceMotion}
            quality={qualityState.tier}
            is3dReady={qualityState.is3dDeferredReady}
            dpr={qualityState.dpr}
            onContextLost={qualityState.downgradeToLow}
          />
        </div>
      </main>

      <XPBar
        totalXp={snapshot.totalXp}
        level={snapshot.level}
        founderUnlocked={snapshot.founderBadgeUnlocked}
        canSkip={activeDef.skippable}
        onSkip={handleSkipStep}
        primaryLabel={getPrimaryButtonLabel()}
        onPrimaryAction={handlePrimaryAction}
        loading={loading}
        canMutate={snapshot.canMutate}
        copy={copy}
        reduceMotion={reduceMotion}
      />
    </div>
  );
}
