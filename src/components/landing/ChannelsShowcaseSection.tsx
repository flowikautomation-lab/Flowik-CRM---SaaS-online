"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Clock, Sparkles, Users } from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface ChannelBadge {
  id: string;
  label: string;
  circleClass: string;
  renderLogo: () => React.ReactNode;
}

const SUPPORTED_CHANNELS: ChannelBadge[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    circleClass: "bg-[#25D366]",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <path
          d="M16.02 4.5C9.72 4.5 4.6 9.57 4.6 15.81c0 2.09.58 4.13 1.67 5.91L4.5 27.5l5.97-1.73a11.46 11.46 0 0 0 5.55 1.43c6.3 0 11.42-5.07 11.42-11.31 0-6.24-5.12-11.39-11.42-11.39Z"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path
          d="M12.66 10.9c-.25-.55-.52-.56-.76-.57h-.65c-.22 0-.59.08-.9.42-.31.34-1.18 1.15-1.18 2.81 0 1.66 1.21 3.26 1.38 3.49.17.22 2.33 3.72 5.75 5.06 2.84 1.11 3.42.89 4.04.83.62-.06 1.99-.81 2.27-1.6.28-.78.28-1.46.2-1.6-.09-.14-.31-.22-.65-.39-.34-.17-1.99-.98-2.3-1.09-.31-.11-.53-.17-.76.17-.22.34-.87 1.09-1.06 1.32-.2.22-.39.25-.73.08-.34-.17-1.42-.52-2.71-1.67-1-.89-1.68-1.99-1.88-2.33-.2-.34-.02-.52.15-.69.15-.15.34-.39.5-.59.17-.2.22-.34.34-.56.11-.22.06-.42-.03-.59-.08-.17-.74-1.83-1.04-2.5Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: "instagram",
    label: "Instagram",
    circleClass: "bg-gradient-to-tr from-[#FEDA75] via-[#FA7E1E] via-[#D62976] via-[#962FBF] to-[#4F5BD5]",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="20" height="20" rx="5.6" stroke="#FFFFFF" strokeWidth="2.3" />
        <circle cx="16" cy="16" r="4.6" stroke="#FFFFFF" strokeWidth="2.3" />
        <circle cx="21.9" cy="10.1" r="1.35" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: "facebook",
    label: "Facebook",
    circleClass: "bg-[#1877F2]",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <path
          d="M17.85 27V17.15h3.3l.5-3.84h-3.8v-2.45c0-1.11.31-1.87 1.9-1.87h2.03V5.55A27.2 27.2 0 0 0 18.82 5.4c-2.93 0-4.94 1.79-4.94 5.08v2.83h-3.32v3.84h3.32V27h3.97Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: "messenger",
    label: "Messenger",
    circleClass: "bg-gradient-to-tr from-[#0099FF] via-[#A033FF] to-[#FF5280]",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <path
          d="M16 5.2c-6.19 0-11 4.53-11 10.65 0 3.2 1.31 5.97 3.45 7.88.18.16.29.39.3.63l.06 1.97c.02.63.67 1.04 1.24.79l2.2-.97c.19-.08.4-.1.59-.04 1 .27 2.06.42 3.16.42 6.19 0 11-4.53 11-10.68C27 9.73 22.19 5.2 16 5.2Z"
          fill="#FFFFFF"
        />
        <path
          d="M9.4 19.05l3.23-5.12a1.65 1.65 0 0 1 2.38-.44l2.57 1.93a.66.66 0 0 0 .8 0l3.47-2.63c.46-.35 1.07.2.76.69l-3.23 5.12a1.65 1.65 0 0 1-2.38.44l-2.57-1.93a.66.66 0 0 0-.8 0l-3.47 2.63c-.46.35-1.07-.2-.76-.69Z"
          fill="url(#msgBoltGrad)"
        />
        <defs>
          <linearGradient id="msgBoltGrad" x1="9" y1="19" x2="23" y2="12" gradientUnits="userSpaceOnUse">
            <stop stopColor="#0099FF" />
            <stop offset="0.55" stopColor="#A033FF" />
            <stop offset="1" stopColor="#FF5280" />
          </linearGradient>
        </defs>
      </svg>
    ),
  },
  {
    id: "email",
    label: "E-mail",
    circleClass: "bg-white",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6.5 h-6.5" fill="none" aria-hidden="true">
        <path d="M5.5 10.6v12.8c0 .9.72 1.6 1.62 1.6H9.5v-9.4L16 20.5l6.5-4.9V25h2.38c.9 0 1.62-.7 1.62-1.6V10.6l-3.5-2.6L16 13.3 9 8l-3.5 2.6Z" fill="#EA4335" />
        <path d="M5.5 10.6V23.4c0 .9.72 1.6 1.62 1.6H9.5v-9.4L5.5 10.6Z" fill="#4285F4" />
        <path d="M26.5 10.6V23.4c0 .9-.72 1.6-1.62 1.6H22.5v-9.4l4-5Z" fill="#34A853" />
        <path d="M22.5 8.1v7.5l4-5V9.1c0-1.64-1.87-2.57-3.18-1.59L22.5 8.1Z" fill="#FBBC04" />
        <path d="M9.5 8.1v7.5l-4-5V9.1c0-1.64 1.87-2.57 3.18-1.59L9.5 8.1Z" fill="#C5221F" />
      </svg>
    ),
  },
  {
    id: "gbp",
    label: "Google Meu Negócio",
    circleClass: "bg-white",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-6.5 h-6.5" fill="none" aria-hidden="true">
        <path d="M7.5 13.5h17v10.2a1.8 1.8 0 0 1-1.8 1.8H9.3a1.8 1.8 0 0 1-1.8-1.8V13.5Z" fill="#4285F4" />
        <path d="M9 6.5h14l2.8 5.2a2.5 2.5 0 0 1-2.2 3.7 2.6 2.6 0 0 1-2.5-1.9 2.6 2.6 0 0 1-2.5 1.9 2.6 2.6 0 0 1-2.6-1.9 2.6 2.6 0 0 1-2.6 1.9 2.6 2.6 0 0 1-2.5-1.9 2.6 2.6 0 0 1-2.5 1.9 2.5 2.5 0 0 1-2.2-3.7L9 6.5Z" fill="#70A7FA" />
        <path d="M12.2 13.5v-1.8l1-5.2h2.8v7h-3.8ZM18.8 13.5v-7h2.8l1 5.2v1.8h-3.8Z" fill="#2A6EDB" />
        <path d="M16 19.6h4.2c-.18 1.02-1.15 2.9-4.2 2.9-2.53 0-4.6-2.05-4.6-4.58s2.07-4.58 4.6-4.58c1.45 0 2.42.6 2.98 1.12l1.62-1.56A6.5 6.5 0 0 0 16 11.1c-3.7 0-6.7 3-6.7 6.82s3 6.82 6.7 6.82c3.87 0 6.44-2.72 6.44-6.55 0-.44-.05-.77-.1-1.1H16v2.51Z" fill="#FFFFFF" transform="translate(3.2 4.8) scale(0.8)" />
      </svg>
    ),
  },
  {
    id: "meta-ads",
    label: "Meta Ads",
    circleClass: "bg-[#0081FB]",
    renderLogo: () => (
      <svg viewBox="0 0 36 22" className="w-7.5 h-5" fill="none" aria-hidden="true">
        <path
          d="M4.2 15.6C4.2 11.4 6.9 5.2 11.2 5.2C14.1 5.2 16.2 7.8 18 11.2C19.8 14.6 21.9 17.2 24.8 17.2C29.1 17.2 31.8 11 31.8 6.8C31.8 4.9 30.6 3.8 29 3.8C26.4 3.8 24 6.4 21.8 10.6L20.1 13.8"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M31.8 6.8C31.8 11 29.1 17.2 24.8 17.2C21.9 17.2 19.8 14.6 18 11.2C16.2 7.8 14.1 5.2 11.2 5.2C6.9 5.2 4.2 11.4 4.2 15.6C4.2 17.5 5.4 18.6 7 18.6C9.6 18.6 12 16 14.2 11.8L15.9 8.6"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeOpacity="0.92"
        />
      </svg>
    ),
  },
  {
    id: "telegram",
    label: "Telegram",
    circleClass: "bg-[#229ED9]",
    renderLogo: () => (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <path
          d="M25.4 8.2c.24-.98-.66-1.78-1.6-1.42L6.26 13.52c-.98.37-.93 1.77.08 2.08l4.52 1.38 1.74 5.36c.24.75 1.19.98 1.74.41l2.54-2.58 4.65 3.43c.73.54 1.78.15 1.98-.73l1.89-14.67Z"
          fill="#FFFFFF"
        />
        <path
          d="M11.65 16.58l9.88-6.23-7.65 7.4-.28 3.63-1.95-4.8Z"
          fill="#229ED9"
          fillOpacity="0.28"
        />
      </svg>
    ),
  },
];

