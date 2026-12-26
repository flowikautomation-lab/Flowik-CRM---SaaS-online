"use client";

import React, { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BarChart3,
  Bot,
  Calendar,
  CheckCheck,
  Database,
  FileText,
  GitBranch,
  Globe,
  Inbox,
  LayoutDashboard,
  Languages,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Mic,
  Paperclip,
  Plus,
  Repeat,
  Send,
  Share2,
  Shuffle,
  Sparkles,
  Tag,
  Target,
  Users,
  Wand2,
  Webhook,
  Workflow,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

type ChannelKey = "whatsapp" | "instagram" | "facebook";

interface DemoConversation {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  channel: ChannelKey;
  channelLabel: string;
  time: string;
  preview: string;
  unread?: boolean;
  isAiActive?: boolean;
  tags: string[];
  stageBadge: string;
  language: string;
  location: string;
  leadId: string;
  firstContact: string;
  assignedTo: string;
  messages: Array<{
    id: string;
    from: "lead" | "ai";
    text: string;
    time: string;
    meta?: string;
  }>;
  history: Array<{ date: string; text: string }>;
}

interface DemoCopy {
  chatsTitle: string;
  filters: { all: string; unread: string; ai: string };
  composerPlaceholder: string;
  leadDetailsLabel: string;
  crmMetaLabel: string;
  interactionHistoryLabel: string;
  leadIdLabel: string;
  firstContactLabel: string;
  ownerLabel: string;
  addTagLabel: string;
  viewAllLabel: string;
  aiReplyBadge: string;
  aiMenuTitle: string;
  aiMenuActions: Array<{ id: string; label: string; preview: string }>;
  teamMembers: Array<{ id: string; name: string; initials: string; color: string; online: boolean }>;
  callouts: {
    workflow: string;
    collab: string;
    omnichannel: string;
    assignment: string;
    crm: string;
    smartReply: string;
  };
  dockChannels: Array<{ id: string; label: string; bg: string; fg: string }>;
  conversations: DemoConversation[];
}

function getDemoCopy(locale: "pt-BR" | "es" | "en"): DemoCopy {
  if (locale === "en") {
    return {
      chatsTitle: "Inbox",
      filters: { all: "All", unread: "Unread", ai: "AI Active" },
      composerPlaceholder: "Type a message or let Flowy AI reply...",
      leadDetailsLabel: "Lead Details",
      crmMetaLabel: "CRM Record",
      interactionHistoryLabel: "Interaction History",
      leadIdLabel: "Lead ID",
      firstContactLabel: "First Contact",
      ownerLabel: "Assigned To",
      addTagLabel: "+ Add",
      viewAllLabel: "View all",
      aiReplyBadge: "AI Agent",
      aiMenuTitle: "Flowy AI",
      aiMenuActions: [
        { id: "tone", label: "Adjust tone", preview: "Tone switched to consultative & warm." },
        { id: "qualify", label: "Qualify lead", preview: "Score updated to 94/100 (Hot Lead)." },
        { id: "calendar", label: "Book meeting", preview: "Tomorrow at 10:00 AM checked on Google Calendar." },
        { id: "summary", label: "Summarize chat", preview: "Summary saved to lead CRM card." },
      ],
      teamMembers: [
        { id: "juliana", name: "Juliana A.", initials: "JA", color: "bg-violet-500/30 text-violet-200", online: true },
        { id: "pedro", name: "Pedro S.", initials: "PS", color: "bg-emerald-500/30 text-emerald-200", online: true },
        { id: "lucas", name: "Lucas M.", initials: "LM", color: "bg-sky-500/30 text-sky-200", online: true },
        { id: "carla", name: "Carla R.", initials: "CR", color: "bg-amber-500/30 text-amber-200", online: false },
      ],
      callouts: {
        workflow: "Automation Flows",
        collab: "AI + Human Team",
        omnichannel: "Multichannel Inbox",
        assignment: "Auto Assignment",
        crm: "Integrated CRM",
        smartReply: "AI Qualification & Calendar",
      },
      dockChannels: [
        { id: "whatsapp", label: "WhatsApp", bg: "bg-[#25D366]", fg: "text-white" },
        { id: "instagram", label: "Instagram", bg: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]", fg: "text-white" },
        { id: "facebook", label: "Facebook", bg: "bg-[#1877F2]", fg: "text-white" },
        { id: "messenger", label: "Messenger", bg: "bg-gradient-to-tr from-[#00B2FF] to-[#006AFF]", fg: "text-white" },
        { id: "email", label: "Email", bg: "bg-[#EF4444]", fg: "text-white" },
        { id: "meta-ads", label: "Meta Ads", bg: "bg-[#0668E1]", fg: "text-white" },
        { id: "calendar", label: "Google Calendar", bg: "bg-[#4285F4]", fg: "text-white" },
        { id: "sheets", label: "Google Sheets", bg: "bg-[#0F9D58]", fg: "text-white" },
        { id: "gbp", label: "Google Business", bg: "bg-[#34A853]", fg: "text-white" },
        { id: "webhook", label: "Webhooks", bg: "bg-[#7C3AED]", fg: "text-white" },
        { id: "notion", label: "Notion", bg: "bg-zinc-900 border border-white/25", fg: "text-white" },
        { id: "telegram", label: "Telegram", bg: "bg-[#229ED9]", fg: "text-white" },
      ],
      conversations: [
        {
          id: "mariana",
          name: "Mariana Costa",
          initials: "MC",
          avatarBg: "bg-violet-500/25 text-violet-200 border-violet-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "18:11",
          preview: "Can your AI qualify leads and book...",
          unread: true,
          isAiActive: true,
          tags: ["Hot Lead", "Meta Ads", "Pro Plan"],
          stageBadge: "Hot Lead",
          language: "English",
          location: "Miami, US",
          leadId: "FLW-004821",
          firstContact: "2026-12-20",
          assignedTo: "Pedro S.",
          messages: [
            { id: "m1", from: "lead", text: "Hi! I saw your offer on Instagram. Looking for 24/7 AI replies for our sales team.", time: "18:04" },
            { id: "m2", from: "ai", text: "Hello Mariana! Yes, Flowik handles WhatsApp, Instagram, and Facebook automatically. What is your email so I can send a tailored summary?", time: "18:05", meta: "Replied in 3s" },
            { id: "m3", from: "lead", text: "mariana@bellavita.com, Bella Vita Clinic", time: "18:10" },
            { id: "m4", from: "ai", text: "Awesome! Tomorrow at 10:00 AM is open on Google Calendar. Shall I reserve your demo slot now?", time: "18:11", meta: "Calendar synced" },
          ],
          history: [
            { date: "Today", text: "Clicked Meta Ad • Campaign #04" },
            { date: "Today", text: "Qualified 94/100 by AI Agent" },
            { date: "18:11", text: "Google Calendar slot proposed" },
          ],
        },
        {
          id: "rafael",
          name: "Rafael Oliveira",
          initials: "RO",
          avatarBg: "bg-emerald-500/25 text-emerald-200 border-emerald-400/30",
          channel: "instagram",
          channelLabel: "Instagram",
          time: "17:47",
          preview: "Commented INFO on your live stream",
          isAiActive: true,
          tags: ["IG Live", "Qualified"],
          stageBadge: "Qualified",
          language: "English",
          location: "Austin, US",
          leadId: "FLW-004819",
          firstContact: "2026-12-19",
          assignedTo: "Juliana A.",
          messages: [
            { id: "r1", from: "lead", text: "INFO — saw your live about automated comment-to-DM replies!", time: "17:45" },
            { id: "r2", from: "ai", text: "Hey Rafael! Sent the guide right here in DM and saved your contact for 24h follow-up.", time: "17:47", meta: "Live automation" },
          ],
          history: [
            { date: "Today", text: "Triggered Instagram Live keyword" },
            { date: "17:47", text: "Follow-up 24h armed" },
          ],
        },
        {
          id: "camila",
          name: "Camila Duarte",
          initials: "CD",
          avatarBg: "bg-sky-500/25 text-sky-200 border-sky-400/30",
          channel: "facebook",
          channelLabel: "Facebook",
          time: "17:12",
          preview: "Does it sync with Google Sheets?",
          tags: ["Follow-Up 24h", "Sheets"],
          stageBadge: "Warm Lead",
          language: "English",
          location: "New York, US",
          leadId: "FLW-004815",
          firstContact: "2026-12-18",
          assignedTo: "Lucas M.",
          messages: [
            { id: "c1", from: "lead", text: "Does your CRM read product prices straight from Google Sheets?", time: "17:10" },
            { id: "c2", from: "ai", text: "Yes! Connect Sheets in one click so every AI agent quotes real-time pricing accurately.", time: "17:12", meta: "Replied in 2s" },
          ],
          history: [
            { date: "Dec 18", text: "Captured via Facebook Messenger" },
            { date: "17:12", text: "Price catalog integration confirmed" },
          ],
        },
        {
          id: "lucas",
          name: "Lucas Ferreira",
          initials: "LF",
          avatarBg: "bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "16:38",
          preview: "Approved! Please issue the invoice",
          tags: ["Post-sale", "Invoice"],
          stageBadge: "Closed Won",
          language: "English",
          location: "Orlando, US",
          leadId: "FLW-004802",
          firstContact: "2026-12-14",
          assignedTo: "Juliana A.",
          messages: [
            { id: "l1", from: "lead", text: "We approved the proposal! Can you send the invoice automatically?", time: "16:35" },
            { id: "l2", from: "ai", text: "Invoice draft queued for 1-click manager approval and post-sale onboarding started!", time: "16:38", meta: "Post-sale active" },
          ],
          history: [
            { date: "Dec 14", text: "First contact on WhatsApp" },
            { date: "16:38", text: "Invoice approval card created" },
          ],
        },
        {
          id: "bianca",
          name: "Bianca Martins",
          initials: "BM",
          avatarBg: "bg-amber-500/25 text-amber-200 border-amber-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "16:05",
          preview: "Thanks! Confirmed for Friday 14:00",
          isAiActive: true,
          tags: ["Scheduled", "Reminder"],
          stageBadge: "Scheduled",
          language: "English",
          location: "Toronto, CA",
          leadId: "FLW-004796",
          firstContact: "2026-12-12",
          assignedTo: "Pedro S.",
          messages: [
            { id: "b1", from: "lead", text: "Thanks! Confirmed for Friday at 2:00 PM.", time: "16:03" },
            { id: "b2", from: "ai", text: "Perfect, Bianca! Added to Google Calendar with an automatic WhatsApp reminder 2h prior.", time: "16:05", meta: "Reminder armed" },
          ],
          history: [
            { date: "Dec 12", text: "Entered via Offer funnel" },
            { date: "16:05", text: "Meeting reminder scheduled" },
          ],
        },
      ],
    };
  }

  if (locale === "es") {
    return {
      chatsTitle: "Inbox",
      filters: { all: "Todos", unread: "No leídos", ai: "IA Activa" },
      composerPlaceholder: "Escribe un mensaje o deja que Flowy AI responda...",
      leadDetailsLabel: "Detalles del Lead",
      crmMetaLabel: "Datos del CRM",
      interactionHistoryLabel: "Historial",
      leadIdLabel: "Lead ID",
      firstContactLabel: "Primer contacto",
      ownerLabel: "Asignado a",
      addTagLabel: "+ Tag",
      viewAllLabel: "Ver todo",
      aiReplyBadge: "Agente IA",
      aiMenuTitle: "Flowy AI",
      aiMenuActions: [
        { id: "tone", label: "Ajustar tono", preview: "Tono cambiado a consultivo y cercano." },
        { id: "qualify", label: "Calificar lead", preview: "Puntuación actualizada: 94/100 (Caliente)." },
        { id: "calendar", label: "Agendar cita", preview: "Mañana 10:00 libre en Google Calendar." },
        { id: "summary", label: "Resumir chat", preview: "Resumen guardado en la ficha del CRM." },
      ],
      teamMembers: [
        { id: "juliana", name: "Juliana A.", initials: "JA", color: "bg-violet-500/30 text-violet-200", online: true },
        { id: "pedro", name: "Pedro S.", initials: "PS", color: "bg-emerald-500/30 text-emerald-200", online: true },
        { id: "lucas", name: "Lucas M.", initials: "LM", color: "bg-sky-500/30 text-sky-200", online: true },
        { id: "carla", name: "Carla R.", initials: "CR", color: "bg-amber-500/30 text-amber-200", online: false },
      ],
      callouts: {
        workflow: "Flujos de Automatización",
        collab: "IA + Equipo Humano",
        omnichannel: "Inbox Multicanal",
        assignment: "Asignación Automática",
        crm: "CRM Integrado",
        smartReply: "Calificación & Agenda IA",
      },
      dockChannels: [
        { id: "whatsapp", label: "WhatsApp", bg: "bg-[#25D366]", fg: "text-white" },
        { id: "instagram", label: "Instagram", bg: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]", fg: "text-white" },
        { id: "facebook", label: "Facebook", bg: "bg-[#1877F2]", fg: "text-white" },
        { id: "messenger", label: "Messenger", bg: "bg-gradient-to-tr from-[#00B2FF] to-[#006AFF]", fg: "text-white" },
        { id: "email", label: "E-mail", bg: "bg-[#EF4444]", fg: "text-white" },
        { id: "meta-ads", label: "Meta Ads", bg: "bg-[#0668E1]", fg: "text-white" },
        { id: "calendar", label: "Google Calendar", bg: "bg-[#4285F4]", fg: "text-white" },
        { id: "sheets", label: "Google Sheets", bg: "bg-[#0F9D58]", fg: "text-white" },
        { id: "gbp", label: "Google Business", bg: "bg-[#34A853]", fg: "text-white" },
        { id: "webhook", label: "Webhooks", bg: "bg-[#7C3AED]", fg: "text-white" },
        { id: "notion", label: "Notion", bg: "bg-zinc-900 border border-white/25", fg: "text-white" },
        { id: "telegram", label: "Telegram", bg: "bg-[#229ED9]", fg: "text-white" },
      ],
      conversations: [
        {
          id: "mariana",
          name: "Mariana Costa",
          initials: "MC",
          avatarBg: "bg-violet-500/25 text-violet-200 border-violet-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "18:11",
          preview: "¿La IA califica leads y agenda...?",
          unread: true,
          isAiActive: true,
          tags: ["Lead Caliente", "Meta Ads", "Plan Pro"],
          stageBadge: "Lead Caliente",
          language: "Español",
          location: "Madrid, ES",
          leadId: "FLW-004821",
          firstContact: "20/12/2026",
          assignedTo: "Pedro S.",
          messages: [
            { id: "m1", from: "lead", text: "¡Hola! Vi su oferta en Instagram. Buscamos respuestas IA 24/7 para el equipo comercial.", time: "18:04" },
            { id: "m2", from: "ai", text: "¡Hola Mariana! Sí, atendemos WhatsApp, Instagram y Facebook al instante. ¿Me compartes tu correo para enviarte el resumen?", time: "18:05", meta: "Respondido en 3s" },
            { id: "m3", from: "lead", text: "mariana@bellavita.es, Clínica Bella Vita", time: "18:10" },
            { id: "m4", from: "ai", text: "¡Genial! Mañana a las 10:00 está libre en Google Calendar. ¿Reservo tu demostración?", time: "18:11", meta: "Agenda sincronizada" },
          ],
          history: [
            { date: "Hoy", text: "Clic en anuncio Meta • Campaña #04" },
            { date: "Hoy", text: "Calificado 94/100 por Agente IA" },
            { date: "18:11", text: "Horario propuesto en Google Calendar" },
          ],
        },
        {
          id: "rafael",
          name: "Rafael Oliveira",
          initials: "RO",
          avatarBg: "bg-emerald-500/25 text-emerald-200 border-emerald-400/30",
          channel: "instagram",
          channelLabel: "Instagram",
          time: "17:47",
          preview: "Comentó QUIERO en tu live",
          isAiActive: true,
          tags: ["IG Live", "Calificado"],
          stageBadge: "Calificado",
          language: "Español",
          location: "CDMX, MX",
          leadId: "FLW-004819",
          firstContact: "19/12/2026",
          assignedTo: "Juliana A.",
          messages: [
            { id: "r1", from: "lead", text: "QUIERO — vi tu live sobre respuestas automáticas en DM.", time: "17:45" },
            { id: "r2", from: "ai", text: "¡Listo Rafael! Te envié el enlace por Direct y activé el follow-up de 24h.", time: "17:47", meta: "Automación Live" },
          ],
          history: [
            { date: "Hoy", text: "Palabra clave detectada en Live" },
            { date: "17:47", text: "Follow-up 24h programado" },
          ],
        },
        {
          id: "camila",
          name: "Camila Duarte",
          initials: "CD",
          avatarBg: "bg-sky-500/25 text-sky-200 border-sky-400/30",
          channel: "facebook",
          channelLabel: "Facebook",
          time: "17:12",
          preview: "¿Se conecta con Google Sheets?",
          tags: ["Follow-Up 24h", "Sheets"],
          stageBadge: "Lead Tibio",
          language: "Español",
          location: "Bogotá, CO",
          leadId: "FLW-004815",
          firstContact: "18/12/2026",
          assignedTo: "Lucas M.",
          messages: [
            { id: "c1", from: "lead", text: "¿El CRM consulta precios directamente desde Google Sheets?", time: "17:10" },
            { id: "c2", from: "ai", text: "¡Sí! Conecta Sheets en un clic y la IA responde siempre con precios actualizados.", time: "17:12", meta: "Respondido en 2s" },
          ],
          history: [
            { date: "18/12", text: "Captado por Facebook Messenger" },
            { date: "17:12", text: "Catálogo de precios confirmado" },
          ],
        },
        {
          id: "lucas",
          name: "Lucas Ferreira",
          initials: "LF",
          avatarBg: "bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "16:38",
          preview: "¡Aprobado! Pueden emitir factura",
          tags: ["Postventa", "Factura"],
          stageBadge: "Cerrado Ganado",
          language: "Español",
          location: "Lisboa, PT",
          leadId: "FLW-004802",
          firstContact: "14/12/2026",
          assignedTo: "Juliana A.",
          messages: [
            { id: "l1", from: "lead", text: "¡Aprobamos la propuesta! ¿Pueden enviar la factura automáticamente?", time: "16:35" },
            { id: "l2", from: "ai", text: "Borrador de factura listo para aprobación en 1 clic y postventa activada.", time: "16:38", meta: "Postventa activa" },
          ],
          history: [
            { date: "14/12", text: "Primer contacto por WhatsApp" },
            { date: "16:38", text: "Factura en espera de aprobación" },
          ],
        },
        {
          id: "bianca",
          name: "Bianca Martins",
          initials: "BM",
          avatarBg: "bg-amber-500/25 text-amber-200 border-amber-400/30",
          channel: "whatsapp",
          channelLabel: "WhatsApp",
          time: "16:05",
          preview: "¡Confirmado para el viernes 14:00!",
          isAiActive: true,
          tags: ["Agendado", "Recordatorio"],
          stageBadge: "Agendado",
          language: "Español",
          location: "Barcelona, ES",
          leadId: "FLW-004796",
          firstContact: "12/12/2026",
          assignedTo: "Pedro S.",
          messages: [
            { id: "b1", from: "lead", text: "¡Gracias! Confirmado para el viernes a las 14:00.", time: "16:03" },
            { id: "b2", from: "ai", text: "Perfecto Bianca. Guardado en Google Calendar con recordatorio 2h antes.", time: "16:05", meta: "Recordatorio activo" },
          ],
          history: [
            { date: "12/12", text: "Ingresó desde Ofertas" },
            { date: "16:05", text: "Recordatorio automático creado" },
          ],
        },
      ],
    };
  }

  return {
    chatsTitle: "Inbox",
    filters: { all: "Todas", unread: "Não lidas", ai: "IA Ativa" },
    composerPlaceholder: "Digite uma mensagem ou deixe a Flowy AI responder...",
    leadDetailsLabel: "Detalhes do Lead",
    crmMetaLabel: "Dados do CRM",
    interactionHistoryLabel: "Histórico de Interações",
    leadIdLabel: "Lead ID",
    firstContactLabel: "Primeiro contato",
    ownerLabel: "Responsável",
    addTagLabel: "+ Tag",
    viewAllLabel: "Ver tudo",
    aiReplyBadge: "Agente IA",
    aiMenuTitle: "Flowy AI",
    aiMenuActions: [
      { id: "tone", label: "Ajustar tom", preview: "Tom ajustado para consultivo e próximo." },
      { id: "qualify", label: "Qualificar lead", preview: "Score atualizado para 94/100 (Lead Quente)." },
      { id: "calendar", label: "Agendar reunião", preview: "Amanhã às 10:00 livre no Google Calendar." },
      { id: "summary", label: "Resumir conversa", preview: "Resumo salvo automaticamente no CRM." },
    ],
    teamMembers: [
      { id: "juliana", name: "Juliana A.", initials: "JA", color: "bg-violet-500/30 text-violet-200", online: true },
      { id: "pedro", name: "Pedro S.", initials: "PS", color: "bg-emerald-500/30 text-emerald-200", online: true },
      { id: "lucas", name: "Lucas M.", initials: "LM", color: "bg-sky-500/30 text-sky-200", online: true },
      { id: "carla", name: "Carla R.", initials: "CR", color: "bg-amber-500/30 text-amber-200", online: false },
    ],
    callouts: {
      workflow: "Fluxos de Automação",
      collab: "IA + Equipe Humana",
      omnichannel: "Inbox Multicanal",
      assignment: "Distribuição Automática",
      crm: "CRM Integrado",
      smartReply: "Qualificação & Agenda IA",
    },
    dockChannels: [
      { id: "whatsapp", label: "WhatsApp", bg: "bg-[#25D366]", fg: "text-white" },
      { id: "instagram", label: "Instagram", bg: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]", fg: "text-white" },
      { id: "facebook", label: "Facebook", bg: "bg-[#1877F2]", fg: "text-white" },
      { id: "messenger", label: "Messenger", bg: "bg-gradient-to-tr from-[#00B2FF] to-[#006AFF]", fg: "text-white" },
      { id: "email", label: "E-mail", bg: "bg-[#EF4444]", fg: "text-white" },
      { id: "meta-ads", label: "Meta Ads", bg: "bg-[#0668E1]", fg: "text-white" },
      { id: "calendar", label: "Google Calendar", bg: "bg-[#4285F4]", fg: "text-white" },
      { id: "sheets", label: "Google Sheets", bg: "bg-[#0F9D58]", fg: "text-white" },
      { id: "gbp", label: "Google Meu Negócio", bg: "bg-[#34A853]", fg: "text-white" },
      { id: "webhook", label: "Webhooks", bg: "bg-[#7C3AED]", fg: "text-white" },
      { id: "notion", label: "Notion", bg: "bg-zinc-900 border border-white/25", fg: "text-white" },
      { id: "telegram", label: "Telegram", bg: "bg-[#229ED9]", fg: "text-white" },
    ],
    conversations: [
      {
        id: "mariana",
        name: "Mariana Costa",
        initials: "MC",
        avatarBg: "bg-violet-500/25 text-violet-200 border-violet-400/30",
        channel: "whatsapp",
        channelLabel: "WhatsApp",
        time: "18:11",
        preview: "A IA qualifica os leads e agenda...?",
        unread: true,
        isAiActive: true,
        tags: ["Lead Quente", "Meta Ads", "Plano Pro"],
        stageBadge: "Lead Quente",
        language: "Português",
        location: "São Paulo, BR",
        leadId: "FLW-004821",
        firstContact: "20/12/2026",
        assignedTo: "Pedro S.",
        messages: [
          { id: "m1", from: "lead", text: "Oi! Vi a oferta no Instagram. Preciso de IA atendendo 24h no WhatsApp da nossa clínica.", time: "18:04" },
          { id: "m2", from: "ai", text: "Oi, Mariana! Atendemos WhatsApp, Instagram e Facebook automaticamente. Qual seu e-mail para enviarmos a proposta?", time: "18:05", meta: "Respondido em 3s" },
          { id: "m3", from: "lead", text: "mariana@bellavita.com.br, Clínica Bella Vita", time: "18:10" },
          { id: "m4", from: "ai", text: "Perfeito! Amanhã às 10:00 está livre no Google Calendar. Posso confirmar sua demonstração?", time: "18:11", meta: "Agenda sincronizada" },
        ],
        history: [
          { date: "Hoje", text: "Clicou no anúncio Meta • Campanha #04" },
          { date: "Hoje", text: "Qualificada 94/100 pelo Agente IA" },
          { date: "18:11", text: "Horário sugerido no Google Calendar" },
        ],
      },
      {
        id: "rafael",
        name: "Rafael Oliveira",
        initials: "RO",
        avatarBg: "bg-emerald-500/25 text-emerald-200 border-emerald-400/30",
        channel: "instagram",
        channelLabel: "Instagram",
        time: "17:47",
        preview: "Comentou QUERO na sua live",
        isAiActive: true,
        tags: ["IG Live", "Qualificado"],
        stageBadge: "Qualificado",
        language: "Português",
        location: "Curitiba, BR",
        leadId: "FLW-004819",
        firstContact: "19/12/2026",
        assignedTo: "Juliana A.",
        messages: [
          { id: "r1", from: "lead", text: "QUERO! Vi na live a automação de comentário para o Direct.", time: "17:45" },
          { id: "r2", from: "ai", text: "Pronto, Rafael! Enviei o link aqui no Direct e programei o follow-up de 24h.", time: "17:47", meta: "Automação Live" },
        ],
        history: [
          { date: "Hoje", text: "Palavra-chave detectada na Live" },
          { date: "17:47", text: "Follow-up 24h agendado" },
        ],
      },
      {
        id: "camila",
        name: "Camila Duarte",
        initials: "CD",
        avatarBg: "bg-sky-500/25 text-sky-200 border-sky-400/30",
        channel: "facebook",
        channelLabel: "Facebook",
        time: "17:12",
        preview: "Integra com Google Sheets?",
        tags: ["Follow-Up 24h", "Sheets"],
        stageBadge: "Lead Morno",
        language: "Português",
        location: "Belo Horizonte, BR",
        leadId: "FLW-004815",
        firstContact: "18/12/2026",
        assignedTo: "Lucas M.",
        messages: [
          { id: "c1", from: "lead", text: "O agente de IA consulta planos direto na nossa planilha do Google Sheets?", time: "17:10" },
          { id: "c2", from: "ai", text: "Sim! Você conecta em 1 clique e a IA sempre informa valores e produtos atualizados.", time: "17:12", meta: "Respondido em 2s" },
        ],
        history: [
          { date: "18/12", text: "Captada pelo Facebook Messenger" },
          { date: "17:12", text: "Catálogo de preços confirmado" },
        ],
      },
      {
        id: "lucas",
        name: "Lucas Ferreira",
        initials: "LF",
        avatarBg: "bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/30",
        channel: "whatsapp",
        channelLabel: "WhatsApp",
        time: "16:38",
        preview: "Aprovado! Pode emitir a nota fiscal",
        tags: ["Pós-venda", "Nota Fiscal"],
        stageBadge: "Fechado",
        language: "Português",
        location: "Porto Alegre, BR",
        leadId: "FLW-004802",
        firstContact: "14/12/2026",
        assignedTo: "Juliana A.",
        messages: [
          { id: "l1", from: "lead", text: "Fechamos o contrato! Conseguem emitir a nota fiscal automaticamente?", time: "16:35" },
          { id: "l2", from: "ai", text: "Rascunho de nota fiscal enviado para sua aprovação em 1 clique e pós-venda ativado!", time: "16:38", meta: "Pós-venda ativo" },
        ],
        history: [
          { date: "14/12", text: "Primeiro contato no WhatsApp" },
          { date: "16:38", text: "Card de aprovação de nota criado" },
        ],
      },
      {
        id: "bianca",
        name: "Bianca Martins",
        initials: "BM",
        avatarBg: "bg-amber-500/25 text-amber-200 border-amber-400/30",
        channel: "whatsapp",
        channelLabel: "WhatsApp",
        time: "16:05",
        preview: "Perfeito! Confirmado sexta às 14h",
        isAiActive: true,
        tags: ["Agendado", "Lembrete"],
        stageBadge: "Agendado",
        language: "Português",
        location: "Florianópolis, BR",
        leadId: "FLW-004796",
        firstContact: "12/12/2026",
        assignedTo: "Pedro S.",
        messages: [
          { id: "b1", from: "lead", text: "Obrigada! Confirmado para sexta-feira às 14h.", time: "16:03" },
          { id: "b2", from: "ai", text: "Combinado, Bianca! Agendado no Google Calendar com lembrete automático 2h antes.", time: "16:05", meta: "Lembrete ativo" },
        ],
        history: [
          { date: "12/12", text: "Entrou pelo funil de Ofertas" },
          { date: "16:05", text: "Lembrete automático criado" },
        ],
      },
    ],
  };
}

function ChannelDotIcon({ channel }: { channel: ChannelKey }) {
  if (channel === "whatsapp") {
    return (
      <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#25D366] text-white shrink-0">
        <MessageCircle className="h-2.5 w-2.5" />
      </span>
    );
  }
  if (channel === "instagram") {
    return (
      <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white shrink-0">
        <Share2 className="h-2.5 w-2.5" />
      </span>
    );
  }
  return (
    <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1877F2] text-white shrink-0">
      <Globe className="h-2.5 w-2.5" />
    </span>
  );
}

