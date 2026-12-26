"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Clock,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface ChannelBadge {
  id: string;
  label: string;
  bg: string;
  fg: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const SUPPORTED_CHANNELS: ChannelBadge[] = [
  {
    id: "whatsapp",
    label: "WhatsApp",
    bg: "bg-[#25D366]",
    fg: "text-white",
    Icon: MessageCircle,
  },
  {
    id: "instagram",
    label: "Instagram",
    bg: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]",
    fg: "text-white",
    Icon: Share2,
  },
  {
    id: "facebook",
    label: "Facebook",
    bg: "bg-[#1877F2]",
    fg: "text-white",
    Icon: Globe,
  },
  {
    id: "messenger",
    label: "Messenger",
    bg: "bg-gradient-to-tr from-[#00B2FF] to-[#006AFF]",
    fg: "text-white",
    Icon: MessageSquare,
  },
  {
    id: "email",
    label: "E-mail",
    bg: "bg-[#EA4335]",
    fg: "text-white",
    Icon: Mail,
  },
  {
    id: "gbp",
    label: "Google Meu Negócio",
    bg: "bg-[#34A853]",
    fg: "text-white",
    Icon: MapPin,
  },
  {
    id: "meta-ads",
    label: "Meta Ads",
    bg: "bg-[#0668E1]",
    fg: "text-white",
    Icon: Target,
  },
  {
    id: "telegram",
    label: "Telegram",
    bg: "bg-[#229ED9]",
    fg: "text-white",
    Icon: Send,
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

        {/* Centered Circular Channel Icons (only channels Flowik CRM supports) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: 0.08, ease }}
          className="mt-12 flex flex-wrap items-center justify-center gap-4 sm:gap-6 max-w-4xl mx-auto"
        >
          {SUPPORTED_CHANNELS.map(({ id, label, bg, fg, Icon }) => (
            <div
              key={id}
              className="group flex flex-col items-center gap-2 w-[78px] sm:w-[88px]"
            >
              <div
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full ${bg} ${fg} flex items-center justify-center shadow-[0_10px_28px_rgba(0,0,0,0.45)] ring-4 ring-white/[0.05] group-hover:scale-105 group-hover:ring-white/[0.12] transition-all duration-200`}
              >
                <Icon className="w-6 h-6" />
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
