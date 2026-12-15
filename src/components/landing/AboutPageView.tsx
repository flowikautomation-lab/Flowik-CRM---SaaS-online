"use client";

import React from "react";
import { motion } from "framer-motion";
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
            "Na FLOWIK, capacitamos equipes de receita com agentes de IA e automação omnichannel para qualificar, atender e fechar negócios em escala.",
          storyLabel: "Nossa História",
          storyHighlight1:
            "Fundada com paixão pela inovação em IA, a FLOWIK nasceu para ajudar empresas a elevar interações comerciais, ",
          storyMuted1: "aumentar eficiência e acelerar receita. ",
          storyHighlight2: "Com especialistas em IA, automação e arquitetura multi-tenant, ",
          storyMuted2: "estamos moldando o futuro do relacionamento B2B.",
          backedBy: "Apoiado por",
          mindsTitle: "Conheça as mentes por trás da FLOWIK",
          mindsSubtitle:
            "Um time de engenheiros, designers e especialistas dedicados a transformar o atendimento comercial.",
        }
      : locale === "es"
      ? {
          titleLine1: "Revolucionando la Relación",
          titleLine2: "con Clientes mediante IA",
          subtitle:
            "En FLOWIK, impulsamos a los equipos comerciales con soluciones de IA para automatizar, personalizar y optimizar cada interacción.",
          storyLabel: "Nuestra Historia",
          storyHighlight1:
            "Fundada con pasión por la innovación en IA, FLOWIK nació para ayudar a las empresas a mejorar sus conversaciones, ",
          storyMuted1: "aumentar la eficiencia y escalar ventas. ",
          storyHighlight2: "Con un equipo experto en IA, automatización y experiencia de cliente, ",
          storyMuted2: "construimos el futuro del CRM omnicanal.",
          backedBy: "Respaldado por",
          mindsTitle: "Conoce al equipo detrás de FLOWIK",
          mindsSubtitle:
            "Un equipo de innovadores, diseñadores e ingenieros dedicados a transformar el crecimiento comercial.",
        }
      : {
          titleLine1: "Revolutionizing Customer",
          titleLine2: "Engagement with AI",
          subtitle:
            "At FLOWIK, we empower revenue teams with cutting-edge AI solutions to automate, personalize, and optimize customer interactions effortlessly.",
          storyLabel: "Our Story",
          storyHighlight1:
            "Founded with a passion for AI innovation, FLOWIK was built to help businesses enhance customer interactions, ",
          storyMuted1: "boost efficiency, and drive growth. ",
          storyHighlight2: "With a team of experts in AI, automation, and customer experience, ",
          storyMuted2: "we\u2019re shaping the future of digital engagement.",
          backedBy: "Backed by",
          mindsTitle: "Meet the Minds Behind FLOWIK",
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
              alt="FLOWIK founding team collaborating"
              className="w-full h-auto max-h-[520px] object-cover"
            />
          </div>
        </div>
      </section>

      {/* Metrics */}
      <MetricsSection />

      {/* Editorial 2-Column Our Story */}
      <section className="py-24 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-medium text-zinc-400">{copy.storyLabel}</p>
          </div>
          <div className="lg:col-span-8">
            <p className="text-xl sm:text-2xl lg:text-[26px] font-medium tracking-[-0.02em] leading-[1.38]">
              <span className="text-white">{copy.storyHighlight1}</span>
              <span className="text-zinc-500">{copy.storyMuted1}</span>
              <span className="text-white">{copy.storyHighlight2}</span>
              <span className="text-zinc-500">{copy.storyMuted2}</span>
            </p>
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
