"use client";

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart2,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gauge,
  GitMerge,
  Headphones,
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
  SlidersHorizontal,
  StickyNote,
  Sun,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Workflow,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

type PeriodKey = "90D" | "30D" | "7D" | "24H";
type AttendanceTab = "today" | "pending";
type ConvTab = "all" | "unread" | "ai";
type ViewKey = "dashboard" | "inbox";

interface PeriodStats {
  rangeLabel: string;
  pipeline: string;
  delta: string;
  todayConv: number;
  todayAi: number;
  pendingConv: number;
  pendingAi: number;
  newLeads: number;
  totalLeads: number;
  hot: number;
  warm: number;
  cold: number;
  receivedTotal: number;
  sentTotal: number;
  bars: Array<{ label: string; recv: number; sent: number }>;
  stages: Array<{
    key: string;
    color: string;
    count: number;
    pct: number;
    value: string;
    barPct: number;
  }>;
}

interface RecentConversation {
  id: string;
  initial: string;
  name: string;
  phone: string;
  company: string;
  stage: string;
  preview: string;
  time: string;
  unread?: number;
  aiActive: boolean;
  tags: string[];
  messages: Array<{ from: "lead" | "ai"; text: string; time: string }>;
}

interface DemoCopy {
  dashboardTitle: string;
  dashboardSubtitle: string;
  filterBtn: string;
  groups: {
    principal: string;
    operation: string;
    others: string;
  };
  nav: {
    dashboard: string;
    inbox: string;
    offers: string;
    emails: string;
    leads: string;
    pipeline: string;
    funnel: string;
    calendar: string;
    reminders: string;
    socialAuto: string;
    assistant: string;
    agents: string;
    followup: string;
    flows: string;
    activities: string;
    integrations: string;
    team: string;
    reports: string;
    usage: string;
    settings: string;
  };
  helpCard: {
    title: string;
    body: string;
    button: string;
  };
  cards: {
    pipelineTitle: string;
    pipelineLink: string;
    deltaSuffix: string;
    openFunnel: string;
    openInbox: string;
    attendanceTitle: string;
    attendanceLink: string;
    tabToday: string;
    tabPending: string;
    convToday: string;
    convPending: string;
    aiReplies: string;
    newLeadsPeriod: string;
    qualTitle: string;
    qualLink: string;
    totalLeads: string;
    hot: string;
    warm: string;
    cold: string;
    msgVolumeTitle: string;
    received: string;
    sent: string;
    recentTitle: string;
    recentRange: string;
    tabAll: string;
    tabUnread: string;
    tabAi: string;
    viewAll: string;
    funnelTitle: string;
    funnelMeta: (stages: number, leads: number) => string;
    manageFunnel: string;
    leadSingular: string;
    leadPlural: string;
    stageLabels: {
      newLead: string;
      qualified: string;
      proposal: string;
      won: string;
    };
  };
  inbox: {
    title: string;
    searchPlaceholder: string;
    aiActiveBadge: string;
    aiSender: string;
    takeOver: string;
    composerPlaceholder: string;
    send: string;
    contactDetails: string;
    companyLabel: string;
    pipelineLabel: string;
    stageLabel: string;
    originLabel: string;
    tagsLabel: string;
    backToDashboard: string;
  };
  toggleThemeLabel: string;
  periods: Record<PeriodKey, PeriodStats>;
  conversations: RecentConversation[];
}

