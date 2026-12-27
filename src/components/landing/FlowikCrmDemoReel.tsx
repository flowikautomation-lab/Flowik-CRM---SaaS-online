"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  Check,
  CheckCheck,
  GitMerge,
  Kanban,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Moon,
  PieChart,
  Plug,
  Repeat,
  Search,
  Send,
  Settings,
  Share2,
  Sparkles,
  StickyNote,
  Target,
  Users,
  Workflow,
  Paperclip,
  Mic,
  Tag,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

type ChannelType = "whatsapp" | "instagram" | "facebook";

interface StaticLeadItem {
  id: string;
  name: string;
  avatar: string;
  channel: ChannelType;
  preview: string;
  time: string;
  unread?: number;
  readTick?: boolean;
  aiActive?: boolean;
  active?: boolean;
  tags: string[];
}

function ChannelDot({ channel }: { channel: ChannelType }) {
  if (channel === "whatsapp") {
    return (
      <span
        className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#25D366] ring-2 ring-[#0E1015]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 fill-white">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.78 14.01c-.24.67-1.42 1.28-1.95 1.36-.5.08-1.13.11-1.83-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.93-4.36-.15-.19-1.18-1.57-1.18-3 0-1.42.75-2.12 1.01-2.41.27-.29.58-.36.77-.36h.55c.18 0 .42-.07.66.5.24.58.82 2 .9 2.14.07.15.12.32.02.51-.09.2-.14.32-.29.49-.14.17-.31.38-.44.51-.14.14-.29.3-.13.59.17.29.75 1.23 1.6 1.99 1.1.98 2.02 1.28 2.31 1.43.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.2-.29.39-.24.65-.14.27.1 1.7.8 1.99.95.29.14.48.22.55.34.08.12.08.7-.16 1.37Z" />
        </svg>
      </span>
    );
  }
  if (channel === "instagram") {
    return (
      <span
        className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] ring-2 ring-[#0E1015]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 fill-none stroke-white" strokeWidth={2.2}>
          <rect x="4" y="4" width="16" height="16" rx="4.5" />
          <circle cx="12" cy="12" r="3.4" />
        </svg>
      </span>
    );
  }
  return (
    <span
      className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#1877F2] ring-2 ring-[#0E1015]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 fill-white">
        <path d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.87.24-1.46 1.49-1.46h1.59V4.45A21.4 21.4 0 0 0 14.26 4c-2.3 0-3.88 1.4-3.88 3.98v2.52H7.8v3h2.58V21h3.12Z" />
      </svg>
    </span>
  );
}

