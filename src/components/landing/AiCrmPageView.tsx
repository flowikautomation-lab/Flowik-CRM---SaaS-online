"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Bot,
  Cpu,
  Brain,
  Zap,
  ShieldCheck,
  MessageSquare,
  PhoneCall,
  GitBranch,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Clock,
  Layers,
  Workflow,
  Users,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface DemoScenario {
  id: string;
  tabLabel: string;
  channel: string;
  timestamp: string;
  leadName: string;
  leadCompany: string;
  messageTitle: string;
  messageBody: string;
  score: string;
  scoreBadge: string;
  stageTransition: string;
  extractedFields: { label: string; value: string }[];
  guardrailNote: string;
  handoffSummary: string;
}

interface AiCopy {
  badge: string;
  heroTitle: string;
  heroSub: string;
  primaryCta: string;
  secondaryCta: string;
  demoTitle: string;
  demoSub: string;
  incomingLabel: string;
  executionLabel: string;
  scoreLabel: string;
  stageLabel: string;
  fieldsLabel: string;
  guardrailLabel: string;
  handoffLabel: string;
  scenarios: DemoScenario[];
  compareTitle: string;
  compareSub: string;
  legacyTitle: string;
  legacyBadge: string;
  legacyItems: string[];
  flowikTitle: string;
  flowikBadge: string;
  flowikItems: string[];
  pillarsTitle: string;
  pillarsSub: string;
  pillars: {
    iconKey: "zap" | "gitbranch" | "phone" | "workflow";
    title: string;
    desc: string;
    tag: string;
  }[];
  metrics: { value: string; label: string; sub: string }[];
}

