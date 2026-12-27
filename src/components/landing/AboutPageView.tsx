"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { MetricsSection } from "@/components/landing/MetricsSection";
import { useI18n } from "@/i18n/provider";

const TEAM_MEMBERS = [
  {
    name: "Rafael Mendes",
    role: "Founder & CEO",
    image: "/images/team-1.png",
  },
  {
    name: "Alice Souza",
    role: "CTO",
    image: "/images/team-2.png",
  },
  {
    name: "Lucas Ferreira",
    role: "Lead Product Designer",
    image: "/images/team-3.png",
  },
  {
    name: "Mariana Rocha",
    role: "Head of Growth",
    image: "/images/team-4.png",
  },
];

function BackedLogoA() {
  return (
    <div className="inline-flex items-center gap-2 text-white/90 font-bold tracking-tight text-sm">
      <span className="w-2.5 h-2.5 rounded-sm bg-white" />
      <span>Northstar</span>
    </div>
  );
}

function BackedLogoB() {
  return (
    <div className="inline-flex items-center gap-2 text-white/90 font-bold tracking-tight text-sm">
      <span className="w-2.5 h-2.5 rounded-full border-2 border-white" />
      <span>APEX Labs</span>
    </div>
  );
}

function BackedLogoC() {
  return (
    <div className="inline-flex items-center gap-2 text-white/90 font-bold tracking-tight text-sm">
      <span className="text-base leading-none">✳</span>
      <span>Celestial</span>
    </div>
  );
}

function BackedLogoD() {
  return (
    <div className="inline-flex items-center gap-2 text-white/90 font-bold tracking-tight text-sm">
      <span className="font-mono">2×</span>
      <span>2TWICE</span>
    </div>
  );
}

