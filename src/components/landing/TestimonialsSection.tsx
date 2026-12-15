"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Play, X, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface TestimonialCardItem {
  company: string;
  quote: string;
  author: string;
  role: string;
  initials: string;
}

export function TestimonialsSection() {
  const { locale } = useI18n();
  const [videoOpen, setVideoOpen] = useState(false);

  const copy =
    locale === "pt-BR"
      ? {
          title: "Construído para times, amado por líderes comerciais",
          subtitle:
            "Veja como operações B2B, agências e clínicas unificam WhatsApp, Voz IA e pipeline no FLOWIK.",
          videoAuthor: "Rafael Mendes",
          videoRole: "Founder • Northstar Ops",
          modalTitle: "Tour da Plataforma FLOWIK CRM",
          modalBody:
            "Inbox Omnichannel, qualificação automática com IA em segundos, agentes de voz Vapi e isolamento multi-tenant PostgreSQL RLS em uma única interface.",
          modalCta: "Explorar recursos",
          cards: [
            {
              company: "Northstar",
              quote:
                "Unificar WhatsApp, Instagram e formulários em um único pipeline reduziu nossa triagem manual de horas para segundos. O time comercial só foca em fechar.",
              author: "Elena Vance",
              role: "Head of Revenue",
              initials: "EV",
            },
            {
              company: "Andes",
              quote:
                "Quando um lead migra do Instagram para o WhatsApp, o agente já conhece todo o histórico sem repetir perguntas.",
              author: "Mateo Silva",
              role: "Diretor Comercial",
              initials: "MS",
            },
            {
              company: "Veloce",
              quote:
                "A transcrição de Voz IA com resumo automático direto no card elevou nossa taxa de agendamento qualificado.",
              author: "Camila Duarte",
              role: "VP de Vendas",
              initials: "CD",
            },
            {
              company: "StudioSol",
              quote:
                "Isolamento multi-tenant nativo no PostgreSQL RLS nos deu segurança total para escalar dezenas de clientes.",
              author: "Lucas Ferreira",
              role: "CTO",
              initials: "LF",
            },
            {
              company: "BellaVita",
              quote:
                "Nossa equipe pede resumos do funil e follow-ups prontos direto no OS Intelligence dentro do CRM.",
              author: "Mariana Rocha",
              role: "Gestora de Operações",
              initials: "MR",
            },
            {
              company: "ApexFlow",
              quote:
                "Provisionamento imediato após Stripe Checkout e visibilidade completa de consumo e SLAs em tempo real.",
              author: "Diego Costa",
              role: "Operations Director",
              initials: "DC",
            },
          ] as TestimonialCardItem[],
        }
      : locale === "es"
      ? {
          title: "Creado para equipos, elegido por líderes de ingresos",
          subtitle:
            "Descubre cómo equipos B2B, agencias y clínicas unifican WhatsApp, Voz IA y embudos en FLOWIK.",
          videoAuthor: "Rafael Mendes",
          videoRole: "Founder • Northstar Ops",
          modalTitle: "Recorrido por FLOWIK CRM",
          modalBody:
            "Bandeja omnicanal, calificación automática con IA, agentes de voz y aislamiento PostgreSQL RLS en un solo lugar.",
          modalCta: "Explorar funciones",
          cards: [
            {
              company: "Northstar",
              quote:
                "Unificar WhatsApp, Instagram y formularios en un solo embudo redujo nuestra triaje manual de horas a segundos.",
              author: "Elena Vance",
              role: "Head of Revenue",
              initials: "EV",
            },
            {
              company: "Andes",
              quote:
                "Cuando un lead pasa de Instagram a WhatsApp, la IA conserva toda la memoria sin fricción.",
              author: "Mateo Silva",
              role: "Director Comercial",
              initials: "MS",
            },
            {
              company: "Veloce",
              quote:
                "La transcripción de Voz IA con resumen automático elevó nuestras reuniones calificadas.",
              author: "Camila Duarte",
              role: "VP de Ventas",
              initials: "CD",
            },
            {
              company: "StudioSol",
              quote:
                "El aislamiento nativo en PostgreSQL RLS nos dio confianza total para operar múltiples clientes.",
              author: "Lucas Ferreira",
              role: "CTO",
              initials: "LF",
            },
            {
              company: "BellaVita",
              quote:
                "Nuestro equipo solicita resúmenes de embudo y follow-ups listos dentro de OS Intelligence.",
              author: "Mariana Rocha",
              role: "Gerente de Operaciones",
              initials: "MR",
            },
            {
              company: "ApexFlow",
              quote:
                "Activación inmediata tras Stripe Checkout y visibilidad clara de cada etapa comercial.",
              author: "Diego Costa",
              role: "Operations Director",
              initials: "DC",
            },
          ] as TestimonialCardItem[],
        }
      : {
          title: "Built for creators, loved by revenue teams",
          subtitle:
            "How modern B2B teams, agencies, and service operations unify WhatsApp, AI Voice, and structured pipelines.",
          videoAuthor: "Rafael Mendes",
          videoRole: "Founder • Northstar Ops",
          modalTitle: "FLOWIK CRM Platform Tour",
          modalBody:
            "Unified omnichannel Inbox, sub-5-second AI lead scoring, autonomous Vapi Voice agents, and strict PostgreSQL RLS tenant isolation.",
          modalCta: "Explore features",
          cards: [
            {
              company: "Northstar",
              quote:
                "Consolidating WhatsApp, Instagram, and inbound forms cut manual lead triage from hours to seconds. Our sales reps focus strictly on closing qualified opportunities.",
              author: "Elena Vance",
              role: "Head of Revenue",
              initials: "EV",
            },
            {
              company: "Andes",
              quote:
                "When a buyer switches from Instagram DM to WhatsApp, FLOWIK keeps the exact same AI context and conversation memory.",
              author: "Mateo Silva",
              role: "Commercial Director",
              initials: "MS",
            },
            {
              company: "Veloce",
              quote:
                "Automated voice call summaries and seamless handoffs to human AEs dramatically improved qualified bookings.",
              author: "Camila Duarte",
              role: "VP of Sales",
              initials: "CD",
            },
            {
              company: "StudioSol",
              quote:
                "Strict tenant isolation enforced at the database layer gives us complete confidence for multi-workspace operations.",
              author: "Lucas Ferreira",
              role: "CTO",
              initials: "LF",
            },
            {
              company: "BellaVita",
              quote:
                "Our team asks for pipeline summaries and tailored WhatsApp follow-ups directly inside OS Intelligence.",
              author: "Mariana Rocha",
              role: "Operations Lead",
              initials: "MR",
            },
            {
              company: "ApexFlow",
              quote:
                "Instant workspace provisioning after Stripe Checkout and transparent AI credit telemetry across every team.",
              author: "Diego Costa",
              role: "Operations Director",
              initials: "DC",
            },
          ] as TestimonialCardItem[],
        };

  const renderCard = (card: TestimonialCardItem, idx: number, extraClass = "") => (
    <motion.div
      key={card.author}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35, delay: idx * 0.04 }}
      className={`rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-6 flex flex-col justify-between gap-6 ${extraClass}`}
    >
      <div className="space-y-4">
        <div className="inline-flex items-center gap-2 text-xs font-bold tracking-tight text-white">
          <span className="w-2 h-2 rounded-full bg-white/80" />
          <span>{card.company}</span>
        </div>
        <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed">{card.quote}</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[#18181F] border border-white/15 flex items-center justify-center text-[11px] font-semibold text-white shrink-0">
          {card.initials}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">{card.author}</p>
          <p className="text-[11px] text-zinc-500 truncate">{card.role}</p>
        </div>
      </div>
    </motion.div>
  );

  return (
    <section className="py-24 bg-[#060609] border-t border-white/[0.06]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center mb-14">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-400">{copy.subtitle}</p>
        </div>

        {/* 3-Column, 3-Row Asymmetric Bento Grid matching 3. Homepage.png */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Row 1 Left: Wide Card (col-span-2) */}
          {renderCard(copy.cards[0], 0, "md:col-span-2 lg:col-span-2")}

          {/* Rows 1-2 Right: Vertical Video Showcase Card (row-span-2) */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ delay: 0.12 }}
            className="md:col-span-1 md:row-span-2 lg:col-span-1 lg:row-span-2 rounded-2xl border border-white/[0.08] bg-[#0B0B0F] p-3 flex flex-col justify-between min-h-[340px] sm:min-h-[380px] overflow-hidden"
          >
            <div className="relative flex-1 rounded-xl overflow-hidden bg-[#0E0E13]">
              <img
                src="/images/testimonial-video.png"
                alt={copy.videoAuthor}
                className="w-full h-full object-cover min-h-[300px]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
              <button
                type="button"
                onClick={() => setVideoOpen(true)}
                aria-label={copy.modalTitle}
                className="absolute inset-0 m-auto w-12 h-12 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white flex items-center justify-center hover:bg-white/30 hover:scale-105 transition-all cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </button>

              <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-white/15 backdrop-blur border border-white/25 flex items-center justify-center text-[10px] font-semibold text-white">
                  RM
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">{copy.videoAuthor}</p>
                  <p className="text-[10px] text-zinc-300">{copy.videoRole}</p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Row 2 Left: 2 Square Cards */}
          {renderCard(copy.cards[1], 1)}
          {renderCard(copy.cards[2], 2)}

          {/* Row 3: 3 Equal Cards */}
          {renderCard(copy.cards[3], 3)}
          {renderCard(copy.cards[4], 4)}
          {renderCard(copy.cards[5], 5)}
        </div>
      </div>

      {/* Platform Tour Modal */}
      <AnimatePresence>
        {videoOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setVideoOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full rounded-2xl border border-white/[0.14] bg-[#0E0E13] p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-2 text-xs font-mono text-[#C4B5FD]">
                  <Sparkles className="w-4 h-4" />
                  <span>{copy.modalTitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setVideoOpen(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{copy.modalBody}</p>
              <div className="pt-2 flex justify-end gap-2">
                <Link
                  href="/features"
                  onClick={() => setVideoOpen(false)}
                  className="inline-flex items-center rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-[#09090B]"
                >
                  {copy.modalCta} →
                </Link>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
