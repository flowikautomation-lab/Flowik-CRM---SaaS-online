"use client";

import React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Headphones,
  MessageSquare,
  HeartHandshake,
  ShieldCheck,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { FlowikCrmDemoReel } from "./FlowikCrmDemoReel";

export function HeroSection() {
  const { locale, dict } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const copy =
    locale === "pt-BR"
      ? {
          pill: "CRM com Agente de IA · WhatsApp, Instagram e Facebook",
          headlinePrefix: "Atendimento, Vendas",
          headlineAccent: "e Pós-atendimento",
          headlineLine2: "no piloto automático com IA.",
          subheadline:
            "Um CRM automatizado com Agente de IA integrado que atende, qualifica leads em segundos, fecha vendas e acompanha o pós-atendimento 24h no WhatsApp, Instagram e Facebook — tudo em um único painel.",
          primaryCta: "Testar 3 dias grátis",
          secondaryCta: "Explorar funcionalidades",
          pillars: [
            { icon: Headphones, label: "Atendimento 24/7" },
            { icon: TrendingUp, label: "Vendas & Qualificação IA" },
            { icon: HeartHandshake, label: "Pós-atendimento Automático" },
          ],
          trustNote: "Sem código · Conexão via QR Code e Meta OAuth · Ambiente isolado multi-tenant",
        }
      : locale === "es"
      ? {
          pill: "CRM con Agente de IA · WhatsApp, Instagram y Facebook",
          headlinePrefix: "Atención, Ventas",
          headlineAccent: "y Postventa",
          headlineLine2: "en piloto automático con IA.",
          subheadline:
            "Un CRM automatizado con Agente de IA integrado que atiende, califica leads en segundos, impulsa tus ventas y gestiona la postventa 24/7 en WhatsApp, Instagram y Facebook desde un solo panel.",
          primaryCta: "Probar 3 días gratis",
          secondaryCta: "Explorar funcionalidades",
          pillars: [
            { icon: Headphones, label: "Atención 24/7" },
            { icon: TrendingUp, label: "Ventas y Calificación IA" },
            { icon: HeartHandshake, label: "Postventa Automática" },
          ],
          trustNote: "Sin código · Conexión por QR y Meta OAuth · Aislamiento multi-tenant",
        }
      : {
          pill: "AI-Powered CRM · WhatsApp, Instagram & Facebook",
          headlinePrefix: "Support, Sales",
          headlineAccent: "& Post-Sale",
          headlineLine2: "automated with multichannel AI.",
          subheadline:
            "An automated CRM with an integrated AI Agent that answers, qualifies leads in seconds, drives sales, and handles post-sale follow-up 24/7 across WhatsApp, Instagram, and Facebook in one workspace.",
          primaryCta: "Start 3-day free trial",
          secondaryCta: "Explore features",
          pillars: [
            { icon: Headphones, label: "24/7 Support" },
            { icon: TrendingUp, label: "Sales & AI Qualification" },
            { icon: HeartHandshake, label: "Automated Post-Sale" },
          ],
          trustNote: "No code · Connect via QR Code & Meta OAuth · Multi-tenant RLS isolation",
        };

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section
      id="product"
      className="relative pt-32 pb-16 sm:pt-40 sm:pb-24 overflow-hidden bg-[#060609] chemicly-spotlight"
    >
      {/* Dual-Layer Starfield & Pixelated Dot-Matrix Halo */}
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-12 h-[380px] chemicly-dot-halo pointer-events-none" />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* 4 Subtle Floating Glassmorphic Icons flanking Headline */}
        <div className="hidden lg:block pointer-events-none">
          <div
            className="absolute top-6 left-6 hero-float"
            style={{ "--float-duration": "5.8s", "--float-delay": "0s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center -rotate-12 text-emerald-400/90">
              <MessageSquare className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-44 left-16 hero-float"
            style={{ "--float-duration": "6.6s", "--float-delay": "-1.7s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center rotate-12 text-[#A78BFA]">
              <Headphones className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-6 right-6 hero-float"
            style={{ "--float-duration": "6.2s", "--float-delay": "-3.1s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center rotate-12 text-[#22D3EE]">
              <Zap className="w-5 h-5" />
            </div>
          </div>
          <div
            className="absolute top-44 right-16 hero-float"
            style={{ "--float-duration": "7.0s", "--float-delay": "-4.4s" } as React.CSSProperties}
          >
            <div className="w-12 h-12 rounded-xl bg-[#101016]/90 border border-white/[0.11] shadow-[0_16px_40px_rgba(0,0,0,0.85)] flex items-center justify-center -rotate-12 text-zinc-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Centered Hero Copy */}
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease }}
          >
            <Link
              href="/ai"
              className="inline-flex items-center gap-2 max-w-full rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.08] hover:border-[#8B5CF6]/55 px-3.5 py-1.5 text-[11px] sm:text-xs font-medium text-[#E9D5FF] transition-colors mb-6"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
              <span className="truncate">{copy.pill}</span>
              <ArrowRight className="w-3 h-3 text-[#C4B5FD] shrink-0" />
            </Link>
          </motion.div>

          <motion.h1
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease }}
            className="text-[32px] sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.03em] leading-[1.1] lg:leading-[1.07] text-white"
          >
            <span className="block">
              <span className="text-white">{copy.headlinePrefix} </span>
              <span className="chemicly-headline-accent">{copy.headlineAccent}</span>
            </span>
            <span className="block mt-1.5 text-white">{copy.headlineLine2}</span>
          </motion.h1>

          <motion.p
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease }}
            className="mt-5 mx-auto max-w-2xl text-sm sm:text-base text-zinc-400 leading-relaxed"
          >
            {copy.subheadline}
          </motion.p>

          {/* 3 Pillars Pill Strip */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.2, ease }}
            className="mt-6 flex flex-wrap items-center justify-center gap-2.5"
          >
            {copy.pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <span
                  key={pillar.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.10] bg-white/[0.04] px-3 py-1 text-[11px] sm:text-xs font-medium text-zinc-200"
                >
                  <Icon className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{pillar.label}</span>
                </span>
              );
            })}
          </motion.div>

          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.25, ease }}
            className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3"
          >
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.primaryCta}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/features"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.05] hover:bg-white/[0.09] px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              {copy.secondaryCta}
            </Link>
          </motion.div>

          <p className="mt-4 text-[11px] text-zinc-500">{copy.trustNote}</p>
        </div>

        {/* Violet Radiant Orb + Real Flowik CRM Animated Product Showcase (Silent Video) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.32, ease }}
          className="mt-16 sm:mt-20 relative mx-auto max-w-5xl"
          aria-label={dict.hero.previewLabel}
        >
          <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-[500px] max-w-[90vw] h-[210px] pointer-events-none">
            <div className="w-full h-full rounded-full chemicly-hero-orb blur-2xl hero-glow-breathe" />
          </div>
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 w-[240px] h-[90px] pointer-events-none">
            <div className="w-full h-full rounded-full bg-white/70 blur-xl hero-glow-breathe-core" />
          </div>

          <FlowikCrmDemoReel />
        </motion.div>
      </div>
    </section>
  );
}
