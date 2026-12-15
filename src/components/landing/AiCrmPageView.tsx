"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Zap,
  MessageSquare,
  PhoneCall,
  Calendar,
  TrendingUp,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Clock,
  Users,
  BarChart3,
  Target,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { formatCurrency, formatNumber, getCurrencyForLocale } from "@/i18n/config";

interface SalesScenario {
  id: string;
  tabLabel: string;
  channel: string;
  timeNote: string;
  buyerName: string;
  buyerRole: string;
  incomingText: string;
  aiActionSteps: string[];
  outcomeBadge: string;
  closerSummary: string;
  savedMinutes: string;
}

interface SpeedOption {
  id: "15m" | "2h" | "nextday";
  label: string;
  upliftRate: number;
}

interface ConversionCopy {
  badge: string;
  heroTitle: string;
  heroSub: string;
  primaryCta: string;
  secondaryCta: string;
  trustPoints: string[];
  roiEyebrow: string;
  roiTitle: string;
  roiSub: string;
  leadsSliderLabel: string;
  ticketSliderLabel: string;
  speedLabel: string;
  speedOptions: SpeedOption[];
  roiResultTitle: string;
  roiRevenueLabel: string;
  roiDealsLabel: string;
  roiHoursLabel: string;
  roiDisclaimer: string;
  roiCta: string;
  scenariosTitle: string;
  scenariosSub: string;
  buyerSaidLabel: string;
  crmResultLabel: string;
  closerBriefLabel: string;
  savedTimeLabel: string;
  scenarios: SalesScenario[];
  compareTitle: string;
  compareSub: string;
  beforeTitle: string;
  beforeBadge: string;
  beforeItems: string[];
  afterTitle: string;
  afterBadge: string;
  afterItems: string[];
  outcomesTitle: string;
  outcomesSub: string;
  outcomes: {
    iconKey: "clock" | "target" | "users" | "trending";
    metric: string;
    title: string;
    desc: string;
  }[];
  launchTitle: string;
  launchSub: string;
  launchSteps: { step: string; title: string; desc: string }[];
}

