"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  MessageSquare,
  Bot,
  Users,
  Workflow,
  PhoneCall,
  BarChart3,
  Check,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

const MODULE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  omnichannel: MessageSquare,
  "ai-agents": Bot,
  "lead-management": Users,
  automation: Workflow,
  "ai-voice": PhoneCall,
  analytics: BarChart3,
};

export function PlatformModulesSection() {
  const { dict } = useI18n();

  return (
    <section id="modules" className="py-24 border-t border-white/8 bg-[#080A10]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          className="max-w-3xl"
        >
          <p className="text-xs font-mono tracking-[0.2em] uppercase text-[#246BFF]">
            {dict.platformModules.eyebrow}
          </p>
          <h2 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-[#F5F5F5]">
            {dict.platformModules.title}
          </h2>
          <p className="mt-4 text-base text-white/65 leading-relaxed">
            {dict.platformModules.subtitle}
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {dict.platformModules.modules.map((mod, idx) => {
            const Icon = MODULE_ICONS[mod.id] ?? Bot;
            return (
              <motion.div
                key={mod.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.18 }}
                transition={{ duration: 0.4, delay: idx * 0.06 }}
                whileHover={{ y: -3 }}
                className="group rounded-2xl border border-white/10 bg-[#111214]/90 p-6 hover:border-[#246BFF]/45 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-[#246BFF]/12 border border-[#246BFF]/30 flex items-center justify-center text-[#246BFF] group-hover:bg-[#246BFF]/20 transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-mono text-white/30">
                      0{idx + 1}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-semibold text-white">{mod.title}</h3>
                  <p className="mt-1.5 text-sm text-white/60 leading-relaxed">{mod.tagline}</p>

                  <ul className="mt-5 pt-4 border-t border-white/8 space-y-2.5">
                    {mod.items.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-xs text-white/75 leading-relaxed">
                        <Check className="w-3.5 h-3.5 text-[#246BFF] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
