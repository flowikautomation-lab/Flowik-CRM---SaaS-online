"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, RotateCcw } from "lucide-react";

export default function OnboardingError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="crm-theme min-h-screen w-full bg-[#F8F9FB] text-[#0D0D12] flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] rounded-3xl border border-[#DFE1E6] bg-white p-7 text-center space-y-5 shadow-[0_18px_50px_rgba(13,13,18,0.08)]">
        <div className="mx-auto w-14 h-14 rounded-2xl border border-[rgba(223,28,65,0.28)] bg-[#FEEFF2] flex items-center justify-center text-[#DF1C41]">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold text-[#0D0D12]">
            Não foi possível carregar esta etapa
          </h1>
          <p className="text-[13.5px] leading-[20px] text-[#525866]">
            Ocorreu um erro inesperado ao abrir o onboarding. Seus dados salvos continuam seguros.
          </p>
          {error?.digest && (
            <p className="text-[11px] font-mono text-[#666D80] pt-1">
              Ref: {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D0D12] hover:bg-[#1E2230] px-4 py-2.5 text-[13.5px] font-semibold text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Tentar novamente</span>
          </button>
          <Link
            href="/crm/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#DFE1E6] bg-[#F6F8FA] hover:bg-[#ECEFF3] px-4 py-2.5 text-[13.5px] font-medium text-[#0D0D12] transition-colors"
          >
            <span>Ir para o Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
