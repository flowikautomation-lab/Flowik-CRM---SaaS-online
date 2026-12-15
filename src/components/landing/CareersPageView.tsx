"use client";

import React from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function CareersPageView() {
  const { locale } = useI18n();

  const copy =
    locale === "pt-BR"
      ? {
          titleLine1: "Construa o Futuro do",
          titleLine2: "Atendimento com IA",
          subtitle:
            "Faça parte do time que está transformando como empresas se conectam com clientes usando IA e automação.",
          seeRoles: "Ver vagas abertas",
          whyTitle: "Por que trabalhar na FLOWIK?",
          reasons: [
            { title: "Inovação com IA", desc: "Desenvolva agentes autônomos e pipelines com impacto real." },
            { title: "Arquitetura Sólida", desc: "Construa produtos multi-tenant escaláveis e resilientes." },
            { title: "Foco no Usuário", desc: "Priorize design refinado, clareza e velocidade operacional." },
            { title: "Orientação a Dados", desc: "Use telemetria em tempo real para guiar cada decisão de produto." },
            { title: "Colaboração Global", desc: "Trabalhe com times distribuídos nas Américas e Europa." },
          ],
          openTitle: "Vagas abertas",
          apply: "Candidatar-se",
          roles: [
            { title: "Software Engineer (Full-Stack)", location: "São Paulo / Remoto" },
            { title: "Product Designer", location: "Remoto, LATAM / US" },
            { title: "AI Systems Engineer", location: "São Paulo, Brasil" },
            { title: "Growth Marketing Manager", location: "Remoto" },
            { title: "Solutions Architect", location: "Miami, USA" },
          ],
        }
      : locale === "es"
      ? {
          titleLine1: "Únete al Futuro de la",
          titleLine2: "Relación con Clientes por IA",
          subtitle:
            "Sé parte del equipo que revoluciona cómo las empresas se conectan con clientes mediante IA y automatización.",
          seeRoles: "Ver vacantes",
          whyTitle: "¿Por qué trabajar en FLOWIK?",
          reasons: [
            { title: "Innovación con IA", desc: "Trabaja en tecnología de agentes y flujos con impacto real." },
            { title: "Diseño Sostenible", desc: "Construye software multi-tenant eficiente y escalable." },
            { title: "Experiencia de Usuario", desc: "Prioriza interfaces intuitivas y satisfacción del cliente." },
            { title: "Datos en Tiempo Real", desc: "Usa analítica precisa para tomar mejores decisiones de diseño." },
            { title: "Colaboración Global", desc: "Colabora con equipos internacionales y perspectivas diversas." },
          ],
          openTitle: "Vacantes abiertas",
          apply: "Postularme",
          roles: [
            { title: "Software Engineer (Full-Stack)", location: "Remoto, LATAM / US" },
            { title: "Product Designer", location: "Madrid / Remoto" },
            { title: "AI Systems Engineer", location: "Ciudad de México" },
            { title: "Growth Marketing Manager", location: "Remoto" },
            { title: "Solutions Architect", location: "Miami, USA" },
          ],
        }
      : {
          titleLine1: "Join the Future of AI-Powered",
          titleLine2: "Customer Engagement",
          subtitle:
            "Be part of a team that\u2019s revolutionizing how businesses connect with their customers through AI and automation.",
          seeRoles: "See open roles",
          whyTitle: "Why Work at FLOWIK?",
          reasons: [
            { title: "Innovate with AI", desc: "Work on cutting-edge AI agent technology for real-world impact." },
            { title: "Design for Scale", desc: "Build resilient multi-tenant architectures with clean simplicity." },
            { title: "Enhance User Experience", desc: "Focus on intuitive craft that prioritizes user clarity and speed." },
            { title: "Leverage Real-Time Data", desc: "Utilize live pipeline telemetry to drive informed product decisions." },
            { title: "Collaborate Globally", desc: "Partner with distributed engineering and design teams worldwide." },
          ],
          openTitle: "Open roles",
          apply: "Apply Now",
          roles: [
            { title: "Software Engineer (Full-Stack)", location: "San Francisco, USA" },
            { title: "Product Designer", location: "New York, USA" },
            { title: "AI Systems Engineer", location: "Austin, USA" },
            { title: "Marketing Manager", location: "Chicago, USA" },
            { title: "UX Researcher", location: "Toronto, Canada" },
          ],
        };

  return (
    <div className="bg-[#060609] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[360px] chemicly-dot-halo pointer-events-none" />

      {/* Hero + Team Office Photo */}
      <section className="relative pt-32 sm:pt-36 pb-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <h1 className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] text-white leading-[1.12]">
            <span className="block">{copy.titleLine1}</span>
            <span className="block">{copy.titleLine2}</span>
          </h1>
          <p className="mt-4 mx-auto max-w-xl text-sm text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>
          <div className="mt-7">
            <a
              href="#open-roles"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.seeRoles}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="mt-12 rounded-2xl overflow-hidden border border-white/[0.10] shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            <img
              src="/images/careers-office.png"
              alt="FLOWIK engineering workspace"
              className="w-full h-auto max-h-[520px] object-cover"
            />
          </div>
        </div>
      </section>

      {/* Why Work at FLOWIK */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-white mb-10">
            {copy.whyTitle}
          </h2>
          <div className="space-y-5">
            {copy.reasons.map((item) => (
              <div
                key={item.title}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-6 items-baseline text-xs sm:text-sm"
              >
                <span className="sm:col-span-5 font-semibold text-white">{item.title}</span>
                <span className="sm:col-span-7 text-zinc-400">{item.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Open Roles */}
      <section id="open-roles" className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em] text-white mb-10">
            {copy.openTitle}
          </h2>
          <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {copy.roles.map((role) => (
              <div
                key={role.title}
                className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-white">{role.title}</h3>
                  <p className="mt-1 text-xs text-zinc-500">{role.location}</p>
                </div>
                <a
                  href={`mailto:careers@flowik.com?subject=${encodeURIComponent(`Application: ${role.title}`)}`}
                  className="inline-flex items-center justify-center gap-1.5 self-start sm:self-auto rounded-lg bg-white hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-colors shrink-0"
                >
                  <span>{copy.apply}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
