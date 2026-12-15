"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, ArrowRight, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { formatCurrency, formatNumber } from "@/i18n/config";
import {
  DEFAULT_CONFIGURABLE_PLANS,
  PLAN_PRICING_MATRIX,
  getPlanPriceForLocale,
  isValidPlanSlug,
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
  const [plans, setPlans] = useState<Plan[]>(initialPlans ?? DEFAULT_CONFIGURABLE_PLANS);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("annual");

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

  const handleSelectPlan = (plan: Plan) => {
    try {
      window.sessionStorage.setItem("flowik_selected_plan", plan.slug);
      window.sessionStorage.setItem("flowik_billing_interval", billingInterval);
    } catch {
      // Ignore storage errors
    }
    router.push(
      `/register?plan=${encodeURIComponent(plan.slug)}&billing=${encodeURIComponent(billingInterval)}`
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
          upToPrefix: "até",
          billedMonthly: "Cobrança mensal após 3 dias grátis",
          billedAnnually: (total: string) => `3 dias grátis · Depois ${total}/ano (16% off)`,
          billedBiennially: (total: string) => `3 dias grátis · Depois ${total} / 24 meses (20% off)`,
        }
      : locale === "es"
      ? {
          annual: "Anual",
          annualBadge: "16% dto",
          monthly: "Mensual",
          biennial: "24 meses",
          biennialBadge: "20% dto",
          trialBadge: "3 días gratis",
          upToPrefix: "hasta",
          billedMonthly: "Facturación mensual tras 3 días gratis",
          billedAnnually: (total: string) => `3 días gratis · Luego ${total}/año (16% dto)`,
          billedBiennially: (total: string) => `3 días gratis · Luego ${total} / 24 meses (20% dto)`,
        }
      : {
          annual: "Annual",
          annualBadge: "16% off",
          monthly: "Monthly",
          biennial: "24 months",
          biennialBadge: "20% off",
          trialBadge: "3 days free",
          upToPrefix: "Up to",
          billedMonthly: "3 days free · Then billed monthly",
          billedAnnually: (total: string) => `3 days free · Then ${total} billed annually (16% off)`,
          billedBiennially: (total: string) => `3 days free · Then ${total} every 24 months (20% off)`,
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
          "A IA responde e qualifica 24/7 no WhatsApp, SMS e ligações, no idioma do seu cliente",
          "Entende texto, áudios, imagens e PDFs",
          "Conecte WhatsApp (QR code), SMS e ligações em poucos minutos",
          "Nota instantânea do lead com resumo de intenção em uma linha",
          "Passagem inteligente para sua equipe, com toda a conversa",
          "Seus dados continuam seus: ambiente privado, exportação a qualquer momento",
        ]
      : locale === "es"
      ? [
          "La IA responde y califica 24/7 en WhatsApp, SMS y llamadas, en el idioma de tu cliente",
          "Entiende texto, notas de voz, imágenes y PDFs",
          "Conecta WhatsApp (código QR), SMS y llamadas en minutos",
          "Puntuación instantánea del lead con resumen de intención en una línea",
          "Traspaso inteligente a tu equipo, con toda la conversación",
          "Tus datos siguen siendo tuyos: espacio privado, exportación en cualquier momento",
        ]
      : [
          "AI replies & qualifies 24/7 across WhatsApp, SMS and calls, in your customer's language",
          "Understands text, voice notes, images and PDFs",
          "Connect WhatsApp (QR code), SMS and calls in minutes",
          "Instant lead score with a one-line intent summary",
          "Smart handoff to your team, with the full conversation",
          "Your data stays yours: private workspace, export anytime",
        ];

  const comparisonTitle =
    locale === "pt-BR"
      ? "Comparativo completo dos planos"
      : locale === "es"
      ? "Comparativa completa de planes"
      : "Compare every capability";

  const comparisonSubtitle =
    locale === "pt-BR"
      ? "Veja em detalhes o que cada plano entrega para sua operação comercial."
      : locale === "es"
      ? "Revisa en detalle qué incluye cada plan para tu operación comercial."
      : "See how Start, Professional, and Business scale from 24/7 omnichannel capture to multi-region governance.";

  const comparisonFeatureHeader =
    locale === "pt-BR" ? "Recurso" : locale === "es" ? "Capacidad" : "Capability";

  const comparisonRows: ComparisonRow[] =
    locale === "pt-BR"
      ? [
          { label: "Leads por mês", start: "500", professional: "2.000", business: "6.000", isNumeric: true },
          { label: "Usuários", start: "3", professional: "15", business: "50", isNumeric: true },
          { label: "Créditos de IA por mês", start: "500", professional: "3.000", business: "15.000", isNumeric: true },
          { label: "IA 24/7 no WhatsApp, SMS e ligações", start: true, professional: true, business: true },
          { label: "Texto, áudio, imagem e PDF", start: true, professional: true, business: true },
          { label: "Pontuação e resumo de leads", start: true, professional: true, business: true },
          { label: "Fluxos de qualificação automáticos", start: "Básico", professional: true, business: true },
          { label: "Funis", start: "1", professional: "Vários", business: "Vários" },
          { label: "Assistente de IA do CRM", start: "Perguntas", professional: "+ sugestões", business: "+ sugestões" },
          { label: "Permissões", start: "Básicas", professional: "Por função", business: "Por função + auditoria" },
          { label: "Relatórios", start: "Painel", professional: "Semanal", business: "Personalizados" },
          { label: "Suporte", start: "Padrão", professional: "Prioritário", business: "SLA prioritário + onboarding" },
        ]
      : locale === "es"
      ? [
          { label: "Leads por mes", start: "500", professional: "2.000", business: "6.000", isNumeric: true },
          { label: "Usuarios", start: "3", professional: "15", business: "50", isNumeric: true },
          { label: "Créditos de IA por mes", start: "500", professional: "3.000", business: "15.000", isNumeric: true },
          { label: "IA 24/7 en WhatsApp, SMS y llamadas", start: true, professional: true, business: true },
          { label: "Texto, audio, imagen y PDF", start: true, professional: true, business: true },
          { label: "Puntuación y resumen de leads", start: true, professional: true, business: true },
          { label: "Flujos automáticos de calificación", start: "Básico", professional: true, business: true },
          { label: "Embudos", start: "1", professional: "Múltiples", business: "Múltiples" },
          { label: "Asistente de IA del CRM", start: "Preguntas", professional: "+ sugerencias", business: "+ sugerencias" },
          { label: "Permisos", start: "Básicos", professional: "Por rol", business: "Por rol + auditoría" },
          { label: "Reportes", start: "Panel", professional: "Semanal", business: "Personalizados" },
          { label: "Soporte", start: "Estándar", professional: "Prioritario", business: "SLA prioritario + onboarding" },
        ]
      : [
          { label: "Leads per month", start: "500", professional: "2,000", business: "6,000", isNumeric: true },
          { label: "Seats", start: "3", professional: "15", business: "50", isNumeric: true },
          { label: "AI credits per month", start: "500", professional: "3,000", business: "15,000", isNumeric: true },
          { label: "24/7 AI on WhatsApp, SMS & calls", start: true, professional: true, business: true },
          { label: "Text, voice notes, image & PDF", start: true, professional: true, business: true },
          { label: "Lead scoring & intent summary", start: true, professional: true, business: true },
          { label: "Automated qualification flows", start: "Basic", professional: true, business: true },
          { label: "Pipelines", start: "1", professional: "Multiple", business: "Multiple" },
          { label: "AI Assistant for your CRM", start: "Questions", professional: "+ suggestions", business: "+ suggestions" },
          { label: "Permissions", start: "Basic", professional: "Role-based", business: "Role-based + audit" },
          { label: "Reports", start: "Dashboard", professional: "Weekly", business: "Custom" },
          { label: "Support", start: "Standard", professional: "Priority", business: "Priority SLA + onboarding" },
        ];

  const renderCell = (value: CellValue, isNumeric?: boolean, highlight = false) => {
    if (value === true) {
      return (
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/30">
          <Check className="w-3.5 h-3.5 text-[#A78BFA]" />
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
          ? "pt-32 sm:pt-36 pb-24 bg-transparent"
          : "py-24 border-t border-white/[0.06] bg-[#060609]"
      }
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {dict.pricing.title}
          </h2>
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
            const localizedPlan = dict.pricing.plans[plan.slug];
            const isRecommended = plan.slug === "professional" || plan.is_recommended;
            const validSlug = isValidPlanSlug(plan.slug);
            const localizedPricing = validSlug
              ? getPlanPriceForLocale(plan.slug, billingInterval, locale)
              : null;

            const currency = localizedPricing?.currency ?? plan.currency ?? "USD";
            const monthlyEquivalent = localizedPricing?.monthlyEquivalent ?? plan.monthly_price;
            const totalAmount = localizedPricing?.totalAmount ?? plan.monthly_price;

            const formattedMonthly = formatCurrency(monthlyEquivalent, currency, locale);
            const formattedTotal = formatCurrency(totalAmount, currency, locale);
            const maxLeads = validSlug
              ? PLAN_PRICING_MATRIX[plan.slug].maxLeads
              : plan.limits.max_leads;

            const billingSubline =
              billingInterval === "annual" && formattedTotal
                ? toggleCopy.billedAnnually(formattedTotal)
                : billingInterval === "biennial" && formattedTotal
                ? toggleCopy.billedBiennially(formattedTotal)
                : toggleCopy.billedMonthly;

            const featureList = localizedPlan?.features ?? plan.features;

            return (
              <motion.div
                key={plan.slug}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className={`relative rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  idx === 2 ? "md:col-span-2 md:max-w-md md:mx-auto md:w-full lg:col-span-1 lg:max-w-none" : ""
                } ${
                  isRecommended
                    ? "border border-[#8B5CF6]/70 chemicly-pro-card"
                    : "border border-white/[0.08] bg-[#09090D]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white tracking-wide">
                      {localizedPlan?.name ?? plan.name}
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-2.5 py-0.5 text-[10px] font-mono text-[#E9D5FF]">
                      <Sparkles className="w-2.5 h-2.5" />
                      {toggleCopy.trialBadge}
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
                        <p className="mt-1.5 text-[11px] font-mono text-zinc-400">
                          {billingSubline}
                        </p>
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

                <button
                  type="button"
                  onClick={() => handleSelectPlan(plan)}
                  className={`mt-8 w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-4 text-xs font-semibold transition-all cursor-pointer ${
                    isRecommended
                      ? "bg-white hover:bg-zinc-200 text-[#09090B] shadow-xl"
                      : "border border-white/[0.12] bg-white/[0.03] hover:bg-white/[0.09] text-white"
                  }`}
                >
                  <span>{dict.pricing.ctaSelect}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </div>

        {/* Comparative Table */}
        {showComparisonTable && (
          <div className="mt-20">
            <div className="mx-auto max-w-2xl text-center mb-10">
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
                <table className="w-full min-w-[640px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#0E0E14]">
                      <th className="sticky left-0 z-10 bg-[#0E0E14] py-4 px-4 sm:px-5 text-xs font-mono uppercase tracking-[0.14em] text-zinc-400 w-[38%]">
                        {comparisonFeatureHeader}
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-white text-center w-[20%]">
                        Start
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-[#C4B5FD] text-center w-[21%] bg-[#8B5CF6]/[0.07]">
                        Professional
                      </th>
                      <th className="py-4 px-5 text-xs font-semibold text-white text-center w-[21%]">
                        Business
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {comparisonRows.map((row) => (
                      <tr key={row.label} className="hover:bg-white/[0.02] transition-colors">
                        <td className="sticky left-0 z-10 bg-[#09090D] py-3.5 px-4 sm:px-5 text-xs sm:text-[13px] text-zinc-200 font-medium">
                          {row.label}
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          {renderCell(row.start, row.isNumeric)}
                        </td>
                        <td className="py-3.5 px-5 text-center bg-[#8B5CF6]/[0.05]">
                          {renderCell(row.professional, row.isNumeric, true)}
                        </td>
                        <td className="py-3.5 px-5 text-center">
                          {renderCell(row.business, row.isNumeric)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Included in every plan strip (below comparison table) */}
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
          </div>
        )}
      </div>
    </section>
  );
}