const SIDEBAR_ICONS = [
  { key: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { key: "inbox", icon: MessageSquare, label: "Inbox", active: true },
  { key: "offers", icon: Target, label: "Offers" },
  { key: "emails", icon: Mail, label: "Emails" },
  { key: "leads", icon: Users, label: "Leads" },
  { key: "pipeline", icon: Kanban, label: "Pipeline" },
  { key: "funnel", icon: GitMerge, label: "Funnel" },
  { key: "calendar", icon: Calendar, label: "Calendar" },
  { key: "reminders", icon: StickyNote, label: "Reminders" },
  { key: "social", icon: Share2, label: "Social Auto" },
  { key: "assistant", icon: Sparkles, label: "Assistant" },
  { key: "agents", icon: Bot, label: "Agents" },
  { key: "followup", icon: Repeat, label: "FollowUp" },
  { key: "flows", icon: Workflow, label: "Flows" },
  { key: "activities", icon: Activity, label: "Activities" },
  { key: "integrations", icon: Plug, label: "Integrations" },
  { key: "reports", icon: BarChart3, label: "Reports" },
  { key: "usage", icon: PieChart, label: "Usage" },
  { key: "settings", icon: Settings, label: "Settings" },
];

export function FlowikCrmDemoReel({ compact = false }: { compact?: boolean } = {}) {
  const { locale } = useI18n();
  const isPt = locale === "pt-BR";
  const isEs = locale === "es";

  const t = {
    chats: isPt ? "Conversas" : isEs ? "Conversaciones" : "Chats",
    search: isPt ? "Buscar lead..." : isEs ? "Buscar lead..." : "Search lead...",
    tabAll: isPt ? "Todas" : isEs ? "Todas" : "All",
    tabAi: isPt ? "IA ativa" : isEs ? "IA activa" : "AI active",
    tabUnread: isPt ? "Não lidas" : isEs ? "Sin leer" : "Unread",
    aiBadge: isPt ? "IA qualificando" : isEs ? "IA calificando" : "AI qualifying",
    composer: isPt ? "Escreva uma mensagem ou grave um áudio..." : isEs ? "Escribe un mensaje o graba un audio..." : "Type a message or record an audio...",
    leadDetails: isPt ? "Detalhes do lead" : isEs ? "Detalles del lead" : "Lead details",
    stageLabel: isPt ? "Etapa" : isEs ? "Etapa" : "Stage",
    channelLabel: isPt ? "Canal" : isEs ? "Canal" : "Channel",
    tempLabel: isPt ? "Temperatura" : isEs ? "Temperatura" : "Temperature",
    tempHot: isPt ? "Quente" : isEs ? "Caliente" : "Hot",
    stageQual: isPt ? "Qualificado" : isEs ? "Calificado" : "Qualified",
    summaryTitle: isPt ? "Resumo da IA" : isEs ? "Resumen de la IA" : "AI summary",
    summaryBody: isPt
      ? "Lead interessada no plano Professional para 8 atendentes. Pediu demonstração e confirmou orçamento aprovado."
      : isEs
        ? "Lead interesada en el plan Professional para 8 agentes. Solicitó demostración y confirmó presupuesto aprobado."
        : "Lead interested in the Professional plan for 8 agents. Requested a demo and confirmed approved budget.",
    msg1: isPt
      ? "Oi! Vi o anúncio no Instagram e queria saber se a IA responde áudio no WhatsApp e agenda reunião direto."
      : isEs
        ? "¡Hola! Vi el anuncio en Instagram y quería saber si la IA responde audios en WhatsApp y agenda reuniones directo."
        : "Hi! I saw your Instagram ad and wanted to know if the AI replies to WhatsApp voice notes and books meetings directly.",
    msg2: isPt
      ? "Olá, Mariana! Sim — nossa IA escuta áudios em segundos, consulta seu estoque no Google Sheets e já agenda direto no seu Google Calendar."
      : isEs
        ? "¡Hola, Mariana! Sí — nuestra IA escucha audios en segundos, consulta tu inventario en Google Sheets y agenda directo en tu Google Calendar."
        : "Hi Mariana! Yes — our AI listens to voice notes in seconds, checks your inventory in Google Sheets, and books straight to your Google Calendar.",
    msg3: isPt
      ? "Perfeito! Consigo agendar uma demonstração amanhã às 15h?"
      : isEs
        ? "¡Perfecto! ¿Podemos agendar una demostración mañana a las 15h?"
        : "Perfect! Can we book a quick demo tomorrow at 3 PM?",
    msg4: isPt
      ? "Combinado! Já reservei amanhã às 15:00 e enviei o convite para o seu e-mail. Nos falamos lá!"
      : isEs
        ? "¡Listo! Ya reservé mañana a las 15:00 y envié la invitación a tu correo. ¡Nos vemos ahí!"
        : "Done! I reserved tomorrow at 3:00 PM and sent the calendar invite to your email. Talk soon!",
    originLabel: isPt ? "Origem" : isEs ? "Origen" : "Source",
    tagsLabel: isPt ? "Tags" : isEs ? "Etiquetas" : "Tags",
  };

  const leads: StaticLeadItem[] = [
    {
      id: "l1",
      name: "Mariana Costa",
      avatar: "/images/demo-avatars/lead-1.jpg",
      channel: "whatsapp",
      preview: isPt ? "Consigo agendar uma demonstração?" : isEs ? "¿Podemos agendar una demo?" : "Can we book a quick demo?",
      time: "14:22",
      aiActive: true,
      active: true,
      tags: [isPt ? "Quente" : isEs ? "Caliente" : "Hot", isPt ? "Demo" : "Demo"],
    },
    {
      id: "l2",
      name: "Diego Ramírez",
      avatar: "/images/demo-avatars/lead-2.jpg",
      channel: "instagram",
      preview: isPt ? "Vocês têm esse modelo em estoque?" : isEs ? "¿Tienen este modelo en stock?" : "Do you have this item in stock?",
      time: "14:18",
      unread: 2,
      aiActive: true,
      tags: [isPt ? "Direct" : "Direct", isPt ? "Qualificado" : "Qualified"],
    },
    {
      id: "l3",
      name: "Camila Mendes",
      avatar: "/images/demo-avatars/lead-3.jpg",
      channel: "whatsapp",
      preview: isPt ? "Áudio transcrito pela IA (0:18)" : isEs ? "Audio transcrito por IA (0:18)" : "Voice note transcribed (0:18)",
      time: "14:09",
      unread: 1,
      tags: [isPt ? "Áudio" : "Audio"],
    },
    {
      id: "l4",
      name: "Lucas Ferreira",
      avatar: "/images/demo-avatars/lead-4.jpg",
      channel: "facebook",
      preview: isPt ? "Qual o valor do plano anual?" : isEs ? "¿Cuál es el precio del plan anual?" : "What is the annual plan price?",
      time: "13:54",
      readTick: true,
      aiActive: true,
      tags: [isPt ? "Messenger" : "Messenger", isPt ? "Proposta" : "Proposal"],
    },
    {
      id: "l5",
      name: "Helena Duarte",
      avatar: "/images/demo-avatars/lead-5.jpg",
      channel: "whatsapp",
      preview: isPt ? "Reunião confirmada no Calendar ✓" : isEs ? "Reunión confirmada en Calendar ✓" : "Meeting confirmed in Calendar ✓",
      time: "13:41",
      readTick: true,
      tags: [isPt ? "Agendado" : "Booked"],
    },
    {
      id: "l6",
      name: "Rafael Almeida",
      avatar: "/images/demo-avatars/lead-6.jpg",
      channel: "instagram",
      preview: isPt ? "Vi a live e quero o link da oferta" : isEs ? "Vi el live y quiero el enlace" : "Saw the live and want the offer link",
      time: "13:26",
      unread: 3,
      aiActive: true,
      tags: ["Live", isPt ? "Quente" : "Hot"],
    },
  ];

  return (
    <div
      className="relative mx-auto w-full max-w-[1160px] select-none pointer-events-none"
      aria-label={isPt ? "Prévia estática do Inbox do Flowik CRM" : "Static preview of Flowik CRM Inbox"}
    >
      {/* Subtle outer frame glow matching hero */}
      <div className="rounded-2xl border border-white/12 bg-[#090A0F] shadow-[0_32px_100px_-24px_rgba(88,60,255,0.28)] overflow-hidden">
        <div className={`flex w-full ${compact ? "h-[460px] sm:h-[500px]" : "h-[540px] sm:h-[600px]"}`}>
          {/* Minimized icon-only sidebar (normal CRM pages collapsed) */}
          <aside className="flex w-[54px] shrink-0 flex-col items-center border-r border-white/[0.07] bg-[#0B0D12] py-3">
            {/* Flowik compact logo */}
            <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-white/10">
              <img
                src="/flowik-mark.svg"
                alt="Flowik"
                className="h-5 w-5 object-contain"
              />
            </div>

            <div className="flex flex-1 flex-col items-center gap-1 overflow-hidden">
              {SIDEBAR_ICONS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.key}
                    title={item.label}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      item.active
                        ? "bg-white text-[#0B0D12] shadow-sm"
                        : "text-white/45"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={item.active ? 2.2 : 1.75} />
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Main 3-Column Inbox Area */}
          <div className="flex min-w-0 flex-1 flex-col bg-[#0E1015]">
            {/* Top Header */}
            <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
              <div className="flex items-center gap-2.5">
                <span className="text-[14px] font-semibold tracking-tight text-white">
                  Inbox
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-medium text-[#34D399]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                  {t.aiBadge}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-white/50">
                <Moon className="h-3.5 w-3.5" />
                <Search className="h-3.5 w-3.5" />
                <div className="relative">
                  <Bell className="h-3.5 w-3.5" />
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                </div>
                <img
                  src="/images/demo-avatars/lead-2.jpg"
                  alt=""
                  className="h-6 w-6 rounded-full object-cover ring-1 ring-white/20"
                />
              </div>
            </header>

            {/* 3-Column Content */}
            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[270px_1fr] lg:grid-cols-[275px_1fr_240px]">
              {/* Conversations List */}
              <div className="flex min-h-0 flex-col border-r border-white/[0.07] bg-[#0B0D12]/60">
                <div className="p-3 pb-2 space-y-2.5">
                  <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/40">
                    <Search className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t.search}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="rounded-md bg-white px-2.5 py-1 font-medium text-[#0B0D12]">
                      {t.tabAll}
                    </span>
                    <span className="rounded-md px-2 py-1 text-white/55">{t.tabAi}</span>
                    <span className="rounded-md px-2 py-1 text-white/55">{t.tabUnread}</span>
                  </div>
                </div>

                <div className="flex-1 divide-y divide-white/[0.04] overflow-hidden">
                  {leads.map((lead) => (
                    <div
                      key={lead.id}
                      className={`flex items-start gap-2.5 px-3 py-2.5 ${
                        lead.active ? "bg-white/[0.06]" : ""
                      }`}
                    >
                      <div className="relative shrink-0">
                        <img
                          src={lead.avatar}
                          alt={lead.name}
                          className="h-9 w-9 rounded-full object-cover ring-1 ring-white/15"
                        />
                        <ChannelDot channel={lead.channel} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[12px] font-semibold text-white">
                            {lead.name}
                          </span>
                          <span className="shrink-0 text-[10px] text-white/40">
                            {lead.time}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <span className="flex min-w-0 items-center gap-1 truncate text-[11px] text-white/55">
                            {lead.readTick && (
                              <CheckCheck className="h-3 w-3 shrink-0 text-[#53BDEB]" />
                            )}
                            <span className="truncate">{lead.preview}</span>
                          </span>
                          {lead.unread && (
                            <span className="flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-[#3B82F6] px-1 text-[10px] font-semibold text-white">
                              {lead.unread}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex items-center gap-1">
                          {lead.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.2 text-[9px] font-medium text-white/65"
                            >
                              {tag}
                            </span>
                          ))}
                          {lead.aiActive && (
                            <span className="ml-auto inline-flex items-center gap-0.5 text-[9px] font-medium text-[#34D399]">
                              <Sparkles className="h-2.5 w-2.5" /> IA
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Chat Thread */}
              <div className="hidden min-h-0 flex-col bg-[#0E1015] md:flex">
                <div className="flex h-13 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
                  <div className="flex items-center gap-2.5">
                    <div className="relative">
                      <img
                        src="/images/demo-avatars/lead-1.jpg"
                        alt="Mariana Costa"
                        className="h-8 w-8 rounded-full object-cover ring-1 ring-white/15"
                      />
                      <ChannelDot channel="whatsapp" />
                    </div>
                    <div>
                      <p className="text-[12.5px] font-semibold text-white leading-tight">
                        Mariana Costa
                      </p>
                      <p className="text-[10px] text-[#34D399] leading-tight">
                        WhatsApp · {t.aiBadge}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-white/75">
                      {t.stageQual}
                    </span>
                    <span className="rounded-md bg-[#10B981]/15 px-2 py-1 text-[10px] font-medium text-[#34D399]">
                      {t.tempHot}
                    </span>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-hidden px-4 py-4">
                  {/* Lead msg 1 */}
                  <div className="flex items-end gap-2">
                    <img
                      src="/images/demo-avatars/lead-1.jpg"
                      alt=""
                      className="h-6 w-6 rounded-full object-cover"
                    />
                    <div className="max-w-[76%] rounded-2xl rounded-bl-sm border border-white/[0.06] bg-white/[0.05] px-3.5 py-2 text-[11.5px] leading-relaxed text-white/90">
                      <p>{t.msg1}</p>
                      <span className="mt-1 block text-right text-[9.5px] text-white/40">
                        14:19
                      </span>
                    </div>
                  </div>

                  {/* AI reply 1 */}
                  <div className="flex items-end justify-end gap-2">
                    <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#2563EB] to-[#4F46E5] px-3.5 py-2 text-[11.5px] leading-relaxed text-white shadow-sm">
                      <p className="mb-0.5 flex items-center gap-1 text-[9.5px] font-medium text-white/80">
                        <Bot className="h-2.5 w-2.5" /> Flowik AI
                      </p>
                      <p>{t.msg2}</p>
                      <span className="mt-1 flex items-center justify-end gap-1 text-[9.5px] text-white/75">
                        14:20 <CheckCheck className="h-3 w-3 text-[#7DD3FC]" />
                      </span>
                    </div>
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#4F46E5]/30 text-[#A5B4FC] ring-1 ring-[#6366F1]/40">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  </div>

                  {/* Lead msg 2 */}
                  <div className="flex items-end gap-2">
                    <img
                      src="/images/demo-avatars/lead-1.jpg"
                      alt=""
                      className="h-6 w-6 rounded-full object-cover"
                    />
                    <div className="max-w-[72%] rounded-2xl rounded-bl-sm border border-white/[0.06] bg-white/[0.05] px-3.5 py-2 text-[11.5px] leading-relaxed text-white/90">
                      <p>{t.msg3}</p>
                      <span className="mt-1 block text-right text-[9.5px] text-white/40">
                        14:21
                      </span>
                    </div>
                  </div>

                  {/* AI reply 2 */}
                  <div className="flex items-end justify-end gap-2">
                    <div className="max-w-[76%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#2563EB] to-[#4F46E5] px-3.5 py-2 text-[11.5px] leading-relaxed text-white shadow-sm">
                      <p className="mb-0.5 flex items-center gap-1 text-[9.5px] font-medium text-white/80">
                        <Bot className="h-2.5 w-2.5" /> Flowik AI
                      </p>
                      <p>{t.msg4}</p>
                      <span className="mt-1 flex items-center justify-end gap-1 text-[9.5px] text-white/75">
                        14:22 <CheckCheck className="h-3 w-3 text-[#7DD3FC]" />
                      </span>
                    </div>
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#4F46E5]/30 text-[#A5B4FC] ring-1 ring-[#6366F1]/40">
                      <Bot className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>

                {/* Static Composer Bar */}
                <div className="border-t border-white/[0.07] px-3 py-2.5">
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                    <Paperclip className="h-3.5 w-3.5 text-white/40" />
                    <span className="flex-1 truncate text-[11.5px] text-white/35">
                      {t.composer}
                    </span>
                    <Mic className="h-3.5 w-3.5 text-white/45" />
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2563EB] text-white">
                      <Send className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Details Panel */}
              <aside className="hidden min-h-0 flex-col border-l border-white/[0.07] bg-[#0B0D12]/60 p-4 lg:flex">
                <div className="flex flex-col items-center border-b border-white/[0.07] pb-4 text-center">
                  <div className="relative">
                    <img
                      src="/images/demo-avatars/lead-1.jpg"
                      alt="Mariana Costa"
                      className="h-14 w-14 rounded-full object-cover ring-2 ring-white/15"
                    />
                    <ChannelDot channel="whatsapp" />
                  </div>
                  <p className="mt-2.5 text-[13px] font-semibold text-white">
                    Mariana Costa
                  </p>
                  <p className="text-[11px] text-white/45">+55 41 99812-4033</p>
                  <div className="mt-2 flex items-center gap-1">
                    <span className="rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-medium text-[#34D399]">
                      {t.tempHot}
                    </span>
                    <span className="rounded-full bg-[#3B82F6]/15 px-2 py-0.5 text-[10px] font-medium text-[#93C5FD]">
                      {t.stageQual}
                    </span>
                  </div>
                </div>

                <div className="mt-4 space-y-3 text-[11px]">
                  <p className="font-semibold uppercase tracking-wider text-white/40 text-[10px]">
                    {t.leadDetails}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-white/45">{t.channelLabel}</span>
                    <span className="font-medium text-white">WhatsApp</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/45">{t.originLabel}</span>
                    <span className="font-medium text-white">Instagram Ads</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/45">{t.stageLabel}</span>
                    <span className="font-medium text-[#34D399]">{t.stageQual}</span>
                  </div>

                  <div className="pt-2">
                    <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                      <Tag className="h-3 w-3" /> {t.tagsLabel}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/75">
                        Professional
                      </span>
                      <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/75">
                        Demo 15:00
                      </span>
                      <span className="rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/75">
                        Google Calendar
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl border border-[#6366F1]/25 bg-[#6366F1]/10 p-3">
                    <p className="mb-1 flex items-center gap-1 text-[10.5px] font-semibold text-[#A5B4FC]">
                      <Sparkles className="h-3 w-3" /> {t.summaryTitle}
                    </p>
                    <p className="text-[10.5px] leading-relaxed text-white/75">
                      {t.summaryBody}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-[10px] text-white/60">
                    <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    <span>Google Calendar & Sheets synced</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