const COPY: Record<"en" | "pt-BR" | "es", AiCopy> = {
  "pt-BR": {
    badge: "FLOWIK OS INTELLIGENCE · CRM COM IA NATIVA",
    heroTitle: "IA dentro do núcleo do CRM. Não um bot colado por fora.",
    heroSub:
      "Enquanto outros CRMs dependem de chatbots desconectados que só respondem texto genérico, a IA da FLOWIK lê e escreve diretamente no seu funil, qualifica leads em menos de 5 segundos, aciona n8n com guardrails e entrega o contexto mastigado para o vendedor fechar.",
    primaryCta: "Testar 3 dias grátis",
    secondaryCta: "Explorar recursos",
    demoTitle: "Veja a IA operando dentro do CRM em tempo real",
    demoSub:
      "Escolha um cenário e acompanhe como a OS Intelligence transforma conversas brutas em dados estruturados, etapas avançadas e cadências automáticas.",
    incomingLabel: "Interação recebida",
    executionLabel: "Execução direta no núcleo do CRM",
    scoreLabel: "Intent Score",
    stageLabel: "Movimentação de funil",
    fieldsLabel: "Campos gravados no CRM",
    guardrailLabel: "Orquestração n8n",
    handoffLabel: "Briefing pronto para o closer",
    scenarios: [
      {
        id: "whatsapp",
        tabLabel: "1. Qualificação WhatsApp",
        channel: "WhatsApp Cloud API",
        timestamp: "Agora · < 3.8s",
        leadName: "Mariana Costa",
        leadCompany: "Vértice Logística",
        messageTitle: "Mensagem recebida no número oficial",
        messageBody:
          "\"Oi! Temos 18 consultores no comercial e hoje perdemos muito lead de tráfego pago no WhatsApp. Queremos integrar tudo com agenda e iniciar semana que vem. Qual o plano ideal?\"",
        score: "94 / 100",
        scoreBadge: "Alta intenção",
        stageTransition: "Novo Lead → Qualificado · Demo Agendada",
        extractedFields: [
          { label: "Time", value: "18 vendedores" },
          { label: "Canal prioritário", value: "WhatsApp + Agenda" },
          { label: "Prazo", value: "Início imediato (7 dias)" },
          { label: "Plano sugerido", value: "Business · Anual" },
        ],
        guardrailNote: "idempotency_key gravada · cota do tenant OK · follow-up n8n disparado",
        handoffSummary:
          "Lead enterprise (18 reps) com dor clara de SLA no WhatsApp pago e urgência de 7 dias. Sugestão: abrir proposta Business Anual e confirmar call de onboarding amanhã às 10h.",
      },
      {
        id: "pipeline",
        tabLabel: "2. Sincronização de Funil",
        channel: "Instagram DM + E-mail",
        timestamp: "Há 12s · Autônomo",
        leadName: "Ricardo Almeida",
        leadCompany: "Norte Solar Engenharia",
        messageTitle: "Resposta omnichannel detectada",
        messageBody:
          "\"Recebi a proposta por e-mail, mas preciso que a aprovação passe pelo nosso diretor financeiro na quinta-feira. Vocês emitem faturamento anual com 3 dias de teste antes?\"",
        score: "88 / 100",
        scoreBadge: "Decisor engajado",
        stageTransition: "Proposta Enviada → Em Aprovação Financeira",
        extractedFields: [
          { label: "Bloqueio", value: "Aprovação CFO (Quinta)" },
          { label: "Modelo", value: "Anual · Trial 3 dias" },
          { label: "Próxima ação", value: "Lembrete + resumo para CFO" },
          { label: "Responsável", value: "Closer B2B Sul" },
        ],
        guardrailNote: "Histórico unificado DM + E-mail · tarefa automática criada para quinta 09h",
        handoffSummary:
          "Cliente validou escopo técnico e pediu confirmação do trial de 3 dias para o CFO aprovar na quinta-feira. E-mail executivo pré-redigido aguardando 1 clique.",
      },
      {
        id: "voice",
        tabLabel: "3. Voz IA → Briefing",
        channel: "Agente de Voz IA (Vapi)",
        timestamp: "Chamada 02:14 · Transcrita",
        leadName: "Camila Ferraz",
        leadCompany: "Clínica Lumière",
        messageTitle: "Transcrição resumida pela IA nativa",
        messageBody:
          "\"Atendemos cerca de 1.400 pacientes por mês entre 3 unidades. Precisamos confirmar consultas automaticamente e resgatar orçamentos parados há mais de 5 dias.\"",
        score: "91 / 100",
        scoreBadge: "Fit Professional",
        stageTransition: "Contato Inicial → Reunião Confirmada",
        extractedFields: [
          { label: "Volume", value: "~1.400 leads/mês (3 unidades)" },
          { label: "Automação chave", value: "Confirmação + Resgate 5d" },
          { label: "Plano sugerido", value: "Professional (até 2.000/mês)" },
          { label: "Gravação", value: "Indexada no card do lead" },
        ],
        guardrailNote: "Áudio processado · cota multi-tenant validada · credencial criptografada",
        handoffSummary:
          "Operação multi-unidade (1.400 leads/mês) buscando recuperação automática de orçamentos parados. Fit exato com plano Professional e fluxos de reativação.",
      },
    ],
    compareTitle: "Por que IA integrada no CRM muda o jogo",
    compareSub:
      "Conectar um chatbot externo via gambiarra cria dados quebrados e vendedores preenchendo planilha. A FLOWIK nasceu com IA e CRM compartilhando a mesma memória.",
    legacyTitle: "CRM Tradicional + Bot Externo",
    legacyBadge: "Fluxo fragmentado",
    legacyItems: [
      "O bot não enxerga o histórico completo do funil, faturas ou notas internas.",
      "Vendedores perdem horas copiando resumos do WhatsApp para campos do CRM.",
      "Sem controle por tenant: picos de disparos travam webhooks e geram duplicidade.",
      "Quando o cliente pede algo complexo, a passagem para o humano chega sem contexto.",
      "Várias ferramentas separadas para pagar, manter e auditar.",
    ],
    flowikTitle: "FLOWIK CRM com IA Nativa",
    flowikBadge: "Núcleo unificado",
    flowikItems: [
      "A IA lê histórico omnichannel, etapa do funil e cota do plano em tempo real.",
      "Extração automática de orçamento, prazo, objeções e score direto no PostgreSQL.",
      "Idempotência obrigatória, tokens criptografados por tenant e controle de cota.",
      "Handoff instantâneo com briefing executivo e próxima ação sugerida em 1 clique.",
      "Tudo no mesmo painel com Stripe, n8n, WhatsApp, Voz IA e RLS multi-tenant.",
    ],
    pillarsTitle: "4 pilares da nossa inteligência comercial",
    pillarsSub: "Cada camada foi desenhada para transformar atenção em receita previsível.",
    pillars: [
      {
        iconKey: "zap",
        title: "Qualificação Omnichannel em < 5s",
        desc: "Atendimento instantâneo 24/7 no WhatsApp, Instagram, Messenger, SMS e E-mail identificando intenção real de compra antes do concorrente responder.",
        tag: "Velocidade de resposta",
      },
      {
        iconKey: "gitbranch",
        title: "CRM que se atualiza sozinho",
        desc: "Campos de contato, tags, temperatura do lead e movimentação de estágios acontecem automaticamente enquanto a conversa evolui.",
        tag: "Zero digitação manual",
      },
      {
        iconKey: "phone",
        title: "Voz IA + Handoff com Contexto",
        desc: "Chamadas qualificadas por agentes de voz IA geram transcrição, resumo executivo e transição suave para o vendedor humano no momento exato.",
        tag: "Conversão assistida",
      },
      {
        iconKey: "workflow",
        title: "Automação n8n com Guardrails",
        desc: "Chaves de idempotência anti-duplicidade, credenciais isoladas por organização e proteção de fila para escala segura desde o primeiro cliente.",
        tag: "Arquitetura SaaS segura",
      },
    ],
    metrics: [
      { value: "< 5s", label: "Primeira resposta", sub: "Atendimento imediato 24/7" },
      { value: "3.4x", label: "Velocidade no funil", sub: "Mais reuniões qualificadas" },
      { value: "100%", label: "Registro automático", sub: "Zero perda de contexto" },
      { value: "24/7", label: "IA + Time humano", sub: "Continuidade sem atrito" },
    ],
  },
  es: {
    badge: "FLOWIK OS INTELLIGENCE · CRM CON IA NATIVA",
    heroTitle: "IA en el núcleo del CRM. No un bot pegado por fuera.",
    heroSub:
      "Mientras otros CRMs dependen de chatbots desconectados, la IA de FLOWIK lee y escribe directamente en tu embudo, califica leads en menos de 5 segundos, ejecuta n8n con guardrails y entrega el contexto listo para cerrar.",
    primaryCta: "Probar 3 días gratis",
    secondaryCta: "Explorar funciones",
    demoTitle: "Mira la IA operando dentro del CRM en tiempo real",
    demoSub:
      "Elige un escenario y observa cómo OS Intelligence convierte conversaciones en datos estructurados, cambios de etapa y cadencias automáticas.",
    incomingLabel: "Interacción recibida",
    executionLabel: "Ejecución directa en el núcleo del CRM",
    scoreLabel: "Intent Score",
    stageLabel: "Movimiento de embudo",
    fieldsLabel: "Campos guardados en el CRM",
    guardrailLabel: "Orquestación n8n",
    handoffLabel: "Briefing listo para el closer",
    scenarios: [
      {
        id: "whatsapp",
        tabLabel: "1. Calificación WhatsApp",
        channel: "WhatsApp Cloud API",
        timestamp: "Ahora · < 3.8s",
        leadName: "Mariana Costa",
        leadCompany: "Vértice Logística",
        messageTitle: "Mensaje recibido en canal oficial",
        messageBody:
          "\"Hola, tenemos 18 asesores comerciales y hoy perdemos leads de pauta en WhatsApp. Queremos conectar todo con agenda y empezar la próxima semana.\"",
        score: "94 / 100",
        scoreBadge: "Alta intención",
        stageTransition: "Nuevo Lead → Calificado · Demo Agendada",
        extractedFields: [
          { label: "Equipo", value: "18 vendedores" },
          { label: "Canal clave", value: "WhatsApp + Agenda" },
          { label: "Plazo", value: "Inicio inmediato (7 días)" },
          { label: "Plan sugerido", value: "Business · Anual" },
        ],
        guardrailNote: "idempotency_key guardada · cuota tenant OK · seguimiento n8n enviado",
        handoffSummary:
          "Lead enterprise (18 reps) con urgencia de 7 días para ordenar SLA en WhatsApp. Listo para presentar propuesta Business Anual mañana a las 10:00.",
      },
      {
        id: "pipeline",
        tabLabel: "2. Sincronización de Embudo",
        channel: "Instagram DM + E-mail",
        timestamp: "Hace 12s · Autónomo",
        leadName: "Ricardo Almeida",
        leadCompany: "Norte Solar",
        messageTitle: "Respuesta omnicanal detectada",
        messageBody:
          "\"Recibí la propuesta por correo, pero la aprobación pasa por nuestro CFO el jueves. ¿El plan anual incluye los 3 días de prueba antes del cobro?\"",
        score: "88 / 100",
        scoreBadge: "Decisor activo",
        stageTransition: "Propuesta Enviada → Aprobación Financiera",
        extractedFields: [
          { label: "Bloqueo", value: "Aprobación CFO (Jueves)" },
          { label: "Modelo", value: "Anual · Trial 3 días" },
          { label: "Siguiente acción", value: "Resumen ejecutivo para CFO" },
          { label: "Responsable", value: "Closer B2B" },
        ],
        guardrailNote: "Historial unificado DM + E-mail · tarea automática creada para el jueves",
        handoffSummary:
          "El cliente validó el alcance técnico y pidió confirmar la prueba gratuita de 3 días para el CFO. Correo ejecutivo pre-redactado a 1 clic.",
      },
      {
        id: "voice",
        tabLabel: "3. Voz IA → Briefing",
        channel: "Agente de Voz IA (Vapi)",
        timestamp: "Llamada 02:14 · Transcrita",
        leadName: "Camila Ferraz",
        leadCompany: "Clínica Lumière",
        messageTitle: "Transcripción resumida por la IA nativa",
        messageBody:
          "\"Atendemos unos 1.400 pacientes al mes en 3 sedes. Necesitamos confirmar citas por WhatsApp y reactivar presupuestos detenidos hace más de 5 días.\"",
        score: "91 / 100",
        scoreBadge: "Fit Professional",
        stageTransition: "Contacto Inicial → Reunión Confirmada",
        extractedFields: [
          { label: "Volumen", value: "~1.400 leads/mes (3 sedes)" },
          { label: "Automatización", value: "Confirmación + Rescate 5d" },
          { label: "Plan sugerido", value: "Professional (hasta 2.000/mes)" },
          { label: "Grabación", value: "Indexada en la ficha del lead" },
        ],
        guardrailNote: "Audio procesado · cuota validada · credencial cifrada por tenant",
        handoffSummary:
          "Operación multisede (1.400 leads/mes) buscando recuperación automática de presupuestos. Encaje exacto con el plan Professional.",
      },
    ],
    compareTitle: "Por qué la IA nativa dentro del CRM marca la diferencia",
    compareSub:
      "Un chatbot externo conectado con parches genera datos rotos y trabajo manual. En FLOWIK, IA y CRM comparten la misma memoria en tiempo real.",
    legacyTitle: "CRM Tradicional + Bot Externo",
    legacyBadge: "Flujo fragmentado",
    legacyItems: [
      "El bot no conoce el historial completo del embudo ni notas internas.",
      "Los vendedores pierden horas copiando resúmenes desde WhatsApp.",
      "Sin control por cliente: los reintentos duplican mensajes.",
      "El traspaso a un humano llega sin contexto ni próxima acción.",
      "Múltiples herramientas separadas para pagar y mantener.",
    ],
    flowikTitle: "FLOWIK CRM con IA Nativa",
    flowikBadge: "Núcleo unificado",
    flowikItems: [
      "La IA lee historial omnicanal, etapa y cuota del plan en tiempo real.",
      "Extracción automática de presupuesto, plazo y score directo en PostgreSQL.",
      "Idempotencia obligatoria, credenciales cifradas por tenant y límites claros.",
      "Handoff instantáneo con resumen ejecutivo en 1 clic.",
      "Todo integrado: Stripe, n8n, WhatsApp, Voz IA y RLS multi-tenant.",
    ],
    pillarsTitle: "4 pilares de nuestra inteligencia comercial",
    pillarsSub: "Cada capa está diseñada para convertir atención rápida en ingresos predecibles.",
    pillars: [
      {
        iconKey: "zap",
        title: "Calificación Omnicanal en < 5s",
        desc: "Respuesta instantánea 24/7 en WhatsApp, Instagram, Messenger, SMS y correo detectando intención real de compra.",
        tag: "Velocidad de respuesta",
      },
      {
        iconKey: "gitbranch",
        title: "CRM que se actualiza solo",
        desc: "Campos de contacto, etiquetas, temperatura del lead y cambios de etapa ocurren automáticamente durante la conversación.",
        tag: "Cero carga manual",
      },
      {
        iconKey: "phone",
        title: "Voz IA + Handoff con Contexto",
        desc: "Llamadas atendidas por agentes de voz IA generan transcripción, resumen ejecutivo y pase fluido al equipo humano.",
        tag: "Conversión asistida",
      },
      {
        iconKey: "workflow",
        title: "Orquestación n8n con Guardrails",
        desc: "Claves de idempotencia antiduplicados, secretos aislados por organización y control de cuota por tenant.",
        tag: "Arquitectura SaaS segura",
      },
    ],
    metrics: [
      { value: "< 5s", label: "Primera respuesta", sub: "Atención inmediata 24/7" },
      { value: "3.4x", label: "Velocidad comercial", sub: "Más reuniones calificadas" },
      { value: "100%", label: "Registro automático", sub: "Cero pérdida de contexto" },
      { value: "24/7", label: "IA + Equipo humano", sub: "Continuidad sin fricción" },
    ],
  },
  en: {
    badge: "FLOWIK OS INTELLIGENCE · AI-NATIVE CRM",
    heroTitle: "AI built inside the CRM core. Not a chatbot bolted on top.",
    heroSub:
      "While legacy CRMs rely on disconnected widgets that only send generic replies, FLOWIK AI reads and writes directly to your pipeline, qualifies leads in under 5 seconds, triggers guardrailed n8n workflows, and hands off deal-ready context to your closers.",
    primaryCta: "Start 3-day free trial",
    secondaryCta: "Explore features",
    demoTitle: "Watch native AI operate inside the CRM in real time",
    demoSub:
      "Switch scenarios to see how OS Intelligence turns raw conversations into structured CRM fields, pipeline transitions, and safe automations.",
    incomingLabel: "Incoming interaction",
    executionLabel: "Live CRM Core execution",
    scoreLabel: "Intent Score",
    stageLabel: "Pipeline transition",
    fieldsLabel: "Fields written to CRM",
    guardrailLabel: "n8n Orchestration",
    handoffLabel: "Closer-ready executive brief",
    scenarios: [
      {
        id: "whatsapp",
        tabLabel: "1. WhatsApp Qualification",
        channel: "WhatsApp Cloud API",
        timestamp: "Just now · < 3.8s",
        leadName: "Elena Vance",
        leadCompany: "Northstar Logistics",
        messageTitle: "Incoming paid-ad lead message",
        messageBody:
          "\"Hi! We have 18 sales reps and are losing paid WhatsApp leads to slow manual replies. We want calendar booking integrated and to launch next week. Which tier fits best?\"",
        score: "94 / 100",
        scoreBadge: "High intent",
        stageTransition: "New Lead → Qualified · Demo Scheduled",
        extractedFields: [
          { label: "Team size", value: "18 sales reps" },
          { label: "Primary channel", value: "WhatsApp + Calendar" },
          { label: "Timeline", value: "Immediate (7 days)" },
          { label: "Matched plan", value: "Business · Annual" },
        ],
        guardrailNote: "idempotency_key stored · tenant quota OK · n8n follow-up dispatched",
        handoffSummary:
          "Enterprise team (18 reps) losing paid WhatsApp leads due to response lag; 7-day launch urgency. Ready for Business Annual proposal on tomorrow's 10am demo.",
      },
      {
        id: "pipeline",
        tabLabel: "2. Autonomous Pipeline Sync",
        channel: "Instagram DM + Email",
        timestamp: "12s ago · Autonomous",
        leadName: "Marcus Reid",
        leadCompany: "Apex Solar Group",
        messageTitle: "Omnichannel reply detected",
        messageBody:
          "\"Got the proposal by email, but our CFO signs off on Thursday. Does the annual subscription still include the 3-day free trial before billing?\"",
        score: "88 / 100",
        scoreBadge: "Decision maker",
        stageTransition: "Proposal Sent → Finance Approval",
        extractedFields: [
          { label: "Blocker", value: "CFO sign-off (Thursday)" },
          { label: "Billing model", value: "Annual · 3-day trial" },
          { label: "Next action", value: "Executive brief for CFO" },
          { label: "Owner", value: "B2B Account Executive" },
        ],
        guardrailNote: "Unified DM + Email thread · follow-up task scheduled for Thursday 09:00",
        handoffSummary:
          "Technical scope approved; buyer asked to confirm the 3-day trial terms for Thursday CFO review. Draft approval email prepared for 1-click send.",
      },
      {
        id: "voice",
        tabLabel: "3. AI Voice → Deal Brief",
        channel: "AI Voice Agent (Vapi)",
        timestamp: "Call 02:14 · Transcribed",
        leadName: "Camila Ferraz",
        leadCompany: "Lumière Clinics",
        messageTitle: "Call transcript distilled by native AI",
        messageBody:
          "\"We handle around 1,400 patient inquiries monthly across 3 locations. We need automated appointment confirmations and recovery for quotes stalled over 5 days.\"",
        score: "91 / 100",
        scoreBadge: "Professional fit",
        stageTransition: "Inbound Call → Discovery Confirmed",
        extractedFields: [
          { label: "Monthly volume", value: "~1,400 leads/mo (3 sites)" },
          { label: "Key workflow", value: "Booking + 5d quote rescue" },
          { label: "Matched plan", value: "Professional (up to 2,000/mo)" },
          { label: "Recording", value: "Indexed on lead timeline" },
        ],
        guardrailNote: "Audio summarized · tenant quota checked · encrypted token used",
        handoffSummary:
          "Multi-location clinic (1,400 leads/mo) seeking automated quote recovery. Direct match for Professional tier with n8n reactivation sequences.",
      },
    ],
    compareTitle: "Why CRM-native AI changes conversion economics",
    compareSub:
      "Gluing an external chatbot onto an old CRM leaves fragmented history and manual data entry. FLOWIK shares one unified memory across AI and pipeline.",
    legacyTitle: "Legacy CRM + External Bot",
    legacyBadge: "Fragmented stack",
    legacyItems: [
      "The bot is blind to pipeline stages, billing status, and rep notes.",
      "Reps waste hours copying WhatsApp context into CRM fields.",
      "No per-tenant throttling: webhook retries cause duplicate messages.",
      "Human handoffs arrive cold without deal summaries or next steps.",
      "Disconnected tools to stitch together, pay for, and debug.",
    ],
    flowikTitle: "FLOWIK AI-Native CRM",
    flowikBadge: "Unified core",
    flowikItems: [
      "AI reads omnichannel history, deal stage, and plan quotas in real time.",
      "Zero manual entry: budget, timeline, objections, and score sync to PostgreSQL.",
      "Built-in idempotency keys, encrypted per-tenant tokens, and quota gates.",
      "Instant warm handoff with executive summary and next best action.",
      "Single platform with Stripe billing, n8n, WhatsApp, AI Voice, and RLS.",
    ],
    pillarsTitle: "4 pillars of our integrated AI engine",
    pillarsSub: "Every layer is engineered to turn fast engagement into predictable closed revenue.",
    pillars: [
      {
        iconKey: "zap",
        title: "Sub-5s Omnichannel Qualification",
        desc: "Engage every lead 24/7 across WhatsApp, Instagram, Messenger, SMS, and Email while buying intent is at its peak.",
        tag: "Instant SLA",
      },
      {
        iconKey: "gitbranch",
        title: "Self-Updating Pipeline & Fields",
        desc: "Structured lead properties, intent scores, tags, and stage progressions update automatically as conversations unfold.",
        tag: "Zero manual entry",
      },
      {
        iconKey: "phone",
        title: "AI Voice + Seamless Human Handoff",
        desc: "24/7 voice agents qualify inbound callers, transcribe key objections, and escalate hot opportunities straight to closers.",
        tag: "Human + AI continuity",
      },
      {
        iconKey: "workflow",
        title: "Guardrailed n8n Execution",
        desc: "Enforced idempotency keys, per-tenant encrypted credentials, and rate limits prevent duplicate sends or noisy neighbors.",
        tag: "Enterprise-grade reliability",
      },
    ],
    metrics: [
      { value: "< 5s", label: "First response time", sub: "Always-on 24/7 coverage" },
      { value: "3.4x", label: "Pipeline velocity", sub: "More qualified demos booked" },
      { value: "100%", label: "Auto-logged context", sub: "Every call and chat synced" },
      { value: "24/7", label: "AI + Closer handoff", sub: "Zero dropped conversations" },
    ],
  },
};

