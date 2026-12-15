"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { FloState, OnboardingStepKey } from "@config/onboarding";
import type { OnboardingCopy } from "@/i18n/onboarding";
import type { QualityTier } from "@/lib/onboarding/quality-tier";

const LazyFloMascot3D = dynamic(() => import("./three/FloMascot3D"), { ssr: false });

/**
 * Original "Flo" luminescent ribbon-orb companion (Phase 1 procedural vector shell;
 * Phase 2 upgrades the inner visual slot cleanly to interactive @react-three/fiber 3D).
 */
function FloAvatar({
  state,
  reduceMotion,
}: {
  state: FloState;
  reduceMotion: boolean;
}) {
  const glowColor =
    state === "celebrating"
      ? "rgba(16, 185, 129, 0.5)"
      : state === "pointing"
        ? "rgba(56, 189, 248, 0.45)"
        : "rgba(139, 92, 246, 0.48)";

  return (
    <motion.div
      animate={
        reduceMotion
          ? undefined
          : state === "celebrating"
            ? { y: [0, -8, 0], scale: [1, 1.07, 1] }
            : state === "pointing"
              ? { y: [0, -4, 0], rotate: [-3, 3, -3] }
              : { y: [0, -5, 0] }
      }
      transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      className="relative w-20 h-20 mx-auto flex items-center justify-center"
      aria-hidden="true"
    >
      {/* Ambient aura */}
      <div
        className="absolute inset-0 rounded-full blur-xl transition-colors duration-500"
        style={{ background: glowColor }}
      />

      {/* Orbital luminescent ribbon */}
      <svg viewBox="0 0 100 100" className="relative w-20 h-20">
        <defs>
          <radialGradient id="floCoreGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="45%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#3B1D8E" />
          </radialGradient>
        </defs>
        <ellipse
          cx="50"
          cy="50"
          rx="42"
          ry="18"
          transform="rotate(-24 50 50)"
          fill="none"
          stroke="rgba(167,139,250,0.45)"
          strokeWidth="2.5"
        />
        <circle cx="50" cy="50" r="25" fill="url(#floCoreGrad)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" />
        {/* Expressive geometric eyes */}
        {state === "celebrating" ? (
          <>
            <path d="M38 48 Q42 43 46 48" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M54 48 Q58 43 62 48" fill="none" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse
              cx={state === "pointing" ? 41 : 43}
              cy={state === "curious" ? 47 : 49}
              rx="2.8"
              ry={state === "curious" ? "4.2" : "3.6"}
              fill="#FFFFFF"
            />
            <ellipse
              cx={state === "pointing" ? 55 : 57}
              cy={state === "curious" ? 47 : 49}
              rx="2.8"
              ry={state === "curious" ? "4.2" : "3.6"}
              fill="#FFFFFF"
            />
          </>
        )}
      </svg>
    </motion.div>
  );
}

export function FloMascot({
  stepKey,
  state,
  copy,
  reduceMotion,
  quality = "low",
  is3dReady = false,
  dpr = [1, 1],
  onContextLost,
  customTip,
}: {
  stepKey: OnboardingStepKey;
  state: FloState;
  copy: OnboardingCopy;
  reduceMotion: boolean;
  quality?: QualityTier;
  is3dReady?: boolean;
  dpr?: [number, number];
  onContextLost?: () => void;
  customTip?: string | null;
}) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const tipText = customTip || copy.flo.tips[stepKey];
  const use3D = is3dReady && quality !== "low" && !reduceMotion;

  return (
    <>
      {/* Desktop Right Companion Panel */}
      <aside
        aria-label={copy.flo.name}
        className="hidden lg:flex flex-col rounded-2xl border border-white/10 bg-[#0E0E13]/85 backdrop-blur-xl p-5 h-fit sticky top-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              {copy.flo.name}
            </p>
            <p className="text-[11px] font-mono text-white/70">{copy.flo.role}</p>
          </div>
          <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-mono text-violet-300 uppercase">
            {state}
          </span>
        </div>

        <div
          role="img"
          aria-label={copy.sceneA11y.flo}
          className="w-28 h-28 mx-auto flex items-center justify-center"
        >
          {use3D ? (
            <LazyFloMascot3D
              state={state}
              quality={quality}
              dpr={dpr}
              onContextLost={onContextLost}
            />
          ) : (
            <FloAvatar state={state} reduceMotion={reduceMotion} />
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-[#141419]/90 p-3.5 text-xs leading-relaxed text-white/80">
          {tipText}
        </div>
      </aside>

      {/* Mobile Collapsible Tip Bubble */}
      <div className="lg:hidden rounded-2xl border border-white/10 bg-[#0E0E13]/90 backdrop-blur-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileExpanded((v) => !v)}
          aria-expanded={mobileExpanded}
          className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-white"
        >
          <span className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
            <span>
              {copy.flo.toggleTip} ({copy.flo.name})
            </span>
          </span>
          {mobileExpanded ? <ChevronUp className="w-4 h-4 text-white/60" /> : <ChevronDown className="w-4 h-4 text-white/60" />}
        </button>
        {mobileExpanded && (
          <div className="px-4 pb-3 text-xs leading-relaxed text-white/75 border-t border-white/5 pt-2.5">
            {tipText}
          </div>
        )}
      </div>
    </>
  );
}
