"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  Check,
  Send,
  Workflow,
  Clock,
  GitBranch,
  Bot,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function ChemiclyBentoSection() {
  const { locale, dict } = useI18n();
  const [scenarioIdx, setScenarioIdx] = useState(0);

  const scenarios = dict.aiQualification.scenarios;
  const activeScenario = scenarios[scenarioIdx] ?? scenarios[0];
  const modules = dict.platformModules.modules;

  const heading =
    locale === "pt-BR"
      ? "Projetado para elevar sua conversão comercial"
      : locale === "es"
      ? "Diseñado para elevar tu conversión comercial"
      : "Designed to Elevate Your Customer Engagement";

  const subheading = dict.platformModules.subtitle;

  return (
    <section
      id="ai-qualification"
      className="py-24 bg-[#060609] border-t border-white/[0.06] relative overflow-hidden"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {heading}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {subheading}
          </p>
        </div>

        {/* 6-Card Asymmetric Bento Grid (50/50, 60/40, 42/58 matching Chemicly reference) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
          {/* Card 1 (50%): 3 Fanned High-Contrast Mini UI Screens */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            className="md:col-span-1 lg:col-span-6 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[300px] sm:min-h-[320px]"
          >
            <div className="relative h-44 sm:h-48 rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid overflow-hidden flex items-center justify-center">
              <div className="flex items-center justify-center -space-x-5 sm:-space-x-4">
                {/* Left Tilted Dark Mini Screen */}
                <div className="w-24 h-28 sm:w-32 sm:h-32 rounded-xl border border-white/[0.10] bg-[#14141B] p-2.5 sm:p-3 -rotate-12 translate-y-2 shadow-2xl flex flex-col justify-between">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white/30" />
                    <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-2 w-14 sm:w-16 rounded bg-white/15" />
                    <div className="h-1.5 w-16 sm:w-20 rounded bg-white/10" />
                    <div className="h-7 sm:h-8 w-full rounded bg-white/[0.05] border border-white/[0.06]" />
                  </div>
                </div>

                {/* Center Elevated Crisp White Mini Dashboard Screen */}
                <div className="w-28 h-32 sm:w-36 sm:h-36 rounded-xl border border-white bg-white text-[#09090B] p-2.5 sm:p-3 z-10 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] sm:text-[10px] font-bold tracking-tight">FLOWIK AI</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/15 text-[#7C3AED] text-[9px] font-mono font-semibold">
                      92%
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-end gap-1 h-10 sm:h-12 pt-2">
                      <div className="w-2 sm:w-2.5 h-4 rounded-sm bg-zinc-200" />
                      <div className="w-2 sm:w-2.5 h-7 rounded-sm bg-zinc-300" />
                      <div className="w-2 sm:w-2.5 h-5 rounded-sm bg-zinc-200" />
                      <div className="w-2 sm:w-2.5 h-9 sm:h-10 rounded-sm bg-[#8B5CF6]" />
                      <div className="w-2 sm:w-2.5 h-7 sm:h-8 rounded-sm bg-zinc-900" />
                    </div>
                    <div className="h-1.5 w-16 sm:w-20 rounded bg-zinc-200" />
                  </div>
                </div>

                {/* Right Tilted Dark Mini Screen */}
                <div className="w-24 h-28 sm:w-32 sm:h-32 rounded-xl border border-white/[0.10] bg-[#14141B] p-2.5 sm:p-3 rotate-12 translate-y-2 shadow-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-mono text-[#C4B5FD]">LIVE</span>
                    <Sparkles className="w-3 h-3 text-[#A78BFA]" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-2 w-12 sm:w-14 rounded bg-white/15" />
                    <div className="h-1.5 w-16 sm:w-20 rounded bg-white/10" />
                    <div className="h-7 sm:h-8 w-full rounded bg-[#8B5CF6]/15 border border-[#8B5CF6]/30" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[0]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[0]?.tagline}
              </p>
            </div>
          </motion.div>

          {/* Card 2 (50%): Overlapping Notification & Scenario Switcher */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ delay: 0.05 }}
            className="md:col-span-1 lg:col-span-6 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[300px] sm:min-h-[320px]"
          >
            <div className="relative h-48 rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-4 flex flex-col justify-between overflow-hidden">
              <div className="flex flex-wrap gap-1.5">
                {scenarios.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScenarioIdx(idx)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      idx === scenarioIdx
                        ? "bg-white text-[#09090B]"
                        : "bg-white/[0.05] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {s.leadName}
                  </button>
                ))}
              </div>

              {activeScenario && (
                <div className="relative space-y-2">
                  <div className="ml-auto w-[86%] rounded-lg border border-white/[0.12] bg-[#14141B] px-3 py-2 flex items-center justify-between shadow-xl">
                    <span className="text-[11px] font-medium text-white truncate">
                      {activeScenario.leadName} • {activeScenario.company}
                    </span>
                    <span className="text-[10px] font-mono text-[#C4B5FD] shrink-0 ml-2">
                      {activeScenario.score}/100
                    </span>
                  </div>
                  <div className="w-[90%] rounded-lg border border-white/[0.08] bg-[#101016] px-3 py-2 text-[11px] text-zinc-400 truncate">
                    {activeScenario.suggestedAction}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[1]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[1]?.tagline}
              </p>
            </div>
          </motion.div>

          {/* Card 3 (60% -> col-span-7): Clean Dark Analytics Panel with Glowing Violet Progress Bar */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            className="md:col-span-1 lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[260px]"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-400">{dict.automation.eyebrow}</span>
                <span className="font-mono text-[#C4B5FD]">SQL → Closed Won</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
                <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-[#7C3AED] via-[#8B5CF6] to-[#C4B5FD] shadow-[0_0_18px_rgba(139,92,246,0.65)]" />
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <div>
                  <p className="text-xl font-semibold text-white tabular-nums">12.4K</p>
                  <p className="text-[11px] text-zinc-500">Qualified Conversations</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-semibold text-white tabular-nums">98.2%</p>
                  <p className="text-[11px] text-zinc-500">SLA Response Target</p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[2]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[2]?.tagline}
              </p>
            </div>
          </motion.div>

          {/* Card 4 (40% -> col-span-5): Minimal Floating Status Pill Stack */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ delay: 0.05 }}
            className="md:col-span-1 lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[260px]"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-6 flex flex-col items-center justify-center gap-3 flex-1">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-1 text-[11px] font-medium text-[#E9D5FF] shadow-[0_0_24px_rgba(139,92,246,0.25)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>OS Intelligence • Active</span>
              </div>
              <div className="w-full max-w-[230px] rounded-lg border border-white/[0.10] bg-[#14141B] px-3.5 py-2.5 flex items-center justify-between shadow-xl">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-white">
                  <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Auto Handoff</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">&lt; 5s</span>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[4]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[4]?.tagline}
              </p>
            </div>
          </motion.div>

          {/* Card 5 (42% -> col-span-5): Two Side-by-Side Dark Mini Cards */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            className="md:col-span-1 lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[250px]"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 items-center">
              <div className="rounded-lg border border-white/[0.09] bg-[#13131A] p-3 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <Workflow className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Triggers</span>
                </div>
                <div className="space-y-1.5 text-[10px] text-zinc-400">
                  {(modules[3]?.items ?? []).slice(0, 2).map((item) => (
                    <div key={item} className="flex items-center gap-1.5">
                      <Check className="w-3 h-3 text-[#A78BFA] shrink-0" />
                      <span className="truncate">{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.09] bg-[#13131A] p-3 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <GitBranch className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Workflows</span>
                </div>
                <div className="space-y-1.5 text-[10px] text-zinc-400">
                  {(modules[3]?.items ?? []).slice(2, 4).map((item) => (
                    <div key={item} className="flex items-center gap-1.5">
                      <Check className="w-3 h-3 text-[#A78BFA] shrink-0" />
                      <span className="truncate">{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[3]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[3]?.tagline}
              </p>
            </div>
          </motion.div>

          {/* Card 6 (58% -> col-span-7): Interactive AI Composer / Command Panel */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ delay: 0.05 }}
            className="md:col-span-1 lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[250px]"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] p-4 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#13131A] px-3 py-2 text-[11px] text-zinc-300">
                  <Bot className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  <span className="truncate">
                    Summarize active PostgreSQL RLS tenant conversions &amp; stalled deals
                  </span>
                </div>
                <div className="rounded-lg border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.08] px-3 py-2 text-[11px] text-zinc-200 flex items-center justify-between">
                  <span className="truncate">
                    3 high-intent SQL leads prioritized for immediate follow-up.
                  </span>
                  <span className="text-[10px] font-mono text-[#C4B5FD] ml-2 shrink-0">RLS Safe</span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#121217] px-3 py-2 text-[11px] text-zinc-500">
                <span>Ask OS Intelligence...</span>
                <span className="inline-flex items-center gap-1 rounded bg-white px-2.5 py-1 text-[10px] font-semibold text-[#09090B]">
                  <Send className="w-3 h-3" />
                  Run
                </span>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{modules[5]?.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {modules[5]?.tagline}
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
