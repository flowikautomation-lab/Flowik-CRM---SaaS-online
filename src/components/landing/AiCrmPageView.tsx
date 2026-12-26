"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Flame,
  MessageSquare,
  Mic,
  Repeat,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { formatCurrency, formatNumber, getCurrencyForLocale } from "@/i18n/config";

interface SpeedOption {
  id: "15m" | "2h" | "nextday";
  label: string;
  upliftRate: number;
}

interface CoolingStep {
  timeLabel: string;
  heatPercent: number;
  tag: string;
  detail: string;
  barClass: string;
}

interface QualificationScenario {
  id: string;
  tabLabel: string;
  channel: string;
  timeNote: string;
  buyerName: string;
  buyerRole: string;
  incomingText: string;
  aiSteps: string[];
  outcomeBadge: string;
  closerSummary: string;
  savedTime: string;
}

interface AiCopy {
  badge: string;
  heroTitle: string;
  heroHighlight: string;
  heroSub: string;
  primaryCta: string;
  secondaryCta: string;
  trustPoints: string[];
  heroFloat1Title: string;
  heroFloat1Sub: string;
  heroFloat2Title: string;
  heroFloat2Sub: string;
  coolingEyebrow: string;
  coolingTitle: string;
  coolingSub: string;
  coolingCalloutValue: string;
  coolingCalloutText: string;
  coolingSteps: CoolingStep[];
  mascotEyebrow: string;
  mascotTitle: string;
  mascotSub: string;
  mascotTabs: Array<{
    id: "assistant" | "agents";
    label: string;
    title: string;
    subtitle: string;
    image: string;
    bullets: string[];
    badge: string;
  }>;
  galleryEyebrow: string;
  galleryTitle: string;
  galleryItems: Array<{ image: string; title: string; desc: string }>;
  scenariosTitle: string;
  scenariosSub: string;
  buyerLabel: string;
  aiStepsLabel: string;
  closerLabel: string;
  scenarios: QualificationScenario[];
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
  compareTitle: string;
  compareSub: string;
  beforeTitle: string;
  beforeBadge: string;
  beforeItems: string[];
  afterTitle: string;
  afterBadge: string;
  afterItems: string[];
  launchTitle: string;
  launchSub: string;
  launchSteps: Array<{ step: string; title: string; desc: string }>;
  launchCtaPrimary: string;
  launchCtaSecondary: string;
}

