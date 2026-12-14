"use client";

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Inbox, Cpu, Tags, Kanban, Send, RotateCcw, Check } from "lucide-react";
import { useI18n } from "@/i18n/provider";

const NODE_ICONS = [Inbox, Cpu, Tags, Kanban, Send];

export function AutomationFlowSection() {
  const { dict } = useI18n();
  const [activeStep, setActiveStep] = useState(0);
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    setActiveStep(0);
    const interval = setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= dict.automation.nodes.length - 1) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 850);
    return () => clearInterval(interval);
  }, [runKey, dict.automation.nodes.length]);

  return (
    <section className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="max-w-3xl">
            <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
              {dict.automation.eyebrow}
            </p>
            <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
              {dict.automation.title}
            </h2>
            <p className="mt-4 text-base text-white/65 leading-relaxed">
              {dict.automation.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRunKey((k) => k + 1)}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-white/12 bg-[#111214] hover:bg-[#202226] px-4 py-2.5 text-xs font-mono text-white/85 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#246BFF]" />
            <span>{dict.automation.replay}</span>
          </button>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {dict.automation.nodes.map((node, idx) => {
            const Icon = NODE_ICONS[idx] ?? Inbox;
            const isDone = idx < activeStep;
            const isCurrent = idx === activeStep;

            return (
              <motion.div
                key={`${runKey}-${node.id}`}
                initial={{ opacity: 0.45, y: 10 }}
                animate={{
                  opacity: idx <= activeStep ? 1 : 0.45,
                  y: 0,
                  borderColor: isCurrent
                    ? "rgba(36, 107, 255, 0.7)"
                    : isDone
                    ? "rgba(36, 107, 255, 0.35)"
                    : "rgba(255, 255, 255, 0.08)",
                }}
                transition={{ duration: 0.35 }}
                className="relative rounded-2xl border bg-[#111214]/90 p-5 flex flex-col justify-between min-h-[170px]"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                      idx <= activeStep
                        ? "bg-[#246BFF]/15 border-[#246BFF]/40 text-[#246BFF]"
                        : "bg-white/5 border-white/10 text-white/40"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full border ${
                      idx <= activeStep
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-white/5 border-white/10 text-white/40"
                    }`}
                  >
                    {idx <= activeStep && <Check className="w-3 h-3" />}
                    {node.status}
                  </span>
                </div>

                <div className="mt-5">
                  <p className="text-sm font-semibold text-white">{node.title}</p>
                  <p className="mt-1 text-xs text-white/55">{node.subtitle}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
