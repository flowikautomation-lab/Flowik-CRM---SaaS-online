"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  Inbox,
  Kanban,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Repeat,
  Share2,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Target,
  TrendingUp,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

type SceneId = "inbox" | "offers" | "followup" | "bi";

const SCENE_DURATION_MS = 6200;

interface DemoCopy {
  liveBadge: string;
  playLabel: string;
  pauseLabel: string;
  workspaceName: string;
  scenes: Array<{
    id: SceneId;
    label: string;
    shortLabel: string;
  }>;
  sidebar: Array<{
    id: string;
    label: string;
    activeOn: SceneId;
    badge?: string;
  }>;
  inbox: {
    header: string;
    channelFilter: string;
    leadName: string;
    leadChannel: string;
    leadMsg1: string;
    leadMsg2: string;
    aiTyping: string;
    aiReply1: string;
    aiReply2: string;
    scoreBadge: string;
    stageLabel: string;
    stageValue: string;
    calendarLabel: string;
    calendarValue: string;
    speedBadge: string;
    channels: Array<{ name: string; count: string; color: string }>;
  };
  offers: {
    header: string;
    metaBadge: string;
    subtitle: string;
    nodes: Array<{ label: string; count: string; live: number; rate: string }>;
    metrics: Array<{ label: string; value: string }>;
    liveTicker: string;
  };
  followup: {
    header: string;
    subtitle: string;
    cards: Array<{ title: string; tag: string; detail: string; status: string; tone: "emerald" | "violet" | "amber" }>;
    assistantTitle: string;
    assistantPrompt: string;
    allowBtn: string;
    denyBtn: string;
  };
  bi: {
    header: string;
    subtitle: string;
    kpis: Array<{ label: string; value: string; delta: string }>;
    hoursTitle: string;
    businessLabel: string;
    afterLabel: string;
    roiLabel: string;
    roiValue: string;
    roiSub: string;
  };
}