function getDemoCopy(locale: "pt-BR" | "es" | "en"): DemoCopy {
  if (locale === "en") {
    return {
      dashboardTitle: "Dashboard",
      dashboardSubtitle: "Overview of support and sales funnel",
      filterBtn: "Filter",
      groups: {
        principal: "MAIN",
        operation: "OPERATION",
        others: "OTHER",
      },
      nav: {
        dashboard: "Dashboard",
        inbox: "Inbox",
        offers: "Offers",
        emails: "Emails",
        leads: "Leads",
        pipeline: "Pipeline",
        funnel: "Funnel",
        calendar: "Calendar",
        reminders: "Reminders",
        socialAuto: "Social Auto",
        assistant: "Assistant",
        agents: "Agents",
        followup: "FollowUp",
        flows: "Flows",
        activities: "Activities",
        integrations: "Integrations",
        team: "Team",
        reports: "Reports",
        usage: "Usage",
        settings: "Settings",
      },
      helpCard: {
        title: "Need help?",
        body: "Chat with a Flowik specialist for live support.",
        button: "Contact support",
      },
      cards: {
        pipelineTitle: "Estimated pipeline",
        pipelineLink: "View funnel",
        deltaSuffix: "in period",
        openFunnel: "Open funnel",
        openInbox: "Open inbox",
        attendanceTitle: "Support",
        attendanceLink: "+ Chats",
        tabToday: "Today",
        tabPending: "Pending",
        convToday: "Chats today",
        convPending: "Open chats",
        aiReplies: "AI replies",
        newLeadsPeriod: "New leads in period",
        qualTitle: "Lead qualification",
        qualLink: "View leads",
        totalLeads: "Total leads",
        hot: "Hot",
        warm: "Warm",
        cold: "Cold",
        msgVolumeTitle: "Message volume",
        received: "Received",
        sent: "Sent",
        recentTitle: "Recent chats",
        recentRange: "Last 30d",
        tabAll: "All",
        tabUnread: "Unread",
        tabAi: "AI active",
        viewAll: "View all",
        funnelTitle: "Funnel distribution",
        funnelMeta: (stages, leads) => `${stages} stages · ${leads} leads`,
        manageFunnel: "Manage funnel",
        leadSingular: "lead",
        leadPlural: "leads",
        stageLabels: {
          newLead: "New Lead",
          qualified: "Qualified",
          proposal: "Proposal sent",
          won: "Closed won",
        },
      },
      inbox: {
        title: "Conversations",
        searchPlaceholder: "Search contact or phone...",
        aiActiveBadge: "AI active",
        aiSender: "AI Assistant",
        takeOver: "Take over chat",
        composerPlaceholder: "Type a message or / for quick replies...",
        send: "Send",
        contactDetails: "Contact details",
        companyLabel: "Company",
        pipelineLabel: "Pipeline & source",
        stageLabel: "Funnel stage",
        originLabel: "Source",
        tagsLabel: "Tags",
        backToDashboard: "Dashboard",
      },
      toggleThemeLabel: "Toggle light or dark preview",
      periods: {
        "90D": {
          rangeLabel: "Sep 20 to Dec 19, 2026",
          pipeline: "$68,400.00",
          delta: "+412.4%",
          todayConv: 74,
          todayAi: 389,
          pendingConv: 9,
          pendingAi: 61,
          newLeads: 48,
          totalLeads: 18,
          hot: 9,
          warm: 6,
          cold: 3,
          receivedTotal: 1284,
          sentTotal: 1142,
          bars: [
            { label: "Oct 1", recv: 48, sent: 42 },
            { label: "Oct 15", recv: 62, sent: 56 },
            { label: "Nov 1", recv: 54, sent: 47 },
            { label: "Nov 15", recv: 78, sent: 69 },
            { label: "Nov 28", recv: 64, sent: 58 },
            { label: "Dec 5", recv: 72, sent: 65 },
            { label: "Dec 12", recv: 68, sent: 60 },
            { label: "Dec 19", recv: 82, sent: 74 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 6, pct: 33, value: "$0.00", barPct: 50 },
            { key: "qualified", color: "#10B981", count: 6, pct: 33, value: "$21,200.00", barPct: 50 },
            { key: "proposal", color: "#F59E0B", count: 3, pct: 17, value: "$18,900.00", barPct: 26 },
            { key: "won", color: "#10B981", count: 3, pct: 17, value: "$28,300.00", barPct: 26 },
          ],
        },
        "30D": {
          rangeLabel: "Nov 19 to Dec 19, 2026",
          pipeline: "$101,500.00",
          delta: "+645.8%",
          todayConv: 28,
          todayAi: 142,
          pendingConv: 4,
          pendingAi: 23,
          newLeads: 16,
          totalLeads: 6,
          hot: 3,
          warm: 2,
          cold: 1,
          receivedTotal: 439,
          sentTotal: 389,
          bars: [
            { label: "12/12", recv: 44, sent: 39 },
            { label: "13/12", recv: 60, sent: 53 },
            { label: "14/12", recv: 36, sent: 31 },
            { label: "15/12", recv: 73, sent: 66 },
            { label: "16/12", recv: 50, sent: 46 },
            { label: "17/12", recv: 65, sent: 57 },
            { label: "18/12", recv: 56, sent: 50 },
            { label: "19/12", recv: 70, sent: 62 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 2, pct: 33, value: "$0.00", barPct: 48 },
            { key: "qualified", color: "#10B981", count: 2, pct: 33, value: "$31,000.00", barPct: 48 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 17, value: "$28,500.00", barPct: 26 },
            { key: "won", color: "#10B981", count: 1, pct: 17, value: "$42,000.00", barPct: 26 },
          ],
        },
        "7D": {
          rangeLabel: "Dec 12 to Dec 19, 2026",
          pipeline: "$29,400.00",
          delta: "+128.4%",
          todayConv: 14,
          todayAi: 68,
          pendingConv: 2,
          pendingAi: 11,
          newLeads: 7,
          totalLeads: 5,
          hot: 3,
          warm: 1,
          cold: 1,
          receivedTotal: 148,
          sentTotal: 132,
          bars: [
            { label: "Mon", recv: 32, sent: 28 },
            { label: "Tue", recv: 44, sent: 41 },
            { label: "Wed", recv: 52, sent: 46 },
            { label: "Thu", recv: 39, sent: 35 },
            { label: "Fri", recv: 68, sent: 61 },
            { label: "Sat", recv: 26, sent: 24 },
            { label: "Sun", recv: 19, sent: 17 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 2, pct: 40, value: "$0.00", barPct: 54 },
            { key: "qualified", color: "#10B981", count: 1, pct: 20, value: "$8,400.00", barPct: 28 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 20, value: "$9,000.00", barPct: 28 },
            { key: "won", color: "#10B981", count: 1, pct: 20, value: "$12,000.00", barPct: 28 },
          ],
        },
        "24H": {
          rangeLabel: "Last 24 hours",
          pipeline: "$12,500.00",
          delta: "+34.2%",
          todayConv: 6,
          todayAi: 29,
          pendingConv: 1,
          pendingAi: 4,
          newLeads: 3,
          totalLeads: 3,
          hot: 2,
          warm: 1,
          cold: 0,
          receivedTotal: 42,
          sentTotal: 38,
          bars: [
            { label: "08h", recv: 12, sent: 10 },
            { label: "10h", recv: 34, sent: 31 },
            { label: "12h", recv: 22, sent: 20 },
            { label: "14h", recv: 48, sent: 44 },
            { label: "16h", recv: 36, sent: 32 },
            { label: "18h", recv: 54, sent: 49 },
            { label: "20h", recv: 28, sent: 25 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 1, pct: 33, value: "$0.00", barPct: 45 },
            { key: "qualified", color: "#10B981", count: 1, pct: 33, value: "$4,500.00", barPct: 45 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 34, value: "$8,000.00", barPct: 45 },
            { key: "won", color: "#10B981", count: 0, pct: 0, value: "$0.00", barPct: 4 },
          ],
        },
      },
      conversations: [
        {
          id: "mariana",
          initial: "M",
          name: "Mariana Costa",
          phone: "+1 305 555-0192",
          company: "Bella Vita Clinic",
          stage: "Qualified",
          preview: "Could you send the updated proposal...",
          time: "13:37",
          unread: 3,
          aiActive: true,
          tags: ["temp:hot"],
          messages: [
            { from: "lead", text: "Hi! Could you send the updated proposal for the annual plan?", time: "13:35" },
            { from: "ai", text: "Hi Mariana! Sure, I just verified your requirements and prepared the annual option with 3 days free to test. Want me to reserve tomorrow at 10:00 AM on Google Calendar?", time: "13:37" },
          ],
        },
        {
          id: "lucas",
          initial: "L",
          name: "Lucas Ferreira",
          phone: "+1 407 555-0148",
          company: "Prime Auto Group",
          stage: "Proposal sent",
          preview: "Perfect, I will check with my partner...",
          time: "13:37",
          unread: 1,
          aiActive: true,
          tags: ["temp:warm"],
          messages: [
            { from: "lead", text: "Perfect, I will check with my partner and get back to you.", time: "13:34" },
            { from: "ai", text: "Sounds great, Lucas! I set a gentle 24h follow-up reminder so you can reply whenever ready.", time: "13:37" },
          ],
        },
        {
          id: "camila",
          initial: "C",
          name: "Camila Mendes",
          phone: "+1 512 555-0164",
          company: "Atelier Mendes",
          stage: "New Lead",
          preview: "I would like to know how it works...",
          time: "18/12",
          aiActive: false,
          tags: ["temp:warm"],
          messages: [
            { from: "lead", text: "I would like to know how the Instagram live automation works.", time: "14:12" },
            { from: "ai", text: "Whenever someone comments your keyword on a post or live, Flowik replies in Direct automatically.", time: "14:12" },
          ],
        },
        {
          id: "rafael",
          initial: "R",
          name: "Rafael Almeida",
          phone: "+1 646 555-0183",
          company: "Vertex Solar",
          stage: "Closed won",
          preview: "Contract signed! When do we start...",
          time: "18/12",
          aiActive: true,
          tags: ["temp:hot"],
          messages: [
            { from: "lead", text: "Contract signed! When do we start onboarding?", time: "16:20" },
            { from: "ai", text: "Welcome aboard, Rafael! Your workspace is unlocked and onboarding is ready right now.", time: "16:21" },
          ],
        },
      ],
    };
  }

  if (locale === "es") {
    return {
      dashboardTitle: "Dashboard",
      dashboardSubtitle: "Visión general de atención y embudo",
      filterBtn: "Filtrar",
      groups: {
        principal: "PRINCIPAL",
        operation: "OPERACIÓN",
        others: "OTROS",
      },
      nav: {
        dashboard: "Dashboard",
        inbox: "Inbox",
        offers: "Ofertas",
        emails: "E-mails",
        leads: "Leads",
        pipeline: "Pipeline",
        funnel: "Embudo",
        calendar: "Agenda",
        reminders: "Recordatorios",
        socialAuto: "Auto Sociales",
        assistant: "Asistente",
        agents: "Agentes",
        followup: "FollowUp",
        flows: "Flujos",
        activities: "Activities",
        integrations: "Integraciones",
        team: "Equipo",
        reports: "Reportes",
        usage: "Consumo",
        settings: "Ajustes",
      },
      helpCard: {
        title: "¿Necesitas ayuda?",
        body: "Habla con un especialista de Flowik para soporte.",
        button: "Hablar con soporte",
      },
      cards: {
        pipelineTitle: "Pipeline estimado",
        pipelineLink: "Ver embudo",
        deltaSuffix: "en el período",
        openFunnel: "Abrir embudo",
        openInbox: "Abrir inbox",
        attendanceTitle: "Atención",
        attendanceLink: "+ Chats",
        tabToday: "Hoy",
        tabPending: "Pendientes",
        convToday: "Conversaciones hoy",
        convPending: "Pendientes",
        aiReplies: "Respuestas de IA",
        newLeadsPeriod: "Nuevos leads en el período",
        qualTitle: "Calificación de leads",
        qualLink: "Ver leads",
        totalLeads: "Total de leads",
        hot: "Caliente",
        warm: "Tibio",
        cold: "Frío",
        msgVolumeTitle: "Volumen de mensajes",
        received: "Recibidos",
        sent: "Enviados",
        recentTitle: "Conversaciones recientes",
        recentRange: "Últimos 30d",
        tabAll: "Todas",
        tabUnread: "No leídas",
        tabAi: "IA activa",
        viewAll: "Ver todas",
        funnelTitle: "Distribución del embudo",
        funnelMeta: (stages, leads) => `${stages} etapas · ${leads} leads`,
        manageFunnel: "Gestionar embudo",
        leadSingular: "lead",
        leadPlural: "leads",
        stageLabels: {
          newLead: "Nuevo Lead",
          qualified: "Calificado",
          proposal: "Propuesta enviada",
          won: "Cerrado ganado",
        },
      },
      inbox: {
        title: "Conversaciones",
        searchPlaceholder: "Buscar contacto o teléfono...",
        aiActiveBadge: "IA activa",
        aiSender: "Asistente IA",
        takeOver: "Asumir conversación",
        composerPlaceholder: "Escribe un mensaje o / para respuestas rápidas...",
        send: "Enviar",
        contactDetails: "Datos del contacto",
        companyLabel: "Empresa",
        pipelineLabel: "Pipeline y origen",
        stageLabel: "Etapa del embudo",
        originLabel: "Origen",
        tagsLabel: "Tags",
        backToDashboard: "Dashboard",
      },
      toggleThemeLabel: "Alternar vista clara u oscura",
      periods: {
        "90D": {
          rangeLabel: "20 sep a 19 dic 2026",
          pipeline: "$68,400.00",
          delta: "+412,4%",
          todayConv: 74,
          todayAi: 389,
          pendingConv: 9,
          pendingAi: 61,
          newLeads: 48,
          totalLeads: 18,
          hot: 9,
          warm: 6,
          cold: 3,
          receivedTotal: 1284,
          sentTotal: 1142,
          bars: [
            { label: "01/10", recv: 48, sent: 42 },
            { label: "15/10", recv: 62, sent: 56 },
            { label: "01/11", recv: 54, sent: 47 },
            { label: "15/11", recv: 78, sent: 69 },
            { label: "28/11", recv: 64, sent: 58 },
            { label: "05/12", recv: 72, sent: 65 },
            { label: "12/12", recv: 68, sent: 60 },
            { label: "19/12", recv: 82, sent: 74 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 6, pct: 33, value: "$0.00", barPct: 50 },
            { key: "qualified", color: "#10B981", count: 6, pct: 33, value: "$21,200.00", barPct: 50 },
            { key: "proposal", color: "#F59E0B", count: 3, pct: 17, value: "$18,900.00", barPct: 26 },
            { key: "won", color: "#10B981", count: 3, pct: 17, value: "$28,300.00", barPct: 26 },
          ],
        },
        "30D": {
          rangeLabel: "19 nov a 19 dic 2026",
          pipeline: "$101,500.00",
          delta: "+645,8%",
          todayConv: 28,
          todayAi: 142,
          pendingConv: 4,
          pendingAi: 23,
          newLeads: 16,
          totalLeads: 6,
          hot: 3,
          warm: 2,
          cold: 1,
          receivedTotal: 439,
          sentTotal: 389,
          bars: [
            { label: "12/12", recv: 44, sent: 39 },
            { label: "13/12", recv: 60, sent: 53 },
            { label: "14/12", recv: 36, sent: 31 },
            { label: "15/12", recv: 73, sent: 66 },
            { label: "16/12", recv: 50, sent: 46 },
            { label: "17/12", recv: 65, sent: 57 },
            { label: "18/12", recv: 56, sent: 50 },
            { label: "19/12", recv: 70, sent: 62 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 2, pct: 33, value: "$0.00", barPct: 48 },
            { key: "qualified", color: "#10B981", count: 2, pct: 33, value: "$31,000.00", barPct: 48 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 17, value: "$28,500.00", barPct: 26 },
            { key: "won", color: "#10B981", count: 1, pct: 17, value: "$42,000.00", barPct: 26 },
          ],
        },
        "7D": {
          rangeLabel: "12 dic a 19 dic 2026",
          pipeline: "$29,400.00",
          delta: "+128,4%",
          todayConv: 14,
          todayAi: 68,
          pendingConv: 2,
          pendingAi: 11,
          newLeads: 7,
          totalLeads: 5,
          hot: 3,
          warm: 1,
          cold: 1,
          receivedTotal: 148,
          sentTotal: 132,
          bars: [
            { label: "Lun", recv: 32, sent: 28 },
            { label: "Mar", recv: 44, sent: 41 },
            { label: "Mié", recv: 52, sent: 46 },
            { label: "Jue", recv: 39, sent: 35 },
            { label: "Vie", recv: 68, sent: 61 },
            { label: "Sáb", recv: 26, sent: 24 },
            { label: "Dom", recv: 19, sent: 17 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 2, pct: 40, value: "$0.00", barPct: 54 },
            { key: "qualified", color: "#10B981", count: 1, pct: 20, value: "$8,400.00", barPct: 28 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 20, value: "$9,000.00", barPct: 28 },
            { key: "won", color: "#10B981", count: 1, pct: 20, value: "$12,000.00", barPct: 28 },
          ],
        },
        "24H": {
          rangeLabel: "Últimas 24 horas",
          pipeline: "$12,500.00",
          delta: "+34,2%",
          todayConv: 6,
          todayAi: 29,
          pendingConv: 1,
          pendingAi: 4,
          newLeads: 3,
          totalLeads: 3,
          hot: 2,
          warm: 1,
          cold: 0,
          receivedTotal: 42,
          sentTotal: 38,
          bars: [
            { label: "08h", recv: 12, sent: 10 },
            { label: "10h", recv: 34, sent: 31 },
            { label: "12h", recv: 22, sent: 20 },
            { label: "14h", recv: 48, sent: 44 },
            { label: "16h", recv: 36, sent: 32 },
            { label: "18h", recv: 54, sent: 49 },
            { label: "20h", recv: 28, sent: 25 },
          ],
          stages: [
            { key: "newLead", color: "#2563EB", count: 1, pct: 33, value: "$0.00", barPct: 45 },
            { key: "qualified", color: "#10B981", count: 1, pct: 33, value: "$4,500.00", barPct: 45 },
            { key: "proposal", color: "#F59E0B", count: 1, pct: 34, value: "$8,000.00", barPct: 45 },
            { key: "won", color: "#10B981", count: 0, pct: 0, value: "$0.00", barPct: 4 },
          ],
        },
      },
      conversations: [
        {
          id: "mariana",
          initial: "M",
          name: "Mariana Costa",
          phone: "+34 612 555 019",
          company: "Clínica Bella Vita",
          stage: "Calificado",
          preview: "¿Puedes enviarme la propuesta actu...",
          time: "13:37",
          unread: 3,
          aiActive: true,
          tags: ["temp:caliente"],
          messages: [
            { from: "lead", text: "¡Hola! ¿Puedes enviarme la propuesta actualizada?", time: "13:35" },
            { from: "ai", text: "¡Claro, Mariana! Ya preparé la propuesta anual. ¿Te reservo mañana a las 10:00 en Google Calendar?", time: "13:37" },
          ],
        },
        {
          id: "lucas",
          initial: "L",
          name: "Lucas Ferreira",
          phone: "+34 622 555 048",
          company: "Auto Prime",
          stage: "Propuesta enviada",
          preview: "Perfecto, hablo con mi socio y vuel...",
          time: "13:37",
          unread: 1,
          aiActive: true,
          tags: ["temp:tibio"],
          messages: [
            { from: "lead", text: "Perfecto, hablo con mi socio y vuelvo a escribir.", time: "13:34" },
            { from: "ai", text: "¡Genial, Lucas! Dejé un recordatorio automático de 24h para retomar cuando gustes.", time: "13:37" },
          ],
        },
        {
          id: "camila",
          initial: "C",
          name: "Camila Mendes",
          phone: "+52 55 5550 1642",
          company: "Atelier Mendes",
          stage: "Nuevo Lead",
          preview: "Me gustaría entender cómo funcion...",
          time: "18/12",
          aiActive: false,
          tags: ["temp:tibio"],
          messages: [
            { from: "lead", text: "Me gustaría entender cómo funciona la automatización en Instagram.", time: "14:12" },
            { from: "ai", text: "Cuando alguien comenta tu palabra clave en un post o live, Flowik responde por Direct automáticamente.", time: "14:12" },
          ],
        },
        {
          id: "rafael",
          initial: "R",
          name: "Rafael Almeida",
          phone: "+57 310 555 0183",
          company: "Vertex Solar",
          stage: "Cerrado ganado",
          preview: "¡Contrato firmado! ¿Cuándo empez...",
          time: "18/12",
          aiActive: true,
          tags: ["temp:caliente"],
          messages: [
            { from: "lead", text: "¡Contrato firmado! ¿Cuándo empezamos?", time: "16:20" },
            { from: "ai", text: "¡Bienvenido, Rafael! Tu espacio ya está desbloqueado y listo para conectar.", time: "16:21" },
          ],
        },
      ],
    };
  }

  return {
    dashboardTitle: "Dashboard",
    dashboardSubtitle: "Visão geral do atendimento e do funil",
    filterBtn: "Filtrar",
    groups: {
      principal: "PRINCIPAL",
      operation: "OPERAÇÃO",
      others: "OUTROS",
    },
    nav: {
      dashboard: "Dashboard",
      inbox: "Inbox",
      offers: "Ofertas",
      emails: "E-mails",
      leads: "Leads",
      pipeline: "Pipeline",
      funnel: "Funil",
      calendar: "Agenda",
      reminders: "Lembretes",
      socialAuto: "Automações Sociais",
      assistant: "Assistente",
      agents: "Agentes",
      followup: "FollowUp",
      flows: "Fluxos",
      activities: "Activities",
      integrations: "Integrações",
      team: "Equipe",
      reports: "Relatórios",
      usage: "Consumo",
      settings: "Configurações",
    },
    helpCard: {
      title: "Precisa de ajuda?",
      body: "Fale com um especialista da Flowik para obter suporte.",
      button: "Falar com o suporte",
    },
    cards: {
      pipelineTitle: "Pipeline estimado",
      pipelineLink: "Ver funil",
      deltaSuffix: "no período",
      openFunnel: "Abrir funil",
      openInbox: "Abrir inbox",
      attendanceTitle: "Atendimento",
      attendanceLink: "+ Conversas",
      tabToday: "Hoje",
      tabPending: "Pendentes",
      convToday: "Conversas hoje",
      convPending: "Pendentes",
      aiReplies: "Respostas da IA",
      newLeadsPeriod: "Novos leads no período",
      qualTitle: "Qualificação de leads",
      qualLink: "Ver contatos",
      totalLeads: "Total de leads",
      hot: "Quente",
      warm: "Morno",
      cold: "Frio",
      msgVolumeTitle: "Volume de mensagens",
      received: "Recebidas",
      sent: "Enviadas",
      recentTitle: "Conversas recentes",
      recentRange: "Últimos 30d",
      tabAll: "Todas",
      tabUnread: "Não lidas",
      tabAi: "IA ativa",
      viewAll: "Ver todas",
      funnelTitle: "Distribuição do funil",
      funnelMeta: (stages, leads) => `${stages} etapas · ${leads} leads`,
      manageFunnel: "Gerenciar funil",
      leadSingular: "lead",
      leadPlural: "leads",
      stageLabels: {
        newLead: "Novo Lead",
        qualified: "Qualificado",
        proposal: "Proposta enviada",
        won: "Fechado ganho",
      },
    },
    inbox: {
      title: "Conversas",
      searchPlaceholder: "Buscar contato ou telefone...",
      aiActiveBadge: "IA ativa",
      aiSender: "Assistente IA",
      takeOver: "Assumir conversa",
      composerPlaceholder: "Digite uma mensagem ou / para respostas rápidas...",
      send: "Enviar",
      contactDetails: "Dados do contato",
      companyLabel: "Empresa",
      pipelineLabel: "Pipeline e origem",
      stageLabel: "Estágio do funil",
      originLabel: "Origem",
      tagsLabel: "Tags",
      backToDashboard: "Dashboard",
    },
    toggleThemeLabel: "Alternar prévia clara ou escura",
    periods: {
      "90D": {
        rangeLabel: "20 set a 19 dez 2026",
        pipeline: "R$ 248.900,00",
        delta: "+412,4%",
        todayConv: 74,
        todayAi: 389,
        pendingConv: 9,
        pendingAi: 61,
        newLeads: 48,
        totalLeads: 18,
        hot: 9,
        warm: 6,
        cold: 3,
        receivedTotal: 1284,
        sentTotal: 1142,
        bars: [
          { label: "01/10", recv: 48, sent: 42 },
          { label: "15/10", recv: 62, sent: 56 },
          { label: "01/11", recv: 54, sent: 47 },
          { label: "15/11", recv: 78, sent: 69 },
          { label: "28/11", recv: 64, sent: 58 },
          { label: "05/12", recv: 72, sent: 65 },
          { label: "12/12", recv: 68, sent: 60 },
          { label: "19/12", recv: 82, sent: 74 },
        ],
        stages: [
          { key: "newLead", color: "#2563EB", count: 6, pct: 33, value: "R$ 0,00", barPct: 50 },
          { key: "qualified", color: "#10B981", count: 6, pct: 33, value: "R$ 74.400,00", barPct: 50 },
          { key: "proposal", color: "#F59E0B", count: 3, pct: 17, value: "R$ 68.500,00", barPct: 26 },
          { key: "won", color: "#10B981", count: 3, pct: 17, value: "R$ 106.000,00", barPct: 26 },
        ],
      },
      "30D": {
        rangeLabel: "19 nov a 19 dez 2026",
        pipeline: "R$ 101.500,00",
        delta: "+645,8%",
        todayConv: 28,
        todayAi: 142,
        pendingConv: 4,
        pendingAi: 23,
        newLeads: 16,
        totalLeads: 6,
        hot: 3,
        warm: 2,
        cold: 1,
        receivedTotal: 439,
        sentTotal: 389,
        bars: [
          { label: "12/12", recv: 44, sent: 39 },
          { label: "13/12", recv: 60, sent: 53 },
          { label: "14/12", recv: 36, sent: 31 },
          { label: "15/12", recv: 73, sent: 66 },
          { label: "16/12", recv: 50, sent: 46 },
          { label: "17/12", recv: 65, sent: 57 },
          { label: "18/12", recv: 56, sent: 50 },
          { label: "19/12", recv: 70, sent: 62 },
        ],
        stages: [
          { key: "newLead", color: "#2563EB", count: 2, pct: 33, value: "R$ 0,00", barPct: 48 },
          { key: "qualified", color: "#10B981", count: 2, pct: 33, value: "R$ 31.000,00", barPct: 48 },
          { key: "proposal", color: "#F59E0B", count: 1, pct: 17, value: "R$ 28.500,00", barPct: 26 },
          { key: "won", color: "#10B981", count: 1, pct: 17, value: "R$ 42.000,00", barPct: 26 },
        ],
      },
      "7D": {
        rangeLabel: "12 dez a 19 dez 2026",
        pipeline: "R$ 29.400,00",
        delta: "+128,4%",
        todayConv: 14,
        todayAi: 68,
        pendingConv: 2,
        pendingAi: 11,
        newLeads: 7,
        totalLeads: 5,
        hot: 3,
        warm: 1,
        cold: 1,
        receivedTotal: 148,
        sentTotal: 132,
        bars: [
          { label: "Seg", recv: 32, sent: 28 },
          { label: "Ter", recv: 44, sent: 41 },
          { label: "Qua", recv: 52, sent: 46 },
          { label: "Qui", recv: 39, sent: 35 },
          { label: "Sex", recv: 68, sent: 61 },
          { label: "Sáb", recv: 26, sent: 24 },
          { label: "Dom", recv: 19, sent: 17 },
        ],
        stages: [
          { key: "newLead", color: "#2563EB", count: 2, pct: 40, value: "R$ 0,00", barPct: 54 },
          { key: "qualified", color: "#10B981", count: 1, pct: 20, value: "R$ 8.400,00", barPct: 28 },
          { key: "proposal", color: "#F59E0B", count: 1, pct: 20, value: "R$ 9.000,00", barPct: 28 },
          { key: "won", color: "#10B981", count: 1, pct: 20, value: "R$ 12.000,00", barPct: 28 },
        ],
      },
      "24H": {
        rangeLabel: "Últimas 24 horas",
        pipeline: "R$ 12.500,00",
        delta: "+34,2%",
        todayConv: 6,
        todayAi: 29,
        pendingConv: 1,
        pendingAi: 4,
        newLeads: 3,
        totalLeads: 3,
        hot: 2,
        warm: 1,
        cold: 0,
        receivedTotal: 42,
        sentTotal: 38,
        bars: [
          { label: "08h", recv: 12, sent: 10 },
          { label: "10h", recv: 34, sent: 31 },
          { label: "12h", recv: 22, sent: 20 },
          { label: "14h", recv: 48, sent: 44 },
          { label: "16h", recv: 36, sent: 32 },
          { label: "18h", recv: 54, sent: 49 },
          { label: "20h", recv: 28, sent: 25 },
        ],
        stages: [
          { key: "newLead", color: "#2563EB", count: 1, pct: 33, value: "R$ 0,00", barPct: 45 },
          { key: "qualified", color: "#10B981", count: 1, pct: 33, value: "R$ 4.500,00", barPct: 45 },
          { key: "proposal", color: "#F59E0B", count: 1, pct: 34, value: "R$ 8.000,00", barPct: 45 },
          { key: "won", color: "#10B981", count: 0, pct: 0, value: "R$ 0,00", barPct: 4 },
        ],
      },
    },
    conversations: [
      {
        id: "mariana",
        initial: "M",
        name: "Mariana Costa",
        phone: "5541988124501",
        company: "Clínica Bella Vita",
        stage: "Qualificado",
        preview: "Pode me enviar a proposta atualizada...",
        time: "13:37",
        unread: 3,
        aiActive: true,
        tags: ["temp:quente"],
        messages: [
          { from: "lead", text: "Olá! Pode me enviar a proposta atualizada do plano anual?", time: "13:35" },
          { from: "ai", text: "Olá, Mariana! Claro, já preparei as condições do plano anual. Posso reservar amanhã às 10:00 no Google Calendar?", time: "13:37" },
        ],
      },
      {
        id: "lucas",
        initial: "L",
        name: "Lucas Ferreira",
        phone: "5511993447820",
        company: "Prime Auto",
        stage: "Proposta enviada",
        preview: "Perfeito, falo com meu sócio e retorno...",
        time: "13:37",
        unread: 1,
        aiActive: true,
        tags: ["temp:morno"],
        messages: [
          { from: "lead", text: "Perfeito, falo com meu sócio e retorno ainda hoje.", time: "13:34" },
          { from: "ai", text: "Combinado, Lucas! Já agendei um lembrete automático para retomarmos caso precise de ajuda.", time: "13:37" },
        ],
      },
      {
        id: "camila",
        initial: "C",
        name: "Camila Mendes",
        phone: "5521987021194",
        company: "Atelier Mendes",
        stage: "Novo Lead",
        preview: "Gostaria de entender como funciona a...",
        time: "18/12",
        aiActive: false,
        tags: ["temp:morno"],
        messages: [
          { from: "lead", text: "Gostaria de entender como funciona a automação de comentários no Instagram.", time: "14:12" },
          { from: "ai", text: "Sempre que alguém comenta a palavra-chave configurada, a IA envia a mensagem automaticamente no Direct.", time: "14:12" },
        ],
      },
      {
        id: "rafael",
        initial: "R",
        name: "Rafael Almeida",
        phone: "5531995603312",
        company: "Vertex Solar",
        stage: "Fechado ganho",
        preview: "Contrato assinado! Quando começam...",
        time: "18/12",
        aiActive: true,
        tags: ["temp:quente"],
        messages: [
          { from: "lead", text: "Contrato assinado! Quando começamos a configuração?", time: "16:20" },
          { from: "ai", text: "Bem-vindo, Rafael! Seu workspace já foi liberado e o onboarding está pronto para começar.", time: "16:21" },
        ],
      },
    ],
  };
}

