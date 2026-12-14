"use client";

import React from "react";
import { motion } from "framer-motion";
import { Zap, Layers, ShieldCheck, Clock } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function MetricsSection() {
  const { locale } = useI18n();

  const copy =
    locale === "pt-BR"
      ? {
          title: "Números que definem resultado",
          subtitle: "Infraestrutura pensada para velocidade comercial e isolamento multi-tenant.",
          items: [
            { icon: Zap, value: "< 5s", label: "Qualificação inicial com IA" },
            { icon: Layers, value: "6+", label: "Canais omnichannel unificados" },
            { icon: ShieldCheck, value: "100%", label: "Isolamento RLS por organização" },
            { icon: Clock, value: "24/7", label: "Atendimento e voz autônomos" },
          ],
        }
      : locale === "es"
      ? {
          title: "Números que definen el éxito",
          subtitle: "Infraestructura diseñada para velocidad comercial y aislamiento multi-tenant.",
          items: [
            { icon: Zap, value: "< 5s", label: "Calificación inicial con IA" },
            { icon: Layers, value: "6+", label: "Canales omnichannel unificados" },
            { icon: ShieldCheck, value: "100%", label: "Aislamiento RLS por organización" },
            { icon: Clock, value: "24/7", label: "Atención y voz autónomas" },
          ],
        }
      : {
          title: "Numbers That Define Success",
          subtitle: "Built for commercial speed, omnichannel continuity, and strict multi-tenant scale.",
          items: [
            { icon: Zap, value: "< 5s", label: "Instant AI Lead Scoring" },
            { icon: Layers, value: "6+", label: "Unified Omnichannel Inputs" },
            { icon: ShieldCheck, value: "100%", label: "PostgreSQL RLS Tenant Isolation" },
            { icon: Clock, value: "24/7", label: "Autonomous Chat & Voice AI" },
          ],
        };

  return (
    <section className="py-24 bg-[#060609] border-t border-white/[0.06]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="text-center max-w-xl mx-auto">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{copy.subtitle}</p>
        </div>

        {/* 4 Left-Aligned Stat Columns matching Chemicly reference */}
        <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-10">
          {copy.items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                className="flex flex-col items-start text-left"
              >
                <Icon className="w-4 h-4 text-zinc-400 mb-4" />
                <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400">{item.label}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
