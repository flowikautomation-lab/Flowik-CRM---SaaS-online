"use client";

import React from "react";
import { motion } from "framer-motion";
import { Sparkles, Kanban, Repeat, Shield, UserCheck, Globe } from "lucide-react";
import { useI18n } from "@/i18n/provider";

const FEATURE_ICONS = [Sparkles, Kanban, Repeat, Shield, UserCheck, Globe];

export function FeaturesSection() {
  const { dict } = useI18n();

  return (
    <section id="features" className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-3xl">
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
            {dict.features.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
            {dict.features.title}
          </h2>
          <p className="mt-4 text-base text-white/65 leading-relaxed">
            {dict.features.subtitle}
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {dict.features.cards.map((card, idx) => {
            const Icon = FEATURE_ICONS[idx] ?? Sparkles;
            return (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className="group rounded-2xl border border-white/8 bg-[#111214]/80 p-6 hover:border-[#246BFF]/40 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-[#246BFF]/10 border border-[#246BFF]/25 flex items-center justify-center text-[#246BFF] group-hover:bg-[#246BFF]/20 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="mt-5 text-lg font-semibold text-[#F5F5F5]">{card.title}</h3>
                <p className="mt-2 text-sm text-white/65 leading-relaxed">{card.description}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