/**
 * Exact semicircular segmented tick gauge matching the real Flowik CRM Dashboard.
 */
function QualificationGauge({
  total,
  hot,
  warm,
  cold,
  totalLabel,
  light,
}: {
  total: number;
  hot: number;
  warm: number;
  cold: number;
  totalLabel: string;
  light: boolean;
}) {
  const tickCount = 26;
  const cx = 110;
  const cy = 96;
  const innerR = 62;
  const outerR = 78;

  const sum = Math.max(hot + warm + cold, 1);
  const hotTicks = Math.round((hot / sum) * tickCount);
  const warmTicks = Math.round((warm / sum) * tickCount);

  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const angle = Math.PI - (i / (tickCount - 1)) * Math.PI;
    const x1 = cx + innerR * Math.cos(angle);
    const y1 = cy - innerR * Math.sin(angle);
    const x2 = cx + outerR * Math.cos(angle);
    const y2 = cy - outerR * Math.sin(angle);

    let color = light ? "#CBD5E1" : "#334155";
    if (i < hotTicks) {
      color = light ? "#0D9488" : "#10B981";
    } else if (i < hotTicks + warmTicks) {
      color = "#F59E0B";
    }

    return { i, x1, y1, x2, y2, color };
  });

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg viewBox="0 0 220 110" className="w-full max-w-[196px] h-auto" aria-hidden="true">
        {ticks.map((t) => (
          <line
            key={t.i}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={t.color}
            strokeWidth="3.6"
            strokeLinecap="round"
            style={{ transition: "stroke 260ms ease" }}
          />
        ))}
      </svg>
      <div className="absolute bottom-[10px] inset-x-0 text-center pointer-events-none">
        <p className={`text-[9.5px] leading-tight ${light ? "text-zinc-500" : "text-zinc-400"}`}>
          {totalLabel}
        </p>
        <p
          className={`text-[22px] font-semibold leading-tight tabular-nums ${
            light ? "text-[#0F172A]" : "text-white"
          }`}
        >
          {total}
        </p>
      </div>
    </div>
  );
}

