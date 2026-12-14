"use client";

import React, { useState } from "react";
import { Plus, Minus } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "@/i18n/provider";

export function FAQSection() {
  const { locale, dict } = useI18n();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const items = dict.faq.items;

  const groupTitles =
    locale === "pt-BR"
      ? ["Geral", "Funcionalidades & IA", "Planos & Segurança"]
      : locale === "es"
      ? ["General", "Funciones e IA", "Planes y Seguridad"]
      : ["General", "Features & AI", "Billing & Security"];

  const subtitle =
    locale === "pt-BR"
      ? "Tudo o que você precisa saber sobre o FLOWIK CRM antes de ativar sua organização."
      : locale === "es"
      ? "Todo lo que necesitas saber sobre FLOWIK CRM antes de activar tu organización."
      : "Everything you need to know about FLOWIK CRM and how it powers your commercial team.";

  const groups = [
    { label: groupTitles[0], items: items.slice(0, 2), offset: 0 },
    { label: groupTitles[1], items: items.slice(2, 5), offset: 2 },
    { label: groupTitles[2], items: items.slice(5), offset: 5 },
  ].filter((g) => g.items.length > 0);

  return (
    <section id="faq" className="py-24 border-t border-white/[0.06] bg-[#060609]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Left Sticky Column */}
          <div className="lg:col-span-4">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white leading-tight">
              {dict.faq.title}
            </h2>
            <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{subtitle}</p>
          </div>

          {/* Right Grouped Hairline Accordion */}
          <div className="lg:col-span-8 space-y-10">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="text-xs font-medium text-zinc-500 mb-3">{group.label}</p>
                <div className="border-t border-white/[0.08]">
                  {group.items.map((item, localIdx) => {
                    const globalIdx = group.offset + localIdx;
                    const isOpen = openIndex === globalIdx;
                    return (
                      <div key={item.question} className="border-b border-white/[0.08]">
                        <button
                          type="button"
                          onClick={() => setOpenIndex(isOpen ? null : globalIdx)}
                          aria-expanded={isOpen}
                          className="w-full flex items-center justify-between gap-4 py-4 text-left cursor-pointer"
                        >
                          <span className="text-sm sm:text-base font-medium text-white">
                            {item.question}
                          </span>
                          <span className="text-zinc-400 shrink-0">
                            {isOpen ? (
                              <Minus className="w-4 h-4 text-white" />
                            ) : (
                              <Plus className="w-4 h-4" />
                            )}
                          </span>
                        </button>
                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              className="overflow-hidden"
                            >
                              <p className="pb-5 pr-8 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                                {item.answer}
                              </p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
