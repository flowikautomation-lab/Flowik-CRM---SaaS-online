"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Compass, CreditCard, Gauge, Plug, ShieldCheck, Wind } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { useI18n } from "@/i18n/provider";
import { getOnboardingCopy } from "@/i18n/onboarding";
import { loadOnboardingSnapshotAction } from "@/app/onboarding/actions";
import type { OnboardingSnapshot } from "@/lib/onboarding/server";
import {
  QUALITY_OVERRIDE_STORAGE_KEY,
  readStoredQualityPreference,
  type QualityPreference,
} from "@/lib/onboarding/quality-tier";

const REDUCE_MOTION_STORAGE_KEY = "flowik_reduce_motion";

export default function SettingsPage() {
  const { locale } = useI18n();
  const copy = getOnboardingCopy(locale);
  const [snapshot, setSnapshot] = useState<OnboardingSnapshot | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [qualityPref, setQualityPref] = useState<QualityPreference>("auto");

  useEffect(() => {
    const stored = window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY);
    setReduceMotion(stored === "true");
    setQualityPref(readStoredQualityPreference());

    void loadOnboardingSnapshotAction().then((res) => {
      if (res.ok && res.snapshot) {
        setSnapshot(res.snapshot);
      }
    });
  }, []);

  const toggleReduceMotion = () => {
    const next = !reduceMotion;
    setReduceMotion(next);
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, String(next));
  };

  const handleQualityChange = (next: QualityPreference) => {
    setQualityPref(next);
    window.localStorage.setItem(QUALITY_OVERRIDE_STORAGE_KEY, next);
  };

  return (
    <AppShell allowWithoutActiveSubscription>
      {() => (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold text-white">Configurações</h1>
            <p className="text-sm text-white/55 mt-1">
              Guia de início, acessibilidade visual, segurança da conta e faturamento.
            </p>
          </div>

          {/* Guia de Início Card */}
          <section className="rounded-2xl border border-violet-500/30 bg-[#111218] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Compass className="w-5 h-5 text-violet-400" />
                <h2 className="text-base font-semibold text-white">{copy.settingsGuide.cardTitle}</h2>
                {snapshot && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-mono border ${
                      snapshot.founderBadgeUnlocked
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                        : "border-violet-400/35 bg-violet-500/15 text-violet-200"
                    }`}
                  >
                    {snapshot.founderBadgeUnlocked
                      ? copy.settingsGuide.completedBadge
                      : `${copy.settingsGuide.inProgressBadge} · ${snapshot.totalXp} XP`}
                  </span>
                )}
              </div>
              <p className="text-xs text-white/65 max-w-xl">{copy.settingsGuide.cardSubtitle}</p>
              {snapshot && (
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-white/75 pt-1">
                  <span>
                    {copy.gamification.levelPrefix} {snapshot.level.level}:{" "}
                    {copy.gamification.levels[snapshot.level.key]}
                  </span>
                  {snapshot.achievements.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Award className="w-3.5 h-3.5" />
                      {snapshot.achievements.length} {copy.gamification.badgesTitle}
                    </span>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/onboarding"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#246BFF] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-95 shrink-0"
            >
              <span>
                {snapshot?.onboardingCompleted
                  ? copy.settingsGuide.restartReviewButton
                  : copy.settingsGuide.resumeButton}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </section>

          {/* Motion & Performance Preference */}
          <section className="rounded-2xl border border-white/10 bg-[#111218] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Wind className="w-4 h-4 text-violet-400" />
                  <h2 className="text-base font-medium text-white">{copy.settingsGuide.motionCardTitle}</h2>
                </div>
                <p className="text-xs text-white/55">{copy.settingsGuide.motionCardBody}</p>
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={reduceMotion}
                  onChange={toggleReduceMotion}
                  className="rounded border-white/30 bg-[#0E0E13] text-violet-500"
                />
                <span>{copy.settingsGuide.reduceMotionLabel}</span>
              </label>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-white/75">
                <Gauge className="w-4 h-4 text-sky-400" />
                <span>{copy.quality.label}</span>
              </div>
              <select
                aria-label={copy.quality.label}
                value={qualityPref}
                onChange={(e) => handleQualityChange(e.target.value as QualityPreference)}
                className="rounded-xl border border-white/15 bg-[#0E0E13] px-3 py-1.5 text-xs text-white"
              >
                <option value="auto">{copy.quality.auto}</option>
                <option value="high">{copy.quality.high}</option>
                <option value="medium">{copy.quality.medium}</option>
                <option value="low">{copy.quality.low}</option>
              </select>
            </div>
          </section>

          {/* Direct Navigation Shortcuts */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Link
              href="/settings/integrations"
              className="rounded-2xl border border-violet-500/25 bg-[#111218] p-5 hover:border-violet-400/50 transition-colors flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <Plug className="w-5 h-5 text-violet-400" />
                <div>
                  <p className="text-sm font-medium text-white">Integrações de Canais</p>
                  <p className="text-xs text-white/55">WhatsApp, Instagram, Messenger, OLX e Webmotors</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-white/50" />
            </Link>

            <Link
              href="/settings/security"
              className="rounded-2xl border border-white/10 bg-[#111218] p-5 hover:border-violet-500/40 transition-colors flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                <div>
                  <p className="text-sm font-medium text-white">Segurança, MFA & Privacidade</p>
                  <p className="text-xs text-white/55">Sessões ativas, chaves de API e LGPD</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-white/50" />
            </Link>

            <Link
              href="/billing"
              className="rounded-2xl border border-white/10 bg-[#111218] p-5 hover:border-violet-500/40 transition-colors flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-[#246BFF]" />
                <div>
                  <p className="text-sm font-medium text-white">Plano & Faturamento</p>
                  <p className="text-xs text-white/55">Gerenciar assinatura e créditos de IA</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-white/50" />
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