export function FlowikCrmDemoReel({ compact = false }: { compact?: boolean }) {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const copy = useMemo(() => getDemoCopy(locale), [locale]);

  const [period, setPeriod] = useState<PeriodKey>("30D");
  const [attendanceTab, setAttendanceTab] = useState<AttendanceTab>("today");
  const [convTab, setConvTab] = useState<ConvTab>("all");
  const [previewLight, setPreviewLight] = useState(false);
  const [activeView, setActiveView] = useState<ViewKey>("dashboard");
  const [selectedConvId, setSelectedConvId] = useState<string>(copy.conversations[0].id);

  const stats = copy.periods[period];
  const maxBar = useMemo(
    () => Math.max(...stats.bars.flatMap((b) => [b.recv, b.sent]), 80),
    [stats.bars]
  );

  const filteredConversations = useMemo(() => {
    if (convTab === "unread") return copy.conversations.filter((c) => Boolean(c.unread));
    if (convTab === "ai") return copy.conversations.filter((c) => c.aiActive);
    return copy.conversations;
  }, [copy.conversations, convTab]);

  const selectedConv =
    copy.conversations.find((c) => c.id === selectedConvId) ?? copy.conversations[0];

  const surfaceBg = previewLight ? "bg-[#F6F7F9]" : "bg-[#090A0E]";
  const cardBg = previewLight
    ? "bg-white border-[#E5E7EB]"
    : "bg-[#111318] border-white/[0.08]";
  const headingText = previewLight ? "text-[#0F172A]" : "text-white";
  const mutedText = previewLight ? "text-[#64748B]" : "text-zinc-400";
  const dividerColor = previewLight ? "border-[#E5E7EB]" : "border-white/[0.07]";
  const contrastPill = previewLight
    ? "bg-[#0F172A] text-white"
    : "bg-white text-[#0B0D12]";
  const ghostBtn = previewLight
    ? "bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
    : "bg-[#161922] border-white/[0.1] text-white hover:bg-white/[0.07]";

  const sidebarGroups: Array<{
    title: string;
    items: Array<{
      id: string;
      label: string;
      Icon: React.ComponentType<{ className?: string }>;
      active?: boolean;
      view?: ViewKey;
    }>;
  }> = [
    {
      title: copy.groups.principal,
      items: [
        { id: "dashboard", label: copy.nav.dashboard, Icon: LayoutDashboard, active: activeView === "dashboard", view: "dashboard" },
        { id: "inbox", label: copy.nav.inbox, Icon: MessageSquare, active: activeView === "inbox", view: "inbox" },
        { id: "offers", label: copy.nav.offers, Icon: Target },
        { id: "emails", label: copy.nav.emails, Icon: Mail },
        { id: "leads", label: copy.nav.leads, Icon: Users },
        { id: "pipeline", label: copy.nav.pipeline, Icon: Kanban },
        { id: "funnel", label: copy.nav.funnel, Icon: SlidersHorizontal },
        { id: "calendar", label: copy.nav.calendar, Icon: Calendar },
        { id: "reminders", label: copy.nav.reminders, Icon: StickyNote },
      ],
    },
    {
      title: copy.groups.operation,
      items: [
        { id: "social", label: copy.nav.socialAuto, Icon: Share2 },
        { id: "assistant", label: copy.nav.assistant, Icon: Bot },
        { id: "agents", label: copy.nav.agents, Icon: GitMerge },
        { id: "followup", label: copy.nav.followup, Icon: Repeat },
        { id: "flows", label: copy.nav.flows, Icon: Workflow },
        { id: "activities", label: copy.nav.activities, Icon: Activity },
      ],
    },
    {
      title: copy.groups.others,
      items: [
        { id: "integrations", label: copy.nav.integrations, Icon: Plug },
        { id: "team", label: copy.nav.team, Icon: UserCheck },
        { id: "reports", label: copy.nav.reports, Icon: BarChart3 },
        { id: "usage", label: copy.nav.usage, Icon: Gauge },
        { id: "settings", label: copy.nav.settings, Icon: Settings },
      ],
    },
  ];

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="relative mx-auto w-full text-left select-none">
      {/* Authentic Flowik CRM Application Frame */}
      <div
        className={`relative rounded-2xl border overflow-hidden transition-colors duration-300 shadow-[0_32px_95px_-20px_rgba(0,0,0,0.9)] ${
          previewLight ? "border-white/25" : "border-white/[0.11]"
        } ${surfaceBg}`}
      >
        <div className="flex min-w-0">
          {/* === REAL FLOWIK CRM DARK SIDEBAR === */}
          <aside className="hidden md:flex flex-col justify-between relative w-[184px] lg:w-[196px] shrink-0 bg-[#0A0B0F] border-r border-white/[0.08] px-2.5 py-3">
            {/* Collapse Chevron Circle matching real AppLayout */}
            <span
              className="hidden lg:inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-[#0A0B0F] shadow-md absolute -right-2.5 top-[18px] z-10 pointer-events-none"
              aria-hidden="true"
            >
              <ChevronLeft className="w-3 h-3 stroke-[2.2]" />
            </span>

            <div>
              {/* Flowik CRM Brand Header */}
              <div className="flex items-center gap-2 px-1.5 pb-3">
                <img
                  src="/flowik-logo.png"
                  alt="Flowik CRM"
                  className="h-4.5 w-auto object-contain brightness-110 shrink-0"
                />
                <div className="leading-none">
                  <p className="text-[12px] font-semibold tracking-tight text-white">Flowik</p>
                  <p className="text-[8.5px] font-medium text-zinc-500 mt-[2px]">CRM</p>
                </div>
              </div>

              {/* Real Collapsible Navigation Groups */}
              <div className="space-y-1.5">
                {sidebarGroups.map((group) => (
                  <div key={group.title}>
                    <div className="flex items-center justify-between px-2 pb-1 text-[8.5px] font-semibold tracking-[0.08em] text-zinc-500 uppercase">
                      <span>{group.title}</span>
                      <ChevronDown className="w-2.5 h-2.5 opacity-60" />
                    </div>
                    <div className="space-y-[1px]">
                      {group.items.map(({ id, label, Icon, active, view }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            if (view) setActiveView(view);
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-[3.5px] rounded-lg text-[10.5px] font-medium transition-colors text-left ${
                            active
                              ? "bg-white text-[#0B0D12] font-semibold shadow-sm"
                              : view
                              ? "text-zinc-300 hover:bg-white/[0.06] hover:text-white cursor-pointer"
                              : "text-zinc-400/90 hover:bg-white/[0.04] cursor-default"
                          }`}
                        >
                          <Icon
                            className={`w-3 h-3 shrink-0 ${
                              active ? "text-[#0B0D12] stroke-[2.2]" : "text-zinc-400 stroke-[1.75]"
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Support Card & Profile Footer */}
            <div className="pt-2 space-y-2">
              {!compact && (
                <div className="rounded-xl bg-white px-2.5 py-2 text-[#0F172A] shadow-sm">
                  <div className="flex items-center gap-1.5 text-[9.5px] font-semibold">
                    <Headphones className="w-3 h-3 text-[#0F172A] shrink-0" />
                    <span>{copy.helpCard.title}</span>
                  </div>
                  <p className="mt-0.5 text-[8px] leading-snug text-zinc-500">
                    {copy.helpCard.body}
                  </p>
                  <div className="mt-1.5 rounded-md border border-zinc-300 py-0.5 text-center text-[8.5px] font-semibold text-[#0F172A]">
                    {copy.helpCard.button}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 px-1 pt-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-white/[0.09] border border-white/[0.12] flex items-center justify-center text-[9.5px] font-semibold text-white shrink-0">
                    A
                  </span>
                  <div className="min-w-0 leading-tight">
                    <p className="text-[10px] font-semibold text-white truncate">Ana Silva</p>
                    <p className="text-[8.5px] text-zinc-500 truncate">equipe@flowik.online</p>
                  </div>
                </div>
                <span className="w-4.5 h-4.5 rounded-full bg-white text-[#0A0B0F] flex items-center justify-center shrink-0">
                  <ChevronRight className="w-2.5 h-2.5 stroke-[2.4]" />
                </span>
              </div>
            </div>
          </aside>

          {/* === MAIN CONTENT AREA === */}
          <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col">
            <AnimatePresence mode="wait">
              {activeView === "dashboard" ? (
                <motion.div
                  key="dashboard-view"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease }}
                  className="space-y-2.5 flex-1 flex flex-col"
                >
                  {/* Dashboard Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className={`text-[18px] sm:text-[21px] font-semibold tracking-[-0.02em] leading-tight ${headingText}`}>
                        {copy.dashboardTitle}
                      </h3>
                      <p className={`text-[10.5px] sm:text-[11.5px] mt-0.5 ${mutedText}`}>
                        {copy.dashboardSubtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewLight((v) => !v)}
                        aria-label={copy.toggleThemeLabel}
                        title={copy.toggleThemeLabel}
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
                          previewLight
                            ? "text-[#475569] hover:bg-black/[0.06]"
                            : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                        }`}
                      >
                        {previewLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                      </button>
                      <span
                        className={`w-7 h-7 rounded-full hidden sm:inline-flex items-center justify-center ${
                          previewLight ? "text-[#475569]" : "text-zinc-400"
                        }`}
                      >
                        <Search className="w-3.5 h-3.5" />
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full inline-flex items-center justify-center relative ${
                          previewLight ? "text-[#475569]" : "text-zinc-400"
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      </span>
                    </div>
                  </div>

                  {/* Period Filter Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg border ${cardBg}`}
                    >
                      {(["90D", "30D", "7D", "24H"] as PeriodKey[]).map((key) => {
                        const isActive = period === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setPeriod(key)}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer tabular-nums ${
                              isActive
                                ? contrastPill
                                : previewLight
                                ? "text-[#64748B] hover:text-[#0F172A]"
                                : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            {key}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-medium ${cardBg} ${headingText}`}
                      >
                        <Calendar className={`w-3 h-3 ${mutedText}`} />
                        <span className="tabular-nums">{stats.rangeLabel}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-medium ${cardBg} ${headingText}`}
                      >
                        <SlidersHorizontal className={`w-3 h-3 ${mutedText}`} />
                        <span>{copy.filterBtn}</span>
                      </span>
                    </div>
                  </div>

                  {/* Row 1: 3 KPI Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    {/* Card 1: Pipeline estimado */}
                    <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${cardBg}`}>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${headingText}`}>
                            <Wallet className={`w-3 h-3 ${mutedText}`} />
                            <span>{copy.cards.pipelineTitle}</span>
                          </span>
                          <span className={`text-[9.5px] ${mutedText}`}>{copy.cards.pipelineLink}</span>
                        </div>
                        <p className={`mt-2.5 text-[22px] sm:text-[24px] font-semibold tracking-[-0.025em] tabular-nums leading-none ${headingText}`}>
                          {stats.pipeline}
                        </p>
                        <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-medium text-emerald-500">
                          <TrendingUp className="w-3 h-3 shrink-0" />
                          <span className="tabular-nums">
                            {stats.delta} {copy.cards.deltaSuffix}
                          </span>
                        </p>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-2">
                        <span
                          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-2 text-[10px] font-semibold ${contrastPill}`}
                        >
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                          <span className="truncate">{copy.cards.openFunnel}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveView("inbox")}
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border py-1.5 px-2 text-[10px] font-semibold transition-colors cursor-pointer ${ghostBtn}`}
                        >
                          <ArrowDownLeft className="w-3 h-3 shrink-0" />
                          <span className="truncate">{copy.cards.openInbox}</span>
                        </button>
                      </div>
                    </div>

                    {/* Card 2: Atendimento */}
                    <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${cardBg}`}>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${headingText}`}>
                            <MessageSquare className={`w-3 h-3 ${mutedText}`} />
                            <span>{copy.cards.attendanceTitle}</span>
                          </span>
                          <span className={`text-[9.5px] ${mutedText}`}>{copy.cards.attendanceLink}</span>
                        </div>

                        <div
                          className={`mt-2.5 inline-flex items-center p-0.5 rounded-lg border ${
                            previewLight ? "bg-[#F8FAFC] border-[#E5E7EB]" : "bg-[#0B0D12] border-white/[0.08]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setAttendanceTab("today")}
                            className={`px-2.5 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors cursor-pointer ${
                              attendanceTab === "today" ? contrastPill : mutedText
                            }`}
                          >
                            {copy.cards.tabToday}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAttendanceTab("pending")}
                            className={`px-2.5 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors cursor-pointer ${
                              attendanceTab === "pending" ? contrastPill : mutedText
                            }`}
                          >
                            {copy.cards.tabPending}
                          </button>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <div>
                            <p className={`text-[9.5px] ${mutedText}`}>
                              {attendanceTab === "today" ? copy.cards.convToday : copy.cards.convPending}
                            </p>
                            <p className={`mt-0.5 text-[18px] font-semibold tabular-nums leading-tight ${headingText}`}>
                              {attendanceTab === "today" ? stats.todayConv : stats.pendingConv}
                            </p>
                          </div>
                          <div>
                            <p className={`text-[9.5px] ${mutedText}`}>{copy.cards.aiReplies}</p>
                            <p className={`mt-0.5 text-[18px] font-semibold tabular-nums leading-tight ${headingText}`}>
                              {attendanceTab === "today" ? stats.todayAi : stats.pendingAi}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className={`mt-3 pt-2.5 border-t flex items-center justify-between text-[10px] ${dividerColor}`}>
                        <span className={mutedText}>{copy.cards.newLeadsPeriod}</span>
                        <span className={`font-semibold tabular-nums ${headingText}`}>{stats.newLeads}</span>
                      </div>
                    </div>

                    {/* Card 3: Qualificação de leads (Semicircular Tick Gauge) */}
                    <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${cardBg}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${headingText}`}>
                          <PieChart className={`w-3 h-3 ${mutedText}`} />
                          <span>{copy.cards.qualTitle}</span>
                        </span>
                        <span className={`text-[9.5px] ${mutedText}`}>{copy.cards.qualLink}</span>
                      </div>

                      <div className="my-1">
                        <QualificationGauge
                          total={stats.totalLeads}
                          hot={stats.hot}
                          warm={stats.warm}
                          cold={stats.cold}
                          totalLabel={copy.cards.totalLeads}
                          light={previewLight}
                        />
                      </div>

                      <div className="flex items-center justify-center gap-3 text-[9.5px]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span className={mutedText}>{copy.cards.hot}</span>
                          <span className={`font-semibold tabular-nums ${headingText}`}>{stats.hot}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          <span className={mutedText}>{copy.cards.warm}</span>
                          <span className={`font-semibold tabular-nums ${headingText}`}>{stats.warm}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${previewLight ? "bg-slate-400" : "bg-slate-500"}`} />
                          <span className={mutedText}>{copy.cards.cold}</span>
                          <span className={`font-semibold tabular-nums ${headingText}`}>{stats.cold}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Volume de mensagens (8 cols) + Conversas recentes (4 cols) */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                    {/* Volume de mensagens */}
                    <div className={`lg:col-span-8 rounded-xl border p-3.5 transition-colors ${cardBg}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${headingText}`}>
                          <BarChart2 className={`w-3 h-3 ${mutedText}`} />
                          <span>{copy.cards.msgVolumeTitle}</span>
                        </span>
                        <div className="flex items-center gap-3 text-[9.5px]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                            <span className={mutedText}>{copy.cards.received}</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-[#2DD4BF]" />
                            <span className={mutedText}>{copy.cards.sent}</span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center gap-5">
                        <div>
                          <p className={`text-[9.5px] inline-flex items-center gap-1 ${mutedText}`}>
                            <span>{copy.cards.received}</span>
                            <ArrowDownLeft className="w-2.5 h-2.5 text-[#3B82F6]" />
                          </p>
                          <p className={`text-[18px] font-semibold tabular-nums leading-tight ${headingText}`}>
                            {stats.receivedTotal.toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className={`text-[9.5px] inline-flex items-center gap-1 ${mutedText}`}>
                            <span>{copy.cards.sent}</span>
                            <ArrowUpRight className="w-2.5 h-2.5 text-[#2DD4BF]" />
                          </p>
                          <p className={`text-[18px] font-semibold tabular-nums leading-tight ${headingText}`}>
                            {stats.sentTotal.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      {/* Grouped Bar Chart (Blue #2563EB + Teal #2DD4BF) */}
                      <div className="mt-2.5 flex flex-col">
                        <div className="relative h-[126px] sm:h-[138px] pl-6">
                          {[80, 60, 40, 20, 0].map((tick) => {
                            const topPct = ((80 - tick) / 80) * 100;
                            return (
                              <div
                                key={tick}
                                className="absolute inset-x-0 flex items-center -translate-y-1/2"
                                style={{ top: `${topPct}%` }}
                              >
                                <span className={`w-5 text-[8.5px] leading-none tabular-nums ${mutedText}`}>
                                  {tick}
                                </span>
                                <div
                                  className={`flex-1 border-t ${
                                    previewLight ? "border-[#E5E7EB]" : "border-white/[0.06]"
                                  }`}
                                />
                              </div>
                            );
                          })}

                          <div className="relative z-10 h-full flex items-end justify-around gap-1.5 sm:gap-2.5 px-1">
                            {stats.bars.map((bar, idx) => {
                              const recvH = Math.max(8, Math.round((bar.recv / maxBar) * 100));
                              const sentH = Math.max(8, Math.round((bar.sent / maxBar) * 100));
                              return (
                                <div key={`${period}-${bar.label}`} className="flex-1 flex items-end justify-center gap-[3px] sm:gap-1 h-full">
                                  <motion.div
                                    initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                                    animate={{ scaleY: 1 }}
                                    transition={{ duration: 0.45, delay: idx * 0.035, ease }}
                                    style={{ height: `${recvH}%`, transformOrigin: "bottom" }}
                                    className="w-[7px] sm:w-[10px] rounded-t-[3px] bg-[#2563EB]"
                                  />
                                  <motion.div
                                    initial={prefersReducedMotion ? { scaleY: 1 } : { scaleY: 0 }}
                                    animate={{ scaleY: 1 }}
                                    transition={{ duration: 0.45, delay: idx * 0.035 + 0.06, ease }}
                                    style={{ height: `${sentH}%`, transformOrigin: "bottom" }}
                                    className="w-[7px] sm:w-[10px] rounded-t-[3px] bg-[#2DD4BF]"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pl-6 mt-1.5 flex items-center justify-around gap-1.5 sm:gap-2.5 px-1">
                          {stats.bars.map((bar) => (
                            <span
                              key={`lbl-${period}-${bar.label}`}
                              className={`flex-1 text-center text-[8.5px] tabular-nums whitespace-nowrap ${mutedText}`}
                            >
                              {bar.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Conversas recentes */}
                    <div className={`lg:col-span-4 rounded-xl border p-3.5 flex flex-col justify-between transition-colors ${cardBg}`}>
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium ${headingText}`}>
                            <MessageSquare className={`w-3 h-3 ${mutedText}`} />
                            <span>{copy.cards.recentTitle}</span>
                          </span>
                          <span className={`text-[9px] ${mutedText}`}>{copy.cards.recentRange}</span>
                        </div>

                        <div className={`mt-2.5 flex items-center gap-3 border-b pb-1.5 text-[9.5px] ${dividerColor}`}>
                          {([
                            { id: "all", label: copy.cards.tabAll },
                            { id: "unread", label: copy.cards.tabUnread },
                            { id: "ai", label: copy.cards.tabAi },
                          ] as Array<{ id: ConvTab; label: string }>).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setConvTab(t.id)}
                              className={`font-semibold transition-colors cursor-pointer pb-1 -mb-[7px] border-b-2 ${
                                convTab === t.id
                                  ? previewLight
                                    ? "text-[#0F172A] border-[#0F172A]"
                                    : "text-white border-white"
                                  : `${mutedText} border-transparent`
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        <div className="mt-2 divide-y divide-white/[0.04]">
                          {filteredConversations.map((conv) => (
                            <button
                              key={conv.id}
                              type="button"
                              onClick={() => {
                                setSelectedConvId(conv.id);
                                setActiveView("inbox");
                              }}
                              className={`w-full flex items-center gap-2.5 py-2 px-1 rounded-lg text-left transition-colors cursor-pointer ${
                                previewLight ? "hover:bg-[#F8FAFC]" : "hover:bg-white/[0.04]"
                              }`}
                            >
                              <span
                                className={`w-6.5 h-6.5 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
                                  previewLight
                                    ? "bg-[#E2E8F0] text-[#0F172A]"
                                    : "bg-white/[0.1] text-white"
                                }`}
                              >
                                {conv.initial}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <p className={`text-[10.5px] font-semibold truncate ${headingText}`}>
                                    {conv.name}
                                  </p>
                                  <span className={`text-[8.5px] tabular-nums shrink-0 ${mutedText}`}>
                                    {conv.time}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-1 mt-0.5">
                                  <p className={`text-[9.5px] truncate ${mutedText}`}>{conv.preview}</p>
                                  {conv.unread && (
                                    <span className="inline-flex items-center justify-center min-w-[14px] h-[14px] px-1 rounded-full bg-[#2563EB] text-white text-[8.5px] font-semibold tabular-nums shrink-0">
                                      {conv.unread}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ChevronRight className={`w-3 h-3 shrink-0 opacity-60 ${mutedText}`} />
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveView("inbox")}
                        className={`mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${ghostBtn}`}
                      >
                        <span>{copy.cards.viewAll}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Row 3: Distribuição do funil */}
                  {!compact && (
                    <div className={`rounded-xl border p-3.5 transition-colors ${cardBg}`}>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div>
                          <p className={`text-[11px] font-semibold ${headingText}`}>
                            {copy.cards.funnelTitle}
                          </p>
                          <p className={`text-[9px] mt-0.5 tabular-nums ${mutedText}`}>
                            {copy.cards.funnelMeta(stats.stages.length, stats.totalLeads)}
                          </p>
                        </div>
                        <span className={`inline-flex items-center gap-0.5 text-[9.5px] font-medium ${mutedText}`}>
                          <span>{copy.cards.manageFunnel}</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>

                      <div className="space-y-2">
                        {stats.stages.map((st) => {
                          const stageLabel =
                            copy.cards.stageLabels[st.key as keyof DemoCopy["cards"]["stageLabels"]];
                          const leadWord =
                            st.count === 1 ? copy.cards.leadSingular : copy.cards.leadPlural;
                          return (
                            <div
                              key={st.key}
                              className="grid grid-cols-12 items-center gap-2 text-[9.5px]"
                            >
                              <div className="col-span-4 sm:col-span-3 flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: st.color }}
                                />
                                <span className={`truncate font-medium ${headingText}`}>
                                  {stageLabel}
                                </span>
                              </div>
                              <div className="col-span-4 sm:col-span-5">
                                <div
                                  className={`h-[5px] w-full rounded-full overflow-hidden ${
                                    previewLight ? "bg-[#E2E8F0]" : "bg-white/[0.08]"
                                  }`}
                                >
                                  <motion.div
                                    initial={prefersReducedMotion ? { width: `${st.barPct}%` } : { width: 0 }}
                                    animate={{ width: `${st.barPct}%` }}
                                    transition={{ duration: 0.5, ease }}
                                    className="h-full rounded-full"
                                    style={{ backgroundColor: st.color }}
                                  />
                                </div>
                              </div>
                              <div className={`hidden sm:block sm:col-span-2 text-right tabular-nums ${mutedText}`}>
                                {st.count} {leadWord} ({st.pct}%)
                              </div>
                              <div className={`col-span-4 sm:col-span-2 text-right font-semibold tabular-nums ${headingText}`}>
                                {st.value}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                /* === SECONDARY REAL INBOX VIEW (opened via sidebar/buttons) === */
                <motion.div
                  key="inbox-view"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease }}
                  className="flex-1 flex flex-col gap-3 min-h-[420px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveView("dashboard")}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${ghostBtn}`}
                    >
                      <ChevronLeft className="w-3 h-3" />
                      <span>{copy.inbox.backToDashboard}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewLight((v) => !v)}
                      aria-label={copy.toggleThemeLabel}
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center cursor-pointer ${
                        previewLight ? "text-[#475569]" : "text-zinc-400"
                      }`}
                    >
                      {previewLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <div className={`flex-1 rounded-xl border overflow-hidden grid grid-cols-1 lg:grid-cols-12 ${cardBg}`}>
                    {/* Left Conversations List */}
                    <div className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r p-3 ${dividerColor}`}>
                      <div className="flex items-center justify-between mb-2">
                        <p className={`text-[12px] font-semibold ${headingText}`}>{copy.inbox.title}</p>
                        <span className={`text-[9.5px] tabular-nums ${mutedText}`}>{copy.conversations.length}</span>
                      </div>
                      <div
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[9.5px] mb-2.5 ${dividerColor} ${mutedText}`}
                      >
                        <Search className="w-3 h-3 shrink-0" />
                        <span className="truncate">{copy.inbox.searchPlaceholder}</span>
                      </div>
                      <div className="space-y-1">
                        {copy.conversations.map((conv) => {
                          const isSelected = conv.id === selectedConv.id;
                          return (
                            <button
                              key={conv.id}
                              type="button"
                              onClick={() => setSelectedConvId(conv.id)}
                              className={`w-full flex items-center gap-2 p-2 rounded-lg text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? previewLight
                                    ? "bg-[#F1F5F9]"
                                    : "bg-white/[0.08]"
                                  : previewLight
                                  ? "hover:bg-[#F8FAFC]"
                                  : "hover:bg-white/[0.04]"
                              }`}
                            >
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
                                  previewLight ? "bg-[#0F172A] text-white" : "bg-white text-[#0A0B0F]"
                                }`}
                              >
                                {conv.initial}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <p className={`text-[10.5px] font-semibold truncate ${headingText}`}>{conv.name}</p>
                                  <span className={`text-[8.5px] tabular-nums ${mutedText}`}>{conv.time}</span>
                                </div>
                                <p className={`text-[9.5px] truncate mt-0.5 ${mutedText}`}>{conv.preview}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Center Chat Thread (No channel badges inside bubbles!) */}
                    <div className="lg:col-span-5 flex flex-col justify-between p-3">
                      <div>
                        <div className={`flex items-center justify-between gap-2 pb-2.5 border-b ${dividerColor}`}>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
                                previewLight ? "bg-[#0F172A] text-white" : "bg-white text-[#0A0B0F]"
                              }`}
                            >
                              {selectedConv.initial}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className={`text-[11px] font-semibold truncate ${headingText}`}>{selectedConv.name}</p>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 text-[8.5px] font-semibold">
                                  <span className="w-1 h-1 rounded-full bg-emerald-500 animate-pulse" />
                                  {copy.inbox.aiActiveBadge}
                                </span>
                              </div>
                              <p className={`text-[9px] tabular-nums ${mutedText}`}>{selectedConv.phone}</p>
                            </div>
                          </div>
                          <span className={`hidden sm:inline-flex items-center rounded-lg border px-2 py-1 text-[9px] font-medium ${ghostBtn}`}>
                            {copy.inbox.takeOver}
                          </span>
                        </div>

                        <div className="py-4 space-y-3">
                          {selectedConv.messages.map((msg, i) => (
                            <div
                              key={i}
                              className={`flex ${msg.from === "ai" ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-xl border px-3 py-2 text-[10.5px] leading-relaxed ${
                                  msg.from === "ai"
                                    ? previewLight
                                      ? "bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]"
                                      : "bg-[#181B24] border-white/[0.1] text-white"
                                    : previewLight
                                    ? "bg-white border-[#E5E7EB] text-[#0F172A]"
                                    : "bg-[#111318] border-white/[0.08] text-zinc-100"
                                }`}
                              >
                                {msg.from === "ai" && (
                                  <p className={`inline-flex items-center gap-1 text-[8.5px] font-medium mb-1 ${mutedText}`}>
                                    <Bot className="w-2.5 h-2.5" />
                                    <span>{copy.inbox.aiSender}</span>
                                  </p>
                                )}
                                <p>{msg.text}</p>
                                <p className={`mt-1 text-right text-[8.5px] tabular-nums ${mutedText}`}>
                                  {msg.time}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className={`flex items-center gap-2 pt-2.5 border-t ${dividerColor}`}>
                        <div className={`flex-1 rounded-lg border px-2.5 py-1.5 text-[9.5px] ${dividerColor} ${mutedText}`}>
                          {copy.inbox.composerPlaceholder}
                        </div>
                        <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[9.5px] font-semibold ${contrastPill}`}>
                          <Send className="w-2.5 h-2.5" />
                          <span>{copy.inbox.send}</span>
                        </span>
                      </div>
                    </div>

                    {/* Right Lead Info Panel */}
                    <div className={`hidden lg:block lg:col-span-3 border-l p-3 space-y-3 ${dividerColor}`}>
                      <p className={`text-[10.5px] font-semibold ${headingText}`}>{copy.inbox.contactDetails}</p>
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${
                            previewLight ? "bg-[#0F172A] text-white" : "bg-white text-[#0A0B0F]"
                          }`}
                        >
                          {selectedConv.initial}
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[10.5px] font-semibold truncate ${headingText}`}>{selectedConv.name}</p>
                          <p className={`text-[9px] truncate ${mutedText}`}>{selectedConv.company}</p>
                        </div>
                      </div>
                      <div className={`pt-2 border-t space-y-2 text-[9.5px] ${dividerColor}`}>
                        <p className={`font-semibold ${headingText}`}>{copy.inbox.pipelineLabel}</p>
                        <div>
                          <p className={`text-[8.5px] ${mutedText}`}>{copy.inbox.stageLabel}</p>
                          <div className={`mt-1 rounded-md border px-2 py-1 font-medium ${dividerColor} ${headingText}`}>
                            {selectedConv.stage}
                          </div>
                        </div>
                        <div>
                          <p className={`text-[8.5px] ${mutedText}`}>{copy.inbox.originLabel}</p>
                          <div className={`mt-1 rounded-md border px-2 py-1 font-medium ${dividerColor} ${headingText}`}>
                            WhatsApp
                          </div>
                        </div>
                        <div>
                          <p className={`text-[8.5px] mb-1 ${mutedText}`}>{copy.inbox.tagsLabel}</p>
                          <div className="flex flex-wrap gap-1">
                            {selectedConv.tags.map((tag) => (
                              <span
                                key={tag}
                                className={`rounded-full border px-2 py-0.5 text-[8.5px] ${dividerColor} ${mutedText}`}
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