const COPY: Record<"pt-BR" | "es" | "en", ConversionCopy> = {
  "pt-BR": {
    badge: "VENDAS NO PILOTO AUTOMÁTICO · 24/7",
    heroTitle: "Cada lead respondido em 5 segundos. Sua equipe só entra para fechar.",
    heroSub:
      "Você já paga caro por cliques no Google e Instagram para deixar leads esperando horas no WhatsApp, SMS ou telefone. A IA da Flowik atende, qualifica e agenda reuniões automaticamente 24/7 — entregando o cliente pronto para comprar na mão do seu vendedor.",
    primaryCta: "Testar 3 dias grátis",
    secondaryCta: "Simular meu ganho",
    trustPoints: [
      "Atende WhatsApp, SMS e ligações 24h",
      "Configuração em menos de 10 minutos",
      "3 dias grátis · cancele quando quiser",
    ],
    roiEyebrow: "SIMULADOR DE RECEITA",
    roiTitle: "Quanto dinheiro sua empresa perde por demorar para responder?",
    roiSub:
      "Ajuste os números da sua operação atual e veja quanto a resposta em menos de 5 segundos pode recuperar todo mês.",
    leadsSliderLabel: "Leads recebidos por mês",
    ticketSliderLabel: "Valor médio da sua venda",
    speedLabel: "Tempo atual até a primeira resposta",
    speedOptions: [
      { id: "15m", label: "Até 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 a 3 horas", upliftRate: 0.06 },
      { id: "nextday", label: "Só no outro dia", upliftRate: 0.095 },
    ],
    roiResultTitle: "Potencial adicional com Flowik CRM",
    roiRevenueLabel: "Receita mensal estimada recuperada",
    roiDealsLabel: "Novos negócios fechados / mês",
    roiHoursLabel: "Horas economizadas do time",
    roiDisclaimer: "Estimativa baseada em ganhos médios de velocidade no primeiro atendimento 24/7.",
    roiCta: "Começar 3 dias grátis",
    scenariosTitle: "Veja um lead real virar reunião agendada",
    scenariosSub:
      "Sem menus robóticos. A IA conversa no tom da sua empresa, entende áudio, texto, foto ou PDF e move o negócio adiante.",
    buyerSaidLabel: "O que o cliente enviou",
    crmResultLabel: "O que a IA fez no CRM em segundos",
    closerBriefLabel: "Resumo pronto para o vendedor fechar",
    savedTimeLabel: "Tempo poupado",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. Lead às 22h no WhatsApp",
        channel: "WhatsApp",
        timeNote: "22:14 · Fora do expediente",
        buyerName: "Fernanda Ribeiro",
        buyerRole: "Clínica & Estética (12 unidades)",
        incomingText:
          "\"Oi, vi o anúncio de vocês. Temos 12 unidades e hoje perdemos metade dos contatos que chamam à noite porque ninguém responde na hora. Dá para testar essa semana?\"",
        aiActionSteps: [
          "Respondeu em 4 segundos no WhatsApp com o tom consultivo da sua marca",
          "Confirmou número de unidades, orçamento e urgência sem parecer robô",
          "Classificou o lead como Quente (Nota 94) e moveu para Reunião Agendada",
          "Reservou horário na agenda do vendedor para amanhã às 10:00",
        ],
        outcomeBadge: "Reunião confirmada para amanhã 10h",
        closerSummary:
          "Compradora decisora com 12 unidades, dor imediata de perda de leads noturnos e pronta para começar esta semana. Basta abrir a call com a proposta.",
        savedMinutes: "35 min de triagem poupados",
      },
      {
        id: "voice-sms",
        tabLabel: "2. Ligação + SMS no horário de pico",
        channel: "Ligação + SMS",
        timeNote: "14:32 · Time em reunião",
        buyerName: "Marcelo Teixeira",
        buyerRole: "Construtora Horizonte",
        incomingText:
          "Ligação recebida enquanto todos os consultores estavam ocupados. O cliente queria saber disponibilidade, prazo e receber apresentação.",
        aiActionSteps: [
          "Atendeu a chamada na hora sem caixa postal e entendeu exatamente o pedido",
          "Enviou apresentação em PDF e confirmação de horário via SMS e WhatsApp",
          "Registrou áudio transcrito, orçamento e próxima etapa no funil de vendas",
          "Notificou o consultor responsável apenas com os dados prontos",
        ],
        outcomeBadge: "Lead salvo e qualificado durante o pico",
        closerSummary:
          "Interessado em implantação para 20 corretores neste mês. Apresentação enviada e cliente aguarda ligação de fechamento às 16h.",
        savedMinutes: "42 min de retorno e cadastro poupados",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. Orçamento parado há 5 dias",
        channel: "Follow-up Automático",
        timeNote: "Dia 5 · Reativação inteligente",
        buyerName: "Patrícia Gomes",
        buyerRole: "Distribuidora Sul",
        incomingText:
          "\"Desculpa a correria! A diretoria pediu só para confirmar se conseguimos incluir mais 5 acessos no mês seguinte caso a equipe cresça.\"",
        aiActionSteps: [
          "Identificou orçamento aberto há 5 dias sem resposta e retomou o contato com naturalidade",
          "Tirou a dúvida na hora com base nos documentos da sua empresa",
          "Atualizou a temperatura de Morno para Pronto para Fechar",
          "Colocou alerta no topo do painel: \"Quem precisa de atenção hoje?\"",
        ],
        outcomeBadge: "Venda recuperada que iria esfriar",
        closerSummary:
          "Única objeção era flexibilidade para adicionar 5 usuários depois. Dúvida respondida — cliente pronta para assinar hoje.",
        savedMinutes: "Venda resgatada no piloto automático",
      },
    ],
    compareTitle: "Sua equipe comercial foi contratada para fechar, não para copiar conversa",
    compareSub:
      "Compare o dia a dia de uma operação travada por respostas manuais com uma equipe usando IA nativa dentro do Flowik CRM.",
    beforeTitle: "Sem IA integrada ao CRM",
    beforeBadge: "Dinheiro na mesa",
    beforeItems: [
      "Leads de anúncios chamam à noite ou no almoço e compram do concorrente mais rápido.",
      "Vendedores gastam 60% do tempo fazendo triagem de curiosos e digitando dados no funil.",
      "Ligações perdidas e mensagens de SMS viram oportunidades esquecidas.",
      "Orçamentos enviados ficam dias sem follow-up porque ninguém dá conta de lembrar.",
      "Gestor não sabe quem realmente vai fechar essa semana nem onde o funil trava.",
    ],
    afterTitle: "Com a IA nativa do Flowik CRM",
    afterBadge: "Máquina de conversão",
    afterItems: [
      "Todo lead recebe atendimento inteligente em menos de 5 segundos, 24 horas por dia.",
      "O time comercial abre o dia apenas com reuniões agendadas e clientes prontos.",
      "WhatsApp, SMS, ligações, áudios e PDFs organizados em um único histórico.",
      "Follow-ups automáticos resgatam propostas paradas no momento exato.",
      "Você pergunta \"quem precisa de atenção hoje?\" e recebe ações claras para faturar mais.",
    ],
    outcomesTitle: "Resultados que aparecem já na primeira semana",
    outcomesSub: "Feito para transformar mais investimento em mídia em vendas reais.",
    outcomes: [
      {
        iconKey: "clock",
        metric: "< 5 seg",
        title: "Zero lead esfriando na fila",
        desc: "Quem responde primeiro leva 78% das vendas. Sua empresa passa a atender na hora — inclusive sábados, domingos e madrugadas.",
      },
      {
        iconKey: "target",
        metric: "3x mais",
        title: "Vendedores focados em quem vai comprar",
        desc: "A IA filtra curiosos, coleta orçamento e prazo e entrega o lead já pontuado e resumido em uma linha.",
      },
      {
        iconKey: "users",
        metric: "1 clique",
        title: "Passagem humana sem o cliente repetir nada",
        desc: "Quando o cliente pede atendimento humano, seu vendedor assume na mesma tela já lendo o resumo completo e todas as mensagens.",
      },
      {
        iconKey: "trending",
        metric: "+34%",
        title: "Mais propostas convertidas em contrato",
        desc: "Nenhum orçamento fica esquecido: regras automáticas reengajam clientes no timing certo antes de perder o negócio.",
      },
    ],
    launchTitle: "No ar em menos de 10 minutos",
    launchSub: "Sem projetos demorados ou consultorias caras. Conecte e comece hoje.",
    launchSteps: [
      {
        step: "01",
        title: "Conecte seus canais",
        desc: "Leia o QR Code do WhatsApp e ative SMS e ligações em poucos cliques.",
      },
      {
        step: "02",
        title: "Ensine seu negócio",
        desc: "Suba sua tabela de preços, catálogo ou FAQs para a IA responder igual ao seu melhor vendedor.",
      },
      {
        step: "03",
        title: "Receba leads prontos",
        desc: "Teste grátis por 3 dias e acompanhe a IA qualificando e agendando enquanto você vende.",
      },
    ],
  },
  en: {
    badge: "SALES ON AUTOPILOT · 24/7",
    heroTitle: "Every lead answered in 5 seconds. Your team steps in only to close.",
    heroSub:
      "You already pay heavily for ads and clicks—stop letting high-intent leads wait hours on WhatsApp, SMS, or missed calls. Flowik AI responds, qualifies, and books meetings 24/7, handing sales-ready buyers directly to your closers.",
    primaryCta: "Start 3-day free trial",
    secondaryCta: "Simulate my ROI",
    trustPoints: [
      "Covers WhatsApp, SMS & calls 24/7",
      "Live in under 10 minutes",
      "3 days free · cancel anytime",
    ],
    roiEyebrow: "REVENUE SIMULATOR",
    roiTitle: "How much revenue is slow response costing you every month?",
    roiSub:
      "Adjust your monthly lead volume and average deal size to see what replying in under 5 seconds puts back into your pipeline.",
    leadsSliderLabel: "Monthly incoming leads",
    ticketSliderLabel: "Average deal value",
    speedLabel: "Your current first-response time",
    speedOptions: [
      { id: "15m", label: "Under 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 to 3 hours", upliftRate: 0.06 },
      { id: "nextday", label: "Next business day", upliftRate: 0.095 },
    ],
    roiResultTitle: "Estimated monthly lift with Flowik CRM",
    roiRevenueLabel: "Estimated recovered monthly revenue",
    roiDealsLabel: "Extra deals closed / month",
    roiHoursLabel: "Sales team hours saved",
    roiDisclaimer: "Estimate based on industry speed-to-lead conversion gains from 24/7 instant qualification.",
    roiCta: "Start 3 days free",
    scenariosTitle: "See a real lead turn into a booked meeting",
    scenariosSub:
      "No robotic phone trees. Flowik AI understands voice notes, text, images, and PDFs in your brand voice and moves deals forward.",
    buyerSaidLabel: "What the buyer sent",
    crmResultLabel: "What the AI handled in seconds",
    closerBriefLabel: "Ready-to-close brief for your rep",
    savedTimeLabel: "Time saved",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. 10:14 PM WhatsApp Lead",
        channel: "WhatsApp",
        timeNote: "10:14 PM · After hours",
        buyerName: "Elena Vance",
        buyerRole: "BrightSmile Clinics (12 locations)",
        incomingText:
          "\"Hi! Saw your ad. We run 12 clinics and lose half our evening inquiries because nobody answers right away. Can we test this week?\"",
        aiActionSteps: [
          "Replied in 4 seconds on WhatsApp matching your consultative tone",
          "Confirmed location count, timeline, and budget naturally",
          "Scored lead Hot (94/100) and moved card to Demo Booked",
          "Locked in tomorrow's 10:00 AM slot on your closer's calendar",
        ],
        outcomeBadge: "Demo booked for tomorrow 10 AM",
        closerSummary:
          "Multi-location buyer (12 clinics) with urgent after-hours lead drop-off, ready to launch this week. Join the call with the proposal ready.",
        savedMinutes: "35 min qualification saved",
      },
      {
        id: "voice-sms",
        tabLabel: "2. Missed Call + SMS at Peak Hour",
        channel: "Call + SMS",
        timeNote: "2:32 PM · Reps in meetings",
        buyerName: "Marcus Reid",
        buyerRole: "Horizon Builders",
        incomingText:
          "Inbound phone inquiry while all reps were on calls. Prospect asked about availability, timeline, and pricing.",
        aiActionSteps: [
          "Picked up immediately instead of voicemail and captured exact needs",
          "Sent pricing brochure PDF and calendar link via SMS & WhatsApp",
          "Saved call summary, budget range, and stage update in CRM",
          "Alerted the assigned rep with everything ready for closing",
        ],
        outcomeBadge: "Peak-hour buyer captured & qualified",
        closerSummary:
          "Looking to onboard a 20-rep sales floor this month. Pricing brochure reviewed; expecting closing call at 4 PM.",
        savedMinutes: "42 min callback & data entry saved",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. Stalled Quote Rescued (Day 5)",
        channel: "Smart Follow-up",
        timeNote: "Day 5 · Automatic recovery",
        buyerName: "Clara Bennett",
        buyerRole: "Apex Distribution",
        incomingText:
          "\"Sorry for the delay! Finance only asked if we can add 5 extra seats next month if the team expands.\"",
        aiActionSteps: [
          "Spotted a 5-day idle proposal and sent a friendly, timely check-in",
          "Answered the seat-expansion question using your uploaded pricing FAQ",
          "Upgraded deal temperature from Warm to Ready to Close",
          "Pinned action under \"Who needs attention today?\"",
        ],
        outcomeBadge: "Deal saved before going cold",
        closerSummary:
          "Only remaining objection was flexible seat expansion next month. Cleared automatically — buyer is ready for the contract link.",
        savedMinutes: "Stalled revenue recovered automatically",
      },
    ],
    compareTitle: "Your reps were hired to close deals — not copy WhatsApp chats",
    compareSub:
      "See the difference between a team buried in manual follow-ups and a team backed by Flowik's CRM-native AI.",
    beforeTitle: "Without CRM-native AI",
    beforeBadge: "Revenue leaking",
    beforeItems: [
      "Paid ad leads message after hours and end up buying from whoever replies first.",
      "Closers spend 60% of their day chasing unqualified inquiries and typing CRM notes.",
      "Missed calls and unanswered SMS threads turn into forgotten deals.",
      "Sent proposals go cold because reps can't track every follow-up manually.",
      "Managers have zero clarity on which deals will actually close this week.",
    ],
    afterTitle: "With Flowik AI inside the CRM",
    afterBadge: "Conversion engine",
    afterItems: [
      "Every prospect gets a helpful reply in under 5 seconds, 24/7.",
      "Sales reps start their morning with qualified demos and hot buyers ready to sign.",
      "WhatsApp, SMS, voice calls, voice notes, and PDFs live in one clean timeline.",
      "Automated follow-ups revive quiet quotes at the right moment.",
      "Ask \"who needs attention today?\" and get prioritized next steps to grow revenue.",
    ],
    outcomesTitle: "Results your team feels in week one",
    outcomesSub: "Built to turn existing marketing spend into higher closed revenue.",
    outcomes: [
      {
        iconKey: "clock",
        metric: "< 5 sec",
        title: "Zero leads cooling off in a queue",
        desc: "The first vendor to respond wins 78% of deals. Answer prospects instantly even on nights and weekends.",
      },
      {
        iconKey: "target",
        metric: "3x more",
        title: "Closers focused strictly on buyers",
        desc: "AI screens out tire-kickers, gathers budget & timeline, and gives reps a crisp one-line summary.",
      },
      {
        iconKey: "users",
        metric: "1 click",
        title: "Warm handoff without repetition",
        desc: "When a buyer asks for a specialist, your rep jumps into the exact conversation with full context.",
      },
      {
        iconKey: "trending",
        metric: "+34%",
        title: "Higher quote-to-close conversion",
        desc: "Timely automated check-ins rescue stalled quotes before competitors win them over.",
      },
    ],
    launchTitle: "Go live in under 10 minutes",
    launchSub: "No months-long implementation. Connect your channels and start converting today.",
    launchSteps: [
      {
        step: "01",
        title: "Connect your channels",
        desc: "Scan the WhatsApp QR code and enable SMS and voice lines in minutes.",
      },
      {
        step: "02",
        title: "Teach your business",
        desc: "Upload pricing sheets or FAQs so AI answers just like your top rep.",
      },
      {
        step: "03",
        title: "Step in to close",
        desc: "Start your 3-day free trial and let AI fill your pipeline with qualified buyers.",
      },
    ],
  },
  es: {
    badge: "VENTAS EN PILOTO AUTOMÁTICO · 24/7",
    heroTitle: "Cada lead respondido en 5 segundos. Tu equipo solo entra a cerrar.",
    heroSub:
      "Ya inviertes mucho en anuncios para dejar leads esperando horas en WhatsApp, SMS o llamadas perdidas. La IA de Flowik atiende, califica y agenda reuniones 24/7 — entregando compradores listos para cerrar a tus vendedores.",
    primaryCta: "Probar 3 días gratis",
    secondaryCta: "Simular mi ganancia",
    trustPoints: [
      "Cubre WhatsApp, SMS y llamadas 24/7",
      "En marcha en menos de 10 minutos",
      "3 días gratis · cancela cuando quieras",
    ],
    roiEyebrow: "SIMULADOR DE INGRESOS",
    roiTitle: "¿Cuánto dinero pierde tu empresa por tardar en responder?",
    roiSub:
      "Ajusta tus leads mensuales y ticket promedio para estimar cuánto puede recuperar la respuesta en menos de 5 segundos.",
    leadsSliderLabel: "Leads recibidos al mes",
    ticketSliderLabel: "Ticket promedio de venta",
    speedLabel: "Tiempo actual hasta la primera respuesta",
    speedOptions: [
      { id: "15m", label: "Hasta 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 a 3 horas", upliftRate: 0.06 },
      { id: "nextday", label: "Al día siguiente", upliftRate: 0.095 },
    ],
    roiResultTitle: "Potencial adicional con Flowik CRM",
    roiRevenueLabel: "Ingresos mensuales estimados recuperados",
    roiDealsLabel: "Ventas extra cerradas / mes",
    roiHoursLabel: "Horas ahorradas al equipo",
    roiDisclaimer: "Estimación basada en mejoras promedio de conversión al responder en menos de 5 segundos 24/7.",
    roiCta: "Empezar 3 días gratis",
    scenariosTitle: "Mira cómo un lead real se convierte en reunión",
    scenariosSub:
      "Sin menús robóticos. La IA entiende notas de voz, texto, imágenes y PDFs con el tono de tu marca y avanza la venta.",
    buyerSaidLabel: "Lo que envió el cliente",
    crmResultLabel: "Lo que resolvió la IA en segundos",
    closerBriefLabel: "Resumen listo para el vendedor",
    savedTimeLabel: "Tiempo ahorrado",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. Lead 22:14 en WhatsApp",
        channel: "WhatsApp",
        timeNote: "22:14 · Fuera de horario",
        buyerName: "Lucía Herrera",
        buyerRole: "Clínicas Lumière (12 sedes)",
        incomingText:
          "\"Hola, vi su anuncio. Tenemos 12 sedes y perdemos la mitad de las consultas nocturnas por no responder a tiempo. ¿Podemos probar esta semana?\"",
        aiActionSteps: [
          "Respondió en 4 segundos por WhatsApp con el tono consultivo de tu marca",
          "Validó cantidad de sedes, presupuesto y urgencia con naturalidad",
          "Calificó el lead como Caliente (94/100) y lo movió a Reunión Agendada",
          "Agendó llamada mañana a las 10:00 en el calendario del closer",
        ],
        outcomeBadge: "Reunión confirmada mañana 10:00",
        closerSummary:
          "Compradora decisora con 12 sedes y pérdida urgente de leads nocturnos, lista para empezar esta semana.",
        savedMinutes: "35 min de filtrado ahorrados",
      },
      {
        id: "voice-sms",
        tabLabel: "2. Llamada + SMS en hora pico",
        channel: "Llamada + SMS",
        timeNote: "14:32 · Equipo en reuniones",
        buyerName: "Carlos Méndez",
        buyerRole: "Constructora Horizonte",
        incomingText:
          "Llamada recibida mientras todos los asesores estaban ocupados. Pedía disponibilidad, plazos y presentación comercial.",
        aiActionSteps: [
          "Atendió la llamada al instante sin buzón de voz y captó la necesidad exacta",
          "Envió el brochure en PDF y confirmación por SMS y WhatsApp",
          "Guardó resumen de llamada, presupuesto y etapa en el CRM",
          "Notificó al asesor con todo listo para el cierre",
        ],
        outcomeBadge: "Lead capturado y calificado en hora pico",
        closerSummary:
          "Busca implementación para 20 asesores este mes. Presentación revisada; espera llamada de cierre a las 16:00.",
        savedMinutes: "42 min ahorrados",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. Presupuesto detenido (Día 5)",
        channel: "Seguimiento IA",
        timeNote: "Día 5 · Reactivación",
        buyerName: "Sofía Navarro",
        buyerRole: "Distribuidora Sur",
        incomingText:
          "\"Perdón la demora! Finanzas solo pidió confirmar si podemos sumar 5 usuarios más el mes que viene si crecemos.\"",
        aiActionSteps: [
          "Detectó propuesta sin respuesta por 5 días y retomó el contacto con tacto",
          "Respondió al instante usando tus FAQs comerciales",
          "Actualizó el estado a Listo para Cerrar",
          "Destacó el trato en \"¿Quién necesita atención hoy?\"",
        ],
        outcomeBadge: "Venta rescatada antes de enfriarse",
        closerSummary:
          "La única duda era ampliar 5 cupos el próximo mes. Aclarada — lista para recibir enlace de firma hoy.",
        savedMinutes: "Venta recuperada automáticamente",
      },
    ],
    compareTitle: "Contrataste vendedores para cerrar, no para copiar chats de WhatsApp",
    compareSub:
      "Compara una operación frenada por seguimiento manual frente a un equipo respaldado por Flowik.",
    beforeTitle: "Sin IA nativa en el CRM",
    beforeBadge: "Fuga de ventas",
    beforeItems: [
      "Los leads de anuncios escriben de noche y compran al competidor que contesta primero.",
      "Los asesores pierden el 60% del día filtrando curiosos y cargando notas manuales.",
      "Llamadas perdidas y SMS sin respuesta terminan olvidados.",
      "Las cotizaciones enviadas se enfrían por falta de seguimiento puntual.",
      "Dirección no sabe con claridad qué negocios cerrarán esta semana.",
    ],
    afterTitle: "Con la IA nativa de Flowik CRM",
    afterBadge: "Motor de conversión",
    afterItems: [
      "Cada prospecto recibe atención útil en menos de 5 segundos, 24/7.",
      "Tu equipo comercial arranca el día con demos agendadas y clientes listos.",
      "WhatsApp, SMS, llamadas, audios y PDFs conviven en un solo historial.",
      "Seguimientos automáticos reactivan presupuestos en el momento preciso.",
      "Pregunta \"¿quién necesita atención hoy?\" y obtén prioridades claras para vender más.",
    ],
    outcomesTitle: "Resultados visibles desde la primera semana",
    outcomesSub: "Diseñado para convertir tu inversión en marketing en ventas predecibles.",
    outcomes: [
      {
        iconKey: "clock",
        metric: "< 5 seg",
        title: "Cero leads enfriándose en espera",
        desc: "Quien responde primero cierra la mayoría de las ventas. Atiende al instante incluso noches y fines de semana.",
      },
      {
        iconKey: "target",
        metric: "3x más",
        title: "Asesores enfocados en quien sí compra",
        desc: "La IA filtra curiosos, recopila presupuesto y plazo y entrega un resumen claro en una línea.",
      },
      {
        iconKey: "users",
        metric: "1 clic",
        title: "Traspaso humano sin repetir nada",
        desc: "Cuando el cliente pide hablar con una persona, tu vendedor toma el chat leyendo todo el contexto.",
      },
      {
        iconKey: "trending",
        metric: "+34%",
        title: "Más propuestas cerradas",
        desc: "Reactivaciones automáticas rescatan cotizaciones pausadas antes de perder el trato.",
      },
    ],
    launchTitle: "En funcionamiento en menos de 10 minutos",
    launchSub: "Sin implementaciones eternas. Conecta tus canales y empieza hoy.",
    launchSteps: [
      {
        step: "01",
        title: "Conecta tus canales",
        desc: "Escanea el QR de WhatsApp y activa SMS y llamadas en minutos.",
      },
      {
        step: "02",
        title: "Enseña tu negocio",
        desc: "Sube precios o preguntas frecuentes para que la IA responda como tu mejor asesor.",
      },
      {
        step: "03",
        title: "Entra solo a cerrar",
        desc: "Activa tu prueba gratis de 3 días y mira cómo la IA llena tu agenda comercial.",
      },
    ],
  },
};

