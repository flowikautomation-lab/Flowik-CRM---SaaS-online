"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Check,
  CreditCard,
  Layers,
  MessageCircle,
  Minus,
  Share2,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { formatCurrency, formatNumber } from "@/i18n/config";
import {
  DEFAULT_CONFIGURABLE_PLANS,
  PLAN_PRICING_MATRIX,
  getPlanPriceForLocale,
  isValidBillingInterval,
  isValidPlanSlug,
  toDbPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import type { Plan } from "@/types/saas";

type CellValue = string | boolean;

interface ComparisonRow {
  label: string;
  start: CellValue;
  professional: CellValue;
  business: CellValue;
  isNumeric?: boolean;
}

interface ComparisonCategory {
  title: string;
  icon: "layers" | "sparkles" | "share" | "zap" | "shield";
  rows: ComparisonRow[];
}

function CategoryIcon({ icon }: { icon: ComparisonCategory["icon"] }) {
  if (icon === "layers") return <Layers className="w-3.5 h-3.5 text-[#A78BFA]" />;
  if (icon === "sparkles") return <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" />;
  if (icon === "share") return <Share2 className="w-3.5 h-3.5 text-fuchsia-400" />;
  if (icon === "zap") return <Zap className="w-3.5 h-3.5 text-emerald-400" />;
  return <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />;
}

export function PricingSection({
  initialPlans,
  showBillingToggle = true,
  showComparisonTable = false,
  showIncludedStrip = false,
  standalone = false,
}: {
  initialPlans?: Plan[];
  showBillingToggle?: boolean;
  showComparisonTable?: boolean;
  showIncludedStrip?: boolean;
  standalone?: boolean;
}) {
  const { locale, dict } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const [plans, setPlans] = useState<Plan[]>(initialPlans ?? DEFAULT_CONFIGURABLE_PLANS);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("annual");

  const highlightedPlanParam = searchParams.get("plan");
  const highlightedDbSlug = isValidPlanSlug(highlightedPlanParam)
    ? toDbPlanSlug(highlightedPlanParam)
    : null;

  useEffect(() => {
    const qBilling = searchParams.get("billing");
    if (isValidBillingInterval(qBilling)) {
      setBillingInterval(qBilling);
    }
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;
    fetch("/api/plans")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (mounted && data?.plans?.length) {
          setPlans(data.plans);
        }
      })
      .catch(() => {
        // Fallback to official structural catalog
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleTrialAction = (plan: Plan) => {
    try {
      window.sessionStorage.setItem("flowik_selected_plan", plan.slug);
      window.sessionStorage.setItem("flowik_billing_interval", billingInterval);
      window.sessionStorage.setItem("flowik_checkout_mode", "trial");
    } catch {
      // Ignore storage errors
    }

    if (!standalone) {
      router.push(
        `/pricing?plan=${encodeURIComponent(plan.slug)}&billing=${encodeURIComponent(billingInterval)}`
      );
      return;
    }

    router.push(
      `/register?plan=${encodeURIComponent(plan.slug)}&billing=${encodeURIComponent(billingInterval)}&mode=trial`
    );
  };

  const handleDirectBuy = (plan: Plan) => {
    try {
      window.sessionStorage.setItem("flowik_selected_plan", plan.slug);
      window.sessionStorage.setItem("flowik_billing_interval", billingInterval);
      window.sessionStorage.setItem("flowik_checkout_mode", "direct");
    } catch {
      // Ignore storage errors
    }
    router.push(
      `/checkout?plan=${encodeURIComponent(plan.slug)}&billing=${encodeURIComponent(billingInterval)}`
    );
  };

  const toggleCopy =
    locale === "pt-BR"
      ? {
          annual: "Anual",
          annualBadge: "16% off",
          monthly: "Mensal",
          biennial: "24 meses",
          biennialBadge: "20% off",
          trialBadge: "3 dias grátis",
          selectedBadge: "Selecionado",
          upToPrefix: "até",
          whatsappLabel: "Números WhatsApp",
          trialCta: "Começar com 3 dias grátis",
          directCta: "Comprar agora",
        }
      : locale === "es"
      ? {
          annual: "Anual",
          annualBadge: "16% dto",
          monthly: "Mensual",
          biennial: "24 meses",
          biennialBadge: "20% dto",
          trialBadge: "3 días gratis",
          selectedBadge: "Seleccionado",
          upToPrefix: "hasta",
          whatsappLabel: "Números WhatsApp",
          trialCta: "Empezar con 3 días gratis",
          directCta: "Comprar ahora",
        }
      : {
          annual: "Annual",
          annualBadge: "16% off",
          monthly: "Monthly",
          biennial: "24 months",
          biennialBadge: "20% off",
          trialBadge: "3 days free",
          selectedBadge: "Selected",
          upToPrefix: "Up to",
          whatsappLabel: "WhatsApp numbers",
          trialCta: "Start with 3 days free",
          directCta: "Buy now",
        };

  const includedTitle =
    locale === "pt-BR"
      ? "Incluído em todos os planos"
      : locale === "es"
      ? "Incluido en todos los planes"
      : "Included in every plan";

  const includedItems =
    locale === "pt-BR"
      ? [
          "Agente de IA 24/7 no WhatsApp, respondendo em segundos",
          "Entende texto, áudios, imagens e documentos PDF",
          "Conexão real via QR Code (WAHA) com sincronização ao vivo",
          "Qualificação de leads com temperatura e resumo automático",
          "Passagem inteligente para equipe humana (Activities)",
          "Google Calendar, Google Sheets, Meu Negócio e ambiente RLS isolado",
        ]
      : locale === "es"
      ? [
          "Agente de IA 24/7 en WhatsApp respondiendo en segundos",
          "Comprende texto, audios, imágenes y PDFs",
          "Conexión real por código QR (WAHA) sincronizada en vivo",
          "Calificación de leads con temperatura y resumen automático",
          "Traspaso inteligente a tu equipo humano (Activities)",
          "Google Calendar, Google Sheets, Business Profile y RLS aislado",
        ]
      : [
          "24/7 AI Agent on WhatsApp replying in seconds",
          "Understands text, voice notes, images, and PDFs",
          "Real QR Code connection (WAHA) synced live",
          "Lead qualification with temperature and summary",
          "Smart human handoff inside Activities",
          "Google Calendar, Sheets, Business Profile & RLS isolation",
        ];

  const comparisonTitle =
    locale === "pt-BR"
      ? "Comparativo completo dos planos"
      : locale === "es"
      ? "Comparativa completa de planes"
      : "Complete plan comparison";

  const comparisonSubtitle =
    locale === "pt-BR"
      ? "Todos os módulos reais do Flowik CRM organizados por categoria — de atendimento multicanal a BI comercial e governança."
      : locale === "es"
      ? "Todos los módulos reales de Flowik CRM organizados por categoría — desde atención multicanal hasta BI comercial y gobernanza."
      : "Every real Flowik CRM module organized by category — from multichannel AI to commercial BI and enterprise governance.";

  const comparisonFeatureHeader =
    locale === "pt-BR" ? "Recurso" : locale === "es" ? "Capacidad" : "Capability";

  const comparisonCategories: ComparisonCategory[] =
    locale === "pt-BR"
      ? [
          {
            title: "1. Capacidade, Canais e Cotas",
            icon: "layers",
            rows: [
              { label: "Leads por mês", start: "500", professional: "2.000", business: "6.000", isNumeric: true },
              { label: "Usuários (contando o gestor)", start: "3", professional: "15", business: "50", isNumeric: true },
              { label: "Números de WhatsApp conectados", start: "2", professional: "7", business: "25", isNumeric: true },
              { label: "Créditos de IA por mês", start: "500", professional: "3.000", business: "15.000", isNumeric: true },
              { label: "Cota semanal Assistente Flowy AI", start: "5.000 chars", professional: "25.000 chars", business: "100.000 chars", isNumeric: true },
            ],
          },
          {
            title: "2. Agentes de IA, Atendimento e Pós-venda",
            icon: "sparkles",
            rows: [
              { label: "IA 24/7 no WhatsApp (texto, áudio, imagem e PDF)", start: true, professional: true, business: true },
              { label: "Mensagens picadas e tempo de resposta configurável", start: true, professional: true, business: true },
              { label: "Base de Conhecimento (Empresa, FAQ, Objeções, Produtos, Skills)", start: true, professional: true, business: true },
              { label: "Horário da empresa separado do horário da IA", start: "Básico", professional: true, business: true },
              { label: "Transbordo humano inteligente (Activities)", start: true, professional: true, business: true },
              { label: "Follow-up automático 24h e 48h com IA", start: false, professional: true, business: true },
              { label: "Lembretes automáticos e Aniversariantes", start: true, professional: true, business: true },
              { label: "Emissão e envio configurável de nota fiscal", start: false, professional: true, business: true },
            ],
          },
          {
            title: "3. Redes Sociais, Meta Ads e E-mail Marketing",
            icon: "share",
            rows: [
              { label: "Instagram Direct e Facebook Messenger no Inbox", start: false, professional: true, business: true },
              { label: "Automações de Comentários e Lives (palavra-chave → DM)", start: false, professional: true, business: true },
              { label: "Automação para Novos Seguidores (IG e FB)", start: false, professional: true, business: true },
              { label: "Módulo Ofertas + Meta Ads + Linha do Tempo Neural ao vivo", start: true, professional: true, business: true },
              { label: "Provisionamento automático de Pixel e CAPI", start: true, professional: true, business: true },
              { label: "E-mail Marketing com domínio próprio (Resend + DNS)", start: "Básico", professional: true, business: true },
              { label: "Caixa de entrada de E-mails + Resumo diário por IA", start: false, professional: true, business: true },
              { label: "Extração automática de e-mail via WhatsApp", start: true, professional: true, business: true },
              { label: "Google Meu Negócio (respostas automáticas de avaliações)", start: true, professional: true, business: true },
            ],
          },
          {
            title: "4. Vendas, Agenda e Integrações",
            icon: "zap",
            rows: [
              { label: "Pipeline Kanban e Funil com regras para a IA", start: "1 funil", professional: "Múltiplos", business: "Múltiplos" },
              { label: "Fluxos visuais de automação", start: false, professional: true, business: true },
              { label: "Google Calendar (agendamento sem conflito) e Sheets", start: true, professional: true, business: true },
              { label: "Webhooks, Notion, Telegram e APIs externas", start: false, professional: true, business: true },
            ],
          },
          {
            title: "5. Gestão, BI e Segurança Enterprise",
            icon: "shield",
            rows: [
              { label: "Assistente Flowy AI (voz + edições sob aprovação)", start: "Perguntas", professional: "+ Ações", business: "+ Ações + Escala" },
              { label: "Equipes, roteamento de números e performance por membro", start: "Básico", professional: true, business: true },
              { label: "Relatório semanal e BI Comercial com cálculo de ROI", start: "Painel", professional: "Semanal + BI", business: "Custom + CSV/JSON" },
              { label: "Trilha de auditoria e logs de segurança", start: false, professional: false, business: true },
              { label: "Isolamento PostgreSQL RLS + MFA/2FA", start: true, professional: true, business: true },
              { label: "Suporte e SLA", start: "1 dia útil", professional: "4h úteis", business: "1h útil + Onboarding" },
            ],
          },
        ]
      : locale === "es"
      ? [
          {
            title: "1. Capacidad, Canales y Cuotas",
            icon: "layers",
            rows: [
              { label: "Leads por mes", start: "500", professional: "2.000", business: "6.000", isNumeric: true },
              { label: "Usuarios (incluye gerente)", start: "3", professional: "15", business: "50", isNumeric: true },
              { label: "Números de WhatsApp conectados", start: "2", professional: "7", business: "25", isNumeric: true },
              { label: "Créditos de IA por mes", start: "500", professional: "3.000", business: "15.000", isNumeric: true },
              { label: "Cuota semanal Asistente Flowy AI", start: "5.000 chars", professional: "25.000 chars", business: "100.000 chars", isNumeric: true },
            ],
          },
          {
            title: "2. Agentes de IA, Atención y Postventa",
            icon: "sparkles",
            rows: [
              { label: "IA 24/7 en WhatsApp (texto, audio, imagen y PDF)", start: true, professional: true, business: true },
              { label: "Mensajes divididos y tiempo de espera configurable", start: true, professional: true, business: true },
              { label: "Base de conocimiento (Empresa, FAQ, Objeciones, Productos, Skills)", start: true, professional: true, business: true },
              { label: "Horario comercial separado del horario de la IA", start: "Básico", professional: true, business: true },
              { label: "Traspaso humano inteligente (Activities)", start: true, professional: true, business: true },
              { label: "Follow-up automático 24h y 48h con IA", start: false, professional: true, business: true },
              { label: "Recordatorios automáticos y cumpleaños", start: true, professional: true, business: true },
              { label: "Emisión y envío configurable de factura", start: false, professional: true, business: true },
            ],
          },
          {
            title: "3. Redes Sociales, Meta Ads y E-mail Marketing",
            icon: "share",
            rows: [
              { label: "Instagram Direct y Facebook Messenger en Inbox", start: false, professional: true, business: true },
              { label: "Automatización de Comentarios y Lives (palabra clave → DM)", start: false, professional: true, business: true },
              { label: "Automatización para Nuevos Seguidores (IG y FB)", start: false, professional: true, business: true },
              { label: "Ofertas + Meta Ads + Línea de Tiempo Neural en vivo", start: true, professional: true, business: true },
              { label: "Aprovisionamiento automático de Pixel y CAPI", start: true, professional: true, business: true },
              { label: "E-mail Marketing con dominio propio (Resend + DNS)", start: "Básico", professional: true, business: true },
              { label: "Bandeja de E-mails + Resumen diario IA", start: false, professional: true, business: true },
              { label: "Extracción automática de e-mail por WhatsApp", start: true, professional: true, business: true },
              { label: "Google Business Profile (respuestas automáticas a reseñas)", start: true, professional: true, business: true },
            ],
          },
          {
            title: "4. Ventas, Agenda e Integraciones",
            icon: "zap",
            rows: [
              { label: "Pipeline Kanban y Embudo con reglas para la IA", start: "1 embudo", professional: "Múltiples", business: "Múltiples" },
              { label: "Flujos visuales de automatización", start: false, professional: true, business: true },
              { label: "Google Calendar (sin conflictos) y Sheets", start: true, professional: true, business: true },
              { label: "Webhooks, Notion, Telegram y APIs externas", start: false, professional: true, business: true },
            ],
          },
          {
            title: "5. Gestión, BI y Seguridad Enterprise",
            icon: "shield",
            rows: [
              { label: "Asistente Flowy AI (voz + cambios con aprobación)", start: "Preguntas", professional: "+ Acciones", business: "+ Acciones + Escala" },
              { label: "Equipos, enrutamiento de números y rendimiento", start: "Básico", professional: true, business: true },
              { label: "Reporte semanal y BI comercial con cálculo de ROI", start: "Panel", professional: "Semanal + BI", business: "Custom + CSV/JSON" },
              { label: "Registro de auditoría y logs de seguridad", start: false, professional: false, business: true },
              { label: "Aislamiento PostgreSQL RLS + MFA/2FA", start: true, professional: true, business: true },
              { label: "Soporte y SLA", start: "1 día hábil", professional: "4h hábiles", business: "1h hábil + Onboarding" },
            ],
          },
        ]
      : [
          {
            title: "1. Capacity, Channels & Quotas",
            icon: "layers",
            rows: [
              { label: "Leads per month", start: "500", professional: "2,000", business: "6,000", isNumeric: true },
              { label: "Seats (including owner)", start: "3", professional: "15", business: "50", isNumeric: true },
              { label: "Connected WhatsApp numbers", start: "2", professional: "7", business: "25", isNumeric: true },
              { label: "AI credits per month", start: "500", professional: "3,000", business: "15,000", isNumeric: true },
              { label: "Flowy AI weekly quota", start: "5,000 chars", professional: "25,000 chars", business: "100,000 chars", isNumeric: true },
            ],
          },
          {
            title: "2. AI Agents, Support & Post-Sale",
            icon: "sparkles",
            rows: [
              { label: "24/7 AI on WhatsApp (text, audio, image & PDF)", start: true, professional: true, business: true },
              { label: "Split messages & configurable reply delay", start: true, professional: true, business: true },
              { label: "Knowledge base (Company, FAQ, Objections, Products, Skills)", start: true, professional: true, business: true },
              { label: "Separate company hours vs AI schedule", start: "Basic", professional: true, business: true },
              { label: "Smart human handoff (Activities)", start: true, professional: true, business: true },
              { label: "Automatic 24h & 48h AI follow-up", start: false, professional: true, business: true },
              { label: "Automatic reminders & birthdays", start: true, professional: true, business: true },
              { label: "Configurable invoice emission & delivery", start: false, professional: true, business: true },
            ],
          },
          {
            title: "3. Social Automations, Meta Ads & Email Marketing",
            icon: "share",
            rows: [
              { label: "Instagram Direct & Facebook Messenger in Inbox", start: false, professional: true, business: true },
              { label: "Comment & Live keyword automations (→ DM)", start: false, professional: true, business: true },
              { label: "New Follower automations (IG & FB)", start: false, professional: true, business: true },
              { label: "Offers + Meta Ads + Live Neural Timeline", start: true, professional: true, business: true },
              { label: "Auto-provisioned Pixel & CAPI", start: true, professional: true, business: true },
              { label: "Custom-domain Email Marketing (Resend + DNS)", start: "Basic", professional: true, business: true },
              { label: "Email Inbox + Daily AI digest", start: false, professional: true, business: true },
              { label: "Auto email capture from WhatsApp", start: true, professional: true, business: true },
              { label: "Google Business Profile (AI review replies)", start: true, professional: true, business: true },
            ],
          },
          {
            title: "4. Sales, Calendar & Integrations",
            icon: "zap",
            rows: [
              { label: "Kanban pipeline & AI funnel rules", start: "1 pipeline", professional: "Multiple", business: "Multiple" },
              { label: "Visual automation flows", start: false, professional: true, business: true },
              { label: "Google Calendar (conflict-free) & Sheets", start: true, professional: true, business: true },
              { label: "Webhooks, Notion, Telegram & external APIs", start: false, professional: true, business: true },
            ],
          },
          {
            title: "5. Governance, BI & Enterprise Security",
            icon: "shield",
            rows: [
              { label: "Flowy AI Copilot (voice + approval-gated edits)", start: "Questions", professional: "+ Actions", business: "+ Actions + Scale" },
              { label: "Teams, WhatsApp routing & per-member metrics", start: "Basic", professional: true, business: true },
              { label: "Weekly report & Commercial BI with ROI", start: "Dashboard", professional: "Weekly + BI", business: "Custom + CSV/JSON" },
              { label: "Audit trail & security logs", start: false, professional: false, business: true },
              { label: "PostgreSQL RLS isolation + MFA/2FA", start: true, professional: true, business: true },
              { label: "Support & SLA", start: "1 business day", professional: "4 bus. hours", business: "1h + Onboarding" },
            ],
          },
        ];

  const renderCell = (value: CellValue, isNumeric?: boolean, highlight = false) => {
    if (value === true) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/30">
          <Check className="w-3.5 h-3.5 text-[#A78BFA]" />
        </span>
      );
    }
    if (value === false) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white/[0.03] border border-white/[0.06]">
          <Minus className="w-3 h-3 text-zinc-600" />
        </span>
      );
    }
    return (
      <span
        className={`${isNumeric ? "font-mono" : ""} text-xs sm:text-[13px] ${
          highlight ? "text-white font-medium" : "text-zinc-300"
        }`}
      >
        {String(value)}
      </span>
    );
  };

  return (
    <section
      id="pricing"
      className={
        standalone
          ? "pt-32 sm:pt-40 pb-24 bg-transparent"
          : "py-24 border-t border-white/[0.06] bg-[#060609]"
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          {standalone ? (
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
              {dict.pricing.title}
            </h1>
          ) : (
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
              {dict.pricing.title}
            </h2>
          )}
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {dict.pricing.subtitle}
          </p>

          {showBillingToggle && (
            <div className="mt-8 w-full max-w-md sm:max-w-none sm:w-auto mx-auto grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-xl border border-white/[0.10] bg-[#0E0E13] p-1 text-[11px] sm:text-xs">
              <button
                type="button"
                onClick={() => setBillingInterval("monthly")}
                className={`px-2 sm:px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  billingInterval === "monthly"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {toggleCopy.monthly}
              </button>

              <button
                type="button"
                onClick={() => setBillingInterval("annual")}
                className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  billingInterval === "annual"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>{toggleCopy.annual}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono whitespace-nowrap ${
                    billingInterval === "annual"
                      ? "bg-[#8B5CF6]/15 text-[#6D28D9] font-semibold"
                      : "bg-[#8B5CF6]/20 text-[#C4B5FD]"
                  }`}
                >
                  {toggleCopy.annualBadge}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setBillingInterval("biennial")}
                className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  billingInterval === "biennial"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span className="whitespace-nowrap">{toggleCopy.biennial}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono whitespace-nowrap ${
                    billingInterval === "biennial"
                      ? "bg-[#8B5CF6]/15 text-[#6D28D9] font-semibold"
                      : "bg-white/10 text-zinc-200"
                  }`}
                >
                  {toggleCopy.biennialBadge}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Plan Cards */}
        <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {plans.map((plan, idx) => {
            const dbSlug = toDbPlanSlug(plan.slug);
            const localizedPlan = dict.pricing.plans[dbSlug];
            const isRecommended = dbSlug === "professional" || plan.is_recommended;
            const isHighlighted = highlightedDbSlug === dbSlug;
            const validSlug = isValidPlanSlug(plan.slug);
            const localizedPricing = validSlug
              ? getPlanPriceForLocale(plan.slug, billingInterval, locale)
              : null;

            const currency = localizedPricing?.currency ?? plan.currency ?? "USD";
            const monthlyEquivalent = localizedPricing?.monthlyEquivalent ?? plan.monthly_price;

            const formattedMonthly = formatCurrency(monthlyEquivalent, currency, locale);
            const maxLeads = validSlug
              ? PLAN_PRICING_MATRIX[dbSlug].maxLeads
              : plan.limits.max_leads;
            const maxWhatsapp =
              dbSlug === "business" ? 25 : dbSlug === "professional" ? 7 : 2;

            const featureList = localizedPlan?.features ?? plan.features;

            return (
              <motion.div
                key={plan.slug}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className={`relative rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  idx === 2 ? "md:col-span-2 md:max-w-md md:mx-auto md:w-full lg:col-span-1 lg:max-w-none" : ""
                } ${
                  isHighlighted
                    ? "border-2 border-emerald-400/75 bg-[#0C1214] shadow-[0_0_40px_rgba(52,211,153,0.18)]"
                    : isRecommended
                    ? "border border-[#8B5CF6]/70 chemicly-pro-card"
                    : "border border-white/[0.08] bg-[#09090D]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white tracking-wide">
                      {localizedPlan?.name ?? plan.name}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
                        isHighlighted
                          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                          : "border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-[#E9D5FF]"
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      {isHighlighted ? toggleCopy.selectedBadge : toggleCopy.trialBadge}
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs sm:text-[13px] text-zinc-300 leading-relaxed min-h-[42px]">
                    {localizedPlan?.description ?? plan.description}
                  </p>

                  {/* Price Display */}
                  <div className="mt-5 pb-5 border-b border-white/[0.08]">
                    {formattedMonthly ? (
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums">
                            {formattedMonthly}
                          </span>
                          <span className="text-xs text-zinc-300">{dict.pricing.billingCycle}</span>
                        </div>
                        {currency === "BRL" &&
                          billingInterval !== "monthly" &&
                          localizedPricing?.totalAmount && (
                            <p className="mt-1.5 text-[11px] font-medium text-emerald-300">
                              ou em até 12x de{" "}
                              {formatCurrency(localizedPricing.totalAmount / 12, "BRL", locale)}{" "}
                              no cartão
                            </p>
                          )}
                      </div>
                    ) : (
                      <div>
                        <p className="text-2xl font-semibold text-white">
                          {dict.pricing.pricePendingLabel}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-400 mt-1">
                          {dict.pricing.pricePendingSub}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Plan Limits */}
                  <div className="mt-4 space-y-2 text-[11px]">
                    <div className="flex justify-between text-zinc-400">
                      <span>{dict.pricing.leadsLabel}</span>
                      <span className="font-mono text-white">
                        {toggleCopy.upToPrefix} {formatNumber(maxLeads, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>{toggleCopy.whatsappLabel}</span>
                      <span className="font-mono text-emerald-300">
                        {formatNumber(maxWhatsapp, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>{dict.pricing.usersLabel}</span>
                      <span className="font-mono text-white">
                        {formatNumber(plan.limits.max_users, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>{dict.pricing.aiCreditsLabel}</span>
                      <span className="font-mono text-white">
                        {formatNumber(plan.limits.ai_credits_monthly, locale)}
                      </span>
                    </div>
                  </div>

                  {/* Outcome-driven Features */}
                  <ul className="mt-5 pt-5 border-t border-white/[0.08] space-y-2.5">
                    {featureList.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-xs text-zinc-200 leading-relaxed">
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isRecommended ? "text-[#C4B5FD]" : "text-[#A78BFA]"
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Dual CTAs: 3-day free trial OR immediate paid checkout */}
                <div className="mt-8 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleTrialAction(plan)}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-4 text-xs font-semibold transition-all cursor-pointer ${
                      isRecommended
                        ? "bg-white hover:bg-zinc-200 text-[#09090B] shadow-xl"
                        : "bg-white/95 hover:bg-white text-[#09090B]"
                    }`}
                  >
                    <span>{toggleCopy.trialCta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDirectBuy(plan)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.04] hover:bg-white/[0.09] py-2 px-4 text-[11px] font-medium text-zinc-200 hover:text-white transition-all cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{toggleCopy.directCta}</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Customized Pricing Plan Card (Direct WhatsApp Contact) */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.4 }}
          className="mt-6 rounded-2xl border border-white/[0.12] bg-gradient-to-br from-[#0D0D14] via-[#0A0A10] to-[#0D1114] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg sm:text-xl font-semibold text-white tracking-tight">
                {locale === "pt-BR"
                  ? "Customizado para sua empresa"
                  : locale === "es"
                  ? "Personalizado para tu empresa"
                  : "Custom for your company"}
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-mono text-emerald-300">
                <Sparkles className="w-2.5 h-2.5" />
                {locale === "pt-BR"
                  ? "100% sob medida"
                  : locale === "es"
                  ? "100% a medida"
                  : "100% tailored"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {locale === "pt-BR"
                ? "Precisa de mais números de WhatsApp, volume maior de leads, créditos de IA ou integrações exclusivas? Montamos um plano 100% personalizado de acordo com a necessidade da sua empresa."
                : locale === "es"
                ? "¿Necesitas más números de WhatsApp, mayor volumen de leads, créditos de IA o integraciones dedicadas? Diseñamos un plan 100% personalizado para tu empresa."
                : "Need custom WhatsApp capacity, higher lead volume, dedicated AI credits, or tailored integrations? We build a 100% customized plan around your operation."}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs text-zinc-200">
              {(locale === "pt-BR"
                ? [
                    "Limites personalizados de leads, usuários e créditos IA",
                    "Quantidade sob medida de números WhatsApp e equipes",
                    "Automações, fluxos e integrações exclusivas",
                    "Onboarding dedicado, suporte prioritário e SLA próprio",
                  ]
                : locale === "es"
                ? [
                    "Límites a medida de leads, usuarios y créditos IA",
                    "Cantidad personalizada de números WhatsApp y equipos",
                    "Automatizaciones, flujos e integraciones dedicadas",
                    "Onboarding exclusivo, soporte prioritario y SLA propio",
                  ]
                : [
                    "Custom limits for leads, seats, and AI credits",
                    "Tailored WhatsApp numbers and multi-team routing",
                    "Dedicated automation flows and custom integrations",
                    "Dedicated onboarding, priority support, and custom SLA",
                  ]
              ).map((item) => (
                <div key={item} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
            <a
              href={`https://wa.me/5541987850821?text=${encodeURIComponent(
                locale === "pt-BR"
                  ? "Olá! Tenho interesse no plano Customizado para sua empresa (100% personalizado) do Flowik CRM. Gostaria de conversar sobre as necessidades da minha empresa."
                  : locale === "es"
                  ? "¡Hola! Me interesa el plan Personalizado para tu empresa (100% personalizado) de Flowik CRM. Quisiera conversar sobre las necesidades de mi empresa."
                  : "Hi! I'm interested in Flowik CRM's Custom for your company plan (100% tailored). I'd like to discuss the needs of my business."
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3 text-xs sm:text-sm font-semibold text-[#04120C] transition-colors shadow-[0_12px_30px_rgba(16,185,129,0.22)] whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {locale === "pt-BR"
                  ? "Fale conosco"
                  : locale === "es"
                  ? "Habla con nosotros"
                  : "Talk to us"}
              </span>
            </a>
          </div>
        </motion.div>

        {/* Categorized Complete Comparison Table */}
        {showComparisonTable && (
          <div className="mt-20">
            <div className="mx-auto max-w-2xl text-center mb-10">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A78BFA] mb-2">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Start · Professional · Business</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-white">
                {comparisonTitle}
              </h3>
              <p className="mt-2.5 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                {comparisonSubtitle}
              </p>
            </div>

            <p className="sm:hidden text-[11px] text-zinc-500 text-center mb-3">
              {locale === "pt-BR"
                ? "Deslize para comparar →"
                : locale === "es"
                ? "Desliza para comparar →"
                : "Swipe to compare →"}
            </p>

            <div className="rounded-2xl border border-white/[0.08] bg-[#09090D] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0E0E14]">
                      <th className="sticky left-0 z-10 bg-[#0E0E14] py-4 px-4 sm:px-5 text-xs font-mono uppercase tracking-[0.14em] text-zinc-400 w-[40%]">
                        {comparisonFeatureHeader}
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-white text-center w-[20%]">
                        Start
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-[#C4B5FD] text-center w-[20%] bg-[#8B5CF6]/[0.07]">
                        Professional
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-white text-center w-[20%]">
                        Business
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {comparisonCategories.map((cat) => (
                      <React.Fragment key={cat.title}>
                        <tr className="bg-[#111119]/90 border-t border-white/[0.09]">
                          <td
                            colSpan={4}
                            className="py-3 px-4 sm:px-5 text-[11px] sm:text-xs font-semibold text-white tracking-wide"
                          >
                            <span className="inline-flex items-center gap-2">
                              <CategoryIcon icon={cat.icon} />
                              <span>{cat.title}</span>
                            </span>
                          </td>
                        </tr>
                        {cat.rows.map((row) => (
                          <tr key={row.label} className="hover:bg-white/[0.02] transition-colors">
                            <td className="sticky left-0 z-10 bg-[#09090D] py-3 px-4 sm:px-5 text-xs sm:text-[13px] text-zinc-200 font-medium">
                              {row.label}
                            </td>
                            <td className="py-3 px-5 text-center">
                              {renderCell(row.start, row.isNumeric)}
                            </td>
                            <td className="py-3 px-5 text-center bg-[#8B5CF6]/[0.05]">
                              {renderCell(row.professional, row.isNumeric, true)}
                            </td>
                            <td className="py-3 px-5 text-center">
                              {renderCell(row.business, row.isNumeric)}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Included in every plan strip */}
        {showIncludedStrip && (
          <div className="mt-10 rounded-2xl border border-white/[0.08] bg-[#0B0B10]/90 backdrop-blur-md p-6">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#C4B5FD]">
                {includedTitle}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3">
              {includedItems.map((item) => (
                <div key={item} className="flex items-start gap-2.5 text-xs sm:text-[13px] text-zinc-200">
                  <Check className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                  <span className="leading-snug">{item}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 px-4 py-3.5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-emerald-300">
                  {locale === "en"
                    ? "Included in all paid plans · Flowik Associate Program"
                    : locale === "es"
                    ? "Incluido en todos los planes pagos · Programa de Asociados"
                    : "Incluído em todos os planos pagos · Programa de Associados Flowik"}
                </p>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {locale === "en"
                    ? "Unlock your exclusive referral link inside the CRM and earn 20% on direct sales + 5% on 2nd-tier partner sales, plus Bronze-to-Diamond medals and official Flowik plaques."
                    : locale === "es"
                    ? "Activa tu enlace exclusivo en el CRM y gana 20% por venta directa + 5% en tu red de asociados, además de medallas y placas oficiales."
                    : "Ative seu link exclusivo dentro do CRM, ganhe 20% por venda direta + 5% na rede de associados (árvore de 2 níveis), conquiste medalhas e placas oficiais da Flowik CRM."}
                </p>
              </div>
              <Link
                href="/associados"
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold text-[#09090B] transition-colors"
              >
                <span>
                  {locale === "en"
                    ? "Learn about Associates"
                    : locale === "es"
                    ? "Ver Asociados"
                    : "Conhecer Associados"}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