const COPY: Record<"pt-BR" | "es" | "en", AiCopy> = {
  "pt-BR": {
    badge: "FLOWY AI & AGENTES INTELIGENTES",
    heroTitle: "Qualificação de leads em segundos.",
    heroHighlight: "Atendimento rápido sem perder tempo.",
    heroSub:
      "Conheça o Flowy AI e os Agentes de IA do Flowik CRM. Eles respondem cada cliente em WhatsApp, Instagram, Facebook e E-mail 24h por dia, fazem a qualificação de leads com precisão e entregam compradores prontos para sua equipe vender mais.",
    primaryCta: "Testar 3 dias grátis",
    secondaryCta: "Ver em quanto tempo um lead esfria",
    trustPoints: [
      "Resposta em menos de 5 segundos",
      "Atendimento de qualidade 24h",
      "Zero leads perdidos na fila",
    ],
    heroFloat1Title: "Lead qualificado em 3,2s",
    heroFloat1Sub: "WhatsApp · Nota 94/100",
    heroFloat2Title: "Flowy AI ativo",
    heroFloat2Sub: "Copiloto por texto e voz",
    coolingEyebrow: "A CIÊNCIA DA VELOCIDADE",
    coolingTitle: "Em quantos segundos um lead esfria após o primeiro contato?",
    coolingSub:
      "Quando o cliente chama e não recebe resposta imediata, o interesse cai segundo após segundo. Veja o impacto real do tempo de espera na qualificação de leads:",
    coolingCalloutValue: "78%",
    coolingCalloutText:
      "das vendas ficam com a primeira empresa que responde. Depois de 300 segundos (5 minutos), a chance de qualificação de leads despenca drasticamente.",
    coolingSteps: [
      {
        timeLabel: "0 a 5 segundos",
        heatPercent: 100,
        tag: "Flowik IA · Pico máximo",
        detail: "Atenção total do comprador. Até 21x mais chance de qualificação de leads e agendamento imediato.",
        barClass: "from-emerald-400 to-cyan-400",
      },
      {
        timeLabel: "60 segundos",
        heatPercent: 70,
        tag: "Atenção começa a cair",
        detail: "O cliente já abriu outras abas ou começou a comparar fornecedores no celular.",
        barClass: "from-amber-400 to-yellow-400",
      },
      {
        timeLabel: "5 minutos (300s)",
        heatPercent: 32,
        tag: "Queda crítica",
        detail: "A chance de qualificação de leads cai quase 9x. Muitos já falaram com o concorrente.",
        barClass: "from-orange-500 to-amber-500",
      },
      {
        timeLabel: "30 minutos",
        heatPercent: 11,
        tag: "Lead frio",
        detail: "O momento de compra passou. Sua equipe agora precisa interromper a rotina para tentar resgatar.",
        barClass: "from-rose-500 to-orange-500",
      },
      {
        timeLabel: "Mais de 2 horas",
        heatPercent: 4,
        tag: "Oportunidade perdida",
        detail: "O dinheiro pago no anúncio virou custo sem retorno porque o atendimento chegou tarde.",
        barClass: "from-zinc-600 to-zinc-700",
      },
    ],
    mascotEyebrow: "DUAS INTELIGÊNCIAS NO MESMO CRM",
    mascotTitle: "O que o Flowy AI e os Agentes de IA fazem pela sua empresa",
    mascotSub:
      "Um trabalha nos bastidores ajudando você e seu time. Os outros atendem seus clientes 24h por dia com agilidade e qualidade.",
    mascotTabs: [
      {
        id: "assistant",
        label: "Assistente Flowy AI (No CRM)",
        title: "Seu copiloto comercial dentro do painel",
        subtitle:
          "O Flowy AI conhece seus agentes, seus funis e seus dados reais em ambiente isolado. Você fala por voz ou digita, e ele organiza sua operação em segundos.",
        image: "/images/flowy/flowy-assistant.png",
        badge: "Copiloto Interno",
        bullets: [
          "Ouve comandos por áudio (transcrição automática) ou texto.",
          "Resume leads quentes, gargalos e quem precisa de atenção hoje.",
          "Sugere melhorias em prompts, fluxos e regras do seu agente.",
          "Só altera qualquer configuração do CRM quando você clica em Permitir.",
        ],
      },
      {
        id: "agents",
        label: "Agentes de IA (Com seus clientes)",
        title: "Linha de frente 24/7 para atendimento e qualificação de leads",
        subtitle:
          "Cada agente assume o nome, o tom de voz, os produtos, o FAQ e as objeções da sua empresa para responder com naturalidade em todos os canais.",
        image: "/images/flowy/flowy-ai-glasses.png",
        badge: "Atendimento 24/7",
        bullets: [
          "Responde texto, áudio, fotos e PDFs no WhatsApp, Instagram, Facebook e E-mail.",
          "Faz a qualificação de leads em segundos (frio, morno ou quente).",
          "Consulta sua agenda e marca reuniões no Google Calendar sem conflitos.",
          "Executa follow-up automático de 24h e 48h e transfere para humano quando necessário.",
        ],
      },
    ],
    galleryEyebrow: "NA ROTINA DA SUA EQUIPE",
    galleryTitle: "Onde o Flowy AI entra em ação todos os dias",
    galleryItems: [
      {
        image: "/images/flowy/flowy-tour.png",
        title: "Ensina e guia sua equipe",
        desc: "Onboarding e tour interativo passo a passo para ninguém perder tempo aprendendo ferramenta.",
      },
      {
        image: "/images/flowy/flowy-offers.png",
        title: "Acompanha cada campanha",
        desc: "Ajuda você a entender qual anúncio trouxe mais leads qualificados e onde otimizar.",
      },
      {
        image: "/images/flowy/flowy-success.png",
        title: "Acelera suas vendas",
        desc: "Garante atendimento de qualidade sem atrasos para sua equipe focar apenas em fechar negócios.",
      },
    ],
    scenariosTitle: "Veja a qualificação de leads funcionando na prática",
    scenariosSub:
      "Sem menus robóticos. A IA entende áudio, texto, imagem e comentário, e conduz o cliente até o próximo passo.",
    buyerLabel: "Mensagem do cliente",
    aiStepsLabel: "O que a IA fez em segundos",
    closerLabel: "Resumo pronto para o vendedor",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. Lead às 22h no WhatsApp",
        channel: "WhatsApp",
        timeNote: "22:14 · Fora do expediente",
        buyerName: "Fernanda Ribeiro",
        buyerRole: "Clínica & Estética (12 unidades)",
        incomingText:
          "\"Oi, vi o anúncio de vocês. Temos 12 unidades e perdemos contatos à noite porque ninguém responde rápido. Dá para testar essa semana?\"",
        aiSteps: [
          "Respondeu em 4 segundos com atendimento consultivo e natural",
          "Fez a qualificação de leads entendendo unidades, urgência e objetivo",
          "Classificou como Quente (94/100) e criou o resumo no CRM",
          "Marcou reunião no Google Calendar para amanhã às 10:00",
        ],
        outcomeBadge: "Reunião agendada para amanhã 10h",
        closerSummary:
          "Decisora com 12 unidades, urgência real e pronta para reunião. Equipe entra só para apresentar a proposta e fechar a venda.",
        savedTime: "35 min economizados",
      },
      {
        id: "instagram-live",
        tabLabel: "2. Live e Comentários no Instagram",
        channel: "Instagram Direct",
        timeNote: "Ao vivo · Gatilho automático",
        buyerName: "Rafael Oliveira",
        buyerRole: "Distribuidora Norte",
        incomingText:
          "Comentou a palavra-chave \"QUERO\" durante a transmissão ao vivo no Instagram.",
        aiSteps: [
          "Identificou a palavra-chave instantaneamente sem intervenção manual",
          "Enviou mensagem personalizada no Direct com link e apresentação",
          "Abriu a conversa no Inbox identificada como Instagram",
          "Deu sequência na qualificação de leads e capturou telefone e e-mail",
        ],
        outcomeBadge: "Direct enviado e lead qualificado",
        closerSummary:
          "Lead engajado ao vivo. Histórico salvo no CRM com canal identificado e pronto para acompanhamento comercial.",
        savedTime: "40 min de resposta manual poupados",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. Follow-Up 24h e 48h",
        channel: "Pós-atendimento",
        timeNote: "Automação 24h / 48h",
        buyerName: "Patrícia Gomes",
        buyerRole: "Distribuidora Sul",
        incomingText:
          "\"Desculpa a correria! A diretoria só queria confirmar se podemos incluir mais 5 acessos caso a equipe cresça.\"",
        aiSteps: [
          "Retomou contato em 24h de forma educada e contextualizada",
          "Respondeu a dúvida usando o FAQ e regras oficiais da empresa",
          "Atualizou a temperatura de Morno para Quente",
          "Notificou o vendedor no painel para finalizar a venda",
        ],
        outcomeBadge: "Proposta reativada no piloto automático",
        closerSummary:
          "Dúvida resolvida na hora. Cliente pronta para confirmar o pedido hoje sem você perder tempo cobrando manualmente.",
        savedTime: "Venda protegida sem esforço",
      },
    ],
    roiEyebrow: "SIMULADOR COMERCIAL",
    roiTitle: "Quanto tempo e quantas vendas você recupera respondendo rápido?",
    roiSub:
      "Ajuste o volume mensal da sua empresa e veja o impacto real de fazer a qualificação de leads em menos de 5 segundos.",
    leadsSliderLabel: "Leads recebidos por mês",
    ticketSliderLabel: "Valor médio de cada venda",
    speedLabel: "Tempo atual até a primeira resposta",
    speedOptions: [
      { id: "15m", label: "Até 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 a 3 horas", upliftRate: 0.06 },
      { id: "nextday", label: "Só no outro dia", upliftRate: 0.095 },
    ],
    roiResultTitle: "Potencial com qualificação de leads 24/7",
    roiRevenueLabel: "Potencial adicional em vendas / mês",
    roiDealsLabel: "Vendas extras estimadas",
    roiHoursLabel: "Horas ganhas da equipe",
    roiDisclaimer: "Estimativa ilustrativa baseada na velocidade de primeiro atendimento 24/7.",
    roiCta: "Testar 3 dias grátis",
    compareTitle: "Venda mais sem deixar seu time preso respondendo dúvidas repetidas",
    compareSub: "Compare uma rotina lenta com atendimento manual versus uma operação apoiada pelo Flowy AI.",
    beforeTitle: "Sem IA integrada ao CRM",
    beforeBadge: "Perda de tempo",
    beforeItems: [
      "Leads chamam à noite e esfriam antes de receber a primeira resposta.",
      "Equipe gasta horas fazendo triagem manual de contatos fora do perfil.",
      "Comentários no Instagram e mensagens no Facebook ficam sem retorno.",
      "Orçamentos param sem follow-up automático de 24h e 48h.",
      "Gestor não sabe quais oportunidades precisam de atenção hoje.",
    ],
    afterTitle: "Com Flowy AI & Agentes Flowik",
    afterBadge: "Atendimento rápido",
    afterItems: [
      "Qualificação de leads em menos de 5 segundos, inclusive finais de semana.",
      "Vendedores entram na conversa com resumo pronto e reunião agendada.",
      "WhatsApp, Instagram, Facebook e E-mail unificados no mesmo Inbox.",
      "Follow-up 24h e 48h e lembretes de reunião rodando sozinhos.",
      "Flowy AI analisa seu funil e sugere ações com sua aprovação.",
    ],
    launchTitle: "Ative sua qualificação de leads em 3 passos",
    launchSub: "Simples, rápido e com o Flowy AI te acompanhando do início ao fim.",
    launchSteps: [
      {
        step: "01",
        title: "Conecte seus canais",
        desc: "Leia o QR Code do WhatsApp e conecte Instagram, Facebook e Google Calendar.",
      },
      {
        step: "02",
        title: "Ensine sua empresa",
        desc: "Adicione produtos, FAQ, objeções e o tom de voz que seus clientes já conhecem.",
      },
      {
        step: "03",
        title: "Foque em vender",
        desc: "Acompanhe a qualificação de leads em tempo real e receba clientes prontos para fechar.",
      },
    ],
    launchCtaPrimary: "Testar 3 dias grátis",
    launchCtaSecondary: "Ver todos os planos",
  },
  en: {
    badge: "FLOWY AI & INTELLIGENT AGENTS",
    heroTitle: "Lead qualification in seconds.",
    heroHighlight: "Fast support without wasting time.",
    heroSub:
      "Meet Flowy AI and Flowik CRM's AI Agents. They reply across WhatsApp, Instagram, Facebook, and Email 24/7, handle lead qualification accurately, and hand sales-ready buyers directly to your team.",
    primaryCta: "Start 3-day free trial",
    secondaryCta: "See how fast leads cool down",
    trustPoints: [
      "Replies in under 5 seconds",
      "Quality 24/7 customer care",
      "Zero leads waiting in queue",
    ],
    heroFloat1Title: "Lead qualified in 3.2s",
    heroFloat1Sub: "WhatsApp · Score 94/100",
    heroFloat2Title: "Flowy AI active",
    heroFloat2Sub: "Voice & text copilot",
    coolingEyebrow: "THE SCIENCE OF SPEED",
    coolingTitle: "How many seconds until a lead cools down after first contact?",
    coolingSub:
      "Every second a prospect waits drains buying intent. See how response speed directly impacts lead qualification:",
    coolingCalloutValue: "78%",
    coolingCalloutText:
      "of sales go to the first company that responds. After 300 seconds (5 minutes), lead qualification odds drop sharply.",
    coolingSteps: [
      {
        timeLabel: "0 to 5 seconds",
        heatPercent: 100,
        tag: "Flowik AI · Peak intent",
        detail: "Full buyer attention. Up to 21x higher chance of lead qualification and instant booking.",
        barClass: "from-emerald-400 to-cyan-400",
      },
      {
        timeLabel: "60 seconds",
        heatPercent: 70,
        tag: "Attention fades",
        detail: "The buyer is already opening other tabs or comparing competitors on their phone.",
        barClass: "from-amber-400 to-yellow-400",
      },
      {
        timeLabel: "5 minutes (300s)",
        heatPercent: 32,
        tag: "Critical drop",
        detail: "Lead qualification drops nearly 9x. Many prospects have already moved on.",
        barClass: "from-orange-500 to-amber-500",
      },
      {
        timeLabel: "30 minutes",
        heatPercent: 11,
        tag: "Cold lead",
        detail: "The buying moment passed. Your reps now interrupt their day to chase a cold thread.",
        barClass: "from-rose-500 to-orange-500",
      },
      {
        timeLabel: "Over 2 hours",
        heatPercent: 4,
        tag: "Lost opportunity",
        detail: "Ad spend turns into sunk cost simply because the reply arrived too late.",
        barClass: "from-zinc-600 to-zinc-700",
      },
    ],
    mascotEyebrow: "TWO INTELLIGENCES IN ONE CRM",
    mascotTitle: "What Flowy AI and your AI Agents do for your business",
    mascotSub:
      "One works behind the scenes guiding your team. The others answer customers 24/7 with speed and quality.",
    mascotTabs: [
      {
        id: "assistant",
        label: "Flowy AI Copilot (Inside CRM)",
        title: "Your commercial copilot inside the workspace",
        subtitle:
          "Flowy AI understands your agents, pipelines, and live data inside your isolated workspace. Speak or type, and it organizes operations in seconds.",
        image: "/images/flowy/flowy-assistant.png",
        badge: "Internal Copilot",
        bullets: [
          "Takes voice notes (auto-transcribed) or text commands.",
          "Summarizes hot leads, bottlenecks, and who needs attention today.",
          "Suggests updates to prompts, flows, and agent settings.",
          "Applies CRM edits only after you click Allow.",
        ],
      },
      {
        id: "agents",
        label: "AI Agents (Customer-facing)",
        title: "24/7 front line for support and lead qualification",
        subtitle:
          "Each agent adopts your company name, tone, products, FAQ, and objection handling to reply naturally across every channel.",
        image: "/images/flowy/flowy-ai-glasses.png",
        badge: "24/7 Support",
        bullets: [
          "Handles text, audio, images & PDFs on WhatsApp, Instagram, Facebook & Email.",
          "Runs instant lead qualification (cold, warm, hot).",
          "Checks availability and books conflict-free Google Calendar meetings.",
          "Sends 24h and 48h follow-ups and hands off smoothly to humans.",
        ],
      },
    ],
    galleryEyebrow: "EVERYDAY TEAM IMPACT",
    galleryTitle: "Where Flowy AI helps every day",
    galleryItems: [
      {
        image: "/images/flowy/flowy-tour.png",
        title: "Guides your team",
        desc: "Step-by-step onboarding and interactive tour so everyone gets productive fast.",
      },
      {
        image: "/images/flowy/flowy-offers.png",
        title: "Tracks your campaigns",
        desc: "Shows which ads bring the best leads and where to improve follow-through.",
      },
      {
        image: "/images/flowy/flowy-success.png",
        title: "Speeds up sales",
        desc: "Delivers fast, high-quality care so your team spends time closing deals.",
      },
    ],
    scenariosTitle: "See lead qualification in real life",
    scenariosSub:
      "No rigid bot menus. AI understands voice notes, text, images, and comments, guiding every buyer smoothly.",
    buyerLabel: "Customer message",
    aiStepsLabel: "What AI completed in seconds",
    closerLabel: "Ready-to-sell brief",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. 10 PM WhatsApp Lead",
        channel: "WhatsApp",
        timeNote: "10:14 PM · After hours",
        buyerName: "Fernanda Ribeiro",
        buyerRole: "BrightSmile Clinics (12 locations)",
        incomingText:
          "\"Hi! Saw your ad. We have 12 locations and lose evening leads because nobody replies fast enough. Can we test this week?\"",
        aiSteps: [
          "Replied in 4 seconds with a natural, helpful tone",
          "Completed lead qualification for size, urgency, and goals",
          "Scored Hot (94/100) and saved a clean CRM summary",
          "Booked tomorrow's 10:00 AM meeting on Google Calendar",
        ],
        outcomeBadge: "Meeting booked for tomorrow 10 AM",
        closerSummary:
          "Multi-location buyer ready to meet tomorrow morning. Your closer enters solely to present and close.",
        savedTime: "35 min saved",
      },
      {
        id: "instagram-live",
        tabLabel: "2. Instagram Live Comment",
        channel: "Instagram Direct",
        timeNote: "Live · Auto trigger",
        buyerName: "Rafael Oliveira",
        buyerRole: "North Distribution",
        incomingText: "Commented the keyword \"INFO\" during an Instagram Live stream.",
        aiSteps: [
          "Detected keyword instantly without manual work",
          "Sent a personalized Direct message with offer link",
          "Logged thread inside Inbox tagged as Instagram",
          "Completed lead qualification and captured phone & email",
        ],
        outcomeBadge: "Direct sent & lead qualified",
        closerSummary: "High-intent live viewer captured automatically with full history inside the CRM.",
        savedTime: "40 min manual work saved",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. 24h & 48h Follow-Up",
        channel: "Post-sale",
        timeNote: "Automatic 24h / 48h",
        buyerName: "Patricia Gomes",
        buyerRole: "South Supply Co.",
        incomingText:
          "\"Sorry for the delay! Our team just wanted to confirm we can add 5 extra seats later if needed.\"",
        aiSteps: [
          "Sent a polite, contextual 24h follow-up automatically",
          "Answered the question using your official FAQ rules",
          "Updated temperature from Warm to Hot",
          "Alerted the sales rep to finalize the order",
        ],
        outcomeBadge: "Quote revived on autopilot",
        closerSummary: "Objection cleared instantly — buyer is ready to move forward without manual chasing.",
        savedTime: "Deal protected effortlessly",
      },
    ],
    roiEyebrow: "SALES IMPACT SIMULATOR",
    roiTitle: "How much time and revenue do you recover by replying fast?",
    roiSub: "Adjust your monthly volume to estimate the impact of lead qualification in under 5 seconds.",
    leadsSliderLabel: "Monthly incoming leads",
    ticketSliderLabel: "Average sale value",
    speedLabel: "Current time to first reply",
    speedOptions: [
      { id: "15m", label: "Under 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 to 3 hours", upliftRate: 0.06 },
      { id: "nextday", label: "Next day", upliftRate: 0.095 },
    ],
    roiResultTitle: "Potential with 24/7 lead qualification",
    roiRevenueLabel: "Estimated additional sales / mo",
    roiDealsLabel: "Extra sales estimated",
    roiHoursLabel: "Team hours saved",
    roiDisclaimer: "Illustrative estimate based on instant 24/7 first response.",
    roiCta: "Start 3-day free trial",
    compareTitle: "Sell more without trapping your team in repetitive chats",
    compareSub: "Compare slow manual triage against an operation powered by Flowy AI.",
    beforeTitle: "Without CRM-native AI",
    beforeBadge: "Time wasted",
    beforeItems: [
      "Evening leads cool down before getting a first reply.",
      "Reps spend hours screening unqualified inquiries manually.",
      "Instagram comments and Facebook DMs go unanswered.",
      "Quotes stall without automatic 24h & 48h follow-ups.",
      "Managers lack clarity on who needs attention today.",
    ],
    afterTitle: "With Flowy AI & Flowik Agents",
    afterBadge: "Fast support",
    afterItems: [
      "Lead qualification in under 5 seconds, nights and weekends.",
      "Closers step in with concise summaries and booked meetings.",
      "WhatsApp, Instagram, Facebook & Email inside one Inbox.",
      "24h & 48h follow-ups and reminders run automatically.",
      "Flowy AI reviews your funnel and proposes edits for approval.",
    ],
    launchTitle: "Activate lead qualification in 3 simple steps",
    launchSub: "Fast setup with Flowy AI guiding your workspace from start to finish.",
    launchSteps: [
      { step: "01", title: "Connect your channels", desc: "Scan WhatsApp QR Code and link Instagram, Facebook & Google Calendar." },
      { step: "02", title: "Teach your business", desc: "Add products, FAQs, objections, and your brand voice." },
      { step: "03", title: "Focus on selling", desc: "Watch live lead qualification and close ready buyers." },
    ],
    launchCtaPrimary: "Start 3-day free trial",
    launchCtaSecondary: "View all plans",
  },
  es: {
    badge: "FLOWY AI & AGENTES INTELIGENTES",
    heroTitle: "Calificación de leads en segundos.",
    heroHighlight: "Atención rápida sin perder tiempo.",
    heroSub:
      "Conoce a Flowy AI y los Agentes de IA de Flowik CRM. Responden en WhatsApp, Instagram, Facebook y E-mail 24/7, realizan la calificación de leads con precisión y entregan clientes listos para vender.",
    primaryCta: "Probar 3 días gratis",
    secondaryCta: "Ver qué tan rápido se enfría un lead",
    trustPoints: [
      "Respuesta en menos de 5 segundos",
      "Atención de calidad 24/7",
      "Cero leads esperando en cola",
    ],
    heroFloat1Title: "Lead calificado en 3.2s",
    heroFloat1Sub: "WhatsApp · Nota 94/100",
    heroFloat2Title: "Flowy AI activo",
    heroFloat2Sub: "Copiloto por voz y texto",
    coolingEyebrow: "LA CIENCIA DE LA VELOCIDAD",
    coolingTitle: "¿En cuántos segundos se enfría un lead tras el primer contacto?",
    coolingSub:
      "Cada segundo de espera reduce el interés del comprador. Observa cómo el tiempo impacta la calificación de leads:",
    coolingCalloutValue: "78%",
    coolingCalloutText:
      "de las ventas van a la primera empresa que responde. Tras 300 segundos (5 minutos), la calificación de leads cae drásticamente.",
    coolingSteps: [
      {
        timeLabel: "0 a 5 segundos",
        heatPercent: 100,
        tag: "Flowik IA · Máximo interés",
        detail: "Atención total. Hasta 21x más probabilidad de calificación de leads y reunión inmediata.",
        barClass: "from-emerald-400 to-cyan-400",
      },
      {
        timeLabel: "60 segundos",
        heatPercent: 70,
        tag: "Atención dispersa",
        detail: "El cliente ya abrió otras pestañas o está comparando competidores en su teléfono.",
        barClass: "from-amber-400 to-yellow-400",
      },
      {
        timeLabel: "5 minutos (300s)",
        heatPercent: 32,
        tag: "Caída crítica",
        detail: "La calificación de leads cae casi 9x. Muchos ya hablaron con otro proveedor.",
        barClass: "from-orange-500 to-amber-500",
      },
      {
        timeLabel: "30 minutos",
        heatPercent: 11,
        tag: "Lead frío",
        detail: "El impulso pasó. Tu equipo debe interrumpir su día para intentar retomarlo.",
        barClass: "from-rose-500 to-orange-500",
      },
      {
        timeLabel: "Más de 2 horas",
        heatPercent: 4,
        tag: "Oportunidad perdida",
        detail: "El presupuesto del anuncio se perdió porque la respuesta llegó tarde.",
        barClass: "from-zinc-600 to-zinc-700",
      },
    ],
    mascotEyebrow: "DOS INTELIGENCIAS EN UN CRM",
    mascotTitle: "Qué hacen Flowy AI y los Agentes de IA por tu empresa",
    mascotSub:
      "Uno trabaja internamente ayudando a tu equipo. Los otros atienden clientes 24/7 con rapidez y calidad.",
    mascotTabs: [
      {
        id: "assistant",
        label: "Asistente Flowy AI (En el CRM)",
        title: "Tu copiloto comercial dentro del panel",
        subtitle:
          "Flowy AI conoce tus agentes, embudos y datos reales en tu espacio aislado. Habla por voz o escribe y organiza todo en segundos.",
        image: "/images/flowy/flowy-assistant.png",
        badge: "Copiloto Interno",
        bullets: [
          "Escucha audios (transcripción automática) o comandos de texto.",
          "Resume leads calientes, bloqueos y prioridades del día.",
          "Sugiere mejoras en prompts, flujos y reglas.",
          "Solo aplica cambios cuando haces clic en Permitir.",
        ],
      },
      {
        id: "agents",
        label: "Agentes de IA (Con clientes)",
        title: "Primera línea 24/7 para atención y calificación de leads",
        subtitle:
          "Cada agente usa el nombre, tono, productos, FAQ y objeciones de tu empresa para responder de forma natural.",
        image: "/images/flowy/flowy-ai-glasses.png",
        badge: "Atención 24/7",
        bullets: [
          "Responde texto, audio, fotos y PDF en WhatsApp, Instagram, Facebook y E-mail.",
          "Realiza calificación de leads al instante (frío, tibio, caliente).",
          "Agenda reuniones en Google Calendar sin conflictos.",
          "Ejecuta follow-up automático 24h y 48h y deriva a humanos.",
        ],
      },
    ],
    galleryEyebrow: "EN EL DÍA A DÍA",
    galleryTitle: "Dónde te acompaña Flowy AI todos los días",
    galleryItems: [
      {
        image: "/images/flowy/flowy-tour.png",
        title: "Guía a tu equipo",
        desc: "Onboarding y tour paso a paso para empezar rápido sin perder tiempo.",
      },
      {
        image: "/images/flowy/flowy-offers.png",
        title: "Monitorea campañas",
        desc: "Muestra qué anuncios generan leads calificados y dónde optimizar.",
      },
      {
        image: "/images/flowy/flowy-success.png",
        title: "Acelera tus ventas",
        desc: "Garantiza atención de calidad sin demoras para enfocarte en cerrar.",
      },
    ],
    scenariosTitle: "Mira la calificación de leads en la práctica",
    scenariosSub: "Sin menús robóticos. La IA entiende audio, texto, imagen y comentarios.",
    buyerLabel: "Mensaje del cliente",
    aiStepsLabel: "Lo que resolvió la IA en segundos",
    closerLabel: "Resumen listo para vender",
    scenarios: [
      {
        id: "night-whatsapp",
        tabLabel: "1. Lead 22:00 en WhatsApp",
        channel: "WhatsApp",
        timeNote: "22:14 · Fuera de horario",
        buyerName: "Fernanda Ribeiro",
        buyerRole: "Clínicas Bella Vita (12 sedes)",
        incomingText:
          "\"Hola, vi su anuncio. Tenemos 12 sedes y perdemos contactos de noche por no responder rápido. ¿Probamos esta semana?\"",
        aiSteps: [
          "Respondió en 4 segundos con atención natural",
          "Completó la calificación de leads validando sedes y urgencia",
          "Asignó nota 94/100 y guardó el resumen en el CRM",
          "Agendó reunión mañana a las 10:00 en Google Calendar",
        ],
        outcomeBadge: "Reunión confirmada mañana 10:00",
        closerSummary: "Compradora lista para reunión mañana. El equipo entra solo a cerrar la venta.",
        savedTime: "35 min ahorrados",
      },
      {
        id: "instagram-live",
        tabLabel: "2. Live y Comentarios Instagram",
        channel: "Instagram Direct",
        timeNote: "En vivo · Automático",
        buyerName: "Rafael Oliveira",
        buyerRole: "Distribuidora Norte",
        incomingText: "Comentó la palabra clave \"QUIERO\" durante un live de Instagram.",
        aiSteps: [
          "Detectó la palabra clave al instante",
          "Envió Direct personalizado con enlace",
          "Abrió el chat en Inbox identificado como Instagram",
          "Completó la calificación de leads y guardó datos de contacto",
        ],
        outcomeBadge: "Direct enviado y lead calificado",
        closerSummary: "Lead captado en vivo con todo el contexto guardado en el CRM.",
        savedTime: "40 min ahorrados",
      },
      {
        id: "followup-rescue",
        tabLabel: "3. Follow-Up 24h y 48h",
        channel: "Postventa",
        timeNote: "Automático 24h / 48h",
        buyerName: "Patricia Gomes",
        buyerRole: "Distribuidora Sur",
        incomingText:
          "\"Disculpa la demora. Queríamos confirmar si podemos añadir 5 usuarios más adelante.\"",
        aiSteps: [
          "Retomó la conversación en 24h de forma natural",
          "Respondió usando tu FAQ oficial",
          "Actualizó de Tibio a Caliente",
          "Avisó al vendedor para concretar la venta",
        ],
        outcomeBadge: "Propuesta reactivada automáticamente",
        closerSummary: "Duda aclarada al instante. Cliente lista para avanzar hoy.",
        savedTime: "Venta protegida",
      },
    ],
    roiEyebrow: "SIMULADOR COMERCIAL",
    roiTitle: "¿Cuánto tiempo y cuántas ventas recuperas respondiendo rápido?",
    roiSub: "Ajusta tu volumen mensual y calcula el impacto de la calificación de leads en menos de 5 segundos.",
    leadsSliderLabel: "Leads recibidos al mes",
    ticketSliderLabel: "Valor medio por venta",
    speedLabel: "Tiempo actual hasta la primera respuesta",
    speedOptions: [
      { id: "15m", label: "Hasta 15 min", upliftRate: 0.035 },
      { id: "2h", label: "1 a 3 horas", upliftRate: 0.06 },
      { id: "nextday", label: "Al día siguiente", upliftRate: 0.095 },
    ],
    roiResultTitle: "Potencial con calificación de leads 24/7",
    roiRevenueLabel: "Potencial adicional en ventas / mes",
    roiDealsLabel: "Ventas extra estimadas",
    roiHoursLabel: "Horas ahorradas",
    roiDisclaimer: "Estimación ilustrativa basada en atención rápida 24/7.",
    roiCta: "Probar 3 días gratis",
    compareTitle: "Vende más sin atrapar a tu equipo en preguntas repetitivas",
    compareSub: "Compara la gestión manual lenta frente a Flowy AI integrado en el CRM.",
    beforeTitle: "Sin IA en el CRM",
    beforeBadge: "Pérdida de tiempo",
    beforeItems: [
      "Los leads nocturnos se enfrían antes de recibir respuesta.",
      "El equipo pierde horas filtrando consultas manualmente.",
      "Comentarios en Instagram y mensajes en Facebook quedan olvidados.",
      "Las propuestas se detienen sin follow-up 24h y 48h.",
      "No hay claridad sobre qué leads atender primero.",
    ],
    afterTitle: "Con Flowy AI & Agentes Flowik",
    afterBadge: "Atención rápida",
    afterItems: [
      "Calificación de leads en menos de 5 segundos, 24/7.",
      "Vendedores entran con resumen claro y reunión agendada.",
      "WhatsApp, Instagram, Facebook y E-mail en un Inbox.",
      "Follow-up 24h y 48h y recordatorios automáticos.",
      "Flowy AI sugiere mejoras bajo tu aprobación.",
    ],
    launchTitle: "Activa tu calificación de leads en 3 pasos",
    launchSub: "Simple, rápido y con Flowy AI acompañando todo el proceso.",
    launchSteps: [
      { step: "01", title: "Conecta canales", desc: "Escanea WhatsApp y vincula Instagram, Facebook y Google Calendar." },
      { step: "02", title: "Enseña tu negocio", desc: "Carga productos, FAQ, objeciones y tu tono de voz." },
      { step: "03", title: "Enfócate en vender", desc: "Sigue la calificación de leads en vivo y cierra más ventas." },
    ],
    launchCtaPrimary: "Probar 3 días gratis",
    launchCtaSecondary: "Ver todos los planes",
  },
};