function OutcomeIcon({ iconKey }: { iconKey: ConversionCopy["outcomes"][number]["iconKey"] }) {
  if (iconKey === "clock") return <Clock className="w-4 h-4 text-[#A78BFA]" />;
  if (iconKey === "target") return <Target className="w-4 h-4 text-[#A78BFA]" />;
  if (iconKey === "users") return <Users className="w-4 h-4 text-[#A78BFA]" />;
  return <TrendingUp className="w-4 h-4 text-[#A78BFA]" />;
}

export function AiCrmPageView() {
  const { locale } = useI18n();
  const copy = COPY[locale] ?? COPY.en;
  const currency = getCurrencyForLocale(locale);

  const defaultTicket = locale === "pt-BR" ? 1500 : locale === "es" ? 380 : 400;
  const minTicket = locale === "pt-BR" ? 300 : 100;
  const maxTicket = locale === "pt-BR" ? 10000 : 3000;
  const ticketStep = locale === "pt-BR" ? 100 : 50;

  const [monthlyLeads, setMonthlyLeads] = useState(400);
  const [avgTicket, setAvgTicket] = useState(defaultTicket);
  const [speedId, setSpeedId] = useState<SpeedOption["id"]>("2h");
  const [activeScenarioId, setActiveScenarioId] = useState<string>(copy.scenarios[0].id);

  // Clamp ticket cleanly when switching locales
  const effectiveTicket =
    avgTicket < minTicket || avgTicket > maxTicket ? defaultTicket : avgTicket;

  const selectedSpeed =
    copy.speedOptions.find((opt) => opt.id === speedId) ?? copy.speedOptions[1];

  const extraDeals = Math.max(2, Math.round(monthlyLeads * selectedSpeed.upliftRate));
  const recoveredRevenue = extraDeals * effectiveTicket;
  const savedHours = Math.max(18, Math.round((monthlyLeads * 8) / 60));

  const formattedTicket = formatCurrency(effectiveTicket, currency, locale) ?? `${effectiveTicket}`;
  const formattedRevenue = formatCurrency(recoveredRevenue, currency, locale) ?? `${recoveredRevenue}`;

  const scenario = copy.scenarios.find((s) => s.id === activeScenarioId) ?? copy.scenarios[0];

  return (
    <div className="bg-[#060609] text-[#F5F5F7]">
      {/* 1. Conversion Hero */}
      <section className="relative pt-32 pb-20 sm:pt-36 sm:pb-24 overflow-hidden chemicly-spotlight">
        <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
        <div className="absolute inset-x-0 top-10 h-[360px] chemicly-dot-halo pointer-events-none" />

        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.18em] text-[#C4B5FD]">
            <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{copy.badge}</span>
          </span>

          <h1 className="mt-6 text-[32px] leading-[1.1] sm:text-5xl md:text-[54px] font-semibold tracking-[-0.03em] sm:leading-[1.07] text-white">
            {copy.heroTitle}
          </h1>
          <p className="mt-5 text-sm sm:text-base text-zinc-300 max-w-2xl mx-auto leading-relaxed">
            {copy.heroSub}
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.primaryCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#roi-simulator"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              <BarChart3 className="w-4 h-4 text-[#A78BFA]" />
              <span>{copy.secondaryCta}</span>
            </a>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-zinc-400">
            {copy.trustPoints.map((pt) => (
              <span key={pt} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span>{pt}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Interactive Revenue / ROI Simulator */}
      <section id="roi-simulator" className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A78BFA]">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{copy.roiEyebrow}</span>
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.roiTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.roiSub}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Inputs */}
            <div className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6 sm:p-7 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label htmlFor="leads-range" className="text-xs sm:text-sm font-medium text-zinc-200">
                    {copy.leadsSliderLabel}
                  </label>
                  <span className="font-mono text-sm font-semibold text-white">
                    {formatNumber(monthlyLeads, locale)}
                  </span>
                </div>
                <input
                  id="leads-range"
                  type="range"
                  min={100}
                  max={4000}
                  step={50}
                  value={monthlyLeads}
                  onChange={(e) => setMonthlyLeads(Number(e.target.value))}
                  className="w-full accent-[#8B5CF6] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label htmlFor="ticket-range" className="text-xs sm:text-sm font-medium text-zinc-200">
                    {copy.ticketSliderLabel}
                  </label>
                  <span className="font-mono text-sm font-semibold text-white">
                    {formattedTicket}
                  </span>
                </div>
                <input
                  id="ticket-range"
                  type="range"
                  min={minTicket}
                  max={maxTicket}
                  step={ticketStep}
                  value={effectiveTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="w-full accent-[#8B5CF6] cursor-pointer"
                />
              </div>

              <div>
                <p className="text-xs sm:text-sm font-medium text-zinc-200 mb-2.5">
                  {copy.speedLabel}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {copy.speedOptions.map((opt) => {
                    const active = opt.id === speedId;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSpeedId(opt.id)}
                        className={`rounded-xl px-3 py-2.5 text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? "bg-white text-[#09090B] font-semibold"
                            : "border border-white/[0.10] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Output Card */}
            <div className="lg:col-span-5 rounded-2xl border border-[#8B5CF6]/40 bg-gradient-to-b from-[#171126] via-[#0E0B18] to-[#0B0B10] p-6 sm:p-7 flex flex-col justify-between shadow-[0_0_50px_rgba(139,92,246,0.16)]">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#C4B5FD]">
                  {copy.roiResultTitle}
                </p>

                <div className="mt-5 pb-5 border-b border-white/[0.10]">
                  <p className="text-xs text-zinc-400">{copy.roiRevenueLabel}</p>
                  <p className="mt-1.5 text-2xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums break-words">
                    + {formattedRevenue}
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[11px] text-zinc-400">{copy.roiDealsLabel}</p>
                    <p className="mt-1 text-xl font-semibold text-emerald-400 tabular-nums">
                      +{formatNumber(extraDeals, locale)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-400">{copy.roiHoursLabel}</p>
                    <p className="mt-1 text-xl font-semibold text-[#C4B5FD] tabular-nums">
                      +{formatNumber(savedHours, locale)}h
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <Link
                  href="/pricing"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
                >
                  <span>{copy.roiCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
                  {copy.roiDisclaimer}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Real Buyer Journey Scenarios */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.scenariosTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.scenariosSub}
            </p>
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            {copy.scenarios.map((item) => {
              const selected = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveScenarioId(item.id)}
                  className={`rounded-full px-4 py-2 text-xs font-medium transition-all cursor-pointer ${
                    selected
                      ? "bg-white text-[#09090B] font-semibold shadow-[0_4px_20px_rgba(255,255,255,0.18)]"
                      : "border border-white/[0.10] bg-[#0E0E13] text-zinc-400 hover:text-white hover:border-white/20"
                  }`}
                >
                  {item.tabLabel}
                </button>
              );
            })}
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Customer Need */}
            <div className="lg:col-span-5 rounded-2xl border border-white/[0.09] bg-[#0B0B10] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
                    {scenario.channel.includes("SMS") || scenario.channel.includes("Call") || scenario.channel.includes("Llamada") || scenario.channel.includes("Ligação") ? (
                      <PhoneCall className="w-3.5 h-3.5 text-[#A78BFA]" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5 text-[#A78BFA]" />
                    )}
                    <span>{copy.buyerSaidLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.10] bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                    <Clock className="w-3 h-3 text-[#A78BFA]" />
                    <span>{scenario.timeNote}</span>
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-white">{scenario.buyerName}</p>
                    <p className="text-xs text-zinc-500">{scenario.buyerRole}</p>
                  </div>
                  <span className="rounded-md bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 px-2.5 py-1 text-[10px] font-mono text-[#C4B5FD]">
                    {scenario.channel}
                  </span>
                </div>

                <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#121218] p-4">
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {scenario.incomingText}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-zinc-400">
                <span>{copy.savedTimeLabel}</span>
                <span className="font-mono text-emerald-400">{scenario.savedMinutes}</span>
              </div>
            </div>

            {/* Right: Commercial Outcome */}
            <div className="lg:col-span-7 rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-b from-[#13111E] via-[#0B0B10] to-[#0B0B10] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#C4B5FD]">
                  <Zap className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{copy.crmResultLabel}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
                  <Calendar className="w-3 h-3" />
                  <span>{scenario.outcomeBadge}</span>
                </span>
              </div>

              <ul className="space-y-3">
                {scenario.aiActionSteps.map((step) => (
                  <li key={step} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ul>

              <div className="rounded-xl border border-white/[0.08] bg-[#121218] p-4">
                <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.12em] text-[#C4B5FD] mb-1.5">
                  <Users className="w-3.5 h-3.5" />
                  <span>{copy.closerBriefLabel}</span>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">{scenario.closerSummary}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Before vs After */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.compareTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.compareSub}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                <h3 className="text-base font-semibold text-zinc-200">{copy.beforeTitle}</h3>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-zinc-400">
                  {copy.beforeBadge}
                </span>
              </div>
              <ul className="mt-5 space-y-3.5">
                {copy.beforeItems.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-400">
                    <XCircle className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-b from-[#171126] via-[#0D0B14] to-[#0A0A0E] p-6 sm:p-7 shadow-[0_0_50px_rgba(139,92,246,0.14)]">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.10]">
                <h3 className="text-base font-semibold text-white">{copy.afterTitle}</h3>
                <span className="rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[10px] font-mono text-[#E9D5FF]">
                  {copy.afterBadge}
                </span>
              </div>
              <ul className="mt-5 space-y-3.5">
                {copy.afterItems.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 5. 4 Business Outcomes */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.outcomesTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400">{copy.outcomesSub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
            {copy.outcomes.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] hover:border-[#8B5CF6]/35 transition-colors p-6"
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="w-9 h-9 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 flex items-center justify-center">
                    <OutcomeIcon iconKey={item.iconKey} />
                  </div>
                  <span className="text-lg font-semibold text-white font-mono">
                    {item.metric}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. 3-Step Launch */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-white">
              {copy.launchTitle}
            </h2>
            <p className="mt-2.5 text-xs sm:text-sm text-zinc-400">{copy.launchSub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {copy.launchSteps.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6"
              >
                <span className="text-xs font-mono text-[#A78BFA]">{s.step}</span>
                <h3 className="mt-2 text-base font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
