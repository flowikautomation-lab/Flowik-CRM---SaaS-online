"use client";

import React from "react";
import { Clock } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function HoursPage() {
  return (
    <AppShell>
      {(ctx) => (
        <PlanGateCard
          ctx={ctx}
          resource="route:/hours"
          title="Regras de Horário Comercial"
          description="Disponível no plano Professional+: defina janelas em que a IA atende fora do expediente e sua equipe assume durante o dia."
        >
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold text-white">Regras de Horário</h1>
              <p className="text-sm text-white/55 mt-1">
                Controle quando a IA responde imediatamente e quando o atendimento passa direto para os vendedores.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#111214] p-6 flex items-center gap-4">
              <Clock className="w-6 h-6 text-violet-400" />
              <div>
                <p className="text-sm font-medium text-white">Expediente padrão: Seg–Sex, 09:00 às 18:00</p>
                <p className="text-xs text-white/50">Fora deste horário, a IA atende e qualifica leads 24/7.</p>
              </div>
            </div>
          </div>
        </PlanGateCard>
      )}
    </AppShell>
  );
}
