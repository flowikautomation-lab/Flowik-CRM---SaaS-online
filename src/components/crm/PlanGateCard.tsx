"use client";

import React from "react";
import Link from "next/link";
import { Lock, ArrowRight } from "lucide-react";
import { evaluateWorkspaceAccess, type ResourceKey } from "@config/access";
import type { AppContextData } from "@/components/crm/AppShell";

export function PlanGateCard({
  ctx,
  resource,
  title,
  description,
  children,
}: {
  ctx: AppContextData;
  resource: ResourceKey;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  if (ctx.isSuperAdmin) {
    return <>{children}</>;
  }

  const decision = evaluateWorkspaceAccess({
    isAuthenticated: true,
    planSlug: ctx.entitlements?.planSlug ?? "start",
    role: ctx.role ?? "member",
    resource,
    subscriptionStatus: ctx.subscription?.status ?? "active",
    readOnlyMode: false,
    mfaVerifiedAal2: true,
    recentReauthVerified: true,
  });

  if (decision.allowed) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto max-w-xl my-10 rounded-2xl border border-violet-500/30 bg-[#111214] p-8 text-center shadow-2xl">
      <div className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mx-auto mb-5">
        <Lock className="w-5 h-5 text-violet-300" />
      </div>
      <span className="inline-block rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-violet-300 mb-3">
        {decision.code === "plan_required" && decision.minimumPlan
          ? `Plano ${decision.minimumPlan.toUpperCase()} necessário`
          : "Acesso restrito"}
      </span>
      <h2 className="text-xl font-semibold text-white mb-2">{title}</h2>
      <p className="text-sm text-white/60 mb-6">{decision.reason || description}</p>
      <Link
        href="/billing"
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#246BFF] to-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95 transition-opacity"
      >
        <span>Ver planos e fazer upgrade</span>
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  );
}