function DockIcon({ id }: { id: string }) {
  switch (id) {
    case "whatsapp":
      return <MessageCircle className="w-4 h-4" />;
    case "instagram":
      return <Share2 className="w-4 h-4" />;
    case "facebook":
      return <Globe className="w-4 h-4" />;
    case "messenger":
      return <MessageSquare className="w-4 h-4" />;
    case "email":
      return <Mail className="w-4 h-4" />;
    case "meta-ads":
      return <Target className="w-4 h-4" />;
    case "calendar":
      return <Calendar className="w-4 h-4" />;
    case "sheets":
      return <Database className="w-4 h-4" />;
    case "gbp":
      return <MapPin className="w-4 h-4" />;
    case "webhook":
      return <Webhook className="w-4 h-4" />;
    case "notion":
      return <FileText className="w-4 h-4" />;
    default:
      return <Send className="w-4 h-4" />;
  }
}

export function FlowikCrmDemoReel({ compact = false }: { compact?: boolean }) {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const copy = useMemo(() => getDemoCopy(locale), [locale]);

  const [filter, setFilter] = useState<"all" | "unread" | "ai">("all");
  const [selectedId, setSelectedId] = useState<string>(copy.conversations[0].id);
  const [assignedId, setAssignedId] = useState<string>("pedro");
  const [activeAiAction, setActiveAiAction] = useState<string | null>(null);

  const visibleConversations = useMemo(() => {
    if (filter === "unread") return copy.conversations.filter((c) => c.unread);
    if (filter === "ai") return copy.conversations.filter((c) => c.isAiActive);
    return copy.conversations;
  }, [copy.conversations, filter]);

  const activeConversation =
    copy.conversations.find((c) => c.id === selectedId) ?? copy.conversations[0];
  const activeMember =
    copy.teamMembers.find((m) => m.id === assignedId) ?? copy.teamMembers[1];
  const aiPreview = copy.aiMenuActions.find((a) => a.id === activeAiAction)?.preview;

  const railIcons = [
    { id: "dash", Icon: LayoutDashboard, active: false },
    { id: "inbox", Icon: Inbox, active: true },
    { id: "offers", Icon: Target, active: false },
    { id: "leads", Icon: Users, active: false },
    { id: "flows", Icon: GitBranch, active: false, highlight: true },
    { id: "calendar", Icon: Calendar, active: false },
    { id: "followup", Icon: Repeat, active: false },
    { id: "reports", Icon: BarChart3, active: false },
  ];

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="relative mx-auto w-full text-left select-none lg:px-14 xl:px-16 pb-8">
      {/* === 6 Floating Annotated Callout Pills + Curved SVG Arrows (Desktop lg+) === */}
      {!compact && (
        <div className="hidden lg:block pointer-events-none">
          {/* Left-Top: Fluxos de Automação */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.2, ease }}
            className="absolute -left-6 xl:-left-16 top-[168px] z-30 flex flex-col items-start"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] flex items-center justify-center text-white shrink-0">
                <Workflow className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap leading-tight">
                {copy.callouts.workflow}
              </span>
            </div>
            <svg width="78" height="36" viewBox="0 0 78 36" fill="none" className="ml-10 -mt-0.5 text-emerald-400">
              <path d="M4 2 C12 28, 46 28, 72 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M64 15 L73 20 L66 27" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.div>

          {/* Left-Mid: IA + Equipe Humana */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.35, ease }}
            className="absolute -left-6 xl:-left-14 top-[312px] z-30 flex items-center"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#10B981] to-[#22D3EE] flex items-center justify-center text-[#06110E] shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap leading-tight">
                {copy.callouts.collab}
              </span>
            </div>
            <svg width="74" height="38" viewBox="0 0 74 38" fill="none" className="-ml-1 mt-6 text-[#22D3EE]">
              <path d="M4 32 C28 32, 48 22, 68 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M59 8 L69 7 L66 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.div>

          {/* Left-Bottom: Inbox Multicanal */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.45, ease }}
            className="absolute -left-2 xl:-left-10 bottom-[42px] z-30 flex flex-col items-start"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] flex items-center justify-center text-white shrink-0">
                <Inbox className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                {copy.callouts.omnichannel}
              </span>
            </div>
            <svg width="76" height="44" viewBox="0 0 76 44" fill="none" className="ml-8 -mt-1 text-emerald-400">
              <path d="M6 2 C8 30, 38 38, 70 36" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M63 30 L71 36 L63 42" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.div>

          {/* Right-Top: Distribuição Automática */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.25, ease }}
            className="absolute -right-6 xl:-right-16 -top-[18px] z-30 flex items-center"
          >
            <svg width="56" height="40" viewBox="0 0 56 40" fill="none" className="mt-6 mr-1 text-[#22D3EE]">
              <path d="M52 10 C32 10, 18 18, 6 32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M6 22 L5 33 L15 31" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#10B981] to-[#2DD4BF] flex items-center justify-center text-[#05110E] shrink-0">
                <Shuffle className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                {copy.callouts.assignment}
              </span>
            </div>
          </motion.div>

          {/* Right-Mid: CRM Integrado */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.38, ease }}
            className="absolute -right-6 xl:-right-16 top-[168px] z-30 flex flex-col items-end"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#3B82F6] to-[#6366F1] flex items-center justify-center text-white shrink-0">
                <Tag className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                {copy.callouts.crm}
              </span>
            </div>
            <svg width="60" height="44" viewBox="0 0 60 44" fill="none" className="mr-8 -mt-1 text-emerald-400">
              <path d="M52 2 C46 28, 28 34, 6 32" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M13 26 L5 32 L13 38" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.div>

          {/* Right-Lower: Qualificação & Agenda IA */}
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.55, delay: 0.5, ease }}
            className="absolute -right-6 xl:-right-16 bottom-[122px] z-30 flex flex-col items-end"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-[#11111A]/95 backdrop-blur-md px-3 py-2 shadow-[0_14px_34px_rgba(0,0,0,0.75)]">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#22D3EE] flex items-center justify-center text-white shrink-0">
                <Languages className="w-3.5 h-3.5" />
              </span>
              <span className="text-[11px] font-semibold text-white whitespace-nowrap">
                {copy.callouts.smartReply}
              </span>
            </div>
            <svg width="78" height="36" viewBox="0 0 78 36" fill="none" className="mr-14 -mt-1 text-[#22D3EE]">
              <path d="M72 2 C60 28, 30 30, 6 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="M14 16 L5 20 L11 28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.div>
        </div>
      )}

      {/* === Authentic Flowik CRM macOS App Window === */}
      <div className="relative rounded-2xl border border-white/[0.13] bg-[#0B0B11] shadow-[0_32px_96px_rgba(0,0,0,0.92)] overflow-hidden">
        {/* Top macOS Chrome */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] bg-[#0E0E15]">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]/90" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]/90" />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-0.5 text-[10px] font-mono text-zinc-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>app.flowik.online / crm / inbox</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono text-[#C4B5FD]">
            <Zap className="w-3 h-3" />
            <span>IA 24/7</span>
          </div>
        </div>

        {/* 4-Column CRM Workspace Shell */}
        <div
          className={`grid grid-cols-1 md:grid-cols-12 ${
            compact ? "min-h-[380px]" : "min-h-[470px] sm:min-h-[500px]"
          }`}
        >
          {/* Col 1: Slim Icon Sidebar */}
          <aside className="hidden md:flex md:col-span-1 flex-col items-center justify-between py-3.5 border-r border-white/[0.07] bg-[#08080D]">
            <div className="flex flex-col items-center gap-2.5 w-full">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#4F46E5] flex items-center justify-center text-white text-xs font-bold shadow-[0_6px_18px_rgba(124,58,237,0.45)] mb-1">
                F
              </div>
              {railIcons.map(({ id, Icon, active, highlight }) => (
                <div
                  key={id}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                    active
                      ? "bg-[#8B5CF6]/20 text-[#C4B5FD] border border-[#8B5CF6]/35"
                      : highlight
                      ? "bg-emerald-400/12 text-emerald-300 border border-emerald-400/25"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              ))}
            </div>
            <img
              src="/images/flowy/flowy-assistant.png"
              alt="Flowy AI"
              className="w-8 h-8 object-contain"
            />
          </aside>

          {/* Col 2: Conversations List */}
          <div className="md:col-span-3 border-b md:border-b-0 md:border-r border-white/[0.07] bg-[#0B0B11] flex flex-col">
            <div className="p-3 border-b border-white/[0.06]">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-white">{copy.chatsTitle}</h3>
                <span className="rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/30 px-1.5 py-0.5 text-[9px] font-mono text-[#E9D5FF]">
                  {visibleConversations.length}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px]">
                {(["all", "unread", "ai"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      filter === key
                        ? "bg-white text-[#09090B] font-semibold"
                        : "text-zinc-400 hover:text-white bg-white/[0.04]"
                    }`}
                  >
                    {copy.filters[key]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 divide-y divide-white/[0.04] overflow-hidden">
              {visibleConversations.map((conv) => {
                const isSelected = conv.id === activeConversation.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#8B5CF6]/[0.12] border-l-2 border-l-[#8B5CF6]"
                        : "hover:bg-white/[0.03] border-l-2 border-l-transparent"
                    }`}
                  >
                    <div className="relative shrink-0 mt-0.5">
                      <div
                        className={`w-8 h-8 rounded-full border flex items-center justify-center text-[10px] font-semibold ${conv.avatarBg}`}
                      >
                        {conv.initials}
                      </div>
                      <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-[#0B0B11] p-[1px]">
                        <ChannelDotIcon channel={conv.channel} />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-white truncate">
                          {conv.name}
                        </span>
                        <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                          {conv.time}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                        {conv.preview}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {conv.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded px-1.5 py-[1px] text-[8.5px] font-medium bg-white/[0.06] text-zinc-300 border border-white/[0.06]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Col 3: Center Chat Thread + Floating Team Assignment & Flowy AI Popovers */}
          <div className="md:col-span-5 relative flex flex-col justify-between bg-[#0D0D14] p-3.5 sm:p-4 border-b md:border-b-0 md:border-r border-white/[0.07]">
            {/* Chat header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-full border flex items-center justify-center text-[10px] font-semibold shrink-0 ${activeConversation.avatarBg}`}
                >
                  {activeConversation.initials}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {activeConversation.name}
                  </p>
                  <p className="text-[9.5px] text-zinc-400 flex items-center gap-1">
                    <ChannelDotIcon channel={activeConversation.channel} />
                    <span>{activeConversation.channelLabel}</span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-emerald-300 font-mono">{activeMember.name}</span>
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-400/25 px-2 py-0.5 text-[9px] font-mono text-emerald-300 shrink-0">
                IA 24/7
              </span>
            </div>

            {/* Floating Top-Right Team Assignment Dropdown (like Reference Image 4) */}
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.25, ease }}
              className="hidden sm:block absolute top-11 right-3 z-20 w-[132px] rounded-xl border border-white/[0.14] bg-[#13131D]/98 backdrop-blur-md p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.85)]"
            >
              {copy.teamMembers.map((member) => {
                const isSelected = member.id === assignedId;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setAssignedId(member.id)}
                    className={`w-full flex items-center gap-2 rounded-lg px-2 py-1 text-[10px] transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-[#8B5CF6]/25 text-white font-semibold"
                        : "text-zinc-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        member.online ? "bg-emerald-400" : "bg-zinc-600"
                      }`}
                    />
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[8.5px] font-semibold shrink-0 ${member.color}`}
                    >
                      {member.initials}
                    </span>
                    <span className="truncate">{member.name}</span>
                  </button>
                );
              })}
            </motion.div>

            {/* Messages Thread */}
            <div className="flex-1 py-4 space-y-3 overflow-hidden relative z-10">
              {activeConversation.messages.map((msg, idx) => (
                <motion.div
                  key={`${activeConversation.id}-${msg.id}`}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: idx * 0.06 }}
                  className={`flex flex-col ${msg.from === "ai" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-[11px] leading-relaxed ${
                      msg.from === "ai"
                        ? "rounded-tr-sm bg-gradient-to-br from-[#7C3AED] to-[#4F46E5] text-white shadow-[0_8px_22px_rgba(124,58,237,0.32)]"
                        : "rounded-tl-sm bg-white/[0.07] border border-white/[0.09] text-zinc-100"
                    }`}
                  >
                    {msg.from === "ai" && (
                      <div className="flex items-center gap-1 text-[9px] font-mono text-violet-100/90 mb-0.5">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{copy.aiReplyBadge}</span>
                      </div>
                    )}
                    <p>{msg.text}</p>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 px-1 text-[9px] font-mono text-zinc-500">
                    <span>{msg.time}</span>
                    {msg.from === "ai" && <CheckCheck className="w-2.5 h-2.5 text-emerald-400" />}
                    {msg.meta && <span className="text-[#A78BFA]">{msg.meta}</span>}
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Bottom Composer + Floating Flowy AI Action Popover (like Reference Image 4) */}
            <div className="relative pt-2 border-t border-white/[0.07]">
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.35, ease }}
                className="hidden sm:block mb-2 w-[178px] rounded-xl border border-white/[0.14] bg-[#13131D]/98 backdrop-blur-md p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.85)]"
              >
                <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold text-[#C4B5FD] border-b border-white/[0.07] mb-1">
                  <Bot className="w-3 h-3" />
                  <span>{copy.aiMenuTitle}</span>
                </div>
                {copy.aiMenuActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setActiveAiAction(act.id === activeAiAction ? null : act.id)}
                    className={`w-full flex items-center gap-2 rounded-lg px-2 py-1 text-[10px] transition-colors cursor-pointer ${
                      activeAiAction === act.id
                        ? "bg-[#8B5CF6]/25 text-white font-medium"
                        : "text-zinc-300 hover:bg-white/[0.06]"
                    }`}
                  >
                    <Wand2 className="w-3 h-3 text-[#A78BFA] shrink-0" />
                    <span className="truncate">{act.label}</span>
                  </button>
                ))}
                {aiPreview && (
                  <p className="mt-1 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-400/20 text-[9px] text-emerald-300 leading-snug">
                    {aiPreview}
                  </p>
                )}
              </motion.div>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.10] bg-[#0A0A10] px-3 py-2">
                <span className="text-[10.5px] text-zinc-500 truncate">
                  {copy.composerPlaceholder}
                </span>
                <div className="flex items-center gap-2 text-zinc-400 shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <Paperclip className="w-3.5 h-3.5" />
                  <Mic className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          </div>

          {/* Col 4: Integrated CRM Lead Details Drawer */}
          <aside className="md:col-span-3 bg-[#0B0B11] p-3.5 flex flex-col gap-3.5">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-full border flex items-center justify-center text-xs font-semibold shrink-0 ${activeConversation.avatarBg}`}
              >
                {activeConversation.initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {activeConversation.name}
                </p>
                <span className="inline-flex items-center rounded-md bg-[#8B5CF6]/20 border border-[#8B5CF6]/35 px-1.5 py-0.5 text-[9px] font-medium text-[#E9D5FF] mt-0.5">
                  {activeConversation.stageBadge}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-[10px] text-zinc-400 pb-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-2">
                <ChannelDotIcon channel={activeConversation.channel} />
                <span className="text-zinc-200">{activeConversation.channelLabel}</span>
              </div>
              <div className="flex items-center gap-2">
                <Languages className="w-3 h-3 text-zinc-500" />
                <span>{activeConversation.language}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-3 h-3 text-zinc-500" />
                <span>{activeConversation.location}</span>
              </div>
            </div>

            <div className="space-y-2 pb-3 border-b border-white/[0.06]">
              <p className="text-[10px] font-semibold text-zinc-300 flex items-center gap-1.5">
                <Tag className="w-3 h-3 text-[#A78BFA]" />
                <span>{copy.leadDetailsLabel}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {activeConversation.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-white/[0.10] bg-white/[0.05] px-2 py-0.5 text-[9.5px] text-zinc-200"
                  >
                    {tag}
                  </span>
                ))}
                <span className="inline-flex items-center gap-0.5 rounded-md border border-dashed border-white/[0.18] px-1.5 py-0.5 text-[9.5px] text-zinc-400">
                  <Plus className="w-2.5 h-2.5" />
                  <span>{copy.addTagLabel.replace("+ ", "")}</span>
                </span>
              </div>
            </div>

            <div className="space-y-1.5 text-[10px] pb-3 border-b border-white/[0.06]">
              <p className="font-semibold text-zinc-300 mb-1">{copy.crmMetaLabel}</p>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">{copy.leadIdLabel}</span>
                <span className="font-mono text-zinc-200">{activeConversation.leadId}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">{copy.firstContactLabel}</span>
                <span className="font-mono text-zinc-200">{activeConversation.firstContact}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">{copy.ownerLabel}</span>
                <span className="text-emerald-300 font-medium">{activeMember.name}</span>
              </div>
            </div>

            <div className="space-y-2 flex-1">
              <p className="text-[10px] font-semibold text-zinc-300">
                {copy.interactionHistoryLabel}
              </p>
              <div className="space-y-1.5">
                {activeConversation.history.map((item, i) => (
                  <div key={i} className="flex items-start gap-2 text-[9.5px]">
                    <span className="font-mono text-zinc-500 shrink-0 w-10">{item.date}</span>
                    <span className="text-zinc-300 leading-snug">{item.text}</span>
                  </div>
                ))}
              </div>
              <p className="text-[9.5px] text-[#A78BFA] font-medium pt-0.5">{copy.viewAllLabel}</p>
            </div>
          </aside>
        </div>
      </div>

      {/* === Bottom Floating Multichannel Integrations Dock (like Reference Image 4) === */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.4, ease }}
        className="relative z-20 -mt-5 mx-auto w-fit max-w-full rounded-2xl border border-white/[0.14] bg-[#101018]/95 backdrop-blur-xl px-3 sm:px-4 py-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
      >
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
          {copy.dockChannels.map((ch) => (
            <span
              key={ch.id}
              title={ch.label}
              aria-label={ch.label}
              className={`inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full shadow-md transition-transform hover:-translate-y-0.5 ${ch.bg} ${ch.fg}`}
            >
              <DockIcon id={ch.id} />
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
