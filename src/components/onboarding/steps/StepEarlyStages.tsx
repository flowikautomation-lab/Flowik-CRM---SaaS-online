"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  Landmark,
  Loader2,
  Package,
  Plug,
  Plus,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Table2,
  Trash2,
  TrendingUp,
  User,
  Wrench,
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

export interface CountryOption {
  code: string;
  flag: string;
  label: string;
  defaultLanguage: Locale;
  defaultTimezone: string;
}

export const ONBOARDING_COUNTRIES: CountryOption[] = [
  { code: "BR", flag: "🇧🇷", label: "Brasil", defaultLanguage: "pt-BR", defaultTimezone: "America/Sao_Paulo" },
  { code: "PT", flag: "🇵🇹", label: "Portugal", defaultLanguage: "pt-BR", defaultTimezone: "Europe/Lisbon" },
  { code: "US", flag: "🇺🇸", label: "United States", defaultLanguage: "en", defaultTimezone: "America/New_York" },
  { code: "ES", flag: "🇪🇸", label: "España", defaultLanguage: "es", defaultTimezone: "Europe/Madrid" },
  { code: "MX", flag: "🇲🇽", label: "México", defaultLanguage: "es", defaultTimezone: "America/New_York" },
  { code: "AR", flag: "🇦🇷", label: "Argentina", defaultLanguage: "es", defaultTimezone: "America/Sao_Paulo" },
  { code: "CO", flag: "🇨🇴", label: "Colombia", defaultLanguage: "es", defaultTimezone: "America/New_York" },
  { code: "CL", flag: "🇨🇱", label: "Chile", defaultLanguage: "es", defaultTimezone: "America/Sao_Paulo" },
  { code: "GB", flag: "🇬🇧", label: "United Kingdom", defaultLanguage: "en", defaultTimezone: "UTC" },
  { code: "DE", flag: "🇩🇪", label: "Deutschland", defaultLanguage: "en", defaultTimezone: "Europe/Madrid" },
];

export const ANNUAL_REVENUE_OPTIONS: Array<{
  value: string;
  title: string;
  subtitle: string;
  icon: "solo" | "growth" | "scale" | "enterprise";
}> = [
  {
    value: "ate_300k",
    title: "Até R$ 300 mil / ano",
    subtitle: "Operação inicial ou profissional autônomo",
    icon: "solo",
  },
  {
    value: "300k_1_5m",
    title: "R$ 300 mil a R$ 1,5 milhão / ano",
    subtitle: "Empresa em crescimento com time enxuto",
    icon: "growth",
  },
  {
    value: "1_5m_10m",
    title: "R$ 1,5 milhão a R$ 10 milhões / ano",
    subtitle: "Operação estruturada em escala",
    icon: "scale",
  },
  {
    value: "acima_10m",
    title: "Acima de R$ 10 milhões / ano",
    subtitle: "Alto volume e múltiplas equipes",
    icon: "enterprise",
  },
];

