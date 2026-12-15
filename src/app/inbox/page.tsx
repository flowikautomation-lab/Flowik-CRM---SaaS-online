"use client";

import React from "react";
import { MessageSquare, UserCheck } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function InboxPage() {
  return (
    <AppShell>
      {(ctx) => (
        <PlanGateCard
          ctx={ctx}
          resource="route:/inbox"
          title="Caixa de Entrada WhatsApp 24/7"
          description="Atendimento automático com IA multimodal e passagem em 1 clique para atendimento humano."
        >
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-white">Inbox Compartilhado WhatsApp</h1>
                <p className="text-sm text-white/55 mt-1">
                  Conversas 24/7 com texto, áudio, imagem e PDF, nota do lead e passagem para humano.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono text-emerald-300">
                <UserCheck className="w-3.5 h-3.5" />
                Créditos usados: {ctx.usageCounters?.ai_credits_used ?? 0} /{" "}
                {String(ctx.entitlements?.effectiveLimits?.aiCreditsMonthly ?? 500)}
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111214] p-8 text-center">
              <MessageSquare className="w-8 h-8 text-[#8B5CF6] mx-auto mb-3" />
              <p className="text-sm text-white/80 font-medium">
                Conecte seu WhatsApp via QR Code nas configurações de automação para visualizar as conversas em tempo real.
              </p>
              <p className="text-xs text-white/45 mt-1">
                Custo por ação: texto 1 crédito · imagem 2 · áudio 3 · PDF 5.
              </p>
            </div>
          </div>
        </PlanGateCard>
      )}
    </AppShell>
  );
}