export function ChannelsShowcaseSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();

  const copy =
    locale === "pt-BR"
      ? {
          eyebrow: "Mensagens multicanal",
          title: "Conecte todos os canais que seus clientes já usam.",
          subtitle:
            "8 canais e origens integrados em um único espaço de trabalho unificado. Sem alternar abas, sem perder nenhuma mensagem.",
          pillars: [
            {
              icon: Sparkles,
              title: "Canais convertidos em leads pela IA",
              description:
                "Cada mensagem, áudio, comentário, live ou formulário vindo do WhatsApp, Instagram, Facebook, Messenger, E-mail ou Meta Ads é respondido em segundos, qualificado e salvo automaticamente no seu funil.",
            },
            {
              icon: Clock,
              title: "Experiência superior 24h por dia",
              description:
                "Um CRM totalmente integrado e inteligente focado no cliente. Se ele mudar do Instagram para o WhatsApp, o histórico acompanha sem repetir perguntas, com pós-venda e follow-up 24h e 48h contínuos.",
            },
            {
              icon: Users,
              title: "Tempo otimizado e equipe mais produtiva",
              description:
                "A IA assume a triagem repetitiva, responde dúvidas do catálogo e agenda reuniões no Google Calendar. Sua equipe comercial ganha horas todos os dias para focar apenas em fechar negócios com passagem em 1 clique.",
            },
          ],
        }
      : locale === "es"
      ? {
          eyebrow: "Mensajería multicanal",
          title: "Conecta todos los canales que tus clientes ya usan.",
          subtitle:
            "8 canales y fuentes integrados en un único espacio de trabajo unificado. Sin cambiar de pestañas y sin perder ningún mensaje.",
          pillars: [
            {
              icon: Sparkles,
              title: "Canales convertidos en leads por IA",
              description:
                "Cada mensaje, audio, comentario, live o formulario de WhatsApp, Instagram, Facebook, Messenger, E-mail o Meta Ads se responde en segundos, se califica y entra automáticamente a tu embudo.",
            },
            {
              icon: Clock,
              title: "Experiencia del cliente 24h al día",
              description:
                "Un CRM integrado e inteligente enfocado en la jornada del cliente. Si pasa de Instagram a WhatsApp, conserva todo el contexto sin repetir preguntas, con seguimiento automático de 24h y 48h.",
            },
            {
              icon: Users,
              title: "Tiempo optimizado y equipo productivo",
              description:
                "La IA absorbe las consultas repetitivas y agenda en Google Calendar. Tu equipo comercial ahorra horas diarias y entra con un solo clic en las oportunidades listas para cerrar.",
            },
          ],
        }
      : {
          eyebrow: "Multichannel messaging",
          title: "Connect every channel your customers already use.",
          subtitle:
            "8 integrated channels and sources inside one unified workspace. No tab switching and zero missed messages.",
          pillars: [
            {
              icon: Sparkles,
              title: "Every channel turned into qualified leads",
              description:
                "Every text, voice note, comment, live trigger, or form from WhatsApp, Instagram, Facebook, Messenger, Email, or Meta Ads is answered in seconds, qualified, and routed straight into your pipeline.",
            },
            {
              icon: Clock,
              title: "Seamless 24/7 customer experience",
              description:
                "An intelligent CRM built around the customer journey. When a lead switches from Instagram to WhatsApp, full context follows automatically alongside 24h and 48h follow-ups.",
            },
            {
              icon: Users,
              title: "Saved time & higher team productivity",
              description:
                "AI handles repetitive triage and books Google Calendar meetings automatically, freeing your sales team to spend their day closing deals with 1-click human handoff.",
            },
          ],
        };

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section
      id="channels"
      className="py-20 sm:py-24 bg-[#060609] border-t border-white/[0.06] relative overflow-hidden"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease }}
          className="mx-auto max-w-2xl text-center"
        >
          <span className="inline-flex items-center rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1 text-[11px] font-medium text-zinc-300 mb-5">
            {copy.eyebrow}
          </span>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white leading-[1.12]">
            {copy.title}
          </h2>
          <p className="mt-3.5 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {copy.subtitle}
          </p>
        </motion.div>

        {/* Centered Real Brand Logos (strict horizontal alignment with items-start) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: 0.08, ease }}
          className="mt-12 flex flex-wrap items-start justify-center gap-4 sm:gap-5 max-w-5xl mx-auto"
        >
          {SUPPORTED_CHANNELS.map(({ id, label, circleClass, renderLogo }) => (
            <div
              key={id}
              className="group flex flex-col items-center gap-2.5 w-[78px] sm:w-[92px]"
            >
              <div
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full ${circleClass} flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-4 ring-white/[0.05] group-hover:scale-105 group-hover:ring-white/[0.12] transition-all duration-200`}
              >
                {renderLogo()}
              </div>
              <span className="text-[11px] text-zinc-400 group-hover:text-zinc-200 text-center leading-tight transition-colors">
                {label === "Google Meu Negócio" && locale === "en"
                  ? "Google Business"
                  : label === "Google Meu Negócio" && locale === "es"
                  ? "Google Negocio"
                  : label}
              </span>
            </div>
          ))}
        </motion.div>

        {/* 3-Card Narrative: AI Lead Conversion, 24/7 Customer Journey, Team Productivity */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {copy.pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <motion.div
                key={pillar.title}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease }}
                className="rounded-2xl border border-white/[0.08] bg-[#0C0C11] p-6 space-y-3 hover:border-white/[0.14] transition-colors"
              >
                <div className="w-9 h-9 rounded-xl border border-white/[0.10] bg-white/[0.04] flex items-center justify-center text-[#A78BFA]">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-base font-semibold text-white tracking-tight">
                  {pillar.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-zinc-400 leading-relaxed">
                  {pillar.description}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
