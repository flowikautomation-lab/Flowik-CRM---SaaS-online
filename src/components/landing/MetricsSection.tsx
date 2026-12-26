"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Zap, TrendingUp, ShieldCheck, Timer } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function MetricsSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const copy =
    locale === "pt-BR"
      ? {
          eyebrow: "IMPACTO NAS EMPRESAS",
          title: "Velocidade comercial que aparece no caixa",
          subtitle:
            "Quando o atendimento responde em segundos e o pós-venda não falha, sua empresa qualifica mais leads sem aumentar a folha.",
          items: [
            { icon: Zap, value: "< 5s", label: "Primeira resposta e qualificação 24/7" },
            { icon: TrendingUp, value: "3x", label: "Mais leads qualificados no funil" },
            { icon: Timer, value: "78%", label: "Das vendas vão para quem responde 1º" },
            { icon: ShieldCheck, value: "100%", label: "Isolamento multi-tenant RLS" },
          ],
        }
      : locale === "es"
      ? {
          eyebrow: "IMPACTO EN LAS EMPRESAS",
          title: "Velocidad comercial que se nota en resultados",
          subtitle:
            "Cuando la atención responde en segundos y la postventa nunca falla, tu empresa califica más leads sin ampliar el equipo.",
          items: [
            { icon: Zap, value: "< 5s", label: "Primera respuesta y calificación 24/7" },
            { icon: TrendingUp, value: "3x", label: "Más leads calificados en el embudo" },
            { icon: Timer, value: "78%", label: "De las ventas van a quien responde 1º" },
            { icon: ShieldCheck, value: "100%", label: "Aislamiento multi-tenant RLS" },
          ],
        }
      : {
          eyebrow: "BUSINESS IMPACT",
          title: "Commercial speed that protects every lead",
          subtitle:
            "When every channel responds in seconds and post-sale runs on schedule, your team qualifies more leads without extra headcount.",
          items: [
            { icon: Zap, value: "< 5s", label: "First reply & qualification 24/7" },
            { icon: TrendingUp, value: "3x", label: "More qualified leads in pipeline" },
            { icon: Timer, value: "78%", label: "Of sales go to the first responder" },
            { icon: ShieldCheck, value: "100%", label: "PostgreSQL RLS tenant isolation" },
          ],
        };

  return (
    <section className="py-24 bg-[#060609] border-t border-white/[0.06]">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#A78BFA]">
            {copy.eyebrow}
          </p>
          <h2 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{copy.subtitle}</p>
        </div>

        <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          {copy.items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.06 }}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-5 flex flex-col items-start text-left"
              >
                <div className="w-8 h-8 rounded-lg bg-[#8B5CF6]/12 border border-[#8B5CF6]/25 flex items-center justify-center mb-4">
                  <Icon className="w-4 h-4 text-[#C4B5FD]" />
                </div>
                <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400 leading-snug">{item.label}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
