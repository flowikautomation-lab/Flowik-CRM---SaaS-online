"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Bot,
  Calendar,
  Check,
  ExternalLink,
  Kanban,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Plug,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Target,
  Users,
} from "lucide-react";

interface IntegrationCardPreview {
  id: string;
  name: string;
  desc: string;
  account?: string;
  connected: boolean;
  logo: React.ReactNode;
}

const SIDEBAR_ICONS = [
  { icon: LayoutDashboard, active: false },
  { icon: MessageSquare, active: false },
  { icon: Target, active: false },
  { icon: Mail, active: false },
  { icon: Users, active: false },
  { icon: Kanban, active: false },
  { icon: Calendar, active: false },
  { icon: Bot, active: false },
  { icon: Repeat, active: false },
  { icon: Activity, active: false },
  { icon: Plug, active: true },
  { icon: BarChart3, active: false },
  { icon: Settings, active: false },
];

const CARDS: IntegrationCardPreview[] = [
  {
    id: "gcal",
    name: "Google Calendar",
    desc: "Sincronize agendamentos comerciais e disponibilidade de reuniões em tempo real.",
    account: "comercial@suaempresa.com",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="4" y="4" width="28" height="28" rx="6" fill="#FFFFFF" />
        <path d="M26 4H10a6 6 0 0 0-6 6v4h28v-4a6 6 0 0 0-6-6Z" fill="#4285F4" />
        <path d="M26 32h4a2 2 0 0 0 2-2v-4h-6v6Z" fill="#EA4335" />
        <path d="M4 26v4a2 2 0 0 0 2 2h4v-6H4Z" fill="#34A853" />
        <path d="M10 32h16v-6H10v6Z" fill="#FBBC04" />
        <text x="18" y="23.5" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1A73E8">
          31
        </text>
      </svg>
    ),
  },
  {
    id: "gsheets",
    name: "Google Sheets",
    desc: "Consulte estoque, tabelas de preços e registre vendas direto nas suas planilhas.",
    account: "comercial@suaempresa.com",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="6" y="3" width="24" height="30" rx="4" fill="#0F9D58" />
        <path d="M22 3l8 8h-6a2 2 0 0 1-2-2V3Z" fill="#87CEAC" />
        <rect x="11" y="15" width="14" height="2.2" rx="1" fill="#FFFFFF" />
        <rect x="11" y="20" width="14" height="2.2" rx="1" fill="#FFFFFF" />
        <rect x="11" y="25" width="14" height="2.2" rx="1" fill="#FFFFFF" />
        <rect x="17" y="15" width="2" height="12.2" fill="#0F9D58" />
      </svg>
    ),
  },
  {
    id: "gmb",
    name: "Google Meu Negócio",
    desc: "Gerencie avaliações reais, acompanhe nota média e responda clientes com IA.",
    account: "Unidade Matriz · 4.9★",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="4" y="5" width="28" height="26" rx="6" fill="#4285F4" />
        <path d="M4 13h28l-2.5-6.5A2 2 0 0 0 27.6 5H8.4a2 2 0 0 0-1.9 1.5L4 13Z" fill="#7BAAF7" />
        <circle cx="18" cy="22" r="5" fill="#FFFFFF" />
        <path d="M18 19.5v2.5h2.5" stroke="#4285F4" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: "email",
    name: "E-mail & Gmail",
    desc: "Conecte Gmail ou domínio próprio (SPF/DKIM) para campanhas e respostas por IA.",
    account: "contato@suaempresa.com",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="4" y="7" width="28" height="22" rx="4" fill="#FFFFFF" />
        <path d="M4 11l14 9 14-9" stroke="#EA4335" strokeWidth="3.2" fill="none" />
        <path d="M4 11v14a4 4 0 0 0 4 4h1V14L4 11Z" fill="#4285F4" />
        <path d="M32 11v14a4 4 0 0 1-4 4h-1V14l5-3Z" fill="#34A853" />
      </svg>
    ),
  },
  {
    id: "whatsapp",
    name: "WhatsApp",
    desc: "Conecte múltiplos números via QR Code, nomeie aparelhos e distribua para equipes.",
    account: "2 números ativos",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="3" y="3" width="30" height="30" rx="8" fill="#25D366" />
        <path
          d="M18 9.5a8.5 8.5 0 0 0-7.4 12.7l-1 3.8 3.9-1A8.5 8.5 0 1 0 18 9.5Zm4.7 11.9c-.2.6-1.1 1.1-1.6 1.2-.4.1-.9.1-1.5-.1-.4-.1-.9-.3-1.5-.6-2.6-1.1-4.3-3.8-4.4-4-.1-.2-1-1.4-1-2.6s.6-1.8.9-2.1c.2-.2.5-.3.7-.3h.5c.2 0 .4-.1.6.4l.8 1.9c.1.2.1.4 0 .6l-.4.6c-.1.2-.2.3-.1.5.2.3.7 1.2 1.6 1.9 1.1.9 1.9 1.2 2.2 1.3.2.1.4.1.5-.1l.7-.8c.2-.2.4-.2.6-.1l1.8.9c.2.1.4.2.4.3.1.2.1.8-.1 1.4Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: "notion",
    name: "Notion",
    desc: "Sincronize bases de conhecimento, playbooks comerciais e notas de atendimento.",
    connected: false,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="4" y="4" width="28" height="28" rx="6" fill="#FFFFFF" />
        <path d="M12 11h3.2l6.2 9.4V11H24v14h-3l-6.4-9.6V25H12V11Z" fill="#111111" />
      </svg>
    ),
  },
  {
    id: "facebook",
    name: "Meta Facebook",
    desc: "Atenda Messenger, responda comentários e conecte campanhas do Meta Ads em 1 clique.",
    account: "Meta Business Partner",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <rect x="3" y="3" width="30" height="30" rx="8" fill="#1877F2" />
        <path
          d="M20.2 28v-8.8h3l.5-3.5h-3.5v-2.2c0-1 .3-1.7 1.8-1.7h1.9V8.7c-.3 0-1.5-.1-2.8-.1-2.8 0-4.7 1.7-4.7 4.8v2.3h-3.1v3.5h3.1V28h3.8Z"
          fill="#FFFFFF"
        />
      </svg>
    ),
  },
  {
    id: "instagram",
    name: "Meta Instagram",
    desc: "Automatize Direct, comentários em Reels, Lives e boas-vindas a novos seguidores.",
    account: "@suaempresa",
    connected: true,
    logo: (
      <svg viewBox="0 0 36 36" className="w-7 h-7" aria-hidden="true">
        <defs>
          <linearGradient id="igShowcaseGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FD5949" />
            <stop offset="50%" stopColor="#D6249F" />
            <stop offset="100%" stopColor="#285AEB" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="30" height="30" rx="8" fill="url(#igShowcaseGrad)" />
        <rect
          x="9.5"
          y="9.5"
          width="17"
          height="17"
          rx="5"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          fill="none"
        />
        <circle cx="18" cy="18" r="4" stroke="#FFFFFF" strokeWidth="2.2" fill="none" />
        <circle cx="23.2" cy="12.8" r="1.3" fill="#FFFFFF" />
      </svg>
    ),
  },
];

