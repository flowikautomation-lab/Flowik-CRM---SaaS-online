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
    <div className="crm-theme min-h-screen w-full bg-[#0B0C10] text-[#F8F9FB] flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] rounded-3xl border border-[#232636] bg-[#12141D] p-7 text-center space-y-5 shadow-2xl">
        <div className="mx-auto w-14 h-14 rounded-2xl border border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.12)] flex items-center justify-center text-[#ED8296]">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[20px] font-semibold text-[#F8F9FB]">
            Não foi possível carregar esta etapa
          </h1>
          <p className="text-[13.5px] leading-[20px] text-[#A4ABB8]">
            Ocorreu um erro inesperado ao abrir o onboarding. Seus dados salvos continuam seguros.
          </p>
          {error?.digest && (
            <p className="text-[11px] font-mono text-[#808897] pt-1">
              Ref: {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#F8F9FB] hover:bg-[#DFE1E6] px-4 py-2.5 text-[13.5px] font-semibold text-[#0B0C10] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Tentar novamente</span>
          </button>
          <Link
            href="/crm/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#232636] bg-[#1A1D29] hover:bg-[#232636] px-4 py-2.5 text-[13.5px] font-medium text-[#F8F9FB] transition-colors"
          >
            <span>Ir para o Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
