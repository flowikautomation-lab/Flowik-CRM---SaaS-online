"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Bot, Building2, Handshake, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function HomeAiAndAboutSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const copy =
    locale === "en"
      ? {
          eyebrow: "AI-First Platform",
          title: "Meet the intelligence and people behind Flowik CRM",
          subtitle:
            "Every plan runs on the same multi-tenant AI architecture. Explore how Flowy qualifies leads 24/7, who builds the platform, and how you can earn 20% as an Associate.",
          aiTitle: "AI inside the CRM",
          aiDesc:
            "Autonomous agents trained on your business reply in seconds on WhatsApp, Instagram and Facebook, transcribe voice notes, qualify intent and book meetings directly in Google Calendar.",
          aiCta: "Explore AI in CRM",
          aboutTitle: "About Flowik",
          aboutDesc:
            "Created by Flowik.com.br, a specialist studio in AI process automation, AI-integrated websites and enterprise AI consulting focused on measurable commercial speed.",
          aboutCta: "Meet Flowik",
          affTitle: "Associate Program (20% commission)",
          affDesc:
            "Paying customers unlock a personal referral link inside the CRM and earn 20% commission on every confirmed sale, with real-time tracking and PIX payouts.",
          affCta: "View Associate Program",
          trialCta: "Start with 3 days free",
        }
      : locale === "es"
      ? {
          eyebrow: "Plataforma con IA nativa",
          title: "Conoce la inteligencia y la empresa detrás de Flowik CRM",
          subtitle:
            "Descubre cómo Flowy califica leads 24/7, la historia de Flowik.com.br y cómo ganar 20% de comisión en nuestro Programa de Asociados.",
          aiTitle: "IA en el CRM",
          aiDesc:
            "Agentes autónomos entrenados con los datos de tu negocio responden en segundos por WhatsApp, Instagram y Facebook, entienden audios, califican leads y agendan reuniones.",
          aiCta: "Ver IA en el CRM",
          aboutTitle: "Sobre nosotros",
          aboutDesc:
            "Desarrollado por Flowik.com.br, especialistas en automatización de procesos con IA, sitios web integrados con IA y consultoría de implementación.",
          aboutCta: "Conocer Flowik",
          affTitle: "Programa de Asociados (20%)",
          affDesc:
            "Los clientes activos pueden activar su enlace exclusivo dentro del CRM y ganar 20% por cada venta confirmada, con panel en tiempo real.",
          affCta: "Ver Programa de Asociados",
          trialCta: "Empezar con 3 días gratis",
        }
      : {
          eyebrow: "Inteligência & Transparência",
          title: "Conheça a IA e a estrutura por trás do Flowik CRM",
          subtitle:
            "Cada conta roda em ambiente isolado com IA integrada. Veja como o Flowy qualifica leads 24h, conheça a Flowik.com.br e descubra como faturar 20% como Associado.",
          aiTitle: "IA no CRM",
          aiDesc:
            "Agentes treinados com os dados da sua empresa atendem em segundos no WhatsApp, Instagram e Facebook, entendem áudios e fotos, qualificam o interesse e agendam reuniões no Google Agenda.",
          aiCta: "Conhecer a IA no CRM",
          aboutTitle: "Sobre nós",
          aboutDesc:
            "Criado pela Flowik.com.br, especialista em automação de processos com IA, desenvolvimento de sites com IA integrada e consultoria de implementação para empresas.",
          aboutCta: "Conhecer a Flowik",
          affTitle: "Programa de Associados (20% + 5% em árvore)",
          affDesc:
            "Clientes pagantes liberam um link exclusivo no CRM, ganham 20% por venda direta + 5% sobre vendas de associados indicados, medalhas (Bronze a Diamante) e placas oficiais Flowik.",
          affCta: "Ver Programa de Associados",
          trialCta: "Começar com 3 dias grátis",
        };

  return (
    <section className="relative py-20 sm:py-24 bg-[#060609] border-t border-white/[0.06]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-1 text-[11px] font-medium text-[#E9D5FF] mb-4">
            <Sparkles className="w-3 h-3" />
            <span>{copy.eyebrow}</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* AI in CRM Spotlight */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45 }}
            className="rounded-3xl border border-white/[0.09] bg-gradient-to-br from-[#0F0F19] to-[#0A0A10] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6"
          >
            <img
              src="/images/flowy/flowy-tour.png"
              alt="Flowy AI apresentando IA no CRM"
              className="w-28 h-28 sm:w-32 sm:h-32 object-contain shrink-0 drop-shadow-[0_12px_28px_rgba(139,92,246,0.3)]"
            />
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B5FD]">
                <Bot className="w-4 h-4" />
                {copy.aiTitle}
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{copy.aiDesc}</p>
              <Link
                href="/ai"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white hover:text-[#C4B5FD] transition-colors"
              >
                <span>{copy.aiCta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </motion.div>

          {/* About Us Spotlight */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="rounded-3xl border border-white/[0.09] bg-[#0B0B11] p-6 sm:p-8 flex flex-col justify-between gap-5"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl border border-white/[0.12] bg-white/[0.04] flex items-center justify-center text-[#22D3EE]">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-semibold text-white">{copy.aboutTitle}</h3>
              <p className="text-sm text-zinc-300 leading-relaxed">{copy.aboutDesc}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/about"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                <span>{copy.aboutCta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/login?trial=1"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors"
              >
                {copy.trialCta}
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Associate Program Callout */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, delay: 0.12 }}
          className="rounded-3xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/[0.08] via-[#0B0B11] to-[#8B5CF6]/[0.08] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Handshake className="w-4 h-4" />
              <span>{copy.affTitle}</span>
            </div>
            <p className="text-sm text-zinc-300 leading-relaxed">{copy.affDesc}</p>
          </div>
          <Link
            href="/associados"
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#052e16] transition-colors"
          >
            <span>{copy.affCta}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
