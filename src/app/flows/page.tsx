"use client";

import React from "react";
import { Workflow } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function FlowsPage() {
  return (
    <AppShell>
      {(ctx) => (
        <PlanGateCard
          ctx={ctx}
          resource="route:/flows"
          title="Fluxos de Qualificação Automáticos"
          description="Disponível a partir do plano Professional: a IA faz perguntas estratégicas, pontua intenção e encaminha para a etapa correta."
        >
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold text-white">Fluxos de Qualificação</h1>
              <p className="text-sm text-white/55 mt-1">
                Regras orquestradas no servidor e executadas via n8n com chave de idempotência e cotas por workspace.
              </p>
            </div>
            <div className="rounded-2xl border border-[#272835] bg-[#14161F] p-8">
              <div className="flex items-center gap-3 mb-3">
                <Workflow className="w-5 h-5 text-[#2563EB]" />
                <h2 className="text-base font-medium text-white">Playbook Ativo</h2>
              </div>
              <p className="text-sm text-white/60">
                Qualificação instantânea por WhatsApp (quente, morno, frio) com roteamento automático para o funil de vendas.
              </p>
            </div>
          </div>
        </PlanGateCard>
      )}
    </AppShell>
  );
}