export function FlowikIntegrationsShowcase() {
  return (
    <div className="relative mx-auto max-w-[1160px] select-none pointer-events-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-8 -bottom-6 rounded-[36px] bg-gradient-to-b from-[#6366F1]/20 via-[#8B5CF6]/10 to-transparent blur-3xl opacity-75"
      />

      <div className="relative rounded-[22px] border border-white/[0.12] bg-[#0B0C12] shadow-[0_32px_100px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Top window chrome */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.08] bg-[#0F1119]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]/80" />
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#090A10] px-3 py-1 text-[11px] text-zinc-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>flowik.online/crm/integracoes</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            5 apps sincronizados
          </div>
        </div>

        {/* App shell: collapsed icon rail + Integrations hub */}
        <div className="flex min-h-[520px] bg-[#0C0D14]">
          {/* Collapsed Icon Sidebar */}
          <aside className="hidden sm:flex w-14 shrink-0 flex-col items-center justify-between py-3.5 border-r border-white/[0.07] bg-[#090A10]">
            <div className="flex flex-col items-center gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/[0.1] flex items-center justify-center mb-2">
                <img
                  src="/crm/flowik-mark.svg"
                  alt="Flowik"
                  className="h-4 w-auto object-contain"
                />
              </div>
              {SIDEBAR_ICONS.map((entry, idx) => {
                const Icon = entry.icon;
                return (
                  <div
                    key={idx}
                    className={`w-9 h-8 rounded-lg flex items-center justify-center ${
                      entry.active
                        ? "bg-white text-[#090A10] shadow-sm"
                        : "text-zinc-500"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                );
              })}
            </div>
            <div className="w-7 h-7 rounded-full bg-[#6366F1]/25 border border-[#8B5CF6]/40 flex items-center justify-center text-[10px] font-bold text-white">
              FL
            </div>
          </aside>

          {/* Main Integrations Content */}
          <div className="flex-1 p-5 sm:p-7 space-y-5 text-left">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
                  Integrações
                </h3>
                <p className="text-xs text-zinc-400">
                  Conecte canais, agendas, planilhas e anúncios com 1 clique no Flowik CRM
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#09090B] px-3.5 py-2 text-xs font-semibold">
                <span>+ Nova integração</span>
              </div>
            </div>

            {/* Filter tabs + Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
              <div className="flex items-center gap-4 text-xs">
                <span className="font-semibold text-white pb-2 border-b-2 border-[#8B5CF6]">
                  Todos os apps <span className="ml-1 text-zinc-400">13</span>
                </span>
                <span className="text-zinc-400 pb-2">
                  Conectados <span className="ml-1 text-emerald-400 font-semibold">5</span>
                </span>
                <span className="text-zinc-500 pb-2 hidden sm:inline">
                  Disponíveis <span className="ml-1">8</span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-400 w-44 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-zinc-500" />
                  <span>Buscar integrações...</span>
                </div>
                <div className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-300">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filtrar
                </div>
              </div>
            </div>

            {/* Meta 1-click Banner */}
            <div className="rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-r from-[#6366F1]/12 via-[#EC4899]/10 to-[#0B0C12] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center -space-x-1.5 shrink-0">
                  <span className="w-8 h-8 rounded-xl bg-[#0084FF] flex items-center justify-center text-white text-xs font-bold ring-2 ring-[#0C0D14]">
                    f
                  </span>
                  <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] flex items-center justify-center text-white text-[11px] font-bold ring-2 ring-[#0C0D14]">
                    IG
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    Conecte Facebook Messenger, Instagram Direct e Meta Ads em 1 clique
                  </p>
                  <p className="text-[11px] text-zinc-400 truncate">
                    OAuth oficial Meta Business Partner — sem colar tokens manuais
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="rounded-lg bg-white text-[#09090B] px-2.5 py-1.5 text-[11px] font-semibold">
                  Instagram conectado
                </span>
                <span className="rounded-lg border border-white/[0.14] bg-white/[0.05] text-zinc-200 px-2.5 py-1.5 text-[11px] font-medium">
                  Facebook + Meta Ads
                </span>
              </div>
            </div>

            {/* Integration Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {CARDS.map((card) => (
                <div
                  key={card.id}
                  className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 ${
                    card.connected
                      ? "border-emerald-500/25 bg-[#11131D]"
                      : "border-white/[0.08] bg-[#0F1119]"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl border border-white/[0.09] bg-white/[0.04] flex items-center justify-center">
                        {card.logo}
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white">{card.name}</p>
                      <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2 mt-0.5">
                        {card.desc}
                      </p>
                      {card.account && (
                        <p className="text-[10px] text-zinc-500 truncate mt-1">{card.account}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                    {card.connected ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2 py-1 text-[10.5px] font-semibold text-emerald-300">
                        <Check className="w-3 h-3" />
                        Conectado
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-lg border border-white/[0.12] bg-white/[0.03] px-2.5 py-1 text-[10.5px] font-medium text-zinc-300">
                        Conectar
                      </span>
                    )}
                    <div
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center ${
                        card.connected ? "bg-emerald-500 justify-end" : "bg-white/[0.12] justify-start"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
