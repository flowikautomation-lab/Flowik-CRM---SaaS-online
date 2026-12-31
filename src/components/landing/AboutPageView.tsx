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
          storyEyebrow: "A HISTÓRIA POR TRÁS DO FLOWIK CRM",
          storyHeadline:
            "A ideia que nasceu dentro da nossa equipe para aposentar o chatbot convencional e colocar um Agente de IA no atendimento.",
          storyLead:
            "O Flowik CRM é uma criação da equipe da Flowik Automation. A ideia surgiu nos bastidores de dezenas de operações reais, quando percebemos que empresas sérias não precisavam de mais um robô de menu fixo, mas de inteligência artificial trabalhando dentro do próprio CRM.",
          chapters: [
            {
              step: "01",
              tag: "A Origem da Ideia",
              title: "Uma equipe inconformada com leads esperando resposta",
              body: "Nossa equipe de engenharia, automação e vendas observava empresas investindo alto em anúncios no Google e Instagram, mas perdendo clientes à noite e nos fins de semana por falta de atendimento imediato. Enquanto o lead esperava, o concorrente fechava.",
            },
            {
              step: "02",
              tag: "O Fim do Chatbot Convencional",
              title: "Por que decidimos tirar o \"digite 1\" de cena",
              body: "Quando o mercado tentava automatizar o WhatsApp com chatbots convencionais de árvore rígida, o resultado era frustrante: respostas robóticas, áudios ignorados e clientes desistindo no meio da conversa. Nossa equipe decidiu romper com esse modelo e substituir o chatbot engessado por um verdadeiro Agente de IA.",
            },
            {
              step: "03",
              tag: "IA Nativa no Coração do CRM",
              title: "Do primeiro \"oi\" ao fechamento no mesmo lugar",
              body: "Em vez de remendar ferramentas soltas, desenhamos o Flowik CRM do zero para que o Agente de IA converse com naturalidade, interprete texto, áudio, imagens e PDFs em segundos, faça a qualificação do lead, agende reuniões e atualize o funil sozinho.",
            },
            {
              step: "04",
              tag: "Criação da Flowik Automation",
              title: "Nossa engenharia transformada em SaaS para sua operação",
              body: "O Flowik CRM nasceu como uma criação própria da Flowik Automation, reunindo nossa experiência em automação e inteligência artificial aplicada em uma plataforma pronta para qualquer time comercial atender e vender 24/7.",
            },
          ],
          manifestoQuote:
            "\"Não criamos o Flowik CRM para colocar mais um chatbot robótico no WhatsApp. Nossa equipe construiu um Agente de IA dentro do CRM para que cada cliente seja atendido com inteligência em segundos e o time humano foque no que importa: fechar negócios.\"",
          manifestoAuthor: "Equipe Fundadora · Flowik Automation",
          createdByLabel: "Uma criação da",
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
          storyEyebrow: "LA HISTORIA DETRÁS DE FLOWIK CRM",
          storyHeadline:
            "La idea que nació en nuestro equipo para jubilar al chatbot convencional y poner un Agente de IA en la atención.",
          storyLead:
            "Flowik CRM es una creación del equipo de Flowik Automation. Surgió tras decenas de operaciones reales, al ver que las empresas no necesitaban otro menú automático rígido, sino inteligencia artificial nativa dentro del propio CRM.",
          chapters: [
            {
              step: "01",
              tag: "El Origen de la Idea",
              title: "Un equipo inconforme con leads esperando respuesta",
              body: "Nuestro equipo de ingeniería, automatización y ventas veía empresas invirtiendo fuerte en anuncios, pero perdiendo clientes de noche y fines de semana por falta de atención inmediata.",
            },
            {
              step: "02",
              tag: "El Fin del Chatbot Convencional",
              title: "Por qué reemplazamos el clásico \"presiona 1\"",
              body: "Los chatbots convencionales atrapaban a los compradores en menús robóticos e ignoraban audios. Nuestro equipo decidió romper con ese modelo y sustituirlo por un verdadero Agente de IA conversacional.",
            },
            {
              step: "03",
              tag: "IA Nativa en el CRM",
              title: "Del primer mensaje al cierre en el mismo lugar",
              body: "Construimos Flowik CRM desde cero para que el Agente de IA entienda texto, audio, imágenes y PDFs en segundos, califique leads, agende reuniones y actualice el embudo solo.",
            },
            {
              step: "04",
              tag: "Creación de Flowik Automation",
              title: "Nuestra ingeniería transformada en SaaS",
              body: "Flowik CRM nació como una creación propia de Flowik Automation, reuniendo nuestra experiencia en automatización e IA aplicada en una plataforma lista para atender y vender 24/7.",
            },
          ],
          manifestoQuote:
            "\"No creamos Flowik CRM para poner otro chatbot robótico en WhatsApp. Nuestro equipo construyó un Agente de IA dentro del CRM para que cada cliente reciba atención inteligente en segundos y el equipo humano se enfoque en cerrar ventas.\"",
          manifestoAuthor: "Equipo Fundador · Flowik Automation",
          createdByLabel: "Una creación de",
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
          storyEyebrow: "THE STORY BEHIND FLOWIK CRM",
          storyHeadline:
            "The idea our team built to retire conventional chatbots and put a real AI Agent inside customer support.",
          storyLead:
            "Flowik CRM is a creation of the Flowik Automation team. It began inside dozens of real-world sales operations, where we realized growing businesses didn't need another rigid menu bot — they needed native AI living inside their CRM.",
          chapters: [
            {
              step: "01",
              tag: "The Origin",
              title: "A team tired of watching leads wait",
              body: "Our engineering, automation, and sales team saw companies spending heavily on ads only to lose buyers after hours and on weekends because nobody could reply in time.",
            },
            {
              step: "02",
              tag: "Ending Conventional Chatbots",
              title: "Why we replaced rigid \"press 1\" trees",
              body: "Traditional chatbots trapped prospects in robotic menus and ignored voice notes. We decided to leave that model behind and replace the scripted chatbot with an intelligent, conversational AI Agent.",
            },
            {
              step: "03",
              tag: "Native AI Inside the CRM",
              title: "From the first message to closing in one place",
              body: "Instead of stitching disconnected tools together, we built Flowik CRM from the ground up so the AI Agent understands text, audio, images, and PDFs in seconds, qualifies leads, books meetings, and updates the pipeline automatically.",
            },
            {
              step: "04",
              tag: "Built by Flowik Automation",
              title: "Our automation expertise turned into a SaaS",
              body: "Flowik CRM was created by Flowik Automation, bringing our hands-on experience in AI and process automation into a ready-to-use platform for commercial teams operating 24/7.",
            },
          ],
          manifestoQuote:
            "\"We didn't build Flowik CRM to put another robotic chatbot on WhatsApp. Our team built an AI Agent inside the CRM so every customer gets intelligent replies in seconds and humans focus on closing deals.\"",
          manifestoAuthor: "Founding Team · Flowik Automation",
          createdByLabel: "A creation by",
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
                <p className="mt-2 text-xs text-zinc-400">
                  {copy.createdByLabel}{" "}
                  <span className="text-zinc-200 font-medium">Flowik Automation</span> ·{" "}
                  <a
                    href="https://flowik.com.br"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#C4B5FD] hover:text-white underline underline-offset-2 transition-colors"
                  >
                    flowik.com.br
                  </a>
                </p>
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