export function StepWelcome({
  welcomeSubStep = "locale",
  country = "BR",
  setCountry,
  annualRevenue = "300k_1_5m",
  setAnnualRevenue,
  goal,
  setGoal,
  segment,
  setSegment,
  timezone,
  setTimezone,
  language,
  setLanguage,
  businessAddress = "",
  setBusinessAddress,
  googleMapsUrl = "",
  setGoogleMapsUrl,
  copy,
  canMutate,
  subtitleOverride,
}: {
  welcomeSubStep?: "locale" | "revenue";
  country?: string;
  setCountry?: (v: string) => void;
  annualRevenue?: string;
  setAnnualRevenue?: (v: string) => void;
  goal: OnboardingGoalKey;
  setGoal: (v: OnboardingGoalKey) => void;
  segment: OnboardingSegmentKey;
  setSegment: (v: OnboardingSegmentKey) => void;
  timezone: string;
  setTimezone: (v: string) => void;
  language: Locale;
  setLanguage: (v: Locale) => void;
  businessAddress?: string;
  setBusinessAddress?: (v: string) => void;
  googleMapsUrl?: string;
  setGoogleMapsUrl?: (v: string) => void;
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

  const renderRevenueIcon = (kind: "solo" | "growth" | "scale" | "enterprise") => {
    if (kind === "solo") return <User className="w-4 h-4" />;
    if (kind === "growth") return <TrendingUp className="w-4 h-4" />;
    if (kind === "scale") return <Building2 className="w-4 h-4" />;
    return <Landmark className="w-4 h-4" />;
  };

  if (welcomeSubStep === "locale") {
    return (
      <StepBlockStagger className="space-y-6">
        <StepBlockItem index={0} className="text-center space-y-1.5">
          <h2
            tabIndex={-1}
            className="text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {language === "en"
              ? "Your country & language"
              : language === "es"
              ? "Tu país e idioma"
              : "País de residência e idioma"}
          </h2>
          <p className="text-sm text-[#A4ABB8]">
            {subtitleOverride ||
              (language === "en"
                ? "We automatically adapt timezone, currency, and interface language."
                : language === "es"
                ? "Adaptamos automáticamente la zona horaria, moneda e idioma."
                : "Ajustamos automaticamente fuso horário, moeda e idioma da plataforma.")}
          </p>
        </StepBlockItem>

        <StepBlockItem index={1} className="space-y-4">
          <AnimatedField
            label={language === "en" ? "Country of residence" : language === "es" ? "País de residencia" : "Escolha o país"}
            htmlFor="onb-country"
          >
            <select
              id="onb-country"
              disabled={!canMutate}
              value={country}
              onChange={(e) => {
                const nextCode = e.target.value;
                setCountry?.(nextCode);
                const match = ONBOARDING_COUNTRIES.find((c) => c.code === nextCode);
                if (match) {
                  setLanguage(match.defaultLanguage);
                  setTimezone(match.defaultTimezone);
                }
              }}
              className="w-full bg-transparent px-3.5 py-3 text-sm text-[#F8F9FB] focus:outline-none cursor-pointer"
            >
              {ONBOARDING_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#14161F]">
                  {c.flag} {c.label}
                </option>
              ))}
            </select>
          </AnimatedField>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#A4ABB8]">
              {copy.steps.welcome.languageLabel}
            </span>
            <div className="grid grid-cols-3 gap-2">
              {([
                { code: "pt-BR" as Locale, label: "Português" },
                { code: "en" as Locale, label: "English" },
                { code: "es" as Locale, label: "Español" },
              ]).map((opt) => {
                const active = language === opt.code;
                return (
                  <m.button
                    key={opt.code}
                    type="button"
                    disabled={!canMutate}
                    whileHover={canMutate ? hoverAnim : undefined}
                    whileTap={canMutate ? tapAnim : undefined}
                    transition={microTransition}
                    onClick={() => setLanguage(opt.code)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[#F8F9FB] bg-[#F8F9FB] text-[#0B0C10]"
                        : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8] hover:border-[#3A3E52] hover:text-[#F8F9FB]"
                    }`}
                  >
                    {opt.label}
                  </m.button>
                );
              })}
            </div>
          </div>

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

          <div className="pt-2 space-y-3 border-t border-[#272835]">
            <AnimatedField
              label={
                language === "en"
                  ? "Business address (optional)"
                  : language === "es"
                  ? "Dirección del negocio (opcional)"
                  : "Endereço do negócio (opcional)"
              }
              htmlFor="onb-business-address"
            >
              <input
                id="onb-business-address"
                type="text"
                disabled={!canMutate}
                value={businessAddress}
                onChange={(e) => setBusinessAddress?.(e.target.value)}
                placeholder={
                  language === "en"
                    ? "Street, number, city..."
                    : language === "es"
                    ? "Calle, número, ciudad..."
                    : "Ex.: Av. Paulista, 1000 - São Paulo, SP"
                }
                className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none"
              />
            </AnimatedField>

            <AnimatedField
              label={
                language === "en"
                  ? "Google Maps link (optional)"
                  : language === "es"
                  ? "Enlace de Google Maps (opcional)"
                  : "Link do Google Maps (opcional)"
              }
              htmlFor="onb-google-maps"
            >
              <input
                id="onb-google-maps"
                type="url"
                disabled={!canMutate}
                value={googleMapsUrl}
                onChange={(e) => setGoogleMapsUrl?.(e.target.value)}
                placeholder="https://maps.google.com/?q=..."
                className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none"
              />
            </AnimatedField>
            <p className="text-[11px] text-[#808897]">
              {language === "en"
                ? "When a lead asks for your location, your AI agent will share this Google Maps link."
                : language === "es"
                ? "Si un cliente pide la ubicación, tu agente IA enviará este enlace de Google Maps."
                : "Se um cliente pedir sua localização, o agente de IA envia este link do Google Maps automaticamente."}
            </p>
          </div>
        </StepBlockItem>
      </StepBlockStagger>
    );
  }

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0} className="text-center space-y-1.5">
        <h2
          tabIndex={-1}
          className="text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          {language === "en"
            ? "What is your company's annual revenue?"
            : language === "es"
            ? "¿Cuál es la facturación anual de tu empresa?"
            : "Qual o faturamento anual da sua empresa?"}
        </h2>
        <p className="text-sm text-[#A4ABB8]">
          {language === "en"
            ? "Helps us personalize your AI agent and funnel templates."
            : language === "es"
            ? "Nos ayuda a personalizar tu agente IA y tu embudo."
            : "Usamos isso para adaptar seu agente de IA e os modelos do funil."}
        </p>
      </StepBlockItem>

      <StepBlockItem index={1} className="space-y-2.5">
        {ANNUAL_REVENUE_OPTIONS.map((opt) => {
          const active = annualRevenue === opt.value;
          return (
            <m.button
              key={opt.value}
              type="button"
              disabled={!canMutate}
              onClick={() => setAnnualRevenue?.(opt.value)}
              whileHover={canMutate ? hoverAnim : undefined}
              whileTap={canMutate ? tapAnim : undefined}
              transition={microTransition}
              className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors cursor-pointer disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                active
                  ? "border-[#F8F9FB] bg-[#1C1E2A] text-[#F8F9FB]"
                  : "border-[#272835] bg-[#151720] text-[#A4ABB8] hover:border-[#3A3E52] hover:text-[#F8F9FB]"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                    active
                      ? "border-[#3A3E52] bg-[#242736] text-[#F8F9FB]"
                      : "border-[#272835] bg-[#1B1D27] text-[#A4ABB8]"
                  }`}
                >
                  {renderRevenueIcon(opt.icon)}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold text-[#F8F9FB] truncate">
                    {opt.title}
                  </span>
                  <span className="block text-[12px] text-[#808897] truncate">
                    {opt.subtitle}
                  </span>
                </span>
              </span>

              <span
                className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${
                  active
                    ? "border-[#F8F9FB] bg-[#F8F9FB] text-[#0B0C10]"
                    : "border-[#3A3E52] bg-transparent"
                }`}
              >
                <AnimatePresence initial={false}>
                  {active && (
                    <m.span
                      key="rev-check"
                      variants={
                        shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.popIn
                      }
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                    >
                      <AnimatedCheck size={12} strokeWidth={3} className="text-[#0B0C10]" />
                    </m.span>
                  )}
                </AnimatePresence>
              </span>
            </m.button>
          );
        })}
      </StepBlockItem>

      <StepBlockItem index={2} className="grid sm:grid-cols-2 gap-3">
        <AnimatedField label={copy.steps.welcome.segmentLabel} htmlFor="onb-segment">
          <select
            id="onb-segment"
            disabled={!canMutate}
            value={segment}
            onChange={(e) => setSegment(e.target.value as OnboardingSegmentKey)}
            className="w-full bg-transparent px-3 py-2 text-xs text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            {segmentKeys.map((seg) => (
              <option key={seg} value={seg} className="bg-[#14161F]">
                {copy.steps.welcome.segments[seg]}
              </option>
            ))}
          </select>
        </AnimatedField>

        <AnimatedField label={copy.steps.welcome.goalLabel} htmlFor="onb-goal">
          <select
            id="onb-goal"
            disabled={!canMutate}
            value={goal}
            onChange={(e) => setGoal(e.target.value as OnboardingGoalKey)}
            className="w-full bg-transparent px-3 py-2 text-xs text-[#F8F9FB] focus:outline-none cursor-pointer"
          >
            {goalKeys.map((g) => (
              <option key={g} value={g} className="bg-[#14161F]">
                {copy.steps.welcome.goals[g]}
              </option>
            ))}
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

  // Auto-detect scan completion silently while waiting for QR scan (no manual verify button needed)
  useEffect(() => {
    if (liveStatus !== "SCAN_QR_CODE" || !qrDataUrl) return;
    const id = window.setInterval(() => {
      void onVerifyStatus();
    }, 6000);
    return () => window.clearInterval(id);
  }, [liveStatus, qrDataUrl, onVerifyStatus]);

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

      {/* QR Display Card — enlarged QR with crisp white quiet-zone & no duplicate verify button */}
      <StepBlockItem index={2}>
        <m.div
          animate={{
            borderColor: isConnected ? "#40C4AA" : "#272835",
          }}
          transition={{
            duration: shouldReduceMotion ? MOTION_DURATIONS.reduced : MOTION_DURATIONS.normal,
            ease: MOTION_EASINGS.standard,
          }}
          className="rounded-2xl border bg-[#1A1B25] p-6 flex flex-col items-center gap-5"
        >
          <div className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-2xl border border-[#353849] bg-white p-4 flex items-center justify-center shrink-0 overflow-hidden shadow-lg">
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
                  className="flex flex-col items-center justify-center gap-2 w-full h-full"
                >
                  <QrCode className="w-28 h-28 text-[#0D0D12]" aria-hidden="true" />
                </m.div>
              )}
            </AnimatePresence>

            {/* Simple thin scan line (2s loop, zero glow) */}
            {!shouldPauseLoops && !isConnected && (
              <m.div
                aria-hidden="true"
                initial={{ y: -96 }}
                animate={{ y: 96 }}
                transition={{
                  duration: MOTION_DURATIONS.scanLoop,
                  repeat: Infinity,
                  repeatType: "reverse",
                  ease: "linear",
                }}
                className="pointer-events-none absolute inset-x-3 h-[2px] bg-[#2563EB]"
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
                  className="absolute inset-0 bg-[#14161F]/90 flex flex-col items-center justify-center gap-2"
                >
                  <span className="w-12 h-12 rounded-full border border-[#40C4AA]/50 bg-[rgba(64,196,170,0.16)] flex items-center justify-center">
                    <AnimatedCheck size={24} strokeWidth={2.6} className="text-[#40C4AA]" />
                  </span>
                  <span className="text-xs font-medium text-[#40C4AA]">{statusText}</span>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <div className="w-full flex flex-col items-center gap-3 text-center">
            <m.button
              type="button"
              disabled={loading || !canMutate}
              onClick={() => void handleSafeGenerateQr()}
              whileHover={loading || !canMutate ? undefined : hoverAnim}
              whileTap={loading || !canMutate ? undefined : tapAnim}
              transition={microTransition}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#353849] bg-[#14161F] px-5 py-2.5 text-sm font-medium text-[#F8F9FB] hover:bg-[#272835] disabled:opacity-45 cursor-pointer transition-colors"
            >
              <span className="w-4 h-4 inline-flex items-center justify-center shrink-0" aria-hidden="true">
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
              </span>
              <span>{copy.steps.whatsapp.generateQrButton}</span>
            </m.button>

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
                  className="w-full max-w-md space-y-1 text-xs text-[#A4ABB8] list-disc list-inside text-left"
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

export interface OnboardingSkillDraft {
  id: string;
  nome: string;
  descricao: string;
}

export interface OnboardingProductDraft {
  id: string;
  nome: string;
  preco: number | null;
  descricao: string;
}

type KnowledgeTabId = "conhecimento" | "skills" | "produtos" | "integracoes";

const QUICK_SKILL_SUGGESTIONS: Array<{ nome: string; descricao: string }> = [
  { nome: "Qualificar lead", descricao: "Identifica necessidade, prazo e orçamento antes de encaminhar." },
  { nome: "Agendar reunião", descricao: "Consulta disponibilidade e agenda direto no Google Calendar." },
  { nome: "Enviar catálogo", descricao: "Apresenta produtos, planos e valores cadastrados no CRM." },
];

export function StepKnowledge({
  description,
  setDescription,
  tone,
  setTone,
  faqs,
  setFaqs,
  skills,
  setSkills,
  products,
  setProducts,
  integracoesConfig,
  setIntegracoesConfig,
  connectedIntegrations,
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
  skills: OnboardingSkillDraft[];
  setSkills: (next: OnboardingSkillDraft[]) => void;
  products: OnboardingProductDraft[];
  setProducts: (next: OnboardingProductDraft[]) => void;
  integracoesConfig: Record<string, { ler?: boolean; enviar?: boolean }>;
  setIntegracoesConfig: (next: Record<string, { ler?: boolean; enviar?: boolean }>) => void;
  connectedIntegrations: Record<string, { connected: boolean; email?: string | null }>;
  docs?: OnboardingSnapshot["knowledge"]["docs"];
  onUploadPdf?: (file: File) => Promise<void>;
  uploadingPdf?: boolean;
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
  const [activeTab, setActiveTab] = useState<KnowledgeTabId>("conhecimento");
  const [skillDraft, setSkillDraft] = useState({ nome: "", descricao: "" });
  const [prodDraft, setProdDraft] = useState({ nome: "", preco: "", descricao: "" });

  const isDescriptionValid = description.trim().length >= 10;
  const configuredSections =
    (isDescriptionValid || faqs.trim().length > 0 ? 1 : 0) +
    (skills.length > 0 ? 1 : 0) +
    (products.length > 0 ? 1 : 0) +
    (Object.values(connectedIntegrations).some((c) => c.connected) ||
    Object.values(integracoesConfig).some((v) => v.ler || v.enviar)
      ? 1
      : 0);

  const tabs: Array<{ id: KnowledgeTabId; label: string; icon: React.ReactNode; count?: number }> = [
    { id: "conhecimento", label: "Conhecimento", icon: <User className="w-3.5 h-3.5" /> },
    { id: "skills", label: "Skills", icon: <Wrench className="w-3.5 h-3.5" />, count: skills.length },
    { id: "produtos", label: "Produtos", icon: <Package className="w-3.5 h-3.5" />, count: products.length },
    { id: "integracoes", label: "Integrações", icon: <Plug className="w-3.5 h-3.5" /> },
  ];

  const handleAddSkill = () => {
    const nome = skillDraft.nome.trim();
    if (!nome) return;
    setSkills([
      ...skills,
      { id: `sk-${Date.now()}`, nome, descricao: skillDraft.descricao.trim() },
    ]);
    setSkillDraft({ nome: "", descricao: "" });
  };

  const handleAddProduct = () => {
    const nome = prodDraft.nome.trim();
    if (!nome) return;
    const rawPrice = prodDraft.preco.replace(/[^\d.,]/g, "").replace(",", ".");
    const parsedPrice = rawPrice && Number.isFinite(Number(rawPrice)) ? Number(rawPrice) : null;
    setProducts([
      ...products,
      {
        id: `pr-${Date.now()}`,
        nome,
        preco: parsedPrice,
        descricao: prodDraft.descricao.trim(),
      },
    ]);
    setProdDraft({ nome: "", preco: "", descricao: "" });
  };

  const toggleIntegrationPerm = (key: string, field: "ler" | "enviar") => {
    const current = integracoesConfig[key] || { ler: false, enviar: false };
    setIntegracoesConfig({
      ...integracoesConfig,
      [key]: { ...current, [field]: !current[field] },
    });
  };

  const tapAnim = shouldReduceMotion ? undefined : { scale: MOTION_DISTANCES.tapScale };
  const microTransition = {
    duration: MOTION_DURATIONS.instant,
    ease: MOTION_EASINGS.standard,
  };

  return (
    <StepBlockStagger className="space-y-5">
      <StepBlockItem index={0}>
        <h2
          tabIndex={-1}
          className="text-xl sm:text-2xl font-semibold text-[#F8F9FB] tracking-tight rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          Configure seu Agente de IA
        </h2>
        <p className="text-sm text-[#A4ABB8] mt-1">
          Tudo que você preencher aqui já fica salvo e sincronizado com o CRM.
        </p>
      </StepBlockItem>

      {/* Progress summary strip */}
      <StepBlockItem index={1} className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#A4ABB8] tabular-nums">
            <CountUp value={configuredSections} /> de 4 seções configuradas
          </span>
          <StatusSwap
            statusKey={configuredSections > 0 ? "ready" : "empty"}
            label={configuredSections > 0 ? "Agente pronto para evoluir" : "Comece pela aba Conhecimento"}
            tone={configuredSections > 0 ? "success" : "neutral"}
            icon={
              configuredSections > 0 ? (
                <AnimatedCheck size={12} strokeWidth={2.6} className="text-[#40C4AA]" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )
            }
          />
        </div>
        <ProgressTrack
          progress={Math.min(1, configuredSections / 4)}
          tone={configuredSections > 0 ? "success" : "accent"}
          ariaLabel="Progresso da configuração do agente de IA"
        />
      </StepBlockItem>

      {/* Animated Framer Motion Tab Bar matching CRM Agentes */}
      <StepBlockItem index={2}>
        <div
          role="tablist"
          aria-label="Seções do agente de IA"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-xl border border-[#272835] bg-[#14161F] p-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative rounded-lg px-2.5 py-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active ? "text-[#F8F9FB]" : "text-[#808897] hover:text-[#F8F9FB]"
                }`}
              >
                {active && (
                  <m.span
                    layoutId="onb-knowledge-tab-pill"
                    transition={shouldReduceMotion ? { duration: 0.12 } : MOTION_SPRINGS.light}
                    className="absolute inset-0 rounded-lg border border-[#353849] bg-[#242736]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap">
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && tab.count > 0 && (
                    <span className="rounded-full bg-[#2563EB]/25 text-[#93C5FD] px-1.5 text-[10px] tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </StepBlockItem>

      {/* Animated Tab Panel Content */}
      <StepBlockItem index={3}>
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "conhecimento" && (
            <m.div
              key="tab-conhecimento"
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="space-y-4"
            >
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

              <AnimatedField label={copy.steps.knowledge.toneLabel} htmlFor="onb-tone">
                <select
                  id="onb-tone"
                  disabled={!canMutate}
                  value={tone}
                  onChange={(e) =>
                    setTone(e.target.value as "consultative" | "friendly" | "executive")
                  }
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

              <AnimatedField label={copy.steps.knowledge.faqLabel} htmlFor="onb-faqs">
                <textarea
                  id="onb-faqs"
                  rows={3}
                  disabled={!canMutate}
                  value={faqs}
                  onChange={(e) => setFaqs(e.target.value)}
                  placeholder="Qual o prazo de implantação? Ativação em menos de 10 minutos."
                  className="w-full bg-transparent px-3.5 py-2.5 text-sm text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none resize-y"
                />
              </AnimatedField>
            </m.div>
          )}

          {activeTab === "skills" && (
            <m.div
              key="tab-skills"
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="space-y-4"
            >
              <div className="flex flex-wrap gap-1.5">
                {QUICK_SKILL_SUGGESTIONS.map((sug) => {
                  const alreadyAdded = skills.some(
                    (s) => s.nome.toLowerCase() === sug.nome.toLowerCase()
                  );
                  return (
                    <m.button
                      key={sug.nome}
                      type="button"
                      disabled={!canMutate || alreadyAdded}
                      whileTap={tapAnim}
                      transition={microTransition}
                      onClick={() =>
                        setSkills([...skills, { id: `sk-${Date.now()}`, ...sug }])
                      }
                      className={`rounded-full border px-3 py-1 text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                        alreadyAdded
                          ? "border-[#40C4AA]/40 bg-[rgba(64,196,170,0.12)] text-[#40C4AA]"
                          : "border-[#353849] bg-[#1A1B25] text-[#A4ABB8] hover:text-[#F8F9FB]"
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{sug.nome}</span>
                    </m.button>
                  );
                })}
              </div>

              {skills.length > 0 && (
                <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {skills.map((sk) => (
                    <li
                      key={sk.id}
                      className="rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F8F9FB] truncate">{sk.nome}</p>
                        {sk.descricao && (
                          <p className="text-[11.5px] text-[#808897] mt-0.5">{sk.descricao}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setSkills(skills.filter((item) => item.id !== sk.id))}
                        className="p-1 rounded-md text-[#808897] hover:text-[#ED8296] hover:bg-[rgba(223,28,65,0.14)] cursor-pointer shrink-0"
                        aria-label={`Remover skill ${sk.nome}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5 space-y-2.5">
                <input
                  type="text"
                  disabled={!canMutate}
                  value={skillDraft.nome}
                  onChange={(e) => setSkillDraft({ ...skillDraft, nome: e.target.value })}
                  placeholder="Nome da skill (ex: Consultar disponibilidade)"
                  className="w-full h-9 rounded-lg border border-[#353849] bg-[#14161F] px-3 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none focus:border-[#2563EB]"
                />
                <input
                  type="text"
                  disabled={!canMutate}
                  value={skillDraft.descricao}
                  onChange={(e) => setSkillDraft({ ...skillDraft, descricao: e.target.value })}
                  placeholder="Quando e como o agente deve usar esta skill"
                  className="w-full h-9 rounded-lg border border-[#353849] bg-[#14161F] px-3 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none focus:border-[#2563EB]"
                />
                <m.button
                  type="button"
                  whileTap={tapAnim}
                  disabled={!canMutate || !skillDraft.nome.trim()}
                  onClick={handleAddSkill}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#242736] hover:bg-[#2F3346] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-[#F8F9FB] cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar skill</span>
                </m.button>
              </div>
            </m.div>
          )}

          {activeTab === "produtos" && (
            <m.div
              key="tab-produtos"
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="space-y-4"
            >
              {products.length > 0 && (
                <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {products.map((prod) => (
                    <li
                      key={prod.id}
                      className="rounded-xl border border-[#272835] bg-[#1A1B25] px-3.5 py-2.5 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F8F9FB] truncate">
                          {prod.nome}
                          {prod.preco != null && (
                            <span className="ml-2 text-[#40C4AA] font-medium tabular-nums">
                              R$ {prod.preco.toFixed(2).replace(".", ",")}
                            </span>
                          )}
                        </p>
                        {prod.descricao && (
                          <p className="text-[11.5px] text-[#808897] mt-0.5">{prod.descricao}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setProducts(products.filter((item) => item.id !== prod.id))}
                        className="p-1 rounded-md text-[#808897] hover:text-[#ED8296] hover:bg-[rgba(223,28,65,0.14)] cursor-pointer shrink-0"
                        aria-label={`Remover produto ${prod.nome}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    disabled={!canMutate}
                    value={prodDraft.nome}
                    onChange={(e) => setProdDraft({ ...prodDraft, nome: e.target.value })}
                    placeholder="Nome do produto ou plano"
                    className="sm:col-span-2 h-9 rounded-lg border border-[#353849] bg-[#14161F] px-3 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none focus:border-[#2563EB]"
                  />
                  <input
                    type="text"
                    disabled={!canMutate}
                    value={prodDraft.preco}
                    onChange={(e) => setProdDraft({ ...prodDraft, preco: e.target.value })}
                    placeholder="Preço (ex: 199,00)"
                    className="h-9 rounded-lg border border-[#353849] bg-[#14161F] px-3 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <input
                  type="text"
                  disabled={!canMutate}
                  value={prodDraft.descricao}
                  onChange={(e) => setProdDraft({ ...prodDraft, descricao: e.target.value })}
                  placeholder="Descrição curta para a IA apresentar aos leads"
                  className="w-full h-9 rounded-lg border border-[#353849] bg-[#14161F] px-3 text-xs text-[#F8F9FB] placeholder:text-[#808897] focus:outline-none focus:border-[#2563EB]"
                />
                <m.button
                  type="button"
                  whileTap={tapAnim}
                  disabled={!canMutate || !prodDraft.nome.trim()}
                  onClick={handleAddProduct}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#353849] bg-[#242736] hover:bg-[#2F3346] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-[#F8F9FB] cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Adicionar produto</span>
                </m.button>
              </div>
            </m.div>
          )}

          {activeTab === "integracoes" && (
            <m.div
              key="tab-integracoes"
              variants={shouldReduceMotion ? MOTION_VARIANTS.reducedFade : MOTION_VARIANTS.fadeUp}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="space-y-3"
            >
              {[
                {
                  key: "google_calendar",
                  label: "Google Calendar",
                  desc: "Permite à IA consultar horários e agendar reuniões automaticamente.",
                  icon: <Calendar className="w-4 h-4 text-[#FFFFFF]" />,
                  bg: "#1A73E8",
                  oauthApp: "google_calendar",
                },
                {
                  key: "google_sheets",
                  label: "Google Sheets",
                  desc: "Permite à IA consultar planilhas de preços e gravar novos leads.",
                  icon: <Table2 className="w-4 h-4 text-[#FFFFFF]" />,
                  bg: "#0F9D58",
                  oauthApp: "google_sheets",
                },
              ].map((item) => {
                const status = connectedIntegrations[item.key];
                const isConn = Boolean(status?.connected);
                const perm = integracoesConfig[item.key] || { ler: false, enviar: false };
                return (
                  <div
                    key={item.key}
                    className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: item.bg }}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-[#F8F9FB]">{item.label}</p>
                          {isConn && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(64,196,170,0.16)] px-2 py-0.5 text-[10px] font-medium text-[#40C4AA]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#40C4AA]" />
                              Conectado
                            </span>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#808897] mt-0.5">
                          {status?.email ? `Conta: ${status.email}` : item.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={!canMutate}
                        onClick={() => toggleIntegrationPerm(item.key, "ler")}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          perm.ler
                            ? "border-[#40C4AA]/50 bg-[rgba(64,196,170,0.12)] text-[#40C4AA]"
                            : "border-[#353849] bg-[#14161F] text-[#808897]"
                        }`}
                      >
                        Ler
                      </button>
                      <button
                        type="button"
                        disabled={!canMutate}
                        onClick={() => toggleIntegrationPerm(item.key, "enviar")}
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          perm.enviar
                            ? "border-[#40C4AA]/50 bg-[rgba(64,196,170,0.12)] text-[#40C4AA]"
                            : "border-[#353849] bg-[#14161F] text-[#808897]"
                        }`}
                      >
                        Enviar
                      </button>
                      <a
                        href={`/api/integrations/google/start?app=${item.oauthApp}&return_to=/onboarding`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F8F9FB] hover:bg-[#DFE1E6] px-2.5 py-1.5 text-[11.5px] font-semibold text-[#0B0C10] whitespace-nowrap transition-colors"
                      >
                        <span>{isConn ? "Reconectar" : "Conectar"}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
              <p className="text-[11px] text-[#808897]">
                Você também pode conectar Webhooks e outros apps depois na página Integrações do CRM.
              </p>
            </m.div>
          )}
        </AnimatePresence>
      </StepBlockItem>
    </StepBlockStagger>
  );
}