function getDemoCopy(locale: "pt-BR" | "es" | "en"): DemoCopy {
  if (locale === "en") {
    return {
      liveBadge: "Live product showcase · Flowik CRM",
      playLabel: "Play",
      pauseLabel: "Pause",
      workspaceName: "Flowik Workspace",
      scenes: [
        { id: "inbox", label: "24/7 Multichannel AI", shortLabel: "Inbox" },
        { id: "offers", label: "Neural Funnel & Meta Ads", shortLabel: "Offers" },
        { id: "followup", label: "Follow-Up 24h/48h & Flowy", shortLabel: "Post-sale" },
        { id: "bi", label: "Commercial BI & ROI", shortLabel: "BI & ROI" },
      ],
      sidebar: [
        { id: "inbox", label: "Inbox", activeOn: "inbox", badge: "12" },
        { id: "offers", label: "Offers", activeOn: "offers", badge: "LIVE" },
        { id: "emails", label: "Emails", activeOn: "followup" },
        { id: "leads", label: "Leads", activeOn: "inbox" },
        { id: "pipeline", label: "Pipeline", activeOn: "offers" },
        { id: "agenda", label: "Calendar", activeOn: "inbox" },
        { id: "followup", label: "FollowUp", activeOn: "followup" },
        { id: "social", label: "Social Auto", activeOn: "offers" },
        { id: "assistant", label: "Flowy AI", activeOn: "followup" },
        { id: "reports", label: "Reports", activeOn: "bi" },
      ],
      inbox: {
        header: "Unified Inbox · WhatsApp, Instagram & Facebook",
        channelFilter: "All channels",
        leadName: "Mariana Costa",
        leadChannel: "WhatsApp · Meta Ad",
        leadMsg1: "Hi! I saw your offer on Instagram.",
        leadMsg2: "Can your AI qualify leads on WhatsApp and book on Google Calendar?",
        aiTyping: "AI Agent replying in 3s...",
        aiReply1: "Hi Mariana! Yes — I answer WhatsApp, Instagram and Facebook 24/7 in seconds.",
        aiReply2: "I checked your team's calendar: tomorrow at 10:00 AM is open. Should I reserve it?",
        scoreBadge: "Hot Lead · 94/100",
        stageLabel: "Qualification Stage",
        stageValue: "Ready to Book",
        calendarLabel: "Google Calendar",
        calendarValue: "Tomorrow · 10:00 AM",
        speedBadge: "Replied in 3.2s",
        channels: [
          { name: "WhatsApp", count: "48", color: "bg-emerald-400" },
          { name: "Instagram", count: "23", color: "bg-fuchsia-400" },
          { name: "Facebook", count: "14", color: "bg-sky-400" },
        ],
      },
      offers: {
        header: "Offers & Neural Timeline · Meta Ads",
        metaBadge: "Meta Ads connected",
        subtitle: "Real-time attribution from ad click to closed sale",
        nodes: [
          { label: "Active Ad", count: "1,480", live: 14, rate: "100%" },
          { label: "Viewed VSL", count: "890", live: 8, rate: "60%" },
          { label: "Lead Form", count: "312", live: 4, rate: "35%" },
          { label: "Checkout", count: "118", live: 2, rate: "38%" },
          { label: "Sale", count: "64", live: 1, rate: "54%" },
        ],
        metrics: [
          { label: "Active visitors now", value: "29" },
          { label: "Qualified via AI", value: "284" },
          { label: "Auto Pixel & CAPI", value: "Active" },
        ],
        liveTicker: "Lead from Campaign #04 moved: Lead Form → Checkout · 2s ago",
      },
      followup: {
        header: "Post-sale, 24h/48h Follow-Up & Flowy AI",
        subtitle: "Automatic recovery and smart reminders with human approval",
        cards: [
          {
            title: "24h Follow-Up dispatched",
            tag: "Automatic",
            detail: "Personalized WhatsApp check-in sent to Rafael Oliveira",
            status: "Replied in 6 min",
            tone: "emerald",
          },
          {
            title: "48h Follow-Up scheduled",
            tag: "Queue",
            detail: "Quiet proposal detected — warm follow-up queued for 09:30",
            status: "Waiting window",
            tone: "violet",
          },
          {
            title: "Smart handoff (Activities)",
            tag: "Human help",
            detail: "Enterprise contract exception flagged for manager review",
            status: "1-click takeover",
            tone: "amber",
          },
        ],
        assistantTitle: "Flowy AI · CRM Copilot",
        assistantPrompt: "I spotted 7 hot leads waiting after 6 PM. Enable after-hours greeting + 24h follow-up?",
        allowBtn: "Allow",
        denyBtn: "Not now",
      },
      bi: {
        header: "Commercial BI & Operation ROI",
        subtitle: "Real-time visibility across business hours, after hours, and team output",
        kpis: [
          { label: "Avg. first reply", value: "3.8s", delta: "-92%" },
          { label: "Leads qualified / mo", value: "1,284", delta: "+3.1x" },
          { label: "After-hours captured", value: "41%", delta: "+28%" },
        ],
        hoursTitle: "Customer demand: Business hours vs After hours",
        businessLabel: "Business hours (08h–18h)",
        afterLabel: "After hours (AI 24/7)",
        roiLabel: "Estimated Monthly ROI",
        roiValue: "8.4x",
        roiSub: "Revenue protected by instant 24/7 qualification",
      },
    };
  }

  if (locale === "es") {
    return {
      liveBadge: "Demostración animada · Flowik CRM",
      playLabel: "Reproducir",
      pauseLabel: "Pausar",
      workspaceName: "Flowik Workspace",
      scenes: [
        { id: "inbox", label: "IA Multicanal 24/7", shortLabel: "Inbox" },
        { id: "offers", label: "Embudo Neural Meta Ads", shortLabel: "Ofertas" },
        { id: "followup", label: "Follow-Up 24h/48h & Flowy", shortLabel: "Postventa" },
        { id: "bi", label: "BI Comercial & ROI", shortLabel: "BI & ROI" },
      ],
      sidebar: [
        { id: "inbox", label: "Inbox", activeOn: "inbox", badge: "12" },
        { id: "offers", label: "Ofertas", activeOn: "offers", badge: "LIVE" },
        { id: "emails", label: "E-mails", activeOn: "followup" },
        { id: "leads", label: "Leads", activeOn: "inbox" },
        { id: "pipeline", label: "Pipeline", activeOn: "offers" },
        { id: "agenda", label: "Agenda", activeOn: "inbox" },
        { id: "followup", label: "FollowUp", activeOn: "followup" },
        { id: "social", label: "Social Auto", activeOn: "offers" },
        { id: "assistant", label: "Flowy AI", activeOn: "followup" },
        { id: "reports", label: "Reportes", activeOn: "bi" },
      ],
      inbox: {
        header: "Inbox Unificado · WhatsApp, Instagram y Facebook",
        channelFilter: "Todos los canales",
        leadName: "Mariana Costa",
        leadChannel: "WhatsApp · Anuncio Meta",
        leadMsg1: "¡Hola! Vi su oferta en Instagram.",
        leadMsg2: "¿Su IA califica leads en WhatsApp y agenda en Google Calendar?",
        aiTyping: "Agente IA respondiendo en 3s...",
        aiReply1: "¡Hola Mariana! Sí, atiendo WhatsApp, Instagram y Facebook 24/7 en segundos.",
        aiReply2: "Revisé la agenda del equipo: mañana a las 10:00 está libre. ¿La reservo?",
        scoreBadge: "Lead Caliente · 94/100",
        stageLabel: "Etapa de Calificación",
        stageValue: "Listo para Reunión",
        calendarLabel: "Google Calendar",
        calendarValue: "Mañana · 10:00",
        speedBadge: "Respondido en 3.2s",
        channels: [
          { name: "WhatsApp", count: "48", color: "bg-emerald-400" },
          { name: "Instagram", count: "23", color: "bg-fuchsia-400" },
          { name: "Facebook", count: "14", color: "bg-sky-400" },
        ],
      },
      offers: {
        header: "Ofertas & Línea de Tiempo Neural · Meta Ads",
        metaBadge: "Meta Ads conectado",
        subtitle: "Atribución en tiempo real desde el clic en el anuncio hasta la venta",
        nodes: [
          { label: "Anuncio", count: "1.480", live: 14, rate: "100%" },
          { label: "Vio VSL", count: "890", live: 8, rate: "60%" },
          { label: "Formulario", count: "312", live: 4, rate: "35%" },
          { label: "Checkout", count: "118", live: 2, rate: "38%" },
          { label: "Venta", count: "64", live: 1, rate: "54%" },
        ],
        metrics: [
          { label: "Visitantes en vivo", value: "29" },
          { label: "Calificados por IA", value: "284" },
          { label: "Pixel & CAPI", value: "Activo" },
        ],
        liveTicker: "Lead de Campaña #04 avanzó: Formulario → Checkout · hace 2s",
      },
      followup: {
        header: "Postventa, Follow-Up 24h/48h & Flowy AI",
        subtitle: "Recuperación automática y recordatorios con aprobación humana",
        cards: [
          {
            title: "Follow-Up 24h enviado",
            tag: "Automático",
            detail: "Seguimiento personalizado en WhatsApp para Rafael Oliveira",
            status: "Respondió en 6 min",
            tone: "emerald",
          },
          {
            title: "Follow-Up 48h programado",
            tag: "Cola",
            detail: "Propuesta inactiva detectada — recontacto a las 09:30",
            status: "Esperando ventana",
            tone: "violet",
          },
          {
            title: "Traspaso inteligente (Activities)",
            tag: "Soporte",
            detail: "Condición especial marcada para revisión del gerente",
            status: "Tomar en 1 clic",
            tone: "amber",
          },
        ],
        assistantTitle: "Flowy AI · Copiloto del CRM",
        assistantPrompt: "Detecté 7 leads calientes tras las 18:00. ¿Activar saludo nocturno + follow-up 24h?",
        allowBtn: "Permitir",
        denyBtn: "Ahora no",
      },
      bi: {
        header: "BI Comercial & ROI de la Operación",
        subtitle: "Visibilidad real entre horario comercial, nocturno y equipo",
        kpis: [
          { label: "1ª respuesta media", value: "3.8s", delta: "-92%" },
          { label: "Leads calificados / mes", value: "1.284", delta: "+3.1x" },
          { label: "Captados fuera de hora", value: "41%", delta: "+28%" },
        ],
        hoursTitle: "Demanda: Horario comercial vs Fuera de horario",
        businessLabel: "Horario comercial (08h–18h)",
        afterLabel: "Fuera de horario (IA 24/7)",
        roiLabel: "ROI Mensual Estimado",
        roiValue: "8.4x",
        roiSub: "Ingresos protegidos por atención 24/7",
      },
    };
  }

  return {
    liveBadge: "Demonstração animada · Flowik CRM",
    playLabel: "Reproduzir",
    pauseLabel: "Pausar",
    workspaceName: "Flowik Workspace",
    scenes: [
      { id: "inbox", label: "Atendimento IA 24/7", shortLabel: "Inbox" },
      { id: "offers", label: "Ofertas & Funil Neural", shortLabel: "Ofertas" },
      { id: "followup", label: "Pós-venda & Follow-Up", shortLabel: "Pós-venda" },
      { id: "bi", label: "BI Comercial & ROI", shortLabel: "BI & ROI" },
    ],
    sidebar: [
      { id: "inbox", label: "Inbox", activeOn: "inbox", badge: "12" },
      { id: "offers", label: "Ofertas", activeOn: "offers", badge: "AO VIVO" },
      { id: "emails", label: "E-mails", activeOn: "followup" },
      { id: "leads", label: "Leads", activeOn: "inbox" },
      { id: "pipeline", label: "Pipeline", activeOn: "offers" },
      { id: "agenda", label: "Agenda", activeOn: "inbox" },
      { id: "followup", label: "FollowUp", activeOn: "followup" },
      { id: "social", label: "Automações", activeOn: "offers" },
      { id: "assistant", label: "Flowy AI", activeOn: "followup" },
      { id: "reports", label: "Relatórios", activeOn: "bi" },
    ],
    inbox: {
      header: "Inbox Unificado · WhatsApp, Instagram e Facebook",
      channelFilter: "Todos os canais",
      leadName: "Mariana Costa",
      leadChannel: "WhatsApp · Anúncio Meta Ads",
      leadMsg1: "Oi! Vi o anúncio de vocês no Instagram.",
      leadMsg2: "A IA qualifica os leads no WhatsApp e já agenda no Google Calendar?",
      aiTyping: "Agente de IA respondendo em 3s...",
      aiReply1: "Oi, Mariana! Sim — atendo WhatsApp, Instagram e Facebook 24h por dia em segundos.",
      aiReply2: "Consultei a agenda da equipe: amanhã às 10:00 está livre. Posso confirmar pra você?",
      scoreBadge: "Lead Quente · 94/100",
      stageLabel: "Etapa de Qualificação",
      stageValue: "Pronto para Reunião",
      calendarLabel: "Google Calendar",
      calendarValue: "Amanhã · 10:00",
      speedBadge: "Respondido em 3,2s",
      channels: [
        { name: "WhatsApp", count: "48", color: "bg-emerald-400" },
        { name: "Instagram", count: "23", color: "bg-fuchsia-400" },
        { name: "Facebook", count: "14", color: "bg-sky-400" },
      ],
    },
    offers: {
      header: "Ofertas & Linha do Tempo Neural · Meta Ads",
      metaBadge: "Meta Ads conectado",
      subtitle: "Rastreamento ao vivo desde o clique no anúncio até a venda",
      nodes: [
        { label: "Anúncio", count: "1.480", live: 14, rate: "100%" },
        { label: "Viu a VSL", count: "890", live: 8, rate: "60%" },
        { label: "Formulário", count: "312", live: 4, rate: "35%" },
        { label: "Checkout", count: "118", live: 2, rate: "38%" },
        { label: "Venda", count: "64", live: 1, rate: "54%" },
      ],
      metrics: [
        { label: "Visitantes ao vivo", value: "29" },
        { label: "Qualificados pela IA", value: "284" },
        { label: "Pixel & CAPI", value: "Ativo" },
      ],
      liveTicker: "Lead da Campanha #04 avançou: Formulário → Checkout · há 2s",
    },
    followup: {
      header: "Pós-atendimento, Follow-Up 24h/48h & Flowy AI",
      subtitle: "Reativação automática e lembretes com aprovação do gestor",
      cards: [
        {
          title: "Follow-Up 24h enviado",
          tag: "Automático",
          detail: "Mensagem personalizada enviada no WhatsApp para Rafael Oliveira",
          status: "Respondeu em 6 min",
          tone: "emerald",
        },
        {
          title: "Follow-Up 48h agendado",
          tag: "Fila IA",
          detail: "Orçamento sem resposta detectado — disparo às 09:30",
          status: "Aguardando janela",
          tone: "violet",
        },
        {
          title: "Transbordo inteligente (Activities)",
          tag: "Apoio humano",
          detail: "Exceção comercial enviada para o gestor assumir em 1 clique",
          status: "Ação imediata",
          tone: "amber",
        },
      ],
      assistantTitle: "Flowy AI · Copiloto do CRM",
      assistantPrompt: "Identifiquei 7 leads quentes após 18h. Ativar resposta noturna + follow-up 24h?",
      allowBtn: "Permitir",
      denyBtn: "Não quero",
    },
    bi: {
      header: "BI Comercial & ROI da Operação",
      subtitle: "Comparativo real entre horário comercial, fora do expediente e equipe",
      kpis: [
        { label: "1ª resposta média", value: "3,8s", delta: "-92%" },
        { label: "Leads qualificados / mês", value: "1.284", delta: "+3,1x" },
        { label: "Atendidos fora do horário", value: "41%", delta: "+28%" },
      ],
      hoursTitle: "Procura: Horário comercial vs Fora do expediente",
      businessLabel: "Horário comercial (08h às 18h)",
      afterLabel: "Fora do expediente (IA 24h)",
      roiLabel: "ROI Mensal Estimado",
      roiValue: "8,4x",
      roiSub: "Retorno com atendimento rápido e pós-venda ativo",
    },
  };
}

