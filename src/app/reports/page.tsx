"use client";

import React from "react";
import Link from "next/link";
import { BarChart3, Compass, Download } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function ReportsPage() {
  return (
    <AppShell>
      {(ctx) => {
        const canExportCustom = Boolean(
          ctx.entitlements?.enabledFeatures.includes("advanced_governance_exports")
        );
        return (
          <PlanGateCard
            ctx={ctx}
            resource="route:/reports"
            title="Relatórios de Desempenho"
            description="Disponível a partir do plano Professional (semanal) e Business (relatórios personalizados + exportação CSV/JSON)."
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-white">Relatórios Comerciais</h1>
                  <p className="text-sm text-white/55 mt-1">
                    Leads recebidos, tempo de resposta da IA, taxa de passagem para humano e conversão por etapa.
                  </p>
                </div>
                {canExportCustom && (
                  <div className="flex items-center gap-2">
                    <a
                      href="/api/audit?format=csv"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
                    >
                      <Download className="w-3.5 h-3.5" /> Exportar CSV
                    </a>
                    <a
                      href="/api/privacy/export"
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
                    >
                      <Download className="w-3.5 h-3.5" /> Exportar JSON
                    </a>
                  </div>
                )}
              </div>

              <Link
                href="/reports/onboarding"
                className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-5 flex items-center justify-between hover:border-violet-400 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Compass className="w-5 h-5 text-violet-300" />
                  <div>
                    <p className="text-sm font-medium text-white">Funil & Analytics de Ativação do Onboarding</p>
                    <p className="text-xs text-white/70">Conversão por etapa, tempo médio, variantes A/B e Web Vitals</p>
                  </div>
                </div>
                <span className="text-xs font-mono text-violet-200">Abrir →</span>
              </Link>

              <div className="rounded-2xl border border-white/10 bg-[#111214] p-6 flex items-center gap-4">
                <BarChart3 className="w-6 h-6 text-[#246BFF]" />
                <div>
                  <p className="text-sm font-medium text-white">
                    Leads utilizados no ciclo atual: {ctx.usageCounters?.leads_used ?? 0} /{" "}
                    {String(ctx.entitlements?.effectiveLimits?.maxLeadsPerMonth ?? 500)}
                  </p>
                  <p className="text-xs text-white/50">
                    {canExportCustom
                      ? "Exportação avançada CSV/JSON liberada no plano Business."
                      : "Upgrade para Business para relatórios personalizados com exportação CSV/JSON."}
                  </p>
                </div>
              </div>
            </div>
          </PlanGateCard>
        );
      }}
    </AppShell>
  );
}