export function AboutPageView() {
  const { locale } = useI18n();

  const copy =
    locale === "pt-BR"
      ? {
          titleLine1: "Revolucionando a Conversão",
          titleLine2: "Comercial com IA",
          subtitle:
            "Na Flowik, devolvemos tempo, clareza e velocidade às equipes comerciais para que nenhuma grande oportunidade morra esperando resposta.",
          storyEyebrow: "COMO A FLOWIK NASCEU",
          storyHeadline:
            "Tudo começou em uma segunda-feira às 8h, diante de 47 leads que esfriaram no domingo à noite.",
          storyLead:
            "Não faltava produto bom nem esforço de marketing. O que quebrava as vendas era o abismo entre o segundo em que o cliente demonstrava interesse e a hora em que alguém conseguia responder.",
          chapters: [
            {
              step: "01",
              tag: "A Faísca",
              title: "O dinheiro invisível ficando na mesa",
              body: "Vimos empresas sérias investindo alto em anúncios no Google e Instagram, mas deixando metade das mensagens sem resposta após as 18h ou nos fins de semana. Na segunda de manhã, o cliente já havia fechado com quem atendeu primeiro.",
            },
            {
              step: "02",
              tag: "A Frustração",
              title: "Cansados de robôs frios e planilhas manuais",
              body: "Tentamos ligar chatbots comuns em CRMs tradicionais. O resultado era frustrante: clientes presos em menus de \"digite 1\", áudios ignorados e vendedores perdendo horas copiando resumos do WhatsApp para dentro do funil.",
            },
            {
              step: "03",
              tag: "A Virada",
              title: "E se a IA morasse dentro do próprio CRM?",
              body: "Reconstruímos a experiência do zero. Criamos um CRM em que a inteligência artificial lê conversas, áudios, imagens e PDFs em menos de 5 segundos, qualifica com naturalidade, move etapas sozinha e entrega o contexto mastigado.",
            },
            {
              step: "04",
              tag: "O Movimento Hoje",
              title: "Tecnologia fazendo o peso, humanos fechando relações",
              body: "Hoje, a Flowik opera 24/7 em múltiplos idiomas pelo WhatsApp, SMS e ligações para que times comerciais parem de apagar incêndio e voltem a fazer o que fazem de melhor: construir confiança e fechar grandes negócios.",
            },
          ],
          manifestoQuote:
            "\"Não criamos a Flowik para substituir vendedores. Criamos para que nenhum vendedor brilhante perca o melhor negócio do mês porque estava ocupado demais respondendo perguntas repetidas.\"",
          manifestoAuthor: "Rafael Mendes · Fundador da Flowik CRM",
          storyCta: "Começar minha história com a Flowik",
          backedBy: "Apoiado por",
          mindsTitle: "Conheça as mentes por trás da Flowik",
          mindsSubtitle:
            "Um time de engenheiros, designers e especialistas dedicados a transformar o atendimento comercial.",
        }
      : locale === "es"
      ? {
          titleLine1: "Revolucionando la Conversión",
          titleLine2: "Comercial con IA",
          subtitle:
            "En Flowik devolvemos velocidad, claridad y foco a los equipos de ventas para que ninguna buena oportunidad se pierda esperando respuesta.",
          storyEyebrow: "CÓMO NACIÓ FLOWIK",
          storyHeadline:
            "Todo comenzó un lunes a las 8:00 AM, frente a 47 leads que se enfriaron el domingo por la noche.",
          storyLead:
            "No faltaba buen producto ni inversión en marketing. Lo que rompía las ventas era la brecha entre el segundo en que un cliente mostraba interés y la hora en que alguien podía contestarle.",
          chapters: [
            {
              step: "01",
              tag: "La Chispa",
              title: "El ingreso invisible perdido cada noche",
              body: "Vimos empresas excelentes pagando caro por anuncios, pero dejando la mitad de los mensajes sin atender después de las 6 PM o los fines de semana. El lunes, el comprador ya había elegido a otro proveedor.",
            },
            {
              step: "02",
              tag: "La Frustración",
              title: "Harto de bots robóticos y carga manual",
              body: "Probamos conectar chatbots externos a CRMs clásicos. Los clientes quedaban atrapados en menús rígidos y los asesores perdían horas copiando chats de WhatsApp a mano.",
            },
            {
              step: "03",
              tag: "El Punto de Inflexión",
              title: "¿Y si la IA viviera dentro del corazón del CRM?",
              body: "Rediseñamos todo desde cero para que la IA escuche notas de voz, lea PDFs, atienda WhatsApp, SMS y llamadas en menos de 5 segundos y actualice el embudo sola.",
            },
            {
              step: "04",
              tag: "Hoy",
              title: "La IA hace el filtro, las personas cierran acuerdos",
              body: "Hoy Flowik acompaña operaciones comerciales 24/7 en varios idiomas para que los equipos dejen de perseguir mensajes atrasados y se concentren en cerrar negocios reales.",
            },
          ],
          manifestoQuote:
            "\"No creamos Flowik para reemplazar vendedores. La creamos para que ningún gran vendedor pierda la mejor venta del mes por estar saturado respondiendo lo básico.\"",
          manifestoAuthor: "Rafael Mendes · Fundador de Flowik CRM",
          storyCta: "Probar Flowik 3 días gratis",
          backedBy: "Respaldado por",
          mindsTitle: "Conoce al equipo detrás de Flowik",
          mindsSubtitle:
            "Un equipo de innovadores, diseñadores e ingenieros dedicados a transformar el crecimiento comercial.",
        }
      : {
          titleLine1: "Revolutionizing Customer",
          titleLine2: "Engagement with AI",
          subtitle:
            "At Flowik, we give revenue teams speed, clarity, and 24/7 coverage so high-intent opportunities never go cold waiting for a reply.",
          storyEyebrow: "HOW FLOWIK BEGAN",
          storyHeadline:
            "It started on a Monday at 8 AM, staring at 47 leads that went cold on Sunday night.",
          storyLead:
            "The bottleneck wasn't demand or marketing spend. Deals were slipping away in the gap between the moment a buyer reached out and the hours it took someone to reply.",
          chapters: [
            {
              step: "01",
              tag: "The Spark",
              title: "The hidden revenue slipping away after hours",
              body: "We watched great companies pour budgets into ads only to leave half their inquiries waiting after 6 PM and on weekends. By Monday morning, eager buyers had already booked with a faster competitor.",
            },
            {
              step: "02",
              tag: "The Frustration",
              title: "Tired of robotic menus and manual data entry",
              body: "Bolting external chatbots onto legacy CRMs only created friction: prospects hated \"press 1\" trees, voice notes went ignored, and sales reps wasted half their week copying WhatsApp chats into CRM fields.",
            },
            {
              step: "03",
              tag: "The Breakthrough",
              title: "What if AI lived inside the CRM core?",
              body: "We rebuilt the workflow from the ground up so native AI reads texts, voice notes, images, and PDFs in under 5 seconds, qualifies buyers naturally across WhatsApp, SMS, and calls, and updates the pipeline automatically.",
            },
            {
              step: "04",
              tag: "The Movement",
              title: "Automation handles the busywork. People close deals.",
              body: "Today, Flowik runs 24/7 across languages so commercial teams stop firefighting queues and focus on what humans do best: building trust and closing high-value relationships.",
            },
          ],
          manifestoQuote:
            "\"We didn't build Flowik to replace salespeople. We built it so no great closer ever loses their best deal of the month because they couldn't reply in five seconds.\"",
          manifestoAuthor: "Rafael Mendes · Founder of Flowik CRM",
          storyCta: "Start your 3-day free trial",
          backedBy: "Backed by",
          mindsTitle: "Meet the Minds Behind Flowik",
          mindsSubtitle:
            "A team of AI innovators, designers, and engineers dedicated to transforming customer engagement.",
        };

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[360px] chemicly-dot-halo pointer-events-none" />

      {/* Hero + Full-width Rounded Team Photo */}
      <section className="relative pt-32 sm:pt-36 pb-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white leading-[1.12]"
          >
            <span className="block">{copy.titleLine1}</span>
            <span className="block">{copy.titleLine2}</span>
          </motion.h1>
          <p className="mt-4 mx-auto max-w-xl text-sm text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>

          <div className="mt-12 rounded-2xl overflow-hidden border border-white/[0.10] shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            <img
              src="/images/about-team.png"
              alt="Flowik founding team collaborating"
              className="w-full h-auto max-h-[520px] object-cover"
            />
          </div>
        </div>
      </section>

      {/* Metrics */}
      <MetricsSection />

      {/* Origin Storytelling Section */}
      <section className="py-24 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.16em] text-[#C4B5FD]">
              <Sparkles className="w-3 h-3 text-[#A78BFA]" />
              <span>{copy.storyEyebrow}</span>
            </span>
            <h2 className="mt-5 text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-white leading-[1.16]">
              {copy.storyHeadline}
            </h2>
            <p className="mt-4 text-sm sm:text-base text-zinc-400 leading-relaxed">
              {copy.storyLead}
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-5">
            {copy.chapters.map((chapter) => (
              <div
                key={chapter.step}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] hover:border-[#8B5CF6]/35 transition-colors p-6 sm:p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#C4B5FD]">
                      {chapter.tag}
                    </span>
                    <span className="text-xs font-mono text-zinc-600">{chapter.step}</span>
                  </div>
                  <h3 className="text-base sm:text-lg font-semibold text-white">
                    {chapter.title}
                  </h3>
                  <p className="mt-2.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                    {chapter.body}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Founder Manifesto Quote */}
          <div className="mt-8 relative rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-b from-[#2E1065]/40 via-[#120D1D]/70 to-[#0A0A0E] p-7 sm:p-9 overflow-hidden">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C4B5FD]/60 to-transparent" />
            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <p className="text-base sm:text-lg font-medium text-white leading-relaxed">
                  {copy.manifestoQuote}
                </p>
                <p className="mt-3 text-xs font-mono text-[#C4B5FD]">{copy.manifestoAuthor}</p>
              </div>
              <Link
                href="/pricing"
                className="inline-flex items-center justify-center gap-2 self-start lg:self-auto rounded-full bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors shrink-0"
              >
                <span>{copy.storyCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Flowik.com.br Services Section */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-10">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-1 text-[11px] font-medium text-[#E9D5FF]">
              <span>Flowik.com.br</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
              Soluções sob medida além do CRM
            </h2>
            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
              Também operamos o site <strong className="text-white">Flowik.com.br</strong>, onde
              oferecemos serviços especializados de automação de processos com IA, desenvolvimento
              de sites com IA integrada e consultoria de implementação de IA para empresas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                title: "Automação de Processos com IA",
                desc: "Eliminamos tarefas manuais em vendas, atendimento, financeiro e operações com fluxos inteligentes integrados às ferramentas da sua empresa.",
              },
              {
                title: "Desenvolvimento de Sites com IA Integrada",
                desc: "Sites rápidos, orientados à conversão e conectados desde o primeiro dia a assistentes de IA, qualificação automática e rastreamento de funil.",
              },
              {
                title: "Consultoria de Implementação de IA para Empresas",
                desc: "Diagnóstico completo, arquitetura segura e acompanhamento técnico para implementar inteligência artificial no dia a dia da sua equipe.",
              },
            ].map((service) => (
              <div
                key={service.title}
                className="rounded-2xl border border-white/[0.10] bg-[#0B0B0F] p-6 flex flex-col justify-between gap-6"
              >
                <div className="space-y-2.5">
                  <h3 className="text-lg font-semibold text-white leading-snug">
                    {service.title}
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{service.desc}</p>
                </div>
                <button
                  type="button"
                  className="w-full inline-flex items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.06] hover:bg-white/[0.12] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                >
                  Tenho interesse
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Backed by */}
      <section className="py-16 border-t border-white/[0.06]">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 text-center">
          <p className="text-xs font-medium text-zinc-500">{copy.backedBy}</p>
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-8 items-center justify-items-center">
            <BackedLogoA />
            <BackedLogoB />
            <BackedLogoC />
            <BackedLogoD />
          </div>
        </div>
      </section>

      {/* Meet the Minds (4 macOS Window Cards with B&W Portraits) */}
      <section className="py-24 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-xl text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
              {copy.mindsTitle}
            </h2>
            <p className="mt-3 text-sm text-zinc-400">{copy.mindsSubtitle}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TEAM_MEMBERS.map((member) => (
              <div
                key={member.name}
                className="rounded-xl border border-white/[0.10] bg-[#0B0B0F] overflow-hidden shadow-xl"
              >
                {/* macOS Window Top Bar */}
                <div className="flex items-center gap-1.5 px-3 py-2 border-b border-white/[0.08] bg-[#101016]">
                  <span className="w-2 h-2 rounded-full bg-rose-500/80" />
                  <span className="w-2 h-2 rounded-full bg-amber-400/80" />
                  <span className="w-2 h-2 rounded-full bg-emerald-400/80" />
                </div>

                <div className="aspect-[4/3] w-full overflow-hidden bg-[#141419]">
                  <img
                    src={member.image}
                    alt={member.name}
                    className="w-full h-full object-cover grayscale"
                  />
                </div>

                <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-[#0B0B0F]">
                  <p className="text-[11px] text-zinc-300 truncate">
                    <span className="font-semibold text-white">{member.name}</span>, {member.role}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