function PillarIcon({ iconKey }: { iconKey: AiCopy["pillars"][number]["iconKey"] }) {
  if (iconKey === "zap") return <Zap className="w-4 h-4 text-[#A78BFA]" />;
  if (iconKey === "gitbranch") return <GitBranch className="w-4 h-4 text-[#A78BFA]" />;
  if (iconKey === "phone") return <PhoneCall className="w-4 h-4 text-[#A78BFA]" />;
  return <Workflow className="w-4 h-4 text-[#A78BFA]" />;
}

export function AiCrmPageView() {
  const { locale } = useI18n();
  const copy = COPY[locale] ?? COPY.en;
  const [activeId, setActiveId] = useState<string>(copy.scenarios[0].id);
  const scenario = copy.scenarios.find((s) => s.id === activeId) ?? copy.scenarios[0];

  return (
    <div className="bg-[#060609] text-[#F5F5F7]">
      {/* Hero */}
      <section className="relative pt-32 pb-20 sm:pt-36 sm:pb-24 overflow-hidden chemicly-spotlight">
        <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
        <div className="absolute inset-x-0 top-10 h-[360px] chemicly-dot-halo pointer-events-none" />

        <div className="relative mx-auto max-w-4xl px-4 sm:px-6 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.18em] text-[#C4B5FD]">
            <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>{copy.badge}</span>
          </span>

          <h1 className="mt-6 text-4xl sm:text-5xl md:text-[54px] font-semibold tracking-[-0.03em] leading-[1.07] text-white">
            {copy.heroTitle}
          </h1>
          <p className="mt-5 text-sm sm:text-base text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            {copy.heroSub}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/pricing"
              className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
            >
              <span>{copy.primaryCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/features"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
            >
              <span>{copy.secondaryCta}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Interactive Live AI-in-CRM Architecture Demo */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.demoTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {copy.demoSub}
            </p>
          </div>

          {/* Scenario Tabs */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
            {copy.scenarios.map((item) => {
              const selected = item.id === scenario.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveId(item.id)}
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

          {/* Split Simulation */}
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Incoming Channel Event */}
            <div className="lg:col-span-5 rounded-2xl border border-white/[0.09] bg-[#0B0B10] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-400">
                    <MessageSquare className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{copy.incomingLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.10] bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                    <Clock className="w-3 h-3 text-[#A78BFA]" />
                    <span>{scenario.timestamp}</span>
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-white">{scenario.leadName}</p>
                    <p className="text-xs text-zinc-500">{scenario.leadCompany}</p>
                  </div>
                  <span className="rounded-md bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 px-2.5 py-1 text-[10px] font-mono text-[#C4B5FD]">
                    {scenario.channel}
                  </span>
                </div>

                <div className="mt-5 rounded-xl border border-white/[0.08] bg-[#121218] p-4">
                  <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-500 mb-2">
                    {scenario.messageTitle}
                  </p>
                  <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {scenario.messageBody}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>FLOWIK OS Intelligence</span>
                </span>
                <span className="font-mono text-emerald-400">ACTIVE</span>
              </div>
            </div>

            {/* Right: CRM Core Execution */}
            <div className="lg:col-span-7 rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-b from-[#13111E] via-[#0B0B10] to-[#0B0B10] p-6 space-y-5 shadow-[0_0_50px_rgba(139,92,246,0.12)]">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <span className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#C4B5FD]">
                  <Cpu className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>{copy.executionLabel}</span>
                </span>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-3 py-1 text-xs">
                  <span className="text-zinc-300">{copy.scoreLabel}:</span>
                  <span className="font-mono font-semibold text-white">{scenario.score}</span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    · {scenario.scoreBadge}
                  </span>
                </div>
              </div>

              {/* Stage Transition */}
              <div className="rounded-xl border border-white/[0.08] bg-[#111118]/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-500">
                  {copy.stageLabel}
                </span>
                <span className="text-xs font-semibold text-white">{scenario.stageTransition}</span>
              </div>

              {/* Extracted CRM Fields */}
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-zinc-500 mb-2.5">
                  {copy.fieldsLabel}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {scenario.extractedFields.map((field) => (
                    <div
                      key={field.label}
                      className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[11px] text-zinc-400">{field.label}</span>
                      <span className="text-xs font-medium text-white text-right">
                        {field.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Guardrail + Handoff */}
              <div className="grid grid-cols-1 gap-3">
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-4 py-2.5 flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="text-xs">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-300 mr-2">
                      {copy.guardrailLabel}:
                    </span>
                    <span className="text-zinc-300 font-mono text-[11px]">
                      {scenario.guardrailNote}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-[#121218] p-4">
                  <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.12em] text-[#C4B5FD] mb-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>{copy.handoffLabel}</span>
                  </div>
                  <p className="text-xs text-zinc-300 leading-relaxed">{scenario.handoffSummary}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Matrix */}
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
            {/* Legacy Card */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.08]">
                <h3 className="text-base font-semibold text-zinc-200">{copy.legacyTitle}</h3>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-zinc-400">
                  {copy.legacyBadge}
                </span>
              </div>
              <ul className="mt-5 space-y-3.5">
                {copy.legacyItems.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-zinc-400">
                    <XCircle className="w-4 h-4 text-zinc-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* FLOWIK Card */}
            <div className="rounded-2xl border border-[#8B5CF6]/35 bg-gradient-to-b from-[#171126] via-[#0D0B14] to-[#0A0A0E] p-6 sm:p-7 shadow-[0_0_50px_rgba(139,92,246,0.14)]">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.10]">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#A78BFA]" />
                  <h3 className="text-base font-semibold text-white">{copy.flowikTitle}</h3>
                </div>
                <span className="rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/20 px-2.5 py-0.5 text-[10px] font-mono text-[#E9D5FF]">
                  {copy.flowikBadge}
                </span>
              </div>
              <ul className="mt-5 space-y-3.5">
                {copy.flowikItems.map((item) => (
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

      {/* 4 Core AI Engine Pillars */}
      <section className="py-20 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A78BFA]">
              <Layers className="w-3.5 h-3.5" />
              <span>AI ENGINE</span>
            </span>
            <h2 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-[-0.025em] text-white">
              {copy.pillarsTitle}
            </h2>
            <p className="mt-3 text-xs sm:text-sm text-zinc-400">{copy.pillarsSub}</p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
            {copy.pillars.map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] hover:border-[#8B5CF6]/35 transition-colors p-6"
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="w-9 h-9 rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/10 flex items-center justify-center">
                    <PillarIcon iconKey={pillar.iconKey} />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
                    {pillar.tag}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white">{pillar.title}</h3>
                <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="py-16 border-t border-white/[0.06]">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {copy.metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B10] p-5 text-center"
              >
                <p className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                  {metric.value}
                </p>
                <p className="mt-1.5 text-xs font-medium text-[#C4B5FD]">{metric.label}</p>
                <p className="mt-1 text-[11px] text-zinc-500">{metric.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
