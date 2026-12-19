"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import type { OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import { StatusSwap } from "./StatusSwap";

/**
 * Sober Fintech contextual tip panel replacing the 3D FloMascot canvas in the
 * live onboarding shell while preserving all i18n copy & mobile collapsible UX.
 */
export function OnboardingCompanionPanel({
  stepKey,
  copy,
  variant = "desktop",
}: {
  stepKey: OnboardingStepKey;
  copy: OnboardingCopy;
  variant?: "desktop" | "mobile";
}) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const tipText = copy.flo.tips[stepKey];
  const stepLabel = copy.steps[stepKey].navTitle;

  if (variant === "mobile") {
    return (
      <div className="lg:hidden rounded-2xl border border-[#272835] bg-[#14161F]">
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-medium text-[#F8F9FB] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-2xl"
        >
          <span className="inline-flex items-center gap-2">
            <Info className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <span>{copy.flo.toggleTip}</span>
          </span>
          {mobileExpanded ? (
            <ChevronUp className="w-4 h-4 text-[#A4ABB8]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#A4ABB8]" aria-hidden="true" />
          )}
        </button>

        {mobileExpanded && (
          <div className="border-t border-[#272835] px-4 py-3 text-xs leading-relaxed text-[#A4ABB8]">
            {tipText}
          </div>
        )}
      </div>
    );
  }

  return (
    <aside
      aria-label={copy.flo.name}
      className="hidden lg:flex flex-col rounded-2xl border border-[#272835] bg-[#14161F] p-5 h-fit sticky top-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[#F8F9FB] flex items-center gap-1.5">
            <Info className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
            <span>{copy.flo.name}</span>
          </p>
          <p className="text-[11px] font-mono text-[#808897] mt-0.5">{copy.flo.role}</p>
        </div>
      </div>

      <StatusSwap statusKey={stepKey} label={stepLabel} tone="neutral" />

      <div className="rounded-xl border border-[#272835] bg-[#1A1B25] p-3.5">
        <p className="text-xs leading-relaxed text-[#A4ABB8]">{tipText}</p>
      </div>
    </aside>
  );
}
