"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ChevronRight,
  Flag,
  GitBranch,
  Globe,
  HelpCircle,
  Loader2,
  MessageSquare,
  Moon,
  Rocket,
  SlidersHorizontal,
  Smartphone,
  Sun,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { useOnboardingQuality } from "@/lib/onboarding/quality-tier";
import { MOTION_DURATIONS, MOTION_EASINGS, MOTION_VARIANTS } from "@/lib/motion";
import {
  getStepDefinition,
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
import { buildSegmentGoalAgentTemplate } from "@/lib/onboarding/templates";
import type { Locale } from "@/types/saas";
import {
  activateOnboardingAction,
  requestWhatsappQrAction,
  saveBonusStepAction,
  saveFunnelStepAction,
  saveKnowledgeDraftAction,
  saveKnowledgeStepAction,
  saveQualificationStepAction,
  saveTeamStepAction,
  saveWelcomeStepAction,
  selectOnboardingStepAction,
  sendSandboxChatAction,
  skipOnboardingStepAction,
  verifyWhatsappStepAction,
} from "@/app/onboarding/actions";
import { BadgeToast } from "./BadgeToast";
import { OnboardingWebVitals } from "./OnboardingWebVitals";
import {
  OnboardingMotionProvider,
  StepTransition,
  useStepDirection,
} from "./motion";
import {
  StepKnowledge,
  StepWelcome,
  StepWhatsapp,
  type OnboardingProductDraft,
  type OnboardingSkillDraft,
} from "./steps/StepEarlyStages";
import {
  StepFunnel,
  StepQualification,
  StepTeam,
  type FunnelStageItem,
  type PendingInviteDraft,
} from "./steps/StepPipelineStages";
import {
  StepBonus,
  StepLaunch,
  StepSandbox,
  type SandboxMessageItem,
} from "./steps/StepLaunchStages";
import {
  StepCommercialConfig,
  type CommercialSetupDraft,
} from "./steps/StepCommercialConfig";
import { playRewardSound } from "./sound-fx";

const REDUCE_MOTION_STORAGE_KEY = "flowik_reduce_motion";

function getOnboardingStepMascot(
  stepKey: OnboardingStepKey,
  welcomeSubStep: "locale" | "revenue",
  qualificationSubStep: "questions" | "commercial"
): { src: string; alt: string } {
  if (stepKey === "welcome") {
    return welcomeSubStep === "locale"
      ? { src: "/images/flowy/flowy-welcome.png", alt: "Flowy AI acenando boas-vindas" }
      : { src: "/images/flowy/flowy-books-wave.png", alt: "Flowy AI pronto para começar" };
  }
  if (stepKey === "qualification") {
    return qualificationSubStep === "questions"
      ? { src: "/images/flowy/flowy-coffee.png", alt: "Flowy AI analisando seu negócio" }
      : { src: "/images/flowy/flowy-selfie.png", alt: "Flowy AI configurando proposta e Pix" };
  }
  switch (stepKey) {
    case "whatsapp":
      return { src: "/images/flowy/flowy-tablet.png", alt: "Flowy AI conectando WhatsApp" };
    case "knowledge":
      return { src: "/images/flowy/flowy-reading.png", alt: "Flowy AI estudando sua base de conhecimento" };
    case "funnel":
      return { src: "/images/flowy/flowy-gaming.png", alt: "Flowy AI montando seu funil" };
    case "team":
      return { src: "/images/flowy/flowy-acai.png", alt: "Flowy AI preparando sua equipe" };
    case "sandbox":
      return { src: "/images/flowy/flowy-milkshake.png", alt: "Flowy AI pronto para testar" };
    case "launch":
      return { src: "/images/flowy/flowy-success.png", alt: "Flowy AI celebrando o lançamento" };
    case "bonus_flows":
    case "bonus_hours":
      return { src: "/images/flowy/flowy-sun.png", alt: "Flowy AI no modo tranquilo" };
  }
}

function renderStepMedallionIcon(stepKey: OnboardingStepKey, welcomeSubStep: "locale" | "revenue") {
  if (stepKey === "welcome") {
    return welcomeSubStep === "locale" ? (
      <Globe className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />
    ) : (
      <TrendingUp className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />
    );
  }
  switch (stepKey) {
    case "whatsapp":
      return <Smartphone className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "knowledge":
      return <Bot className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "qualification":
      return <SlidersHorizontal className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "funnel":
      return <GitBranch className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "team":
      return <Users className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "sandbox":
      return <MessageSquare className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "launch":
      return <Rocket className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "bonus_flows":
      return <Zap className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
    case "bonus_hours":
      return <Flag className="w-6 h-6 text-[var(--onb-text)]" aria-hidden="true" />;
  }
}

export function OnboardingShell({ initialSnapshot }: { initialSnapshot: OnboardingSnapshot }) {
  const { locale, setLocale } = useI18n();
  const [snapshot, setSnapshot] = useState<OnboardingSnapshot>(initialSnapshot);
  const [currentStepKey, setCurrentStepKey] = useState<OnboardingStepKey>(
    initialSnapshot.currentStepKey
  );
  const [welcomeSubStep, setWelcomeSubStep] = useState<"locale" | "revenue">("locale");
  const [qualificationSubStep, setQualificationSubStep] = useState<"questions" | "commercial">("questions");
  const [commercialDraft, setCommercialDraft] = useState<CommercialSetupDraft>({
    tenantId: null,
    rules: [
      { condicao: "primeiro_contato", valor: "", destino: "atendimento" },
      { condicao: "palavra_chave", valor: "suporte", destino: "suporte" },
    ],
    pix_key_type: "aleatoria",
    pix_key: "",
    pix_holder_name: "",
    pix_link: "",
    accepted_methods: ["Pix", "Cartão de crédito"],
    payment_notes: "",
    company_name: "",
    seller_name: "",
    logo_url: "",
    custom_route_prefix: "",
    validity_days: 7,
    allow_discount: true,
    ai_enabled: false,
    ai_consent_accepted: false,
    primary_color: "#0D0D12",
    accent_color: "#2563EB",
  });
  const [loading, setLoading] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [knowledgeShakeKey, setKnowledgeShakeKey] = useState(0);
  const [launchShakeKey, setLaunchShakeKey] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    const raf = window.requestAnimationFrame(() => {
      if (stored === "true" || mq.matches) {
        setReduceMotion(true);
      }
    });
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setReduceMotion(true);
    };
    mq.addEventListener("change", onChange);
    return () => {
      window.cancelAnimationFrame(raf);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const qualityState = useOnboardingQuality(reduceMotion);

  const stepEnterTsRef = useRef<number>(0);
  const prevStepRef = useRef<OnboardingStepKey | null>(null);
  const lastTrackedViewStepRef = useRef<OnboardingStepKey | null>(null);

  useEffect(() => {
    if (lastTrackedViewStepRef.current === currentStepKey) {
      return;
    }
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (prevStepRef.current && prevStepRef.current !== currentStepKey && stepEnterTsRef.current > 0) {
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
    lastTrackedViewStepRef.current = currentStepKey;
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

  const copy = useMemo(() => getOnboardingCopy(locale), [locale]);
  const activeDef = getStepDefinition(currentStepKey);
  const orderedStepKeys = useMemo(
    () => snapshot.steps.map((s) => s.stepKey),
    [snapshot.steps]
  );
  const { direction, currentIndex, totalSteps } = useStepDirection(
    orderedStepKeys,
    currentStepKey
  );

  const stepAnnouncement = useMemo(
    () =>
      copy.a11yLive.stepAnnouncement
        .replace("{current}", String(currentIndex + 1))
        .replace("{total}", String(totalSteps))
        .replace("{title}", copy.steps[currentStepKey].navTitle),
    [copy, currentIndex, currentStepKey, totalSteps]
  );

  const [onboardingTheme, setOnboardingTheme] = useState<"light" | "dark">("light");
  const [completedCelebration, setCompletedCelebration] = useState(false);

  useEffect(() => {
    if (!completedCelebration) return;
    const timer = window.setTimeout(() => {
      window.location.assign("/crm/dashboard");
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [completedCelebration]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const saved = window.localStorage.getItem("flowik:crm-theme");
        setOnboardingTheme(saved === "dark" ? "dark" : "light");
      } catch {
        setOnboardingTheme("light");
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const toggleOnboardingTheme = () => {
    setOnboardingTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem("flowik:crm-theme", next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const [toastEvent, setToastEvent] = useState<{
    id: string;
    xpAwarded: number;
    badgeKey: OnboardingBadgeKey | null;
  } | null>(null);

  const triggerReward = useCallback(
    (xpAwarded: number, badgeKey: OnboardingBadgeKey | null, celebrate = false) => {
      if (xpAwarded > 0 || badgeKey) {
        setToastEvent({
          id: `${Date.now()}-${Math.random()}`,
          xpAwarded,
          badgeKey,
        });
        playRewardSound(celebrate ? "celebrate" : badgeKey ? "badge" : "step", false);
        setTimeout(() => setToastEvent(null), 4000);
      }
    },
    []
  );

  // Welcome state (Country/Language + Annual Revenue + Segment + Goal)
  const initialPers = initialSnapshot.personalization as {
    goal: OnboardingGoalKey;
    segment: OnboardingSegmentKey;
    timezone: string;
    language?: Locale;
    country?: string;
    annualRevenue?: string;
  };
  const [country, setCountry] = useState(initialPers.country || "BR");
  const [annualRevenue, setAnnualRevenue] = useState(initialPers.annualRevenue || "300k_1_5m");
  const [goal, setGoal] = useState<OnboardingGoalKey>(initialPers.goal);
  const [segment, setSegment] = useState<OnboardingSegmentKey>(initialPers.segment);
  const [timezone, setTimezone] = useState(initialPers.timezone);
  const [prefLang, setPrefLang] = useState<Locale>(locale);
  const [businessAddress, setBusinessAddress] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");

  // Remaining steps state
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [description, setDescription] = useState(initialSnapshot.knowledge.description);
  const [tone, setTone] = useState(initialSnapshot.knowledge.tone);
  const [faqs, setFaqs] = useState(initialSnapshot.knowledge.faqs);
  const [skills, setSkills] = useState<OnboardingSkillDraft[]>(
    () => initialSnapshot.knowledge.skills || []
  );
  const [products, setProducts] = useState<OnboardingProductDraft[]>(
    () => initialSnapshot.knowledge.products || []
  );
  const [integracoesConfig, setIntegracoesConfig] = useState<
    Record<string, { ler?: boolean; enviar?: boolean }>
  >(() => initialSnapshot.knowledge.integracoesConfig || {});
  const [knowledgeSaveStatus, setKnowledgeSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const knowledgeVersionRef = useRef(0);
  const knowledgeTimerRef = useRef<number | null>(null);
  const latestKnowledgeRef = useRef({
    description,
    tone,
    faqs,
    skills,
    products,
    integracoesConfig,
  });
  useEffect(() => {
    latestKnowledgeRef.current = {
      description,
      tone,
      faqs,
      skills,
      products,
      integracoesConfig,
    };
  }, [description, tone, faqs, skills, products, integracoesConfig]);

  const flushKnowledgeDraft = useCallback(
    async (override?: Partial<typeof latestKnowledgeRef.current>) => {
      if (!snapshot.canMutate) return;
      if (knowledgeTimerRef.current) {
        window.clearTimeout(knowledgeTimerRef.current);
        knowledgeTimerRef.current = null;
      }
      const payload = { ...latestKnowledgeRef.current, ...override };
      const reqVersion = ++knowledgeVersionRef.current;
      setKnowledgeSaveStatus("saving");
      try {
        const res = await saveKnowledgeDraftAction({
          description: payload.description,
          tone: payload.tone,
          faqs: payload.faqs,
          skills: payload.skills.map(({ id, nome, descricao }) => ({ id, nome, descricao })),
          products: payload.products.map(({ id, nome, preco, descricao }) => ({
            id,
            nome,
            preco,
            descricao,
          })),
          integracoesConfig: payload.integracoesConfig,
        });
        if (!res.ok) {
          if (reqVersion === knowledgeVersionRef.current) setKnowledgeSaveStatus("error");
          return;
        }
        if (res.snapshot) {
          setSnapshot(res.snapshot);
          // Only overwrite lists with DB-assigned UUIDs if user hasn't edited newer changes in flight
          if (reqVersion === knowledgeVersionRef.current) {
            if (res.snapshot.knowledge.products) {
              setProducts(res.snapshot.knowledge.products);
            }
            if (res.snapshot.knowledge.skills) {
              setSkills(res.snapshot.knowledge.skills);
            }
          }
        }
        if (reqVersion === knowledgeVersionRef.current) setKnowledgeSaveStatus("saved");
      } catch {
        if (reqVersion === knowledgeVersionRef.current) setKnowledgeSaveStatus("error");
      }
    },
    [snapshot.canMutate]
  );

  const scheduleKnowledgeDraftSave = useCallback(
    (override: Partial<typeof latestKnowledgeRef.current>, immediate = false) => {
      if (!snapshot.canMutate) return;
      latestKnowledgeRef.current = { ...latestKnowledgeRef.current, ...override };
      knowledgeVersionRef.current += 1;
      if (knowledgeTimerRef.current) {
        window.clearTimeout(knowledgeTimerRef.current);
        knowledgeTimerRef.current = null;
      }
      if (immediate) {
        void flushKnowledgeDraft(override);
        return;
      }
      knowledgeTimerRef.current = window.setTimeout(() => {
        void flushKnowledgeDraft();
      }, 550);
    },
    [flushKnowledgeDraft, snapshot.canMutate]
  );

  useEffect(() => {
    return () => {
      if (knowledgeTimerRef.current) window.clearTimeout(knowledgeTimerRef.current);
    };
  }, []);
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>(() =>
    initialSnapshot.qualification.questions.length >= 3
      ? initialSnapshot.qualification.questions
      : copy.segmentQuestions[initialSnapshot.personalization.segment].slice(0, 3)
  );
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
  const [invitesDraft, setInvitesDraft] = useState<PendingInviteDraft[]>([]);
  const [sandboxMessages, setSandboxMessages] = useState<SandboxMessageItem[]>([]);
  const [aiDisclosureChecked, setAiDisclosureChecked] = useState(
    initialSnapshot.launch.aiDisclosureEnabled
  );
  const [handoffChecked, setHandoffChecked] = useState(initialSnapshot.launch.humanHandoffEnabled);
  const [hoursChecked, setHoursChecked] = useState(initialSnapshot.launch.businessHoursConfirmed);
  const [bonusFlowsEnabled, setBonusFlowsEnabled] = useState(true);
  const [bonusHoursEnabled, setBonusHoursEnabled] = useState(true);

  const syncAfterServerUpdate = (
    nextSnap: OnboardingSnapshot | undefined,
    xpDelta: number,
    badge: OnboardingBadgeKey | null = null
  ) => {
    if (!nextSnap) return;
    setSnapshot(nextSnap);
    setCurrentStepKey(nextSnap.currentStepKey);
    if (xpDelta > 0 || badge) {
      triggerReward(Math.max(0, xpDelta), badge, nextSnap.founderBadgeUnlocked);
    }
  };

  const handleSelectStep = async (stepKey: OnboardingStepKey) => {
    setErrorBanner(null);
    setCurrentStepKey(stepKey);
    if (stepKey === "welcome") setWelcomeSubStep("locale");
    const res = await selectOnboardingStepAction(stepKey);
    if (res.ok && res.snapshot) {
      setSnapshot(res.snapshot);
    }
  };

  const handleBack = () => {
    setErrorBanner(null);
    if (currentStepKey === "welcome" && welcomeSubStep === "revenue") {
      setWelcomeSubStep("locale");
      return;
    }
    if (currentStepKey === "qualification" && qualificationSubStep === "commercial") {
      setQualificationSubStep("questions");
      return;
    }
    const idx = orderedStepKeys.indexOf(currentStepKey);
    if (idx > 0) {
      const prevKey = orderedStepKeys[idx - 1];
      setCurrentStepKey(prevKey);
      if (prevKey === "welcome") setWelcomeSubStep("revenue");
      if (prevKey === "qualification") setQualificationSubStep("commercial");
    }
  };

  const handleSkipStep = async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await skipOnboardingStepAction(currentStepKey);
      if (!res.ok) {
        setErrorBanner(res.error || copy.controls.retry);
      } else if (res.completed || currentStepKey === "team") {
        setCompletedCelebration(true);
        playRewardSound("celebrate", false);
        return;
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
    const orgId = snapshot.workspaceId;
    const isE2E = orgId.startsWith("e2e-");

    const normalizeQr = (raw: string | null | undefined): string | null => {
      if (!raw || typeof raw !== "string") return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith("data:image/")) return trimmed;
      return `data:image/png;base64,${trimmed}`;
    };

    try {
      if (isE2E) {
        const res = await requestWhatsappQrAction({ riskAcknowledged: true });
        if (!res.ok) {
          setErrorBanner(res.error || copy.controls.retry);
          return;
        }
        if (res.data?.qrDataUrl) setQrDataUrl(res.data.qrDataUrl);
        if (res.snapshot) setSnapshot(res.snapshot);
        return;
      }

      // 1) Create/start managed WAHA session via battle-tested API route
      const sessionRes = await fetch("/api/integrations/whatsapp/session", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "x-organization-id": orgId,
        },
        body: JSON.stringify({
          acceptRisk: true,
          deviceName: "WhatsApp Principal",
        }),
      });

      const sessionJson = (await sessionRes.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        session?: { id?: string; status?: string; sessionName?: string };
      };

      if (!sessionRes.ok) {
        setErrorBanner(
          sessionJson.error ||
            "Não foi possível iniciar a sessão do WhatsApp agora. Tente novamente em instantes."
        );
        return;
      }

      const sessionId = sessionJson.session?.id;
      const sessionStatus = String(sessionJson.session?.status || "").toLowerCase();

      if (sessionStatus === "connected" || sessionStatus === "working") {
        setQrDataUrl(null);
        setSnapshot((prev) => ({
          ...prev,
          whatsapp: { ...prev.whatsapp, status: "WORKING" },
        }));
        await handleSilentVerifyWhatsapp();
        return;
      }

      setSnapshot((prev) => ({
        ...prev,
        whatsapp: { ...prev.whatsapp, status: "SCAN_QR_CODE" },
      }));

      // 2) Poll /api/integrations/whatsapp/qr up to 7 times while WAHA warms up.
      // Delay >= 3.5s so we never collide with the 3s whatsapp_qr_burst rate limit.
      let fetchedQr: string | null = null;
      let lastQrError: string | null = null;
      const qrQuery = sessionId
        ? `/api/integrations/whatsapp/qr?format=json&sessionId=${encodeURIComponent(sessionId)}`
        : "/api/integrations/whatsapp/qr?format=json";

      for (let attempt = 0; attempt < 7; attempt++) {
        const qrRes = await fetch(qrQuery, {
          method: "GET",
          credentials: "include",
          headers: { "x-organization-id": orgId },
          cache: "no-store",
        });
        const qrJson = (await qrRes.json().catch(() => ({}))) as {
          imageDataUrl?: string;
          qrDataUrl?: string;
          qr?: string;
          image?: string;
          data?: string;
          code?: string;
          error?: string;
          status?: string;
        };

        const candidate = normalizeQr(
          qrJson.imageDataUrl || qrJson.qrDataUrl || qrJson.qr || qrJson.image || qrJson.data
        );
        if (qrRes.ok && candidate) {
          fetchedQr = candidate;
          break;
        }

        const st = String(qrJson.status || "").toLowerCase();
        if (st === "connected" || st === "working") {
          setSnapshot((prev) => ({
            ...prev,
            whatsapp: { ...prev.whatsapp, status: "WORKING" },
          }));
          await handleSilentVerifyWhatsapp();
          return;
        }

        if (
          qrRes.status === 202 ||
          qrRes.status === 409 ||
          qrRes.status === 429 ||
          qrJson.code === "qr_not_ready" ||
          qrJson.code === "waha_unavailable"
        ) {
          lastQrError = qrJson.error || null;
          await new Promise((r) => window.setTimeout(r, 3500));
          continue;
        }

        lastQrError = qrJson.error || "Não foi possível obter o QR code agora.";
        break;
      }

      if (fetchedQr) {
        setQrDataUrl(fetchedQr);
        setErrorBanner(null);
      } else {
        setErrorBanner(
          lastQrError ||
            "O servidor do WhatsApp ainda está inicializando. Aguarde alguns segundos e clique em Gerar QR code seguro novamente."
        );
      }
    } catch {
      setErrorBanner(
        "Falha de conexão ao gerar o QR code do WhatsApp. Verifique sua internet e tente novamente."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSilentVerifyWhatsapp = useCallback(async () => {
    const prevXp = snapshot.totalXp;
    const orgId = snapshot.workspaceId;
    if (!orgId.startsWith("e2e-")) {
      try {
        const statusRes = await fetch("/api/integrations/whatsapp/status?sync=1", {
          method: "GET",
          credentials: "include",
          headers: { "x-organization-id": orgId },
          cache: "no-store",
        });
        if (statusRes.ok) {
          const json = (await statusRes.json().catch(() => ({}))) as {
            session?: { status?: string; phoneLast4?: string | null };
          };
          const liveSt = String(json.session?.status || "").toLowerCase();
          if (liveSt === "connected" || liveSt === "working") {
            setSnapshot((prev) => ({
              ...prev,
              whatsapp: {
                ...prev.whatsapp,
                status: "WORKING",
                phoneNumber: json.session?.phoneLast4 ?? prev.whatsapp.phoneNumber,
              },
            }));
          } else {
            return;
          }
        }
      } catch {
        // Fallback to server action check below
      }
    }
    const res = await verifyWhatsappStepAction();
    if (res.ok && res.snapshot) {
      syncAfterServerUpdate(
        res.snapshot,
        (res.snapshot.totalXp ?? prevXp) - prevXp,
        res.unlockedBadge ?? null
      );
    }
  }, [snapshot.totalXp, snapshot.workspaceId]);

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
    setErrorBanner(null);

    if (currentStepKey === "welcome" && welcomeSubStep === "locale") {
      setLocale(prefLang);
      setWelcomeSubStep("revenue");
      return;
    }

    setLoading(true);
    const prevXp = snapshot.totalXp;
    try {
      switch (currentStepKey) {
        case "welcome": {
          const res = await saveWelcomeStepAction({
            goal,
            segment,
            timezone,
            language: prefLang,
            country,
            annualRevenue,
            businessAddress: businessAddress.trim() || undefined,
            googleMapsUrl: googleMapsUrl.trim() || undefined,
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          setLocale(prefLang);
          const localTpl = buildSegmentGoalAgentTemplate({
            segment,
            goal,
            language: prefLang,
            organizationName: res.snapshot?.organizationName || snapshot.organizationName,
            annualRevenue,
            businessAddress: businessAddress.trim() || undefined,
            googleMapsUrl: googleMapsUrl.trim() || undefined,
          });
          setDescription(res.snapshot?.knowledge.description || localTpl.prompt);
          setTone(res.snapshot?.knowledge.tone || localTpl.tone);
          setFaqs(res.snapshot?.knowledge.faqs || localTpl.faqs);
          setSkills(
            res.snapshot?.knowledge.skills && res.snapshot.knowledge.skills.length > 0
              ? res.snapshot.knowledge.skills
              : localTpl.skills.map((sk, idx) => ({ id: `tpl-sk-${idx}`, ...sk }))
          );
          setIntegracoesConfig(
            res.snapshot?.knowledge.integracoesConfig &&
              Object.keys(res.snapshot.knowledge.integracoesConfig).length > 0
              ? res.snapshot.knowledge.integracoesConfig
              : localTpl.integracoesConfig
          );
          setSelectedQuestions(
            res.snapshot?.qualification.questions &&
              res.snapshot.qualification.questions.length >= 3
              ? res.snapshot.qualification.questions
              : localTpl.qualificationQuestions.slice(0, 4)
          );
          if (res.snapshot?.funnel.stages && res.snapshot.funnel.stages.length >= 3) {
            setStages(
              res.snapshot.funnel.stages.map((s, idx) => ({
                id: s.id || `st-${idx}`,
                name: s.name,
                color: s.color || "#2563EB",
              }))
            );
          } else {
            setStages(
              localTpl.funnelStages.map((s, idx) => ({
                id: `tpl-st-${idx}`,
                name: s.name,
                color: s.color,
              }))
            );
          }
          syncAfterServerUpdate(
            res.snapshot,
            (res.snapshot?.totalXp ?? prevXp) - prevXp,
            res.unlockedBadge ?? null
          );
          break;
        }
        case "whatsapp": {
          const waRes = await verifyWhatsappStepAction();
          if (waRes.ok && waRes.snapshot) {
            syncAfterServerUpdate(
              waRes.snapshot,
              (waRes.snapshot.totalXp ?? prevXp) - prevXp,
              waRes.unlockedBadge ?? null
            );
          } else {
            const skipRes = await skipOnboardingStepAction("whatsapp");
            if (skipRes.ok && skipRes.snapshot) {
              setSnapshot(skipRes.snapshot);
              setCurrentStepKey(skipRes.snapshot.currentStepKey);
            } else {
              setCurrentStepKey("knowledge");
            }
          }
          break;
        }
        case "knowledge": {
          const hasAnyContent =
            description.trim().length >= 10 ||
            faqs.trim().length > 0 ||
            skills.length > 0 ||
            products.length > 0;
          if (!hasAnyContent) {
            setKnowledgeShakeKey((k) => k + 1);
            return setErrorBanner(copy.steps.knowledge.descriptionMinHint);
          }
          if (knowledgeTimerRef.current) {
            window.clearTimeout(knowledgeTimerRef.current);
            knowledgeTimerRef.current = null;
          }
          knowledgeVersionRef.current += 1;
          const res = await saveKnowledgeStepAction({
            description,
            tone,
            faqs,
            skills: skills.map(({ id, nome, descricao }) => ({ id, nome, descricao })),
            products: products.map(({ id, nome, preco, descricao }) => ({
              id,
              nome,
              preco,
              descricao,
            })),
            integracoesConfig,
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          if (res.snapshot?.knowledge.products) {
            setProducts(res.snapshot.knowledge.products);
          }
          if (res.snapshot?.knowledge.skills) {
            setSkills(res.snapshot.knowledge.skills);
          }
          syncAfterServerUpdate(
            res.snapshot,
            (res.snapshot?.totalXp ?? prevXp) - prevXp,
            res.unlockedBadge ?? null
          );
          break;
        }
        case "qualification": {
          if (qualificationSubStep === "questions") {
            const res = await saveQualificationStepAction({ questions: selectedQuestions });
            if (!res.ok) return setErrorBanner(res.error || "Error");
            if (res.snapshot) setSnapshot(res.snapshot);
            setQualificationSubStep("commercial");
            break;
          }
          if (!snapshot.workspaceId.startsWith("e2e-")) {
            const setupRes = await fetch("/api/onboarding/commercial-setup", {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workspaceId: snapshot.workspaceId,
                rules: commercialDraft.rules,
                payment_settings: {
                  pix_key_type: commercialDraft.pix_key_type,
                  pix_key: commercialDraft.pix_key,
                  pix_holder_name: commercialDraft.pix_holder_name,
                  pix_link: commercialDraft.pix_link,
                  accepted_methods: commercialDraft.accepted_methods,
                  payment_notes: commercialDraft.payment_notes,
                },
                proposal_settings: {
                  company_name: commercialDraft.company_name,
                  seller_name: commercialDraft.seller_name,
                  logo_url: commercialDraft.logo_url,
                  custom_route_prefix: commercialDraft.custom_route_prefix,
                  validity_days: commercialDraft.validity_days,
                  allow_discount: commercialDraft.allow_discount,
                  ai_enabled: commercialDraft.ai_enabled,
                  ai_consent_accepted: commercialDraft.ai_consent_accepted,
                  primary_color: commercialDraft.primary_color,
                  accent_color: commercialDraft.accent_color,
                },
              }),
            });
            const setupJson = (await setupRes.json().catch(() => ({}))) as { ok?: boolean; error?: string };
            if (!setupRes.ok) {
              return setErrorBanner(setupJson.error || "Erro ao salvar roteamento, Pix ou proposta.");
            }
          }
          setCurrentStepKey("team");
          break;
        }
        case "funnel": {
          const res = await saveFunnelStepAction({
            pipelineName,
            stages: stages.map((s) => ({ name: s.name, color: s.color })),
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(
            res.snapshot,
            (res.snapshot?.totalXp ?? prevXp) - prevXp,
            res.unlockedBadge ?? null
          );
          break;
        }
        case "team": {
          const res = await saveTeamStepAction({ invites: invitesDraft });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          setInvitesDraft([]);
          setCompletedCelebration(true);
          playRewardSound("celebrate", false);
          return;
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
            setLaunchShakeKey((k) => k + 1);
            return setErrorBanner(copy.steps.launch.checklistError);
          }
          const res = await activateOnboardingAction({
            aiDisclosureEnabled: true,
            humanHandoffEnabled: true,
            businessHoursConfirmed: true,
          });
          if (!res.ok) return setErrorBanner(res.error || "Error");
          syncAfterServerUpdate(
            res.snapshot,
            (res.snapshot?.totalXp ?? prevXp) - prevXp,
            res.unlockedBadge ?? null
          );
          break;
        }
        case "bonus_flows":
        case "bonus_hours": {
          const enabled =
            currentStepKey === "bonus_flows" ? bonusFlowsEnabled : bonusHoursEnabled;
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
    if (currentStepKey === "welcome") {
      return prefLang === "en" ? "Continue" : prefLang === "es" ? "Continuar" : "Continuar";
    }
    switch (currentStepKey) {
      case "whatsapp":
        return prefLang === "en" ? "Continue" : prefLang === "es" ? "Continuar" : "Continuar";
      case "knowledge":
        return copy.steps.knowledge.primaryAction;
      case "qualification":
        return copy.steps.qualification.primaryAction;
      case "funnel":
        return copy.steps.funnel.primaryAction;
      case "team":
        return prefLang === "en"
          ? "Finish & go to CRM"
          : prefLang === "es"
          ? "Finalizar e ir al CRM"
          : "Finalizar e ir para o CRM";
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

  const canGoBack =
    (currentStepKey === "welcome" && welcomeSubStep === "revenue") || currentIndex > 0;
  const isWideCard =
    currentStepKey === "funnel" ||
    currentStepKey === "sandbox" ||
    currentStepKey === "whatsapp" ||
    currentStepKey === "knowledge" ||
    (currentStepKey === "qualification" && qualificationSubStep === "commercial");
  const cardWidthClass = completedCelebration
    ? "max-w-[580px]"
    : isWideCard
    ? "max-w-[660px]"
    : currentStepKey === "welcome"
    ? "max-w-[580px]"
    : "max-w-[500px]";

  const pillSteps = useMemo(() => {
    return snapshot.steps.filter(
      (s) =>
        !s.stepKey.startsWith("bonus_") &&
        s.stepKey !== "sandbox" &&
        s.stepKey !== "launch"
    );
  }, [snapshot.steps]);

  const medallionKey =
    currentStepKey === "welcome"
      ? `welcome-${welcomeSubStep}`
      : currentStepKey === "qualification"
        ? `qualification-${qualificationSubStep}`
        : currentStepKey;

  return (
    <OnboardingMotionProvider
      reduceMotion={reduceMotion}
      onReduceMotionChange={(next) => {
        setReduceMotion(next);
      }}
    >
      <div
        data-onboarding-theme={onboardingTheme}
        data-crm-theme={onboardingTheme}
        className="onboarding-root crm-theme relative min-h-dvh bg-[var(--onb-bg)] text-[var(--onb-text)] flex flex-col justify-between overflow-x-clip transition-colors duration-200"
      >
        {/* Subtle hairline architectural grid backdrop (visible in both light & dark modes) */}
        <div
          aria-hidden="true"
          className="onboarding-grid-backdrop pointer-events-none fixed inset-0"
          style={{
            maskImage: "radial-gradient(ellipse 78% 72% at 50% 45%, black 35%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 78% 72% at 50% 45%, black 35%, transparent 100%)",
          }}
        />

        <OnboardingWebVitals qualityTier={qualityState.tier} />
        <a
          href="#onboarding-stage"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#2563EB] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
        >
          {copy.sceneA11y.skipToStage}
        </a>

        <BadgeToast event={toastEvent} copy={copy} reduceMotion={reduceMotion} />

        {/* Minimal Top Header */}
        <header className="relative z-20 px-5 sm:px-8 py-4">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-4">
            <FlowikLogo href="/crm/dashboard" size="sm" tone={onboardingTheme} />

            {/* Clean Centered Horizontal Pill Stepper */}
            <nav
              aria-label="Etapas do onboarding"
              className="hidden md:flex items-center gap-1.5 overflow-x-auto max-w-full"
            >
              {pillSteps.map((st, idx) => {
                const isActive = st.stepKey === currentStepKey;
                const isDone = st.status === "completed";
                return (
                  <React.Fragment key={st.stepKey}>
                    <button
                      type="button"
                      onClick={() => void handleSelectStep(st.stepKey)}
                      className={`relative inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? "border-[var(--onb-border-strong)] text-[var(--onb-text)]"
                          : isDone
                          ? "border-[var(--onb-success)]/45 bg-[var(--onb-success-soft)] text-[var(--onb-success-text)]"
                          : "border-[var(--onb-border)] bg-transparent text-[var(--onb-text-subtle)] hover:text-[var(--onb-text)] hover:border-[var(--onb-border-strong)]"
                      }`}
                    >
                      {isActive && (
                        <m.span
                          layoutId="onboarding-header-pill"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[var(--onb-surface)] shadow-xs"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {isDone ? (
                          <span className="w-4 h-4 rounded-full bg-[var(--onb-success)] text-white inline-flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        ) : (
                          <span
                            className={`text-[11px] tabular-nums ${
                              isActive ? "text-[var(--onb-text)] font-semibold" : "text-[var(--onb-text-subtle)]"
                            }`}
                          >
                            {idx + 1}.
                          </span>
                        )}
                        <span>{copy.steps[st.stepKey].navTitle}</span>
                      </span>
                    </button>
                    {idx < pillSteps.length - 1 && (
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[var(--onb-border-strong)] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleOnboardingTheme}
                aria-label={onboardingTheme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}
                title={onboardingTheme === "light" ? "Modo escuro" : "Modo claro"}
                className="w-8 h-8 rounded-full border border-[var(--onb-border)] bg-[var(--onb-surface)] text-[var(--onb-text-muted)] hover:text-[var(--onb-text)] hover:border-[var(--onb-border-strong)] inline-flex items-center justify-center transition-colors cursor-pointer shadow-xs"
              >
                {onboardingTheme === "light" ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <Sun className="w-3.5 h-3.5" />
                )}
              </button>
              <LanguageSelector align="right" compact theme={onboardingTheme} />
            </div>
          </div>
        </header>

        {/* Centered Single Floating Card Stage */}
        <m.main
          id="onboarding-stage"
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION_DURATIONS.normal, ease: MOTION_EASINGS.standard }}
          className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8"
        >
          <div className={`w-full transition-all duration-300 ${cardWidthClass}`}>
            {/* Mobile compact step counter + progress bar */}
            <div className="md:hidden mb-4 space-y-2 px-1">
              <div className="flex items-center justify-between text-[12px] text-[var(--onb-text-muted)] tabular-nums">
                <span className="font-medium text-[var(--onb-text)]">
                  {copy.steps[currentStepKey].navTitle}
                </span>
                <span>
                  {currentIndex + 1} / {totalSteps}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--onb-track)] overflow-hidden">
                <m.div
                  initial={false}
                  animate={{
                    scaleX: totalSteps > 0 ? (currentIndex + 1) / totalSteps : 0,
                  }}
                  transition={{ type: "spring", stiffness: 280, damping: 28 }}
                  style={{ transformOrigin: "left" }}
                  className="h-full w-full rounded-full bg-[#2563EB]"
                />
              </div>
            </div>

            <div className="onboarding-card-shell rounded-3xl border border-[var(--onb-border)] bg-[var(--onb-surface)]/95 backdrop-blur-sm p-6 sm:p-8 shadow-2xl space-y-6">
              {completedCelebration ? (
                <m.div
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 26 }}
                  className="py-4 flex flex-col items-center text-center space-y-5"
                >
                  <img
                    src="/images/flowy/flowy-success.png"
                    alt="Flowy AI comemorando a configuração concluída"
                    width={220}
                    height={211}
                    className={`w-[180px] sm:w-[220px] h-auto object-contain select-none transition-all duration-300 drop-shadow-[0_14px_28px_rgba(37,99,235,0.18)] ${
                      reduceMotion ? "" : "onb-mascot-float"
                    }`}
                  />
                  <div className="space-y-2 max-w-md">
                    <h1 className="text-[22px] sm:text-[24px] leading-[30px] font-semibold tracking-[-0.015em] text-[var(--onb-text)]">
                      Parabéns! Conta configurada com sucesso.
                    </h1>
                    <p className="text-[14px] leading-[22px] text-[var(--onb-text-muted)]">
                      Agora o Flowy vai te mostrar o CRM!
                    </p>
                  </div>
                  <m.button
                    type="button"
                    whileHover={reduceMotion ? undefined : { y: -1 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                    onClick={() => window.location.assign("/crm/dashboard")}
                    className="w-full max-w-xs h-11 rounded-xl bg-[var(--onb-pill-bg)] hover:bg-[var(--onb-pill-hover)] text-[var(--onb-pill-fg)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Ir para o CRM agora</span>
                    <ArrowRight className="w-4 h-4" />
                  </m.button>
                  <p className="text-[12px] text-[var(--onb-text-subtle)]">
                    Redirecionando automaticamente em instantes...
                  </p>
                </m.div>
              ) : (
                <>
                  {/* Flowy AI Hero (welcome) or compact mascot badge (steps other than whatsapp) */}
                  {currentStepKey === "welcome" ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 rounded-2xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)]/85 p-4 transition-all duration-300">
                      <img
                        src={getOnboardingStepMascot(currentStepKey, welcomeSubStep, qualificationSubStep).src}
                        alt={getOnboardingStepMascot(currentStepKey, welcomeSubStep, qualificationSubStep).alt}
                        width={176}
                        height={210}
                        className={`w-[136px] sm:w-[164px] h-auto max-h-[168px] object-contain shrink-0 select-none drop-shadow-[0_10px_22px_rgba(37,99,235,0.16)] ${
                          reduceMotion ? "" : "onb-mascot-float"
                        }`}
                      />
                      <div className="relative flex-1 rounded-2xl border border-[var(--onb-border)] bg-[var(--onb-surface)] px-4 py-3.5 text-center sm:text-left shadow-xs space-y-1.5">
                        <p className="text-[13.5px] leading-[20px] text-[var(--onb-text)]">
                          👋 Olá! Eu sou o <strong>Flowy AI</strong>, o mascote e assistente inteligente do Flowik CRM!
                        </p>
                        <p className="text-[12.5px] leading-[19px] text-[var(--onb-text-muted)]">
                          Estou aqui para te ajudar a configurar sua conta, conectar suas primeiras integrações e ativar seus funis de vendas em minutos. Vamos começar?
                        </p>
                      </div>
                    </div>
                  ) : currentStepKey !== "whatsapp" ? (
                    <div className="flex items-center justify-center gap-3">
                      <img
                        src={getOnboardingStepMascot(currentStepKey, welcomeSubStep, qualificationSubStep).src}
                        alt={getOnboardingStepMascot(currentStepKey, welcomeSubStep, qualificationSubStep).alt}
                        width={88}
                        height={88}
                        className={`w-20 h-20 sm:w-[88px] sm:h-[88px] object-contain select-none drop-shadow-[0_10px_20px_rgba(37,99,235,0.16)] ${
                          reduceMotion ? "" : "onb-mascot-float"
                        }`}
                      />
                      <div className="sr-only">{renderStepMedallionIcon(currentStepKey, welcomeSubStep)}</div>
                    </div>
                  ) : null}

              {/* Error Banner */}
              <AnimatePresence initial={false}>
                {errorBanner && (
                  <m.div
                    key="onb-error"
                    role="alert"
                    variants={reduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeIn}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                    className="rounded-xl border border-[#DF1C41]/35 bg-[var(--onb-danger-soft)] px-4 py-2.5 text-[12px] text-[var(--onb-danger-text)] text-center"
                  >
                    {errorBanner}
                  </m.div>
                )}
              </AnimatePresence>

              {/* Step Content with directional Framer Motion transition */}
              <StepTransition
                stepKey={medallionKey}
                direction={direction}
                announcement={stepAnnouncement}
              >
                {currentStepKey === "welcome" && (
                  <StepWelcome
                    welcomeSubStep={welcomeSubStep}
                    country={country}
                    setCountry={setCountry}
                    annualRevenue={annualRevenue}
                    setAnnualRevenue={setAnnualRevenue}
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
                    businessAddress={businessAddress}
                    setBusinessAddress={setBusinessAddress}
                    googleMapsUrl={googleMapsUrl}
                    setGoogleMapsUrl={setGoogleMapsUrl}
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
                    onVerifyStatus={handleSilentVerifyWhatsapp}
                    loading={loading}
                    copy={copy}
                    reduceMotion={reduceMotion}
                    canMutate={snapshot.canMutate}
                  />
                )}

                {currentStepKey === "knowledge" && (
                  <StepKnowledge
                    description={description}
                    setDescription={(v) => {
                      setDescription(v);
                      scheduleKnowledgeDraftSave({ description: v });
                    }}
                    tone={tone}
                    setTone={(v) => {
                      setTone(v);
                      scheduleKnowledgeDraftSave({ tone: v }, true);
                    }}
                    faqs={faqs}
                    setFaqs={(v) => {
                      setFaqs(v);
                      scheduleKnowledgeDraftSave({ faqs: v });
                    }}
                    skills={skills}
                    setSkills={(next) => {
                      setSkills(next);
                      scheduleKnowledgeDraftSave({ skills: next }, true);
                    }}
                    products={products}
                    setProducts={(next) => {
                      setProducts(next);
                      scheduleKnowledgeDraftSave({ products: next }, true);
                    }}
                    integracoesConfig={integracoesConfig}
                    setIntegracoesConfig={(next) => {
                      setIntegracoesConfig(next);
                      scheduleKnowledgeDraftSave({ integracoesConfig: next }, true);
                    }}
                    connectedIntegrations={snapshot.knowledge.connectedIntegrations || {}}
                    copy={copy}
                    reduceMotion={reduceMotion}
                    canMutate={snapshot.canMutate}
                    validationShakeKey={knowledgeShakeKey}
                    autoSaveStatus={knowledgeSaveStatus}
                    onBeforeNavigateGoogle={async (href) => {
                      await flushKnowledgeDraft();
                      window.location.assign(href);
                    }}
                  />
                )}

                {currentStepKey === "qualification" && qualificationSubStep === "questions" && (
                  <StepQualification
                    segment={segment}
                    selectedQuestions={selectedQuestions}
                    setSelectedQuestions={setSelectedQuestions}
                    copy={copy}
                    canMutate={snapshot.canMutate}
                  />
                )}

                {currentStepKey === "qualification" && qualificationSubStep === "commercial" && (
                  <StepCommercialConfig
                    workspaceId={snapshot.workspaceId}
                    value={commercialDraft}
                    onChange={setCommercialDraft}
                    canMutate={snapshot.canMutate}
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
              </StepTransition>

              {/* Minimal In-Card Footer Actions */}
              <div className="pt-2 space-y-2.5">
                <m.button
                  type="button"
                  disabled={loading || (!snapshot.canMutate && !(currentStepKey === "welcome" && welcomeSubStep === "locale"))}
                  onClick={() => void handlePrimaryAction()}
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                  transition={{ duration: 0.14 }}
                  className="w-full h-11 rounded-xl bg-[var(--onb-pill-bg)] hover:bg-[var(--onb-pill-hover)] disabled:opacity-50 text-[var(--onb-pill-fg)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{getPrimaryButtonLabel()}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </m.button>

                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--onb-text-subtle)]">
                  {canGoBack ? (
                    <button
                      type="button"
                      onClick={handleBack}
                      className="inline-flex items-center gap-1 hover:text-[var(--onb-text)] transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Voltar</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {activeDef.skippable && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSkipStep()}
                      className="hover:text-[var(--onb-text)] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {copy.controls.skipStep}
                    </button>
                  )}
                </div>
              </div>
                </>
              )}
            </div>
          </div>
        </m.main>

        {/* Minimal Bottom Footer */}
        <footer className="relative z-20 px-5 sm:px-8 py-4">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-3 text-[12px] text-[var(--onb-text-subtle)]">
            <span>© 2026 Flowik CRM</span>
            <div className="flex items-center gap-2.5">
              <Link
                href="/crm/dashboard"
                className="text-[var(--onb-text-muted)] hover:text-[var(--onb-text)] transition-colors"
              >
                Ir para o CRM
              </Link>
              <a
                href="mailto:support@flowik.online?subject=Suporte%20Onboarding%20Flowik%20CRM"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface)] hover:bg-[var(--onb-surface-2)] px-3 py-1.5 text-[12px] text-[var(--onb-text-muted)] hover:text-[var(--onb-text)] transition-colors shadow-xs"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Precisa de ajuda?</span>
              </a>
            </div>
          </div>
        </footer>
      </div>
    </OnboardingMotionProvider>
  );
}
