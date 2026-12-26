"use client";

import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Flame,
  Mail,
  MessageSquare,
  Repeat,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface BentoScenario {
  id: string;
  tab: string;
  channel: string;
  title: string;
  score: string;
  action: string;
}

export function ChemiclyBentoSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const [scenarioIdx, setScenarioIdx] = useState(0);

  const copy =
    locale === "pt-BR"
      ? {
          heading: "Projetado para escalar atendimento, vendas e pós-venda",
          subheading:
            "Tudo que uma operação comercial moderna precisa em um único workspace com IA integrada, multicanal e isolado por empresa.",
          card1Title: "Omnichannel Real (WhatsApp, Instagram & Facebook)",
          card1Desc:
            "Receba mensagens, áudios, fotos, PDFs, comentários e directs em um só Inbox identificado por canal e atendido 24h.",
          card2Title: "Agentes de IA 24/7 (Atendimento, Vendas e Pós-venda)",
          card2Desc:
            "Cada empresa define seu prompt, FAQ, objeções, produtos, skills e horário. A IA qualifica e agenda sem perder tempo.",
          card3Title: "Ofertas & Linha do Tempo Neural (Meta Ads)",
          card3Desc:
            "Sincronize anúncios ativos com 1 clique, provisione Pixel e CAPI automaticamente e veja visitantes avançando ao vivo.",
          card3Stages: ["Anúncio", "VSL", "Formulário", "Checkout", "Venda"],
          card3Kpi1: "Visitantes rastreados",
          card3Kpi2: "SLA de resposta IA",
          card4Title: "Follow-Up 24h/48h, Lembretes & Transbordo",
          card4Desc:
            "Reengaje orçamentos automaticamente em 24h e 48h, crie lembretes de reunião e transfira casos complexos para humanos.",
          card4Pills: [
            { label: "Follow-up 24h e 48h", meta: "Automático" },
            { label: "Lembrete de reunião", meta: "Calendar" },
            { label: "Transbordo Activities", meta: "< 5s" },
          ],
          card5Title: "Automações Sociais & E-mail Marketing",
          card5Desc:
            "Converta comentários, lives e novos seguidores em conversas. Conecte seu domínio próprio via Resend com resumo diário de IA.",
          card5LeftTitle: "Redes Meta",
          card5LeftItems: ["Comentário → Direct", "Palavra-chave em Lives"],
          card5RightTitle: "E-mail IA",
          card5RightItems: ["Domínio próprio Resend", "Resumo diário automático"],
          card6Title: "Assistente Flowy AI & Ecossistema Integrado",
          card6Desc:
            "Peça diagnósticos por texto ou voz, aprove mudanças com 1 clique e conecte Google Calendar, Sheets, Meu Negócio, Meta e Stripe.",
          card6Prompt: "Ativar follow-up 24h para leads mornos da campanha de abril?",
          card6Allow: "Permitir",
          card6Deny: "Recusar",
          integrations: ["Google Calendar", "Google Sheets", "Google Meu Negócio", "Meta Ads", "Resend", "Stripe"],
          scenarios: [
            {
              id: "wa",
              tab: "WhatsApp 22h",
              channel: "WhatsApp",
              title: "Lead noturno com áudio + texto",
              score: "Quente · 94",
              action: "Áudio transcrito, qualificado e reunião marcada no Google Calendar.",
            },
            {
              id: "ig",
              tab: "Live Instagram",
              channel: "Instagram",
              title: "Comentou QUERO durante a live",
              score: "Quente · 89",
              action: "Direct enviado na hora com link da oferta e entrada no Inbox.",
            },
            {
              id: "pos",
              tab: "Pós-venda",
              channel: "Follow-Up",
              title: "Cliente pediu suporte de agenda",
              score: "Ativo · 82",
              action: "Lembrete criado automaticamente e nota enviada sob aprovação.",
            },
          ] as BentoScenario[],
        }
      : locale === "es"
      ? {
          heading: "Diseñado para escalar atención, ventas y postventa",
          subheading:
            "Todo lo que una operación comercial moderna necesita en un solo workspace con IA integrada, multicanal y aislado por empresa.",
          card1Title: "Omnicanal Real (WhatsApp, Instagram y Facebook)",
          card1Desc:
            "Recibe mensajes, audios, fotos, PDFs, comentarios y DMs en un único Inbox identificado por canal y atendido 24/7.",
          card2Title: "Agentes de IA 24/7 (Atención, Ventas y Postventa)",
          card2Desc:
            "Cada empresa define su prompt, FAQ, objeciones, productos, skills y horario. La IA califica y agenda sin perder tiempo.",
          card3Title: "Ofertas & Línea de Tiempo Neural (Meta Ads)",
          card3Desc:
            "Sincroniza anuncios activos en 1 clic, aprovisiona Pixel y CAPI automáticamente y observa visitantes en vivo.",
          card3Stages: ["Anuncio", "VSL", "Formulario", "Checkout", "Venta"],
          card3Kpi1: "Visitantes rastreados",
          card3Kpi2: "SLA de respuesta IA",
          card4Title: "Follow-Up 24h/48h, Recordatorios & Traspaso",
          card4Desc:
            "Reactiva cotizaciones automáticamente en 24h y 48h, crea recordatorios de reunión y deriva casos complejos a humanos.",
          card4Pills: [
            { label: "Follow-up 24h y 48h", meta: "Automático" },
            { label: "Recordatorio reunión", meta: "Calendar" },
            { label: "Traspaso Activities", meta: "< 5s" },
          ],
          card5Title: "Automatizaciones Sociales & E-mail Marketing",
          card5Desc:
            "Convierte comentarios, lives y nuevos seguidores en conversaciones. Conecta tu dominio con Resend y resumen diario IA.",
          card5LeftTitle: "Redes Meta",
          card5LeftItems: ["Comentario → Direct", "Palabras clave en Lives"],
          card5RightTitle: "E-mail IA",
          card5RightItems: ["Dominio propio Resend", "Resumen diario automático"],
          card6Title: "Asistente Flowy AI & Ecosistema Integrado",
          card6Desc:
            "Pide diagnósticos por texto o voz, aprueba cambios en 1 clic y conecta Google Calendar, Sheets, Perfil de Negocio, Meta y Stripe.",
          card6Prompt: "¿Activar follow-up 24h para leads tibios de la campaña actual?",
          card6Allow: "Permitir",
          card6Deny: "Rechazar",
          integrations: ["Google Calendar", "Google Sheets", "Google Business", "Meta Ads", "Resend", "Stripe"],
          scenarios: [
            {
              id: "wa",
              tab: "WhatsApp 22h",
              channel: "WhatsApp",
              title: "Lead nocturno con audio + texto",
              score: "Caliente · 94",
              action: "Audio transcrito, calificado y reunión creada en Google Calendar.",
            },
            {
              id: "ig",
              tab: "Live Instagram",
              channel: "Instagram",
              title: "Comentó QUIERO durante el live",
              score: "Caliente · 89",
              action: "DM enviado al instante con enlace de oferta y registro en Inbox.",
            },
            {
              id: "pos",
              tab: "Postventa",
              channel: "Follow-Up",
              title: "Cliente pidió reagendar cita",
              score: "Activo · 82",
              action: "Recordatorio creado automáticamente y actualización en agenda.",
            },
          ] as BentoScenario[],
        }
      : {
          heading: "Designed to scale support, sales, and post-sale",
          subheading:
            "Everything a modern commercial team needs in one AI-powered, multichannel, strictly isolated multi-tenant workspace.",
          card1Title: "True Omnichannel (WhatsApp, Instagram & Facebook)",
          card1Desc:
            "Receive messages, voice notes, images, PDFs, comments, and DMs in one unified Inbox tagged by channel 24/7.",
          card2Title: "24/7 AI Agents (Support, Sales & Post-Sale)",
          card2Desc:
            "Define your own prompt, FAQ, objections, products, skills, and business hours. AI qualifies and books with zero delay.",
          card3Title: "Offers & Neural Timeline (Meta Ads)",
          card3Desc:
            "Sync active ads in 1 click, auto-provision Pixel & CAPI, and watch visitors move across your funnel live.",
          card3Stages: ["Ad", "VSL", "Form", "Checkout", "Sale"],
          card3Kpi1: "Tracked visitors",
          card3Kpi2: "AI response SLA",
          card4Title: "24h/48h Follow-Up, Reminders & Handoff",
          card4Desc:
            "Re-engage stalled quotes automatically at 24h and 48h, trigger meeting reminders, and hand off complex cases cleanly.",
          card4Pills: [
            { label: "24h & 48h Follow-Up", meta: "Automatic" },
            { label: "Meeting reminder", meta: "Calendar" },
            { label: "Activities handoff", meta: "< 5s" },
          ],
          card5Title: "Social Automations & Email Marketing",
          card5Desc:
            "Turn comments, live streams, and new followers into DMs. Connect your own domain via Resend with AI daily digests.",
          card5LeftTitle: "Meta Social",
          card5LeftItems: ["Comment → Direct", "Live keyword triggers"],
          card5RightTitle: "Email AI",
          card5RightItems: ["Custom domain Resend", "Daily AI inbox digest"],
          card6Title: "Flowy AI Copilot & Connected Ecosystem",
          card6Desc:
            "Ask by voice or text, approve CRM edits in 1 click, and integrate Google Calendar, Sheets, Business Profile, Meta, and Stripe.",
          card6Prompt: "Enable 24h follow-up for warm leads from the active campaign?",
          card6Allow: "Allow",
          card6Deny: "Decline",
          integrations: ["Google Calendar", "Google Sheets", "Google Business", "Meta Ads", "Resend", "Stripe"],
          scenarios: [
            {
              id: "wa",
              tab: "10 PM WhatsApp",
              channel: "WhatsApp",
              title: "After-hours voice note + text",
              score: "Hot · 94",
              action: "Audio transcribed, qualified, and booked on Google Calendar.",
            },
            {
              id: "ig",
              tab: "Instagram Live",
              channel: "Instagram",
              title: "Commented INFO during live stream",
              score: "Hot · 89",
              action: "Instant DM sent with offer link and synced inside the Inbox.",
            },
            {
              id: "pos",
              tab: "Post-Sale",
              channel: "Follow-Up",
              title: "Buyer requested reschedule",
              score: "Active · 82",
              action: "Reminder created automatically and calendar slot updated.",
            },
          ] as BentoScenario[],
        };

  const activeScenario = copy.scenarios[scenarioIdx] ?? copy.scenarios[0];
  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <section
      id="ai-qualification"
      className="py-24 bg-[#060609] border-t border-white/[0.06] relative overflow-hidden"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease }}
          className="mx-auto max-w-2xl text-center mb-14"
        >
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {copy.heading}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {copy.subheading}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
          {/* Card 1: Omnichannel Real */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, ease }}
            className="md:col-span-1 lg:col-span-6 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[300px] sm:min-h-[320px] transition-colors"
          >
            <div className="relative h-44 sm:h-48 rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid overflow-hidden flex items-center justify-center">
              <div className="flex items-center justify-center -space-x-4">
                <motion.div
                  animate={prefersReducedMotion ? undefined : { y: [2, -4, 2] }}
                  transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-xl border border-emerald-400/25 bg-[#121614] p-3 -rotate-12 shadow-2xl flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-[9px] font-mono text-emerald-300">WAHA</span>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-white">WhatsApp</p>
                    <p className="text-[9px] text-zinc-400 mt-0.5">Texto, áudio e PDF</p>
                  </div>
                </motion.div>

                <div className="w-32 h-36 sm:w-36 sm:h-36 rounded-xl border border-white bg-white text-[#09090B] p-3 z-10 shadow-[0_20px_50px_rgba(0,0,0,0.85)] flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-tight">INBOX IA</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#8B5CF6]/15 text-[#6D28D9] text-[9px] font-mono font-semibold">
                      24/7
                    </span>
                  </div>
                  <div className="flex items-end gap-1 h-11 pt-2">
                    <div className="w-2.5 h-5 rounded-sm bg-emerald-500" />
                    <div className="w-2.5 h-8 rounded-sm bg-fuchsia-500" />
                    <div className="w-2.5 h-6 rounded-sm bg-sky-500" />
                    <div className="w-2.5 h-10 rounded-sm bg-[#7C3AED]" />
                    <div className="w-2.5 h-7 rounded-sm bg-zinc-900" />
                  </div>
                  <p className="text-[9px] font-medium text-zinc-600">Canal identificado</p>
                </div>

                <motion.div
                  animate={prefersReducedMotion ? undefined : { y: [-3, 3, -3] }}
                  transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }}
                  className="w-28 h-28 sm:w-32 sm:h-32 rounded-xl border border-fuchsia-400/25 bg-[#17111A] p-3 rotate-12 shadow-2xl flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-2 h-2 rounded-full bg-fuchsia-400" />
                    <span className="text-[9px] font-mono text-fuchsia-300">META</span>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-white">IG &amp; FB</p>
                    <p className="text-[9px] text-zinc-400 mt-0.5">Direct &amp; Messenger</p>
                  </div>
                </motion.div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{copy.card1Title}</span>
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card1Desc}
              </p>
            </div>
          </motion.div>

          {/* Card 2: Interactive AI Agent Scenarios */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, delay: 0.05, ease }}
            className="md:col-span-1 lg:col-span-6 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[300px] sm:min-h-[320px] transition-colors"
          >
            <div className="relative h-48 rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-4 flex flex-col justify-between overflow-hidden">
              <div className="flex flex-wrap gap-1.5">
                {copy.scenarios.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScenarioIdx(idx)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      idx === scenarioIdx
                        ? "bg-white text-[#09090B] font-semibold"
                        : "bg-white/[0.05] text-zinc-400 hover:text-white"
                    }`}
                  >
                    {s.tab}
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScenario.id}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-2"
                >
                  <div className="rounded-lg border border-white/[0.12] bg-[#14141B] px-3 py-2.5 flex items-center justify-between gap-2 shadow-xl">
                    <div className="min-w-0">
                      <p className="text-[10px] font-mono text-zinc-500">{activeScenario.channel}</p>
                      <p className="text-xs font-medium text-white truncate">{activeScenario.title}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-mono text-amber-300 shrink-0">
                      <Flame className="w-3 h-3" />
                      {activeScenario.score}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.08] px-3 py-2 text-[11px] text-zinc-200 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
                    <span className="truncate">{activeScenario.action}</span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <span>{copy.card2Title}</span>
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card2Desc}
              </p>
            </div>
          </motion.div>

          {/* Card 3: Offers & Neural Timeline */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, ease }}
            className="md:col-span-1 lg:col-span-7 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[260px] transition-colors"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {copy.card3Stages.map((stage, i) => (
                  <React.Fragment key={stage}>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.10] bg-[#12121A] px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium text-white">
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          i === copy.card3Stages.length - 1 ? "bg-emerald-400" : "bg-[#A78BFA] animate-pulse"
                        }`}
                      />
                      {stage}
                    </span>
                    {i < copy.card3Stages.length - 1 && (
                      <ArrowRight className="w-3 h-3 text-zinc-600 shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
              <div className="h-2 w-full rounded-full bg-white/[0.07] overflow-hidden">
                <motion.div
                  initial={{ width: "0%" }}
                  whileInView={{ width: "82%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.0, ease }}
                  className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#22D3EE] to-[#34D399] shadow-[0_0_18px_rgba(139,92,246,0.55)]"
                />
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <div>
                  <p className="text-xl font-semibold text-white tabular-nums">12.4K</p>
                  <p className="text-[11px] text-zinc-500">{copy.card3Kpi1}</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-semibold text-emerald-400 tabular-nums">&lt; 5s</p>
                  <p className="text-[11px] text-zinc-500">{copy.card3Kpi2}</p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white inline-flex items-center gap-2">
                <Target className="w-4 h-4 text-[#22D3EE] shrink-0" />
                <span>{copy.card3Title}</span>
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card3Desc}
              </p>
            </div>
          </motion.div>

          {/* Card 4: Follow-Up 24h/48h, Reminders & Handoff */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, delay: 0.05, ease }}
            className="md:col-span-1 lg:col-span-5 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[260px] transition-colors"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-5 flex flex-col justify-center gap-2.5 flex-1">
              {copy.card4Pills.map((pill, idx) => (
                <div
                  key={pill.label}
                  className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between ${
                    idx === 0
                      ? "border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#E9D5FF]"
                      : "border-white/[0.10] bg-[#14141B] text-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs font-medium">
                    {idx === 0 ? (
                      <Repeat className="w-3.5 h-3.5 text-[#C4B5FD]" />
                    ) : idx === 1 ? (
                      <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>{pill.label}</span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-300">{pill.meta}</span>
                </div>
              ))}
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white inline-flex items-center gap-2">
                <Repeat className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <span>{copy.card4Title}</span>
              </h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card4Desc}
              </p>
            </div>
          </motion.div>

          {/* Card 5: Social Automations & Email Marketing */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, ease }}
            className="md:col-span-1 lg:col-span-5 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[250px] transition-colors"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] subtle-grid p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 items-center">
              <div className="rounded-lg border border-white/[0.09] bg-[#13131A] p-3 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <Share2 className="w-3.5 h-3.5 text-fuchsia-400" />
                  <span>{copy.card5LeftTitle}</span>
                </div>
                <div className="space-y-1.5 text-[10px] text-zinc-300">
                  {copy.card5LeftItems.map((item) => (
                    <div key={item} className="flex items-center gap-1.5">
                      <Check className="w-3 h-3 text-fuchsia-400 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/[0.09] bg-[#13131A] p-3 space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                  <Mail className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{copy.card5RightTitle}</span>
                </div>
                <div className="space-y-1.5 text-[10px] text-zinc-300">
                  {copy.card5RightItems.map((item) => (
                    <div key={item} className="flex items-center gap-1.5">
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{copy.card5Title}</h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card5Desc}
              </p>
            </div>
          </motion.div>

          {/* Card 6: Flowy AI Copilot & Integrations */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={prefersReducedMotion ? undefined : { y: -3 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.4, delay: 0.05, ease }}
            className="md:col-span-1 lg:col-span-7 rounded-2xl border border-white/[0.08] hover:border-white/[0.16] bg-[#0E0E13] p-5 sm:p-6 flex flex-col justify-between min-h-[250px] transition-colors"
          >
            <div className="rounded-xl border border-white/[0.06] bg-[#08080C] p-4 space-y-3 flex-1 flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-white/[0.09] bg-[#13131A] p-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/images/flowy/flowy-assistant.png"
                    alt="Flowy AI"
                    className="w-9 h-9 object-contain shrink-0"
                  />
                  <p className="text-[11px] sm:text-xs text-zinc-200 leading-snug">
                    {copy.card6Prompt}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="rounded-md bg-white px-2.5 py-1 text-[10px] font-semibold text-[#09090B]">
                    {copy.card6Allow}
                  </span>
                  <span className="rounded-md border border-white/[0.12] px-2.5 py-1 text-[10px] text-zinc-300">
                    {copy.card6Deny}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {copy.integrations.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1 rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 text-[10px] text-zinc-300"
                  >
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    <span>{name}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-semibold text-white">{copy.card6Title}</h3>
              <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {copy.card6Desc}
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
