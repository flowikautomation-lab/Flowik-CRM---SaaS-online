"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function AssistantPage() {
  return (
    <AppShell>
      {(ctx) => {
        const hasSuggestions = Boolean(
          ctx.entitlements?.enabledFeatures.includes("assistant_suggestions")
        );
        return (
          <PlanGateCard
            ctx={ctx}
            resource="route:/assistant"
            title="Assistente de IA do CRM"
            description="Pergunte sobre seus leads e pipeline (2 créditos por pergunta)."
          >
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-white">Assistente de IA do CRM</h1>
                <p className="text-sm text-white/55 mt-1">
                  Modo perguntas ativo para todos os planos (2 créditos/pergunta).{" "}
                  {hasSuggestions
                    ? "Sugestões proativas de melhoria de funil liberadas no seu plano."
                    : "Atualize para o Professional para desbloquear sugestões proativas de funil."}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#111214] p-6 flex items-start gap-4">
                <Sparkles className="w-6 h-6 text-violet-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-white">
                    Prompt isolado por tenant e proteção anti-injeção ativos
                  </p>
                  <p className="text-xs text-white/55 mt-1">
                    Todas as consultas ao assistente são executadas no servidor via roteador resiliente com fallback automático e registro imutável de créditos.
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
