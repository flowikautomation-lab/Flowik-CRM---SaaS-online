"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { getOnboardingCopy } from "@/i18n/onboarding";

export function MotionReviewDenied() {
  const { locale } = useI18n();
  const copy = useMemo(() => getOnboardingCopy(locale), [locale]);

  return (
    <main className="crm-theme min-h-screen bg-[#0D0D12] text-[#F8F9FB] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[#DF1C41]/40 bg-[#14161F] p-6 space-y-4">
        <div className="w-10 h-10 rounded-xl border border-[#DF1C41]/40 bg-[rgba(223,28,65,0.14)] flex items-center justify-center">
          <ShieldAlert className="w-5 h-5 text-[#ED8296]" aria-hidden="true" />
        </div>
        <div>
          <p className="text-xs font-mono text-[#ED8296]">HTTP 403</p>
          <h1 className="text-lg font-semibold text-[#F8F9FB] mt-1">
            {copy.motionReview.accessDeniedTitle}
          </h1>
          <p className="text-xs text-[#A4ABB8] mt-1.5 leading-relaxed">
            {copy.motionReview.accessDeniedBody}
          </p>
        </div>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors"
        >
          {copy.motionReview.backToDashboard}
        </Link>
      </div>
    </main>
  );
}
