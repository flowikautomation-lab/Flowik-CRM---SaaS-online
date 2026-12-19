"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Award, Compass, CreditCard, Gauge, Plug, ShieldCheck, Wind } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { ToggleSwitch } from "@/components/crm/fintech-ui";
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

  const toggleReduceMotion = (next: boolean) => {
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
          <div className="border-b border-[#272835] pb-4">
            <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
              Configurações
            </h1>
            <p className="text-[14px] text-[#A4ABB8] mt-1">
              Guia de início, integrações de canais, preferências visuais, segurança e faturamento.
            </p>
          </div>

          {/* Guia de Início Card */}
          <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
                  <Compass className="w-4 h-4" />
                </div>
                <h2 className="text-[16px] font-semibold text-[#F8F9FB]">{copy.settingsGuide.cardTitle}</h2>
                {snapshot && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                      snapshot.founderBadgeUnlocked
                        ? "border-[rgba(64,196,170,0.3)] bg-[rgba(64,196,170,0.14)] text-[#40C4AA]"
                        : "border-[#272835] bg-[#1A1B25] text-[#A4ABB8]"
                    }`}
                  >
                    {snapshot.founderBadgeUnlocked
                      ? copy.settingsGuide.completedBadge
                      : `${copy.settingsGuide.inProgressBadge} · ${snapshot.totalXp} XP`}
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[#A4ABB8] max-w-xl">{copy.settingsGuide.cardSubtitle}</p>
              {snapshot && (
                <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#A4ABB8] pt-1 tabular-nums">
                  <span>
                    {copy.gamification.levelPrefix} {snapshot.level.level}:{" "}
                    {copy.gamification.levels[snapshot.level.key]}
                  </span>
                  {snapshot.achievements.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[#40C4AA]">
                      <Award className="w-3.5 h-3.5" />
                      {snapshot.achievements.length} {copy.gamification.badgesTitle}
                    </span>
                  )}
                </div>
              )}
            </div>

            <Link
              href="/onboarding"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F8F9FB] hover:bg-[#DFE1E6] px-4 py-2 text-[13px] font-semibold text-[#0D0D12] transition-colors shrink-0"
            >
              <span>
                {snapshot?.onboardingCompleted
                  ? copy.settingsGuide.restartReviewButton
                  : copy.settingsGuide.resumeButton}
              </span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </section>

          {/* Preferences Card (matching Figma 48. Setting - Notifications) */}
          <section className="rounded-2xl border border-[#272835] bg-[#14161F] divide-y divide-[#272835]">
            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Wind className="w-4 h-4 text-[#A4ABB8]" />
                  <h2 className="text-[14px] font-semibold text-[#F8F9FB]">
                    {copy.settingsGuide.motionCardTitle}
                  </h2>
                </div>
                <p className="text-[12px] text-[#A4ABB8]">{copy.settingsGuide.motionCardBody}</p>
              </div>
              <ToggleSwitch
                checked={reduceMotion}
                onChange={toggleReduceMotion}
                label={copy.settingsGuide.reduceMotionLabel}
              />
            </div>

            <div className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-[13px] text-[#A4ABB8]">
                <Gauge className="w-4 h-4 text-[#808897]" />
                <span>{copy.quality.label}</span>
              </div>
              <select
                aria-label={copy.quality.label}
                value={qualityPref}
                onChange={(e) => handleQualityChange(e.target.value as QualityPreference)}
                className="rounded-lg border border-[#272835] bg-[#1A1B25] px-3 py-2 text-[13px] text-[#F8F9FB] focus:border-[#2563EB] focus:outline-none cursor-pointer"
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
              className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 hover:border-[#353849] hover:bg-[#1A1B25]/70 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB] shrink-0">
                  <Plug className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F8F9FB] truncate">Integrações de Canais</p>
                  <p className="text-[12px] text-[#A4ABB8] truncate">WhatsApp, Meta, OLX e Webmotors</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#808897] shrink-0" />
            </Link>

            <Link
              href="/settings/security"
              className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 hover:border-[#353849] hover:bg-[#1A1B25]/70 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#40C4AA] shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F8F9FB] truncate">Segurança & MFA</p>
                  <p className="text-[12px] text-[#A4ABB8] truncate">Sessões ativas, chaves e LGPD</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#808897] shrink-0" />
            </Link>

            <Link
              href="/billing"
              className="rounded-2xl border border-[#272835] bg-[#14161F] p-5 hover:border-[#353849] hover:bg-[#1A1B25]/70 transition-colors flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#33CFFF] shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#F8F9FB] truncate">Plano & Faturamento</p>
                  <p className="text-[12px] text-[#A4ABB8] truncate">Assinatura Stripe e créditos</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#808897] shrink-0" />
            </Link>
          </div>
        </div>
      )}
    </AppShell>
  );
}
