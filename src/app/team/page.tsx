"use client";

import React from "react";
import { UserCheck } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";
import { PlanGateCard } from "@/components/crm/PlanGateCard";

export default function TeamPage() {
  return (
    <AppShell>
      {(ctx) => {
        const hasFullRbac = Boolean(ctx.entitlements?.enabledFeatures.includes("rbac_full"));
        return (
          <PlanGateCard
            ctx={ctx}
            resource="route:/team"
            title="Equipe & Permissões RBAC"
            description="Gerencie usuários dentro da cota do seu plano e configure funções granulares no Professional+."
          >
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-white">Equipe & Controle de Acesso</h1>
                  <p className="text-sm text-white/55 mt-1">
                    Limite do plano: {String(ctx.entitlements?.effectiveLimits?.maxUsers ?? 3)} usuários ·{" "}
                    {hasFullRbac
                      ? "RBAC completo (owner, admin, manager, agent, viewer)"
                      : "Start: perfis owner e membro"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#272835] bg-white/5 px-3 py-1 text-xs font-mono text-white/80">
                  <UserCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                  Seu perfil: {ctx.role}
                </span>
              </div>

              <div className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 text-sm text-white/70">
                Owner e Admins exigem autenticação multifator (MFA TOTP) para ações críticas de governança, exportação e chaves de API.
              </div>
            </div>
          </PlanGateCard>
        );
      }}
    </AppShell>
  );
}
