"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, ExternalLink, Loader2, Check, AlertCircle, Sparkles } from "lucide-react";
import { AppShell, type AppContextData } from "@/components/crm/AppShell";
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
import { canManageBilling } from "@/lib/billing/subscription-state";
import type { Plan, PlanSlug } from "@/types/saas";

function BillingContent({ ctx }: { ctx: AppContextData }) {
  const { locale, dict } = useI18n();
  const searchParams = useSearchParams();
  const [plans, setPlans] = useState<Plan[]>(DEFAULT_CONFIGURABLE_PLANS);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("annual");
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkoutPlanParam = searchParams.get("checkout_plan");
  const billingParam = searchParams.get("billing");
  const checkoutCanceled = searchParams.get("checkout") === "canceled";

  useEffect(() => {
    if (isValidBillingInterval(billingParam)) {
      setBillingInterval(billingParam);
      return;
    }
    try {
      const stored = window.sessionStorage.getItem("flowik_billing_interval");
      if (isValidBillingInterval(stored)) {
        setBillingInterval(stored);
      }
    } catch {
      // Ignore storage errors
    }
  }, [billingParam]);

  useEffect(() => {
    fetch("/api/plans")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.plans?.length) setPlans(d.plans);
      })
      .catch(() => {});
  }, []);

  const startCheckout = async (planSlug: PlanSlug, intervalOverride?: BillingInterval) => {
    const activeInterval = intervalOverride ?? billingInterval;
    const { currency } = getPlanPriceForLocale(planSlug, activeInterval, locale);
    setErrorMsg(null);
    setCheckoutLoading(planSlug);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug,
          billingInterval: activeInterval,
          currency: currency.toLowerCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Unable to start Stripe Checkout.");
        setCheckoutLoading(null);
        return;
      }
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      }
    } catch {
      setErrorMsg("Network error while creating checkout session.");
      setCheckoutLoading(null);
    }
  };

  useEffect(() => {
    if (
      isValidPlanSlug(checkoutPlanParam) &&
      ctx.subscription?.status !== "active" &&
      !checkoutLoading
    ) {
      const initialInterval = isValidBillingInterval(billingParam) ? billingParam : billingInterval;
      startCheckout(checkoutPlanParam, initialInterval);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutPlanParam]);

  const openCustomerPortal = async () => {
    setErrorMsg(null);
    setPortalLoading(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Unable to open Stripe Customer Portal.");
        setPortalLoading(false);
        return;
      }
      if (data.portalUrl) {
        window.location.href = data.portalUrl;
      }
    } catch {
      setErrorMsg("Network error while opening Customer Portal.");
      setPortalLoading(false);
    }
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
          billedMonthly: "3 dias grátis · Depois mensal",
          billedAnnually: (total: string) => `3 dias grátis · Depois ${total}/ano`,
          billedBiennially: (total: string) => `3 dias grátis · Depois ${total}/24 meses`,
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
          billedMonthly: "3 días gratis · Luego mensual",
          billedAnnually: (total: string) => `3 días gratis · Luego ${total}/año`,
          billedBiennially: (total: string) => `3 días gratis · Luego ${total}/24 meses`,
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
          billedAnnually: (total: string) => `3 days free · Then ${total}/year`,
          billedBiennially: (total: string) => `3 days free · Then ${total}/24 months`,
        };

  const sub = ctx.subscription;
  const hasBillingPermissions = canManageBilling(ctx.role);

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-white">
          {dict.app.billing.title}
        </h1>
        <p className="mt-1 text-sm text-white/60">{dict.app.billing.subtitle}</p>
      </div>

      {checkoutCanceled && (
        <div className="rounded-xl border border-[rgba(255,189,76,0.32)] bg-[rgba(255,189,76,0.12)] p-4 text-sm text-[#FFBD4C] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Checkout was canceled. Select a plan below to complete your subscription.</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.12)] p-4 text-sm text-[#ED8296] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Current Subscription Summary */}
      <div className="rounded-2xl border border-white/12 bg-[#14161F] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-white/45">
            <CreditCard className="w-4 h-4 text-[#2563EB]" />
            <span>{dict.app.billing.currentPlan}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xl font-semibold text-white">
              {sub?.plan?.name ?? dict.app.billing.noSubscription}
            </span>
            {sub?.status && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-mono border ${
                  sub.status === "active"
                    ? "bg-emerald-500/10 border-emerald-500/30 text-[#40C4AA]"
                    : "bg-[rgba(255,189,76,0.12)] border-amber-500/30 text-[#FFBD4C]"
                }`}
              >
                {dict.app.billing.statuses[sub.status]}
              </span>
            )}
          </div>
          {sub?.status === "trialing" && sub?.trial_ends_at && (
            <p className="text-xs font-mono text-[#FFBD4C]">
              {(() => {
                const diffMs = new Date(sub.trial_ends_at).getTime() - Date.now();
                if (diffMs <= 0) return "Período de teste expirado";
                const daysLeft = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
                return `Trial gratuito termina em ${daysLeft} ${daysLeft === 1 ? "dia" : "dias"} (${new Date(sub.trial_ends_at).toLocaleDateString()})`;
              })()}
            </p>
          )}
          {sub?.cancel_at_period_end && sub?.current_period_end && (
            <p className="text-xs font-mono text-[#ED8296]">
              Cancelamento agendado para {new Date(sub.current_period_end).toLocaleDateString()}.
            </p>
          )}
          {sub?.current_period_end && sub?.status !== "trialing" && (
            <p className="text-xs font-mono text-white/50">
              {dict.app.billing.periodEnd}:{" "}
              {new Date(sub.current_period_end).toLocaleDateString()}
            </p>
          )}
        </div>

        {hasBillingPermissions && sub?.stripe_customer_id && (
          <button
            type="button"
            disabled={portalLoading}
            onClick={openCustomerPortal}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-[#272835] bg-[#202226] hover:bg-white/10 px-5 py-3 text-sm font-medium text-white cursor-pointer"
          >
            {portalLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ExternalLink className="w-4 h-4 text-[#A4ABB8]" />
            )}
            <span>{dict.app.billing.managePortal}</span>
          </button>
        )}
      </div>

      {/* Billing Cycle Selector (Default Annual) */}
      <div className="flex justify-center sm:justify-start">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.10] bg-[#14161F] p-1 text-xs">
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
            <span className="rounded-md px-1.5 py-0.5 text-[10px] font-mono bg-[#2563EB]/20 text-[#A4ABB8]">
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
            <span className="rounded-md px-1.5 py-0.5 text-[10px] font-mono bg-white/10 text-zinc-200">
              {toggleCopy.biennialBadge}
            </span>
          </button>
        </div>
      </div>

      {/* Select / Subscribe to a Plan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const dbSlug = toDbPlanSlug(plan.slug);
          const localizedPlan = dict.pricing.plans[dbSlug];
          const validSlug = isValidPlanSlug(plan.slug);
          const localizedPricing = validSlug
            ? getPlanPriceForLocale(plan.slug, billingInterval, locale)
            : null;
          const currency = localizedPricing?.currency ?? plan.currency ?? "USD";
          const formatted = formatCurrency(
            localizedPricing?.monthlyEquivalent ?? plan.monthly_price,
            currency,
            locale
          );
          const formattedTotal = formatCurrency(
            localizedPricing?.totalAmount ?? plan.monthly_price,
            currency,
            locale
          );
          const maxLeads = validSlug
            ? PLAN_PRICING_MATRIX[dbSlug].maxLeads
            : plan.limits.max_leads;
          const isCurrent = sub?.plan?.slug === plan.slug && sub?.status === "active";
          const billingSubline =
            billingInterval === "annual" && formattedTotal
              ? toggleCopy.billedAnnually(formattedTotal)
              : billingInterval === "biennial" && formattedTotal
              ? toggleCopy.billedBiennially(formattedTotal)
              : toggleCopy.billedMonthly;

          return (
            <div
              key={plan.slug}
              className={`rounded-2xl border p-6 flex flex-col justify-between ${
                plan.slug === "professional"
                  ? "border-[#2563EB]/60 bg-[#14161F]"
                  : "border-[#272835] bg-[#14161F]/80"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-mono uppercase tracking-wider text-white">
                    {localizedPlan?.name ?? plan.name}
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#2563EB]/35 bg-[#2563EB]/15 px-2 py-0.5 text-[10px] font-mono text-[#E9D5FF]">
                    <Sparkles className="w-2.5 h-2.5" />
                    {toggleCopy.trialBadge}
                  </span>
                </div>

                <div className="mt-3 pb-4 border-b border-[#272835]">
                  {formatted ? (
                    <div>
                      <span className="text-2xl font-semibold text-white">
                        {formatted}{" "}
                        <span className="text-xs font-normal text-white/50">
                          {dict.pricing.billingCycle}
                        </span>
                      </span>
                      <p className="mt-1 text-[11px] font-mono text-white/50">{billingSubline}</p>
                    </div>
                  ) : (
                    <span className="text-sm font-mono text-white/60">
                      {dict.pricing.pricePendingLabel}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex justify-between text-[11px] text-white/60">
                  <span>{dict.pricing.leadsLabel}</span>
                  <span className="font-mono text-white">
                    {toggleCopy.upToPrefix} {formatNumber(maxLeads, locale)}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-xs text-white/75">
                  {(localizedPlan?.features ?? plan.features).map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#A4ABB8] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || checkoutLoading !== null || !hasBillingPermissions}
                onClick={() => startCheckout(plan.slug)}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-50 py-2.5 px-4 text-xs font-semibold text-[#09090B] cursor-pointer"
              >
                {checkoutLoading === plan.slug && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isCurrent ? dict.app.billing.statuses.active : dict.pricing.ctaSelect}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D0D12]" />}>
      <AppShell allowWithoutActiveSubscription>
        {(ctx) => <BillingContent ctx={ctx} />}
      </AppShell>
    </Suspense>
  );
}
