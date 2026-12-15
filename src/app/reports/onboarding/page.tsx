"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, CheckCircle2, Clock, Sparkles } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { useI18n } from "@/i18n/provider";
import { getOnboardingCopy } from "@/i18n/onboarding";
import type { OnboardingFunnelSummary } from "@/lib/onboarding/analytics";

export default function OnboardingAnalyticsReportPage() {
  const { locale } = useI18n();
  const copy = getOnboardingCopy(locale);
  const [funnel, setFunnel] = useState<OnboardingFunnelSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/onboarding/analytics", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error || "Unable to load onboarding analytics");
        }
        return res.json();
      })
      .then((data) => setFunnel(data.funnel ?? null))
      .catch((err) => setError(err instanceof Error ? err.message : "Error"));
  }, []);

  return (
    <AppShell>
      {() => (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Link
                href="/reports"
                className="inline-flex items-center gap-1.5 text-xs text-white/70 hover:text-white mb-2"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar para Relatórios
              </Link>
              <h1 className="text-2xl font-semibold text-white">{copy.analyticsPanel.title}</h1>
              <p className="text-sm text-white/65 mt-1">{copy.analyticsPanel.subtitle}</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {funnel && (
            <>
              {/* Top Activation Metrics */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-white/10 bg-[#111214] p-5">
                  <p className="text-xs font-mono text-white/60">{copy.analyticsPanel.startedLabel}</p>
                  <p className="text-2xl font-semibold text-white mt-1">{funnel.startedCount}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#111214] p-5">
                  <p className="text-xs font-mono text-white/60">{copy.analyticsPanel.completedLabel}</p>
                  <p className="text-2xl font-semibold text-emerald-300 mt-1">
                    {funnel.completedCount} ({funnel.overallCompletionRatePct}%)
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-[#111214] p-5">
                  <p className="text-xs font-mono text-white/60">{copy.analyticsPanel.whatsappLabel}</p>
                  <p className="text-2xl font-semibold text-sky-300 mt-1">
                    {funnel.whatsappConnectedCount}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5">
                  <p className="text-xs font-mono text-emerald-200">
                    {copy.analyticsPanel.firstLeadLabel}
                  </p>
                  <p className="text-2xl font-semibold text-white mt-1 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    {funnel.firstRealLeadQualifiedCount}
                  </p>
                </div>
              </div>

              {/* Funnel Table & Conversion Bars */}
              <section className="rounded-2xl border border-white/10 bg-[#111214] p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-violet-400" />
                  <h2 className="text-base font-medium text-white">
                    {copy.analyticsPanel.completionRateLabel}
                  </h2>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-white/65 font-mono uppercase">
                      <tr>
                        <th className="py-2.5 pr-4">{copy.analyticsPanel.stepColumn}</th>
                        <th className="py-2.5 px-3">{copy.analyticsPanel.viewedColumn}</th>
                        <th className="py-2.5 px-3">{copy.analyticsPanel.completedColumn}</th>
                        <th className="py-2.5 px-3">{copy.analyticsPanel.skippedColumn}</th>
                        <th className="py-2.5 px-3">{copy.analyticsPanel.dropOffColumn}</th>
                        <th className="py-2.5 px-3">{copy.analyticsPanel.avgTimeLabel}</th>
                        <th className="py-2.5 pl-3 w-40">{copy.analyticsPanel.completionRateLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {funnel.steps.map((row) => (
                        <tr key={row.stepKey} className="text-white/85">
                          <td className="py-3 pr-4 font-medium">{copy.steps[row.stepKey].navTitle}</td>
                          <td className="py-3 px-3 font-mono">{row.viewed}</td>
                          <td className="py-3 px-3 font-mono text-emerald-300">{row.completed}</td>
                          <td className="py-3 px-3 font-mono text-white/70">{row.skipped}</td>
                          <td className="py-3 px-3 font-mono text-rose-300">{row.dropOffs}</td>
                          <td className="py-3 px-3 font-mono">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-white/50" />
                              {row.avgTimeSeconds}s
                            </span>
                          </td>
                          <td className="py-3 pl-3">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-violet-500 to-emerald-400"
                                  style={{ width: `${row.completionRatePct}%` }}
                                />
                              </div>
                              <span className="font-mono text-[11px] w-9 text-right">
                                {row.completionRatePct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Web Vitals & A/B Variants */}
              <div className="grid sm:grid-cols-2 gap-4">
                <section className="rounded-2xl border border-white/10 bg-[#111214] p-5 space-y-2">
                  <h2 className="text-sm font-medium text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-sky-400" />
                    {copy.analyticsPanel.vitalsTitle}
                  </h2>
                  <div className="flex flex-wrap gap-3 text-xs font-mono text-white/80 pt-1">
                    <span>CLS: {funnel.webVitals.clsAvg ?? "—"}</span>
                    <span>LCP: {funnel.webVitals.lcpMsAvg != null ? `${funnel.webVitals.lcpMsAvg} ms` : "—"}</span>
                    <span>INP: {funnel.webVitals.inpMsAvg != null ? `${funnel.webVitals.inpMsAvg} ms` : "—"}</span>
                  </div>
                </section>

                <section className="rounded-2xl border border-white/10 bg-[#111214] p-5 space-y-2">
                  <h2 className="text-sm font-medium text-white">
                    {copy.analyticsPanel.experimentsTitle}
                  </h2>
                  <div className="flex flex-wrap gap-4 text-xs font-mono text-white/80 pt-1">
                    <span>
                      control: {funnel.experiments.controlCompleted}/{funnel.experiments.controlStarted}
                    </span>
                    <span>
                      action_focused: {funnel.experiments.actionFocusedCompleted}/
                      {funnel.experiments.actionFocusedStarted}
                    </span>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
