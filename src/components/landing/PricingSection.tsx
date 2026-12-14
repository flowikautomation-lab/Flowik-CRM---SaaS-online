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

export function PricingSection({
  initialPlans,
  showBillingToggle = true,
}: {
  initialPlans?: Plan[];
  showBillingToggle?: boolean;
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
          annualBadge: "16,7% off",
          monthly: "Mensal",
          biennial: "24 meses",
          biennialBadge: "20% off",
          trialBadge: "3 dias grátis",
          upToPrefix: "até",
          billedMonthly: "Cobrança mensal após 3 dias grátis",
          billedAnnually: (total: string) => `3 dias grátis · Depois ${total}/ano (16,7% real)`,
          billedBiennially: (total: string) => `3 dias grátis · Depois ${total} / 24 meses (20% real)`,
        }
      : locale === "es"
      ? {
          annual: "Anual",
          annualBadge: "16,7% dto",
          monthly: "Mensual",
          biennial: "24 meses",
          biennialBadge: "20% dto",
          trialBadge: "3 días gratis",
          upToPrefix: "hasta",
          billedMonthly: "Facturación mensual tras 3 días gratis",
          billedAnnually: (total: string) => `3 días gratis · Luego ${total}/año (16,7% real)`,
          billedBiennially: (total: string) => `3 días gratis · Luego ${total} / 24 meses (20% real)`,
        }
      : {
          annual: "Annual",
          annualBadge: "16.7% off",
          monthly: "Monthly",
          biennial: "24 months",
          biennialBadge: "20% off",
          trialBadge: "3 days free",
          upToPrefix: "Up to",
          billedMonthly: "3 days free · Then billed monthly",
          billedAnnually: (total: string) => `3 days free · Then ${total} billed annually`,
          billedBiennially: (total: string) => `3 days free · Then ${total} every 24 months`,
        };

  return (
    <section id="pricing" className="py-24 border-t border-white/[0.06] bg-[#060609]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {dict.pricing.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-zinc-400 leading-relaxed">
            {dict.pricing.subtitle}
          </p>

          {showBillingToggle && (
            <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border border-white/[0.10] bg-[#0E0E13] p-1 text-xs">
              <button
                type="button"
                onClick={() => setBillingInterval("annual")}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  billingInterval === "annual"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>{toggleCopy.annual}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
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
                onClick={() => setBillingInterval("monthly")}
                className={`px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  billingInterval === "monthly"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {toggleCopy.monthly}
              </button>

              <button
                type="button"
                onClick={() => setBillingInterval("biennial")}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  billingInterval === "biennial"
                    ? "bg-white text-[#09090B] font-semibold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>{toggleCopy.biennial}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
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

        <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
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

            return (
              <motion.div
                key={plan.slug}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: idx * 0.08 }}
                className={`relative rounded-2xl p-7 min-h-[505px] flex flex-col justify-between transition-all ${
                  isRecommended
                    ? "border border-[#8B5CF6]/70 chemicly-pro-card"
                    : "border border-white/[0.08] bg-[#09090D]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">
                      {localizedPlan?.name ?? plan.name}
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#8B5CF6]/35 bg-[#8B5CF6]/15 px-2.5 py-0.5 text-[10px] font-mono text-[#E9D5FF]">
                      <Sparkles className="w-2.5 h-2.5" />
                      {toggleCopy.trialBadge}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-zinc-400 leading-relaxed min-h-[36px]">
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

                  {/* Features */}
                  <ul className="mt-5 pt-5 border-t border-white/[0.08] space-y-2.5">
                    {(localizedPlan?.features ?? plan.features).map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-xs text-zinc-200">
                        <Check className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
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
      </div>
    </section>
  );
}
