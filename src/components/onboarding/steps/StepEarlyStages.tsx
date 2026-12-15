"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  FileText,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Upload,
} from "lucide-react";
import type { OnboardingGoalKey, OnboardingSegmentKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import { StageSceneSlot } from "@/components/onboarding/StageSceneSlot";
import type { QualityTier } from "@/lib/onboarding/quality-tier";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Locale } from "@/types/saas";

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
  const goalKeys: OnboardingGoalKey[] = ["attend", "qualify", "schedule"];
  const segmentKeys: OnboardingSegmentKey[] = [
    "saas",
    "ecommerce",
    "clinic",
    "real_estate",
    "agency",
    "education",
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.welcome.title}</h2>
        <p className="text-sm text-white/75 mt-1">{subtitleOverride || copy.steps.welcome.subtitle}</p>
      </div>

      <div className="space-y-2.5">
        <label className="block text-xs font-mono uppercase tracking-wider text-white/75">
          {copy.steps.welcome.goalLabel}
        </label>
        <div className="grid gap-2.5">
          {goalKeys.map((g) => (
            <button
              key={g}
              type="button"
              disabled={!canMutate}
              onClick={() => setGoal(g)}
              className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition-all cursor-pointer ${
                goal === g
                  ? "border-violet-400 bg-violet-500/15 text-white font-medium shadow-sm"
                  : "border-white/10 bg-[#141419] text-white/75 hover:border-white/25"
              }`}
            >
              {copy.steps.welcome.goals[g]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="onb-segment" className="block text-xs font-mono uppercase tracking-wider text-white/75">
            {copy.steps.welcome.segmentLabel}
          </label>
          <select
            id="onb-segment"
            disabled={!canMutate}
            value={segment}
            onChange={(e) => setSegment(e.target.value as OnboardingSegmentKey)}
            className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
          >
            {segmentKeys.map((seg) => (
              <option key={seg} value={seg}>
                {copy.steps.welcome.segments[seg]}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="onb-lang" className="block text-xs font-mono uppercase tracking-wider text-white/75">
            {copy.steps.welcome.languageLabel}
          </label>
          <select
            id="onb-lang"
            disabled={!canMutate}
            value={language}
            onChange={(e) => setLanguage(e.target.value as Locale)}
            className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
          >
            <option value="pt-BR">Português (BR)</option>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="onb-tz" className="block text-xs font-mono uppercase tracking-wider text-white/75">
          {copy.steps.welcome.timezoneLabel}
        </label>
        <select
          id="onb-tz"
          disabled={!canMutate}
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
        >
          <option value="America/Sao_Paulo">America/Sao_Paulo (GMT-3)</option>
          <option value="America/New_York">America/New_York (EST/EDT)</option>
          <option value="Europe/Madrid">Europe/Madrid (CET)</option>
          <option value="Europe/Lisbon">Europe/Lisbon (WET)</option>
          <option value="UTC">UTC</option>
        </select>
      </div>
    </div>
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
  reduceMotion,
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
  reduceMotion: boolean;
  canMutate: boolean;
}) {
  const [liveStatus, setLiveStatus] = useState(snapshot.whatsapp.status);
  const [showOfficialNotice, setShowOfficialNotice] = useState(false);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);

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

  const statusText = copy.steps.whatsapp.statusLabels[liveStatus] || liveStatus;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.whatsapp.title}</h2>
        <p className="text-sm text-white/60 mt-1">{copy.steps.whatsapp.subtitle}</p>
      </div>

      {/* Mandatory Unofficial Connection Transparency Notice */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100/90 space-y-1">
            <p className="font-semibold text-amber-200">{copy.steps.whatsapp.riskTitle}</p>
            <p className="leading-relaxed">{copy.steps.whatsapp.riskBody}</p>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-white cursor-pointer">
          <input
            type="checkbox"
            checked={riskAcknowledged}
            disabled={!canMutate}
            onChange={(e) => setRiskAcknowledged(e.target.checked)}
            className="mt-0.5 rounded border-white/30 bg-[#141419] text-violet-500 focus:ring-violet-400"
          />
          <span>{copy.steps.whatsapp.riskCheckbox}</span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowOfficialNotice((v) => !v)}
            className="text-[11px] font-medium text-violet-300 hover:text-violet-200 underline cursor-pointer"
          >
            {copy.steps.whatsapp.officialApiLink}
          </button>
          <span
            aria-live="polite"
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono border ${
              liveStatus === "WORKING"
                ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                : "border-white/15 bg-white/5 text-white/75"
            }`}
          >
            {statusText}
          </span>
        </div>

        {showOfficialNotice && (
          <p className="rounded-lg border border-white/10 bg-[#0E0E13] px-3 py-2 text-[11px] text-white/70">
            {copy.steps.whatsapp.officialApiNotice}
          </p>
        )}
      </div>

      {/* Animated QR Display Box */}
      <div className="rounded-2xl border border-white/10 bg-[#141419] p-5 flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-36 h-36 rounded-xl border border-violet-500/35 bg-white p-2 flex items-center justify-center shrink-0 overflow-hidden">
          {qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrDataUrl} alt="WhatsApp QR Code" className="w-full h-full object-contain" />
          ) : (
            <QrCode className="w-20 h-20 text-[#0E0E13]" />
          )}

          {/* Laser scan beam */}
          {!reduceMotion && liveStatus !== "WORKING" && (
            <motion.div
              aria-hidden="true"
              animate={{ y: ["-60px", "60px", "-60px"] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-x-1 h-0.5 bg-violet-500 shadow-[0_0_12px_#8B5CF6]"
            />
          )}
        </div>

        <div className="flex-1 space-y-3 text-center sm:text-left">
          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
            <button
              type="button"
              disabled={!riskAcknowledged || loading || !canMutate}
              onClick={onRequestQr}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{copy.steps.whatsapp.generateQrButton}</span>
            </button>

            <button
              type="button"
              disabled={loading || !canMutate}
              onClick={onVerifyStatus}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{copy.steps.whatsapp.verifyButton}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTroubleshootOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs text-white/55 hover:text-white cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{copy.steps.whatsapp.troubleshootTitle}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${troubleshootOpen ? "rotate-180" : ""}`} />
          </button>

          {troubleshootOpen && (
            <ul className="space-y-1 text-xs text-white/65 list-disc list-inside text-left">
              {copy.steps.whatsapp.troubleshootItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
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
  reduceMotion,
  canMutate,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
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
  reduceMotion: boolean;
  canMutate: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
}) {
  const sourceCount = docs.length + (faqs.trim() ? 1 : 0) + (description.trim().length >= 10 ? 1 : 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-white">{copy.steps.knowledge.title}</h2>
        <p className="text-sm text-white/60 mt-1">{copy.steps.knowledge.subtitle}</p>
      </div>

      {/* Knowledge Absorption Orb Visual (2D fallback + Deferred 3D SceneOrb) */}
      <div className="rounded-2xl border border-white/10 bg-[#141419] p-4 grid sm:grid-cols-[180px_1fr] items-center gap-4 overflow-hidden">
        <StageSceneSlot
          scene="orb"
          quality={quality}
          is3dReady={is3dReady && !reduceMotion}
          dpr={dpr}
          onContextLost={onContextLost}
          sourceCount={sourceCount}
          a11yLabel={copy.sceneA11y.orb}
        />

        <div className="flex-1 text-center sm:text-left space-y-1">
          <p className="text-xs font-mono uppercase tracking-wider text-violet-300">
            {copy.steps.knowledge.orbLabel} · {sourceCount} {copy.steps.knowledge.docsCountLabel}
          </p>
          <p className="text-xs text-white/70">
            {sourceCount > 0 ? copy.steps.knowledge.orbReady : copy.steps.knowledge.orbEmpty}
          </p>
          {docs.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 justify-center sm:justify-start">
              {docs.slice(0, 4).map((d) => (
                <motion.span
                  key={d.id}
                  initial={reduceMotion ? false : { opacity: 0, x: -12, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-white/80"
                >
                  <FileText className="w-3 h-3 text-violet-300" />
                  <span className="truncate max-w-[140px]">{d.title}</span>
                </motion.span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="onb-desc" className="block text-xs font-mono uppercase tracking-wider text-white/55">
          {copy.steps.knowledge.descriptionLabel}
        </label>
        <textarea
          id="onb-desc"
          rows={3}
          disabled={!canMutate}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={copy.steps.knowledge.descriptionPlaceholder}
          className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label htmlFor="onb-tone" className="block text-xs font-mono uppercase tracking-wider text-white/55">
            {copy.steps.knowledge.toneLabel}
          </label>
          <select
            id="onb-tone"
            disabled={!canMutate}
            value={tone}
            onChange={(e) => setTone(e.target.value as "consultative" | "friendly" | "executive")}
            className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
          >
            <option value="consultative">{copy.steps.knowledge.tones.consultative}</option>
            <option value="friendly">{copy.steps.knowledge.tones.friendly}</option>
            <option value="executive">{copy.steps.knowledge.tones.executive}</option>
          </select>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-mono uppercase tracking-wider text-white/55">
            {copy.steps.knowledge.uploadLabel}
          </span>
          <label className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-violet-400/40 bg-violet-500/10 px-3.5 py-2.5 text-xs font-medium text-violet-200 hover:bg-violet-500/20 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{uploadingPdf ? copy.controls.saving : copy.steps.knowledge.uploadButton}</span>
            <input
              type="file"
              accept="application/pdf"
              disabled={!canMutate || uploadingPdf}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void onUploadPdf(file);
                  e.target.value = "";
                }
              }}
            />
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="onb-faqs" className="block text-xs font-mono uppercase tracking-wider text-white/55">
          {copy.steps.knowledge.faqLabel}
        </label>
        <textarea
          id="onb-faqs"
          rows={3}
          disabled={!canMutate}
          value={faqs}
          onChange={(e) => setFaqs(e.target.value)}
          placeholder={copy.steps.knowledge.faqPlaceholder}
          className="w-full rounded-xl border border-white/15 bg-[#141419] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-400"
        />
      </div>
    </div>
  );
}