const SIDEBAR_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  inbox: Inbox,
  offers: Target,
  emails: Mail,
  leads: Users,
  pipeline: Kanban,
  agenda: Calendar,
  followup: Repeat,
  social: Share2,
  assistant: Bot,
  reports: BarChart3,
};

export function FlowikCrmDemoReel({ compact = false }: { compact?: boolean }) {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const copy = useMemo(() => getDemoCopy(locale), [locale]);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const activeScene = copy.scenes[sceneIdx];

  useEffect(() => {
    if (paused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % copy.scenes.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [paused, prefersReducedMotion, copy.scenes.length]);

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="relative rounded-2xl border border-white/[0.13] bg-[#09090D] shadow-[0_32px_96px_rgba(0,0,0,0.95)] overflow-hidden text-left">
      {/* Top window chrome + silent video controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 border-b border-white/[0.08] bg-[#0D0D13]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
            <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300 truncate">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {copy.liveBadge}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {copy.scenes.map((scene, idx) => {
            const isActive = idx === sceneIdx;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => setSceneIdx(idx)}
                className={`relative px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap overflow-hidden ${
                  isActive
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white bg-white/[0.04]"
                }`}
              >
                <span className="sm:hidden">{scene.shortLabel}</span>
                <span className="hidden sm:inline">{scene.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? copy.playLabel : copy.pauseLabel}
            className="ml-1 inline-flex items-center justify-center w-6 h-6 rounded-md border border-white/[0.12] bg-white/[0.04] text-zinc-300 hover:text-white cursor-pointer shrink-0"
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Silent video progress bar */}
      <div className="h-[2px] w-full bg-white/[0.05] overflow-hidden">
        {!paused && !prefersReducedMotion ? (
          <motion.div
            key={`${activeScene.id}-${sceneIdx}`}
            initial={{ width: "0%" }}
            animate={{ width: "100%" }}
            transition={{ duration: SCENE_DURATION_MS / 1000, ease: "linear" }}
            className="h-full bg-gradient-to-r from-[#7C3AED] via-[#A78BFA] to-[#34D399]"
          />
        ) : (
          <div className="h-full w-1/3 bg-gradient-to-r from-[#7C3AED] to-[#34D399]" />
        )}
      </div>

      {/* Authentic Flowik CRM shell */}
      <div className={`grid grid-cols-1 lg:grid-cols-12 ${compact ? "min-h-[360px]" : "min-h-[430px] sm:min-h-[460px]"}`}>
        {/* Left CRM Sidebar matching real Flowik navigation */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col justify-between border-r border-white/[0.08] bg-[#08080C] p-3">
          <div>
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-[#111118] px-2.5 py-2 mb-3">
              <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                F
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white truncate">{copy.workspaceName}</p>
                <p className="text-[9px] text-emerald-400 font-mono">IA 24/7 online</p>
              </div>
            </div>

            <div className="space-y-0.5 text-[11px]">
              {copy.sidebar.map((item) => {
                const Icon = SIDEBAR_ICONS[item.id] ?? SlidersHorizontal;
                const isActive = item.activeOn === activeScene.id && (
                  (activeScene.id === "inbox" && item.id === "inbox") ||
                  (activeScene.id === "offers" && item.id === "offers") ||
                  (activeScene.id === "followup" && item.id === "followup") ||
                  (activeScene.id === "bi" && item.id === "reports")
                );
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 transition-colors ${
                      isActive
                        ? "bg-white/[0.10] text-white font-medium"
                        : "text-zinc-500"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                          isActive
                            ? "bg-[#8B5CF6]/25 text-[#E9D5FF]"
                            : "bg-white/[0.05] text-zinc-400"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#101016] p-2">
            <img
              src="/images/flowy/flowy-assistant.png"
              alt="Flowy AI"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold text-white">Flowy AI</p>
              <p className="text-[9px] text-zinc-400 truncate">Multi-tenant RLS</p>
            </div>
          </div>
        </aside>

        {/* Main animated stage */}
        <div className="lg:col-span-9 bg-[#0B0B10] p-4 sm:p-6 flex flex-col justify-between relative overflow-hidden">
          <AnimatePresence mode="wait">
            {activeScene.id === "inbox" && (
              <motion.div
                key="scene-inbox"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease }}
                className="flex flex-col gap-4 h-full justify-between"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {copy.inbox.header}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {copy.inbox.channels.map((ch) => (
                      <span
                        key={ch.name}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-300"
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${ch.color}`} />
                        <span>{ch.name}</span>
                        <span className="font-mono text-zinc-500">{ch.count}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 items-stretch">
                  {/* Live chat thread */}
                  <div className="md:col-span-8 rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3.5 sm:p-4 flex flex-col gap-2.5 justify-between">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                      <div>
                        <p className="text-xs font-semibold text-white">{copy.inbox.leadName}</p>
                        <p className="text-[10px] text-zinc-500">{copy.inbox.leadChannel}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                        <Zap className="w-3 h-3" />
                        {copy.inbox.speedBadge}
                      </span>
                    </div>

                    <div className="space-y-2.5 text-[11px] sm:text-xs flex-1">
                      <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.15, duration: 0.3 }}
                        className="max-w-[85%] rounded-xl rounded-tl-sm bg-white/[0.06] border border-white/[0.08] px-3 py-2 text-zinc-200"
                      >
                        {copy.inbox.leadMsg1}
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.55, duration: 0.3 }}
                        className="max-w-[88%] rounded-xl rounded-tl-sm bg-white/[0.06] border border-white/[0.08] px-3 py-2 text-zinc-200"
                      >
                        {copy.inbox.leadMsg2}
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.05, duration: 0.35 }}
                        className="ml-auto max-w-[88%] rounded-xl rounded-tr-sm bg-[#8B5CF6]/18 border border-[#8B5CF6]/35 px-3 py-2 text-zinc-100"
                      >
                        <span className="inline-flex items-center gap-1 text-[9px] font-mono uppercase text-[#C4B5FD] mb-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          Agente IA
                        </span>
                        <p>{copy.inbox.aiReply1}</p>
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.55, duration: 0.35 }}
                        className="ml-auto max-w-[88%] rounded-xl rounded-tr-sm bg-[#8B5CF6]/18 border border-[#8B5CF6]/35 px-3 py-2 text-zinc-100"
                      >
                        {copy.inbox.aiReply2}
                      </motion.div>
                    </div>
                  </div>

                  {/* Live qualification sidebar */}
                  <div className="md:col-span-4 flex flex-col gap-2.5">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.4, duration: 0.35 }}
                      className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-3"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                        <Flame className="w-3.5 h-3.5" />
                        <span>{copy.inbox.scoreBadge}</span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <motion.div
                          initial={{ width: "0%" }}
                          animate={{ width: "94%" }}
                          transition={{ delay: 0.7, duration: 0.8, ease }}
                          className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                        />
                      </div>
                    </motion.div>

                    <div className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3">
                      <p className="text-[10px] text-zinc-500">{copy.inbox.stageLabel}</p>
                      <p className="text-xs font-semibold text-white mt-0.5">{copy.inbox.stageValue}</p>
                    </div>

                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 1.4, duration: 0.35 }}
                      className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] p-3"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] text-emerald-300 font-medium">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{copy.inbox.calendarLabel}</span>
                      </div>
                      <p className="text-xs font-semibold text-white mt-1">{copy.inbox.calendarValue}</p>
                    </motion.div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeScene.id === "offers" && (
              <motion.div
                key="scene-offers"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease }}
                className="flex flex-col gap-4 h-full justify-between"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div>
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-[#A78BFA]" />
                      <span className="text-xs sm:text-sm font-semibold text-white">
                        {copy.offers.header}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">{copy.offers.subtitle}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {copy.offers.metaBadge}
                  </span>
                </div>

                {/* Neural Timeline Nodes */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 my-auto">
                  {copy.offers.nodes.map((node, i) => (
                    <motion.div
                      key={node.label}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.12, duration: 0.35, ease }}
                      className="relative rounded-xl border border-white/[0.10] bg-[#101018] p-3 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-zinc-400 font-medium truncate">{node.label}</span>
                        <span className="inline-flex items-center gap-1 text-[9px] font-mono text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          {node.live}
                        </span>
                      </div>
                      <p className="text-lg sm:text-xl font-semibold text-white tabular-nums">{node.count}</p>
                      <div className="space-y-1">
                        <div className="h-1 w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <motion.div
                            initial={{ width: "0%" }}
                            animate={{ width: node.rate }}
                            transition={{ delay: 0.3 + i * 0.1, duration: 0.7 }}
                            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#22D3EE]"
                          />
                        </div>
                        <p className="text-[10px] font-mono text-[#C4B5FD]">{node.rate}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {copy.offers.metrics.map((m) => (
                    <div key={m.label} className="rounded-xl border border-white/[0.08] bg-[#0F0F16] p-3">
                      <p className="text-[10px] text-zinc-500">{m.label}</p>
                      <p className="text-sm sm:text-base font-semibold text-white mt-0.5 tabular-nums">{m.value}</p>
                    </div>
                  ))}
                </div>

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.6 }}
                  className="flex items-center gap-2 rounded-lg border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.08] px-3 py-2 text-[11px] text-zinc-200"
                >
                  <Activity className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
                  <span className="truncate">{copy.offers.liveTicker}</span>
                </motion.div>
              </motion.div>
            )}

            {activeScene.id === "followup" && (
              <motion.div
                key="scene-followup"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease }}
                className="flex flex-col gap-4 h-full justify-between"
              >
                <div className="pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <Repeat className="w-4 h-4 text-[#A78BFA]" />
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      {copy.followup.header}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{copy.followup.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {copy.followup.cards.map((card, i) => (
                    <motion.div
                      key={card.title}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.14, duration: 0.35 }}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                        card.tone === "emerald"
                          ? "border-emerald-400/25 bg-emerald-500/[0.06]"
                          : card.tone === "amber"
                          ? "border-amber-400/25 bg-amber-500/[0.06]"
                          : "border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.07]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-zinc-300">{card.tag}</span>
                        <StickyNote className="w-3.5 h-3.5 text-zinc-400" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">{card.title}</p>
                        <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{card.detail}</p>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {card.status}
                      </span>
                    </motion.div>
                  ))}
                </div>

                {/* Flowy AI Assistant Approval Card */}
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5, duration: 0.35 }}
                  className="rounded-xl border border-white/[0.12] bg-[#101018] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/images/flowy/flowy-assistant.png"
                      alt="Flowy AI"
                      className="w-11 h-11 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#C4B5FD]">{copy.followup.assistantTitle}</p>
                      <p className="text-xs text-zinc-200 leading-snug">{copy.followup.assistantPrompt}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-[#09090B]">
                      {copy.followup.allowBtn}
                    </span>
                    <span className="rounded-lg border border-white/[0.12] px-3 py-1.5 text-[11px] text-zinc-300">
                      {copy.followup.denyBtn}
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {activeScene.id === "bi" && (
              <motion.div
                key="scene-bi"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease }}
                className="flex flex-col gap-4 h-full justify-between"
              >
                <div className="pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs sm:text-sm font-semibold text-white">{copy.bi.header}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 mt-0.5">{copy.bi.subtitle}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {copy.bi.kpis.map((kpi, i) => (
                    <motion.div
                      key={kpi.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1, duration: 0.3 }}
                      className="rounded-xl border border-white/[0.09] bg-[#101018] p-3.5"
                    >
                      <p className="text-[10px] text-zinc-400">{kpi.label}</p>
                      <div className="flex items-baseline justify-between gap-2 mt-1">
                        <p className="text-xl font-semibold text-white tabular-nums">{kpi.value}</p>
                        <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-400/20 px-1.5 py-0.5 rounded">
                          {kpi.delta}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 flex-1 items-stretch">
                  <div className="md:col-span-8 rounded-xl border border-white/[0.08] bg-[#0F0F16] p-4 flex flex-col justify-between gap-3">
                    <p className="text-[11px] font-medium text-zinc-300">{copy.bi.hoursTitle}</p>
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                          <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{copy.bi.businessLabel}</span>
                          <span className="font-mono text-white">59%</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                          <motion.div
                            initial={{ width: "0%" }}
                            animate={{ width: "59%" }}
                            transition={{ delay: 0.25, duration: 0.8, ease }}
                            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA]"
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-zinc-400 mb-1">
                          <span className="inline-flex items-center gap-1"><Workflow className="w-3 h-3 text-emerald-400" />{copy.bi.afterLabel}</span>
                          <span className="font-mono text-emerald-300">41%</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                          <motion.div
                            initial={{ width: "0%" }}
                            animate={{ width: "41%" }}
                            transition={{ delay: 0.4, duration: 0.8, ease }}
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-4 rounded-xl border border-emerald-400/25 bg-gradient-to-b from-emerald-500/12 to-[#0F0F16] p-4 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-emerald-300">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>{copy.bi.roiLabel}</span>
                    </div>
                    <p className="text-3xl font-semibold text-white tabular-nums mt-2">{copy.bi.roiValue}</p>
                    <p className="text-[10px] text-zinc-400 leading-relaxed mt-1">{copy.bi.roiSub}</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
