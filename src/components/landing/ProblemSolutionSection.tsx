"use client";

import React from "react";
import { motion } from "framer-motion";
import { AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function ProblemSolutionSection() {
  const { dict } = useI18n();

  return (
    <section className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="max-w-3xl"
        >
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
            {dict.problemSolution.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
            {dict.problemSolution.title}
          </h2>
          <p className="mt-4 text-base text-white/65 leading-relaxed">
            {dict.problemSolution.subtitle}
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-3">
          <div className="hidden md:grid md:grid-cols-12 px-5 pb-2 text-xs font-mono uppercase tracking-wider text-white/45">
            <div className="col-span-5">{dict.problemSolution.problemsTitle}</div>
            <div className="col-span-2" />
            <div className="col-span-5 text-[#9ec0ff]">{dict.problemSolution.solutionsTitle}</div>
          </div>

          {dict.problemSolution.items.map((item, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.05 }}
              className="grid grid-cols-1 md:grid-cols-12 items-center gap-4 rounded-2xl border border-white/8 bg-[#111214]/70 p-5 hover:border-white/15 transition-colors"
            >
              <div className="md:col-span-5 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-rose-400/80 shrink-0 mt-0.5" />
                <span className="text-sm text-white/70">{item.problem}</span>
              </div>

              <div className="hidden md:flex md:col-span-2 justify-center">
                <ArrowRight className="w-4 h-4 text-[#246BFF]/70" />
              </div>

              <div className="md:col-span-5 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#246BFF] shrink-0 mt-0.5" />
                <span className="text-sm font-medium text-[#F5F5F5]">{item.solution}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