export function AiCrmPageView() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const copy = COPY[locale] ?? COPY.en;
  const currency = getCurrencyForLocale(locale);

  const defaultTicket = locale === "pt-BR" ? 1500 : locale === "es" ? 380 : 400;
  const minTicket = locale === "pt-BR" ? 300 : 100;
  const maxTicket = locale === "pt-BR" ? 10000 : 3000;
  const ticketStep = locale === "pt-BR" ? 100 : 50;

  const [monthlyLeads, setMonthlyLeads] = useState(400);
  const [avgTicket, setAvgTicket] = useState(defaultTicket);
  const [speedId, setSpeedId] = useState<SpeedOption["id"]>("2h");
  const [activeMascotTab, setActiveMascotTab] = useState<"assistant" | "agents">("assistant");
  const [activeScenarioId, setActiveScenarioId] = useState<string>(copy.scenarios[0].id);

  const effectiveTicket = avgTicket < minTicket || avgTicket > maxTicket ? defaultTicket : avgTicket;
  const selectedSpeed = copy.speedOptions.find((o) => o.id === speedId) ?? copy.speedOptions[1];

  const extraSales = Math.max(2, Math.round(monthlyLeads * selectedSpeed.upliftRate));
  const recoveredRevenue = extraSales * effectiveTicket;
  const savedHours = Math.max(18, Math.round((monthlyLeads * 8) / 60));

  const formattedTicket = formatCurrency(effectiveTicket, currency, locale) ?? `${effectiveTicket}`;
  const formattedRevenue = formatCurrency(recoveredRevenue, currency, locale) ?? `${recoveredRevenue}`;

  const currentMascot =
    copy.mascotTabs.find((t) => t.id === activeMascotTab) ?? copy.mascotTabs[0];
  const scenario = copy.scenarios.find((s) => s.id === activeScenarioId) ?? copy.scenarios[0];

  const ease = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="bg-[#060609] text-[#F5F5F7]">
      {/* 1. Clean 2-Column Hero with Flowy AI Mascot */}
      <section className="relative pt-32 sm:pt-40 pb-20 overflow-hidden chemicly-spotlight">
        <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
        <div className="absolute inset-x-0 top-12 h-[380px] chemicly-dot-halo pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 text-center lg:text-left">
            <motion.span
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease }}
              className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.16em] text-[#C4B5FD]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{copy.badge}</span>
            </motion.span>

            <motion.h1
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06, ease }}
              className="mt-5 text-[32px] sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.09] text-white"
            >
              <span className="block">{copy.heroTitle}</span>
              <span className="block mt-1 chemicly-headline-accent">{copy.heroHighlight}</span>
            </motion.h1>

            <motion.p
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.14, ease }}
              className="mt-5 text-sm sm:text-base text-zinc-400 max-w-xl mx-auto lg:mx-0 leading-relaxed"
            >
              {copy.heroSub}
            </motion.p>

            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease }}
              className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3"
            >
              <Link
                href="/pricing"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
              >
                <span>{copy.primaryCta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#lead-cooling"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
              >
                <Timer className="w-4 h-4 text-[#A78BFA]" />
                <span>{copy.secondaryCta}</span>
              </a>
            </motion.div>

            <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-zinc-400">
              {copy.trustPoints.map((pt) => (
                <span key={pt} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{pt}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Right: Flowy AI Hero Showcase */}
          <div className="lg:col-span-5 relative flex items-center justify-center min-h-[300px] sm:min-h-[360px]">
            <div className="absolute w-64 h-64 rounded-full bg-[#8B5CF6]/20 blur-3xl pointer-events-none" />
            <motion.img
              src="/images/flowy/flowy-welcome.png"
              alt="Flowy AI — Flowik CRM"
              animate={prefersReducedMotion ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
              className="relative z-10 w-56 sm:w-72 h-auto object-contain drop-shadow-[0_24px_50px_rgba(139,92,246,0.28)]"
            />

            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35, duration: 0.4 }}
              className="hidden sm:flex items-center gap-2.5 absolute bottom-6 left-0 z-20 rounded-xl border border-emerald-400/30 bg-[#0D1112]/95 backdrop-blur-md px-3.5 py-2.5 shadow-2xl"
            >
              <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-white">{copy.heroFloat1Title}</p>
                <p className="text-[10px] font-mono text-zinc-400">{copy.heroFloat1Sub}</p>
              </div>
            </motion.div>

            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.45, duration: 0.4 }}
              className="hidden sm:flex items-center gap-2.5 absolute top-8 right-0 z-20 rounded-xl border border-[#8B5CF6]/35 bg-[#100D18]/95 backdrop-blur-md px-3.5 py-2.5 shadow-2xl"
            >
              <Mic className="w-4 h-4 text-[#C4B5FD] shrink-0" />
              <div>
                <p className="text-[11px] font-semibold text-white">{copy.heroFloat2Title}</p>
                <p className="text-[10px] font-mono text-zinc-400">{copy.heroFloat2Sub}</p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Lead Cooling Data (Seconds after first contact) */}
      <section id="lead-cooling" className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-amber-300">
              <Clock className="w-3.5 h-3.5" />
              <span>{copy.coolingEyebrow}</span>
            </span>
            <h2 className="mt-2.5 text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.coolingTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.coolingSub}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-8 rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-5 sm:p-7 space-y-5">
              {copy.coolingSteps.map((step, idx) => (
                <motion.div
                  key={step.timeLabel}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.06 }}
                  className="space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{step.timeLabel}</span>
                    <span className="font-mono text-[11px] text-zinc-300">
                      {step.tag} · {step.heatPercent}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <motion.div
                      initial={{ width: "0%" }}
                      whileInView={{ width: `${step.heatPercent}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.75, delay: 0.1 + idx * 0.08, ease }}
                      className={`h-full rounded-full bg-gradient-to-r ${step.barClass}`}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{step.detail}</p>
                </motion.div>
              ))}
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-[#8B5CF6]/35 bg-[#0E0C15] p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-400/25 flex items-center justify-center mb-5">
                  <Flame className="w-5 h-5 text-amber-300" />
                </div>
                <p className="text-5xl font-semibold tracking-tight text-white tabular-nums">
                  {copy.coolingCalloutValue}
                </p>
                <p className="mt-3 text-sm text-zinc-300 leading-relaxed">
                  {copy.coolingCalloutText}
                </p>
              </div>
              <div className="mt-6 pt-5 border-t border-white/[0.08]">
                <img
                  src="/images/flowy/flowy-help.png"
                  alt="Flowy AI Insight"
                  className="w-16 h-16 object-contain mb-2"
                />
                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B5FD] hover:text-white transition-colors"
                >
                  <span>{copy.primaryCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Meet Flowy AI Copilot & 24/7 AI Agents */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A78BFA]">
              <Bot className="w-3.5 h-3.5" />
              <span>{copy.mascotEyebrow}</span>
            </span>
            <h2 className="mt-2.5 text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.mascotTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.mascotSub}
            </p>

            <div className="mt-7 inline-flex items-center gap-1.5 rounded-xl border border-white/[0.10] bg-[#0E0E13] p-1">
              {copy.mascotTabs.map((tab) => {
                const active = tab.id === activeMascotTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveMascotTab(tab.id)}
                    className={`px-3.5 sm:px-5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-white text-[#09090B] font-semibold"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={currentMascot.id}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease }}
              className="rounded-2xl border border-white/[0.09] bg-[#0B0B10] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
            >
              <div className="lg:col-span-5 flex items-center justify-center relative">
                <div className="absolute w-48 h-48 rounded-full bg-[#8B5CF6]/15 blur-2xl pointer-events-none" />
                <img
                  src={currentMascot.image}
                  alt={currentMascot.title}
                  className="relative z-10 w-52 sm:w-64 h-auto object-contain"
                />
              </div>

              <div className="lg:col-span-7 space-y-5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#C4B5FD]">
                  <Sparkles className="w-3 h-3" />
                  {currentMascot.badge}
                </span>
                <h3 className="text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                  {currentMascot.title}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{currentMascot.subtitle}</p>
                <ul className="space-y-2.5 pt-1">
                  {currentMascot.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5 text-sm text-zinc-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* 3-Card Flowy Routine Gallery */}
          <div className="mt-14">
            <div className="text-center mb-8">
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-400">
                {copy.galleryEyebrow}
              </p>
              <h3 className="mt-1.5 text-xl sm:text-2xl font-semibold text-white">
                {copy.galleryTitle}
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {copy.galleryItems.map((item, idx) => (
                <motion.div
                  key={item.title}
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.35, delay: idx * 0.06 }}
                  className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6 flex flex-col items-center text-center"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-28 h-28 object-contain mb-4"
                  />
                  <h4 className="text-base font-semibold text-white">{item.title}</h4>
                  <p className="mt-2 text-xs text-zinc-400 leading-relaxed">{item.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Real Lead Qualification Scenarios */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.scenariosTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.scenariosSub}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2 mb-6">
            {copy.scenarios.map((s) => {
              const active = s.id === scenario.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setActiveScenarioId(s.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-[#09090B] font-semibold"
                      : "border border-white/[0.10] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]"
                  }`}
                >
                  {s.tabLabel}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={scenario.id}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: 0.28 }}
              className="rounded-2xl border border-white/[0.09] bg-[#0B0B10] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {scenario.channel}
                  </span>
                  <span>{scenario.timeNote}</span>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#111118] p-4">
                  <p className="text-[10px] font-mono uppercase text-zinc-500 mb-1.5">
                    {copy.buyerLabel}
                  </p>
                  <p className="text-sm font-semibold text-white">{scenario.buyerName}</p>
                  <p className="text-[11px] text-zinc-400 mb-3">{scenario.buyerRole}</p>
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {scenario.incomingText}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-300">
                  <Calendar className="w-3.5 h-3.5" />
                  {scenario.outcomeBadge}
                </span>
              </div>

              <div className="lg:col-span-7 space-y-4 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#C4B5FD] mb-3">
                    {copy.aiStepsLabel}
                  </p>
                  <div className="space-y-2.5">
                    {scenario.aiSteps.map((st) => (
                      <div
                        key={st}
                        className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-[#101017] px-3.5 py-2.5 text-xs sm:text-sm text-zinc-200"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                        <span>{st}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.07] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-mono uppercase text-[#C4B5FD] mb-1">
                      {copy.closerLabel}
                    </p>
                    <p className="text-xs text-zinc-200 leading-relaxed">{scenario.closerSummary}</p>
                  </div>
                  <span className="rounded-lg bg-white/[0.08] px-3 py-1.5 text-[10px] font-mono text-emerald-300 shrink-0">
                    {scenario.savedTime}
                  </span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* 5. Interactive Sales Impact Simulator */}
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
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">{copy.roiSub}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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

            <div className="lg:col-span-5 rounded-2xl border border-[#8B5CF6]/40 bg-[#0E0C16] p-6 sm:p-7 flex flex-col justify-between">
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
                      +{formatNumber(extraSales, locale)}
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
                <p className="text-[11px] text-zinc-500">{copy.roiDisclaimer}</p>
                <Link
                  href="/pricing"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-4 py-2.5 text-xs font-semibold text-[#09090B] transition-colors"
                >
                  <span>{copy.roiCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Before vs After */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.compareTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400">{copy.compareSub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-white">{copy.beforeTitle}</h3>
                <span className="rounded-full bg-rose-500/10 border border-rose-500/25 px-2.5 py-0.5 text-[10px] font-mono text-rose-300">
                  {copy.beforeBadge}
                </span>
              </div>
              <ul className="space-y-3">
                {copy.beforeItems.map((it) => (
                  <li key={it} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-400">
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-400/30 bg-[#0B1112] p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-white">{copy.afterTitle}</h3>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                  {copy.afterBadge}
                </span>
              </div>
              <ul className="space-y-3">
                {copy.afterItems.map((it) => (
                  <li key={it} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 7. 3 Launch Steps with Flowy Success */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
          <img
            src="/images/flowy/flowy-success.png"
            alt="Flowy AI Sucesso"
            className="w-24 h-24 object-contain mx-auto mb-4"
          />
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
            {copy.launchTitle}
          </h2>
          <p className="mt-3 text-xs sm:text-sm text-zinc-400 max-w-xl mx-auto">
            {copy.launchSub}
          </p>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
            {copy.launchSteps.map((st, idx) => (
              <motion.div
                key={st.step}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.08, duration: 0.35 }}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 font-mono text-xs font-semibold text-[#C4B5FD] mb-4">
                  {st.step}
                </span>
                <h3 className="text-base font-semibold text-white">{st.title}</h3>
                <p className="mt-2 text-xs text-zinc-400 leading-relaxed">{st.desc}</p>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.launchCtaPrimary}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/features"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              <Target className="w-4 h-4 text-[#A78BFA]" />
              <span>{copy.launchCtaSecondary}</span>
            </Link>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />Multi-tenant RLS</span>
            <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5 text-[#A78BFA]" />3 / 15 / 50 usuários</span>
            <span className="inline-flex items-center gap-1"><Repeat className="w-3.5 h-3.5 text-cyan-400" />Follow-up 24h &amp; 48h</span>
          </div>
        </div>
      </section>
    </div>
  );
}
