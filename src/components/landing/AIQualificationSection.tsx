"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, Sparkles, Target, FileText, ArrowUpRight, Play, Info } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function AIQualificationSection() {
  const { dict } = useI18n();
  const [activeId, setActiveId] = useState(dict.aiQualification.scenarios[0].id);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const scenario =
    dict.aiQualification.scenarios.find((s) => s.id === activeId) ??
    dict.aiQualification.scenarios[0];

  const handleSelectScenario = (id: string) => {
    setActiveId(id);
    setIsAnalyzing(true);
  };

  useEffect(() => {
    if (!isAnalyzing) return;
    const timer = setTimeout(() => setIsAnalyzing(false), 450);
    return () => clearTimeout(timer);
  }, [isAnalyzing]);

  return (
    <section id="ai-qualification" className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
              {dict.aiQualification.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
              {dict.aiQualification.title}
            </h2>
            <p className="mt-4 text-base text-white/65 leading-relaxed">
              {dict.aiQualification.subtitle}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-[#246BFF]/30 bg-[#246BFF]/10 px-3.5 py-1.5 text-xs font-mono text-[#9ec0ff]">
            <Info className="w-3.5 h-3.5 text-[#246BFF]" />
            <span>{dict.aiQualification.simulationBadge}</span>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Scenario Selector */}
          <div className="lg:col-span-5 space-y-3">
            {dict.aiQualification.scenarios.map((item) => {
              const selected = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectScenario(item.id)}
                  className={`w-full text-left rounded-2xl border p-5 transition-all cursor-pointer ${
                    selected
                      ? "bg-[#202226]/90 border-[#246BFF]/60 shadow-[0_0_30px_rgba(36,107,255,0.14)]"
                      : "bg-[#111214]/70 border-white/8 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#246BFF]">
                      {item.label}
                    </span>
                    <span className="text-xs font-mono text-white/50">{item.source}</span>
                  </div>
                  <p className="mt-2 text-base font-medium text-white">
                    {item.leadName} <span className="text-white/45 font-normal">• {item.company}</span>
                  </p>
                  <p className="mt-2 text-xs text-white/65 line-clamp-2 leading-relaxed">
                    &ldquo;{item.message}&rdquo;
                  </p>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setIsAnalyzing(true)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-[#111214] hover:bg-[#202226] py-3 text-xs font-mono uppercase tracking-wider text-white/85 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#246BFF]" />
              <span>{dict.aiQualification.runAnalysis}</span>
            </button>
          </div>

          {/* Qualification Output */}
          <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#111214]/90 p-6 sm:p-8 flex flex-col justify-between">
            <AnimatePresence mode="wait">
              {isAnalyzing ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="h-full min-h-[320px] flex flex-col items-center justify-center gap-3 text-center"
                >
                  <Cpu className="w-8 h-8 text-[#246BFF] animate-pulse" />
                  <p className="text-sm font-mono text-white/75">{dict.aiQualification.analyzing}</p>
                </motion.div>
              ) : (
                <motion.div
                  key={scenario.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28 }}
                  className="space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
                    <div>
                      <p className="text-xs font-mono text-white/45 uppercase tracking-wider">
                        {dict.aiQualification.scoreLabel}
                      </p>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-4xl font-semibold text-white font-mono">
                          {scenario.score}
                        </span>
                        <span className="text-sm font-mono text-white/40">/ 100</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-xs font-mono text-white/45 uppercase tracking-wider">
                        {dict.aiQualification.classificationLabel}
                      </p>
                      <span className="mt-1.5 inline-block rounded-lg bg-[#246BFF]/15 border border-[#246BFF]/35 px-3 py-1 text-xs font-mono font-medium text-[#b7d0ff]">
                        {scenario.classification}
                      </span>
                    </div>
                  </div>

                  {/* Score progress bar */}
                  <div className="w-full h-2 rounded-full bg-white/8 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${scenario.score}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className={`h-full rounded-full ${
                        scenario.score >= 80
                          ? "bg-[#246BFF]"
                          : scenario.score >= 60
                          ? "bg-sky-400"
                          : "bg-white/40"
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div className="rounded-xl border border-white/8 bg-[#080A10]/70 p-4">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-white/50">
                        <Target className="w-3.5 h-3.5 text-[#246BFF]" />
                        <span>{dict.aiQualification.intentLabel}</span>
                      </div>
                      <p className="mt-1.5 text-sm font-medium text-white">{scenario.intent}</p>
                    </div>

                    <div className="rounded-xl border border-white/8 bg-[#080A10]/70 p-4">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-white/50">
                        <FileText className="w-3.5 h-3.5 text-[#246BFF]" />
                        <span>{dict.aiQualification.summaryLabel}</span>
                      </div>
                      <p className="mt-1.5 text-sm text-white/75 leading-relaxed">
                        {scenario.summary}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#246BFF]/30 bg-[#246BFF]/10 p-4">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9ec0ff]">
                        <Sparkles className="w-3.5 h-3.5 text-[#246BFF]" />
                        <span>{dict.aiQualification.actionLabel}</span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-white">{scenario.suggestedAction}</p>
                        <ArrowUpRight className="w-4 h-4 text-[#246BFF] shrink-0" />
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] font-mono text-white/40">
                    {dict.aiQualification.simulationNotice}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
