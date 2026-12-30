"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { loadStripe, type Stripe, type Appearance } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  Webhook,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { formatCurrency, formatNumber } from "@/i18n/config";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DEFAULT_CONFIGURABLE_PLANS,
  PLAN_PRICING_MATRIX,
  getPlanPriceForLocale,
  isValidBillingInterval,
  isValidPlanSlug,
  toDbPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import type { SupportedCurrency } from "@/types/saas";

type DbSlug = "starter" | "professional" | "business";

const FLOWIK_STRIPE_APPEARANCE: Appearance = {
  theme: "night",
  variables: {
    colorPrimary: "#8B5CF6",
    colorBackground: "#0E0E15",
    colorText: "#F4F4F5",
    colorTextSecondary: "#A1A1AA",
    colorDanger: "#F87171",
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
    borderRadius: "10px",
    spacingUnit: "4px",
  },
  rules: {
    ".Input": {
      border: "1px solid rgba(255,255,255,0.12)",
      backgroundColor: "#0A0A10",
      boxShadow: "none",
      padding: "12px 14px",
    },
    ".Input:focus": {
      border: "1px solid #8B5CF6",
      boxShadow: "0 0 0 2px rgba(139,92,246,0.22)",
    },
    ".Label": {
      color: "#D4D4D8",
      fontSize: "12px",
      fontWeight: "500",
    },
    ".Tab": {
      border: "1px solid rgba(255,255,255,0.10)",
      backgroundColor: "#0B0B12",
    },
    ".Tab--selected": {
      border: "1px solid #8B5CF6",
      backgroundColor: "rgba(139,92,246,0.16)",
      color: "#FFFFFF",
    },
  },
};

const FLOWIK_STRIPE_LIGHT_APPEARANCE: Appearance = {
  theme: "stripe",
  variables: {
    colorPrimary: "#2563EB",
    colorBackground: "#FFFFFF",
    colorText: "#0F172A",
    colorTextSecondary: "#475569",
    colorDanger: "#DC2626",
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
    borderRadius: "10px",
    spacingUnit: "4px",
  },
  rules: {
    ".Input": {
      border: "1px solid #CBD5E1",
      backgroundColor: "#FFFFFF",
      boxShadow: "none",
      padding: "12px 14px",
    },
    ".Input:focus": {
      border: "1px solid #2563EB",
      boxShadow: "0 0 0 2px rgba(37,99,235,0.18)",
    },
    ".Label": {
      color: "#334155",
      fontSize: "12px",
      fontWeight: "500",
    },
    ".Tab": {
      border: "1px solid #E2E8F0",
      backgroundColor: "#F8FAFC",
    },
    ".Tab--selected": {
      border: "1px solid #2563EB",
      backgroundColor: "rgba(37,99,235,0.08)",
      color: "#0F172A",
    },
  },
};

const stripePromiseCache = new Map<string, Promise<Stripe | null>>();

function getStripePromise(publishableKey: string): Promise<Stripe | null> | null {
  const key = publishableKey.trim();
  if (!key) return null;
  if (!stripePromiseCache.has(key)) {
    stripePromiseCache.set(key, loadStripe(key));
  }
  return stripePromiseCache.get(key) ?? null;
}

function defaultCurrencyForLocale(locale: "pt-BR" | "es" | "en"): SupportedCurrency {
  if (locale === "pt-BR") return "BRL";
  if (locale === "es") return "EUR";
  return "USD";
}

interface CheckoutFormProps {
  subscriptionId: string;
  paymentIntentId?: string | null;
  paymentMode?: "recurring" | "installments_upfront";
  isLight?: boolean;
  planSlug: DbSlug;
  billingInterval: BillingInterval;
  formattedTotal: string;
  userEmail: string;
  ctaLabel: string;
  processingLabel: string;
  onSuccess: (
    subscriptionId: string,
    planSlug: DbSlug,
    paymentIntentId?: string | null
  ) => Promise<void>;
  onFallbackHosted: () => void;
  fallbackLabel: string;
}

function StripePaymentForm({
  subscriptionId,
  paymentIntentId,
  paymentMode = "recurring",
  isLight = false,
  planSlug,
  billingInterval,
  formattedTotal,
  userEmail,
  ctaLabel,
  processingLabel,
  onSuccess,
  onFallbackHosted,
  fallbackLabel,
}: CheckoutFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [elementReady, setElementReady] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements || submitting || submitLockRef.current) return;

    submitLockRef.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      const returnUrl =
        paymentMode === "installments_upfront" && paymentIntentId
          ? `${window.location.origin}/checkout?plan=${encodeURIComponent(
              planSlug
            )}&billing=${encodeURIComponent(
              billingInterval
            )}&confirm=1&payment_intent=${encodeURIComponent(paymentIntentId)}`
          : `${window.location.origin}/checkout?plan=${encodeURIComponent(
              planSlug
            )}&billing=${encodeURIComponent(
              billingInterval
            )}&confirm=1&subscription_id=${encodeURIComponent(subscriptionId)}`;

      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
          payment_method_data: {
            billing_details: {
              email: userEmail || undefined,
            },
          },
        },
        redirect: "if_required",
      });

      if (error) {
        setFormError(error.message || "Não foi possível processar o pagamento.");
        submitLockRef.current = false;
        setSubmitting(false);
        return;
      }

      if (
        paymentIntent?.status === "succeeded" ||
        paymentIntent?.status === "processing" ||
        paymentIntent?.status === "requires_capture" ||
        !paymentIntent
      ) {
        await onSuccess(
          subscriptionId,
          planSlug,
          paymentMode === "installments_upfront"
            ? paymentIntent?.id || paymentIntentId || null
            : null
        );
        return;
      }

      setFormError("Pagamento aguardando confirmação. Verifique seu método de pagamento.");
      submitLockRef.current = false;
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Erro inesperado ao confirmar o pagamento."
      );
      submitLockRef.current = false;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div
        className={`rounded-xl border p-4 min-h-[210px] relative ${
          isLight
            ? "border-slate-200 bg-slate-50/70"
            : "border-white/[0.10] bg-[#0A0A10]"
        }`}
      >
        {!elementReady && (
          <div
            className={`absolute inset-0 flex items-center justify-center rounded-xl z-10 ${
              isLight ? "bg-white" : "bg-[#0A0A10]"
            }`}
          >
            <Loader2
              className={`w-5 h-5 animate-spin ${
                isLight ? "text-blue-600" : "text-[#A78BFA]"
              }`}
            />
          </div>
        )}
        <PaymentElement
          onReady={() => setElementReady(true)}
          options={{
            layout: "tabs",
          }}
        />
      </div>

      {formError && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
            isLight
              ? "border-red-300 bg-red-50 text-red-700"
              : "border-red-400/35 bg-red-500/10 text-red-200"
          }`}
        >
          {formError}
        </div>
      )}

      <button
        type="submit"
        disabled={!stripe || !elements || submitting || !elementReady}
        className={`w-full inline-flex items-center justify-center gap-2 rounded-xl disabled:opacity-60 disabled:cursor-not-allowed py-3.5 px-5 text-sm font-semibold transition-all cursor-pointer ${
          isLight
            ? "bg-slate-900 hover:bg-slate-800 text-white shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
            : "bg-white hover:bg-zinc-200 text-[#09090B] shadow-[0_12px_32px_rgba(139,92,246,0.22)]"
        }`}
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{processingLabel}</span>
          </>
        ) : (
          <>
            <Lock className="w-4 h-4" />
            <span>
              {ctaLabel} {formattedTotal ? `· ${formattedTotal}` : ""}
            </span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={onFallbackHosted}
        className={`w-full text-center text-[11px] underline underline-offset-4 transition-colors cursor-pointer ${
          isLight
            ? "text-slate-500 hover:text-slate-800"
            : "text-zinc-400 hover:text-zinc-200"
        }`}
      >
        {fallbackLabel}
      </button>
    </form>
  );
}

export function CustomCheckoutView() {
  const { locale, dict } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const initialPlanParam = searchParams.get("plan");
  const initialBillingParam = searchParams.get("billing");
  const confirmFlag = searchParams.get("confirm") === "1";
  const confirmSubId = searchParams.get("subscription_id");
  const confirmPiId = searchParams.get("payment_intent");
  const fromApp = searchParams.get("from") === "app";

  const [selectedPlan, setSelectedPlan] = useState<DbSlug>(
    isValidPlanSlug(initialPlanParam) ? toDbPlanSlug(initialPlanParam) : "professional"
  );
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(
    isValidBillingInterval(initialBillingParam) ? initialBillingParam : "annual"
  );
  const [currency, setCurrency] = useState<SupportedCurrency>(() =>
    defaultCurrencyForLocale(locale)
  );
  const [paymentChoice, setPaymentChoice] = useState<"installments" | "recurring">("installments");
  const [checkoutTheme, setCheckoutTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("flowik:crm-theme");
      if (saved === "light" || saved === "dark") setCheckoutTheme(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCheckoutTheme = () => {
    setCheckoutTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      try {
        window.localStorage.setItem("flowik:crm-theme", next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Auth state
  const [authChecking, setAuthChecking] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"register" | "login" | "otp">("register");
  const [fullName, setFullName] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  // Stripe Payment Element state
  const [intentLoading, setIntentLoading] = useState(false);
  const [intentError, setIntentError] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [subscriptionId, setSubscriptionId] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<"recurring" | "installments_upfront">("recurring");
  const [installmentsFallback, setInstallmentsFallback] = useState(false);
  const [publishableKey, setPublishableKey] = useState<string>(
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || ""
  );
  const [confirmedSuccess, setConfirmedSuccess] = useState(false);
  const [hostedLoading, setHostedLoading] = useState(false);
  const hostedLockRef = useRef(false);
  const confirmTriggeredRef = useRef(false);

  const copy =
    locale === "pt-BR"
      ? {
          back: "Voltar para planos",
          eyebrow: "CHECKOUT SEGURO FLOWIK",
          title: "Finalize sua assinatura",
          subtitle: "Pagamento criptografado via Stripe com ativação automática do workspace.",
          summaryTitle: "Resumo do pedido",
          planLabel: "Plano",
          cycleLabel: "Ciclo",
          currencyLabel: "Moeda",
          monthly: "Mensal",
          annual: "Anual",
          biennial: "24 meses",
          annualOff: "16% off",
          biennialOff: "20% off",
          equivalentLabel: "Equivalente mensal",
          totalDueLabel: "Total a pagar hoje",
          leads: "Leads / mês",
          whatsapp: "Números WhatsApp",
          users: "Usuários",
          aiCredits: "Créditos de IA / mês",
          step1: "1. Sua conta",
          step2: "2. Pagamento",
          googleBtn: "Continuar com Google",
          tabRegister: "Criar conta",
          tabLogin: "Já tenho conta",
          namePlaceholder: "Seu nome completo",
          emailPlaceholder: "seu@empresa.com",
          passwordPlaceholder: "Senha (mín. 12 caracteres)",
          loginPasswordPlaceholder: "Sua senha",
          createBtn: "Criar conta e continuar",
          loginBtn: "Entrar e continuar",
          verifyTitle: "Confirme seu e-mail",
          verifyDesc: "Enviamos um código numérico para o seu e-mail.",
          verifyBtn: "Validar código",
          payCta: "Confirmar pagamento e ativar plano",
          processing: "Confirmando pagamento...",
          hostedFallback: "Prefere usar a tela externa da Stripe?",
          hostedFallbackBtn: "Abrir checkout hospedado Stripe",
          secureTls: "Criptografia TLS 256-bit",
          stripePowered: "Processado via Stripe",
          webhookActive: "Liberação automática via Webhook",
          successTitle: "Pagamento confirmado!",
          successDesc: "Estamos liberando seu plano e todos os recursos do seu workspace.",
          connectedAs: "Conectado como",
          switchAccount: "Trocar conta",
          loadingIntent: "Preparando ambiente seguro de pagamento...",
        }
      : locale === "es"
      ? {
          back: "Volver a planes",
          eyebrow: "CHECKOUT SEGURO FLOWIK",
          title: "Finaliza tu suscripción",
          subtitle: "Pago cifrado con Stripe y activación automática del workspace.",
          summaryTitle: "Resumen del pedido",
          planLabel: "Plan",
          cycleLabel: "Ciclo",
          currencyLabel: "Moneda",
          monthly: "Mensual",
          annual: "Anual",
          biennial: "24 meses",
          annualOff: "16% dto",
          biennialOff: "20% dto",
          equivalentLabel: "Equivalente mensual",
          totalDueLabel: "Total a pagar hoy",
          leads: "Leads / mes",
          whatsapp: "Números WhatsApp",
          users: "Usuarios",
          aiCredits: "Créditos IA / mes",
          step1: "1. Tu cuenta",
          step2: "2. Pago",
          googleBtn: "Continuar con Google",
          tabRegister: "Crear cuenta",
          tabLogin: "Ya tengo cuenta",
          namePlaceholder: "Tu nombre completo",
          emailPlaceholder: "tu@empresa.com",
          passwordPlaceholder: "Contraseña (mín. 12 caracteres)",
          loginPasswordPlaceholder: "Tu contraseña",
          createBtn: "Crear cuenta y continuar",
          loginBtn: "Iniciar sesión y continuar",
          verifyTitle: "Confirma tu correo",
          verifyDesc: "Enviamos un código numérico a tu correo.",
          verifyBtn: "Validar código",
          payCta: "Confirmar pago y activar plan",
          processing: "Confirmando pago...",
          hostedFallback: "¿Prefieres el checkout externo de Stripe?",
          hostedFallbackBtn: "Abrir checkout alojado de Stripe",
          secureTls: "Cifrado TLS 256-bit",
          stripePowered: "Procesado por Stripe",
          webhookActive: "Activación automática vía Webhook",
          successTitle: "¡Pago confirmado!",
          successDesc: "Estamos activando tu plan y todas las funciones del CRM.",
          connectedAs: "Conectado como",
          switchAccount: "Cambiar cuenta",
          loadingIntent: "Preparando el entorno seguro de pago...",
        }
      : {
          back: "Back to plans",
          eyebrow: "FLOWIK SECURE CHECKOUT",
          title: "Complete your subscription",
          subtitle: "Encrypted payment powered by Stripe with instant webhook activation.",
          summaryTitle: "Order summary",
          planLabel: "Plan",
          cycleLabel: "Billing",
          currencyLabel: "Currency",
          monthly: "Monthly",
          annual: "Annual",
          biennial: "24 months",
          annualOff: "16% off",
          biennialOff: "20% off",
          equivalentLabel: "Monthly equivalent",
          totalDueLabel: "Total due today",
          leads: "Leads / mo",
          whatsapp: "WhatsApp numbers",
          users: "Users",
          aiCredits: "AI credits / mo",
          step1: "1. Your account",
          step2: "2. Payment",
          googleBtn: "Continue with Google",
          tabRegister: "Create account",
          tabLogin: "Sign in",
          namePlaceholder: "Full name",
          emailPlaceholder: "you@company.com",
          passwordPlaceholder: "Password (min. 12 chars)",
          loginPasswordPlaceholder: "Your password",
          createBtn: "Create account & continue",
          loginBtn: "Sign in & continue",
          verifyTitle: "Confirm your email",
          verifyDesc: "We sent a numeric verification code to your email.",
          verifyBtn: "Verify code",
          payCta: "Confirm payment & activate plan",
          processing: "Confirming payment...",
          hostedFallback: "Prefer Stripe's hosted checkout?",
          hostedFallbackBtn: "Open Stripe hosted checkout",
          secureTls: "256-bit TLS encryption",
          stripePowered: "Powered by Stripe",
          webhookActive: "Instant Webhook activation",
          successTitle: "Payment confirmed!",
          successDesc: "Unlocking your plan and every workspace module now.",
          connectedAs: "Signed in as",
          switchAccount: "Switch account",
          loadingIntent: "Preparing secure payment form...",
        };

  const planObj =
    DEFAULT_CONFIGURABLE_PLANS.find((p) => toDbPlanSlug(p.slug) === selectedPlan) ??
    DEFAULT_CONFIGURABLE_PLANS[1];
  const localizedPlan = dict.pricing.plans[selectedPlan];
  const pricingInfo = getPlanPriceForLocale(selectedPlan, billingInterval, locale);
  const priceSet = PLAN_PRICING_MATRIX[selectedPlan].prices[currency];
  const effectiveMonthly =
    billingInterval === "annual"
      ? priceSet.annualMonthly
      : billingInterval === "biennial"
      ? priceSet.biennialMonthly
      : priceSet.monthly;
  const effectiveTotal =
    billingInterval === "annual"
      ? priceSet.annualTotal
      : billingInterval === "biennial"
      ? priceSet.biennialTotal
      : priceSet.monthly;
  const formattedMonthly = formatCurrency(
    effectiveMonthly ?? pricingInfo?.monthlyEquivalent ?? null,
    currency,
    locale
  );
  const formattedTotal = formatCurrency(
    effectiveTotal ?? pricingInfo?.totalAmount ?? null,
    currency,
    locale
  );
  const canOfferInstallments =
    currency === "BRL" && (billingInterval === "annual" || billingInterval === "biennial");
  const installment12xAmount =
    canOfferInstallments && effectiveTotal ? effectiveTotal / 12 : null;
  const formattedInstallment12x = installment12xAmount
    ? formatCurrency(installment12xAmount, "BRL", locale)
    : null;
  const maxWhatsapp = selectedPlan === "business" ? 25 : selectedPlan === "professional" ? 7 : 2;

  const confirmAndRedirect = useCallback(
    async (
      subId: string,
      planSlugToOpen: DbSlug,
      piId?: string | null
    ) => {
      setConfirmedSuccess(true);
      try {
        await fetch("/api/billing/confirm-subscription", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            piId ? { paymentIntentId: piId } : { subscriptionId: subId }
          ),
        });
      } catch {
        // Webhook handles activation as authoritative fallback
      }
      window.setTimeout(() => {
        const param = piId
          ? `payment_intent=${encodeURIComponent(piId)}`
          : `subscription_id=${encodeURIComponent(subId)}`;
        window.location.assign(
          `/crm/assinatura-ativa?${param}&plan=${encodeURIComponent(planSlugToOpen)}`
        );
      }, 900);
    },
    []
  );

  // Check current Supabase Auth session
  useEffect(() => {
    let mounted = true;
    const checkUser = async () => {
      if (!supabase) {
        if (mounted) setAuthChecking(false);
        return;
      }
      try {
        const { data } = await supabase.auth.getUser();
        if (!mounted) return;
        if (data.user) {
          setUserEmail(data.user.email ?? null);
          setUserName(
            (data.user.user_metadata?.full_name as string | undefined) ||
              (data.user.user_metadata?.nome as string | undefined) ||
              data.user.email?.split("@")[0] ||
              null
          );
        }
      } finally {
        if (mounted) setAuthChecking(false);
      }
    };
    void checkUser();
    return () => {
      mounted = false;
    };
  }, [supabase]);

  // Handle 3DS redirect confirmation return
  useEffect(() => {
    if (
      authChecking ||
      !userEmail ||
      !confirmFlag ||
      (!confirmSubId && !confirmPiId) ||
      confirmTriggeredRef.current
    ) {
      return;
    }
    confirmTriggeredRef.current = true;
    void confirmAndRedirect(
      confirmSubId || confirmPiId || "",
      selectedPlan,
      confirmPiId || null
    );
  }, [
    authChecking,
    confirmAndRedirect,
    confirmFlag,
    confirmPiId,
    confirmSubId,
    selectedPlan,
    userEmail,
  ]);

  // Load Stripe Subscription PaymentIntent whenever authenticated & selection changes
  useEffect(() => {
    if (authChecking || !userEmail || confirmFlag || confirmedSuccess) return;
    let active = true;
    const useInstallments =
      currency === "BRL" &&
      (billingInterval === "annual" || billingInterval === "biennial") &&
      paymentChoice === "installments";
    const fetchIntent = async () => {
      setIntentLoading(true);
      setIntentError(null);
      setClientSecret(null);
      setSubscriptionId(null);
      setPaymentIntentId(null);
      setInstallmentsFallback(false);
      try {
        const res = await fetch("/api/billing/subscription-intent", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planSlug: selectedPlan,
            billingInterval,
            currency: currency.toLowerCase(),
            installmentsEnabled: useInstallments,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          clientSecret?: string;
          subscriptionId?: string;
          paymentIntentId?: string;
          paymentMode?: "recurring" | "installments_upfront";
          installmentsFallback?: boolean;
          publishableKey?: string;
          error?: string;
        };
        if (!active) return;
        if (!res.ok || !data.clientSecret || !data.subscriptionId) {
          setIntentError(
            data.error || "Não foi possível preparar o formulário de pagamento agora."
          );
          return;
        }
        if (data.publishableKey) setPublishableKey(data.publishableKey);
        setClientSecret(data.clientSecret);
        setSubscriptionId(data.subscriptionId);
        setPaymentIntentId(data.paymentIntentId ?? null);
        setPaymentMode(data.paymentMode ?? "recurring");
        setInstallmentsFallback(Boolean(data.installmentsFallback));
      } catch {
        if (active) {
          setIntentError("Falha de conexão ao preparar o pagamento. Tente novamente.");
        }
      } finally {
        if (active) setIntentLoading(false);
      }
    };
    void fetchIntent();
    return () => {
      active = false;
    };
  }, [
    authChecking,
    billingInterval,
    confirmFlag,
    confirmedSuccess,
    currency,
    paymentChoice,
    selectedPlan,
    userEmail,
  ]);

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    const nextUrl = `/checkout?plan=${encodeURIComponent(
      selectedPlan
    )}&billing=${encodeURIComponent(billingInterval)}`;
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?redirect=${encodeURIComponent(
            nextUrl
          )}`,
        },
      });
      if (error) setAuthError(error.message);
    } catch {
      setAuthError("Não foi possível iniciar o login com Google.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: emailInput.trim(),
        password: passwordInput,
      });
      if (error || !data.user) {
        setAuthError(error?.message || "E-mail ou senha inválidos.");
        return;
      }
      setUserEmail(data.user.email ?? emailInput.trim());
      setUserName(
        (data.user.user_metadata?.full_name as string | undefined) ||
          data.user.email?.split("@")[0] ||
          null
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    setAuthMessage(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: emailInput.trim(),
          password: passwordInput,
          selectedPlan,
          billingInterval,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        requiresVerification?: boolean;
        message?: string;
      };
      if (!res.ok) {
        setAuthError(data.error || "Não foi possível criar sua conta.");
        return;
      }
      if (data.requiresVerification) {
        setAuthMode("otp");
        setAuthMessage(data.message || copy.verifyDesc);
        return;
      }
      // Try automatic sign-in when verification wasn't needed
      if (supabase) {
        const { data: signed } = await supabase.auth.signInWithPassword({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (signed.user) {
          setUserEmail(signed.user.email ?? emailInput.trim());
          setUserName(fullName.trim() || signed.user.email?.split("@")[0] || null);
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailInput.trim(),
          code: otpCode.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Código inválido ou expirado.");
        return;
      }
      if (supabase) {
        const { data: signed, error: signErr } = await supabase.auth.signInWithPassword({
          email: emailInput.trim(),
          password: passwordInput,
        });
        if (signErr || !signed.user) {
          setAuthMode("login");
          setAuthMessage("E-mail confirmado! Faça login para concluir o pagamento.");
          return;
        }
        setUserEmail(signed.user.email ?? emailInput.trim());
        setUserName(fullName.trim() || signed.user.email?.split("@")[0] || null);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSwitchAccount = async () => {
    if (supabase) await supabase.auth.signOut();
    setUserEmail(null);
    setUserName(null);
    setClientSecret(null);
    setSubscriptionId(null);
    setAuthMode("login");
  };

  const handleHostedFallback = async () => {
    if (hostedLockRef.current || hostedLoading) return;
    hostedLockRef.current = true;
    setHostedLoading(true);
    setIntentError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planSlug: selectedPlan,
          billingInterval,
          currency: currency.toLowerCase(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        checkoutUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.checkoutUrl) {
        setIntentError(data.error || "Não foi possível abrir o checkout da Stripe.");
        hostedLockRef.current = false;
        return;
      }
      window.location.assign(data.checkoutUrl);
    } catch {
      setIntentError("Falha de conexão ao abrir o checkout da Stripe.");
      hostedLockRef.current = false;
    } finally {
      setHostedLoading(false);
    }
  };

  const isLoggedInAppMode = Boolean(userEmail) || (fromApp && authChecking);
  const activeTheme: "light" | "dark" = isLoggedInAppMode ? checkoutTheme : "dark";
  const isLight = activeTheme === "light";
  const backHref = isLoggedInAppMode ? "/crm/configuracoes?tab=billing" : "/pricing";

  const stripePromise = useMemo(
    () => getStripePromise(publishableKey),
    [publishableKey]
  );

  return (
    <div
      data-onboarding-theme={isLoggedInAppMode ? activeTheme : undefined}
      className={`min-h-screen relative overflow-hidden ${
        isLoggedInAppMode ? "onboarding-root " : ""
      }${
        isLight
          ? "bg-[#F5F7FB] text-slate-900"
          : isLoggedInAppMode
          ? "bg-[#090A0F] text-white"
          : "bg-[#060609] text-white"
      }`}
    >
      {/* Background: Onboarding grid backdrop when logged into the app; dark glow for marketing visitors */}
      {isLoggedInAppMode ? (
        <>
          <div
            aria-hidden="true"
            className="onboarding-grid-backdrop pointer-events-none fixed inset-0 z-0"
          />
          {!isLight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 60% 45% at 25% 0%, rgba(124,58,237,0.12) 0%, transparent 65%), radial-gradient(ellipse 45% 40% at 85% 20%, rgba(37,99,235,0.10) 0%, transparent 65%)",
              }}
            />
          )}
        </>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 45% at 25% 0%, rgba(124,58,237,0.16) 0%, transparent 65%), radial-gradient(ellipse 45% 40% at 85% 20%, rgba(16,185,129,0.09) 0%, transparent 65%)",
          }}
        />
      )}

      {/* Minimal Checkout Header */}
      <header
        className={`relative z-10 border-b backdrop-blur-xl ${
          isLight
            ? "border-slate-200/80 bg-white/85"
            : "border-white/[0.07] bg-[#060609]/80"
        }`}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <FlowikLogo
            href={isLoggedInAppMode ? "/crm/dashboard" : "/?landing=1"}
            size="sm"
            tone={activeTheme}
          />

          <div className="flex items-center gap-3">
            {isLoggedInAppMode && (
              <button
                type="button"
                onClick={toggleCheckoutTheme}
                aria-label={isLight ? "Ativar modo escuro" : "Ativar modo claro"}
                className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer ${
                  isLight
                    ? "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                    : "border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200"
                }`}
              >
                {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            )}
            <Link
              href={backHref}
              className={`inline-flex items-center gap-1.5 text-xs transition-colors ${
                isLight
                  ? "text-slate-600 hover:text-slate-900"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{copy.back}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14">
        <div className="max-w-2xl mb-8">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-mono tracking-[0.14em] mb-3 ${
              isLight
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : "border-[#8B5CF6]/30 bg-[#8B5CF6]/10 text-[#E9D5FF]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{copy.eyebrow}</span>
          </div>
          <h1
            className={`text-2xl sm:text-4xl font-semibold tracking-[-0.03em] ${
              isLight ? "text-slate-900" : "text-white"
            }`}
          >
            {copy.title}
          </h1>
          <p
            className={`mt-2 text-xs sm:text-sm leading-relaxed ${
              isLight ? "text-slate-600" : "text-zinc-400"
            }`}
          >
            {copy.subtitle}
          </p>
        </div>

        <AnimatePresence mode="wait">
          {confirmedSuccess ? (
            <motion.div
              key="checkout-success"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`max-w-xl mx-auto rounded-3xl border p-8 sm:p-10 text-center space-y-4 ${
                isLight
                  ? "border-emerald-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.08)]"
                  : "border-emerald-400/35 bg-[#0A1212] shadow-[0_24px_80px_rgba(16,185,129,0.16)]"
              }`}
            >
              <div
                className={`mx-auto w-16 h-16 rounded-2xl border flex items-center justify-center ${
                  isLight
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-emerald-500/20 border-emerald-400/40"
                }`}
              >
                <CheckCircle2
                  className={`w-8 h-8 ${isLight ? "text-emerald-600" : "text-emerald-300"}`}
                />
              </div>
              <h2
                className={`text-2xl font-semibold ${
                  isLight ? "text-slate-900" : "text-white"
                }`}
              >
                {copy.successTitle}
              </h2>
              <p className={`text-sm ${isLight ? "text-slate-600" : "text-zinc-300"}`}>
                {copy.successDesc}
              </p>
              <div
                className={`flex items-center justify-center gap-2 text-xs font-mono pt-2 ${
                  isLight ? "text-emerald-700" : "text-emerald-300"
                }`}
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{localizedPlan?.name ?? planObj.name}</span>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="checkout-grid"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* LEFT COLUMN: Order Summary & Config */}
              <div className="lg:col-span-5 space-y-5">
                <div
                  className={`rounded-2xl border p-6 space-y-5 ${
                    isLight
                      ? "border-slate-200 bg-white/95 shadow-[0_18px_45px_rgba(15,23,42,0.06)]"
                      : "border-white/[0.10] bg-[#0B0B11]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      className={`text-sm font-semibold ${
                        isLight ? "text-slate-900" : "text-white"
                      }`}
                    >
                      {copy.summaryTitle}
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
                        isLight
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-[#8B5CF6]/35 bg-[#8B5CF6]/15 text-[#E9D5FF]"
                      }`}
                    >
                      {localizedPlan?.name ?? planObj.name}
                    </span>
                  </div>

                  {/* Plan Switcher */}
                  <div className="space-y-1.5">
                    <p
                      className={`text-[11px] font-mono uppercase tracking-[0.12em] ${
                        isLight ? "text-slate-500" : "text-zinc-500"
                      }`}
                    >
                      {copy.planLabel}
                    </p>
                    <div
                      className={`grid grid-cols-3 gap-1.5 rounded-xl border p-1 ${
                        isLight
                          ? "border-slate-200 bg-slate-100"
                          : "border-white/[0.08] bg-[#07070B]"
                      }`}
                    >
                      {(["starter", "professional", "business"] as const).map((slug) => (
                        <button
                          key={slug}
                          type="button"
                          onClick={() => setSelectedPlan(slug)}
                          className={`rounded-lg py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                            selectedPlan === slug
                              ? isLight
                                ? "bg-slate-900 text-white font-semibold shadow-sm"
                                : "bg-white text-[#09090B] font-semibold"
                              : isLight
                              ? "text-slate-600 hover:text-slate-900"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          {slug === "starter" ? "Start" : slug === "professional" ? "Pro" : "Business"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Interval Switcher */}
                  <div className="space-y-1.5">
                    <p
                      className={`text-[11px] font-mono uppercase tracking-[0.12em] ${
                        isLight ? "text-slate-500" : "text-zinc-500"
                      }`}
                    >
                      {copy.cycleLabel}
                    </p>
                    <div
                      className={`grid grid-cols-3 gap-1.5 rounded-xl border p-1 ${
                        isLight
                          ? "border-slate-200 bg-slate-100"
                          : "border-white/[0.08] bg-[#07070B]"
                      }`}
                    >
                      {(
                        [
                          { id: "monthly", label: copy.monthly, badge: null },
                          { id: "annual", label: copy.annual, badge: copy.annualOff },
                          { id: "biennial", label: copy.biennial, badge: copy.biennialOff },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBillingInterval(opt.id)}
                          className={`rounded-lg py-1.5 px-1 text-[10.5px] font-medium transition-colors cursor-pointer flex flex-col items-center justify-center leading-tight ${
                            billingInterval === opt.id
                              ? isLight
                                ? "bg-blue-600 border border-blue-600 text-white font-semibold shadow-sm"
                                : "bg-[#8B5CF6]/25 border border-[#8B5CF6]/50 text-white font-semibold"
                              : isLight
                              ? "text-slate-600 hover:text-slate-900 border border-transparent"
                              : "text-zinc-400 hover:text-white border border-transparent"
                          }`}
                        >
                          <span>{opt.label}</span>
                          {opt.badge && (
                            <span
                              className={`text-[9px] font-mono mt-0.5 ${
                                billingInterval === opt.id
                                  ? isLight
                                    ? "text-blue-100"
                                    : "text-[#C4B5FD]"
                                  : isLight
                                  ? "text-blue-600"
                                  : "text-[#C4B5FD]"
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Currency Switcher */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className={`text-[11px] font-mono uppercase tracking-[0.12em] ${
                        isLight ? "text-slate-500" : "text-zinc-500"
                      }`}
                    >
                      {copy.currencyLabel}
                    </span>
                    <div
                      className={`inline-flex gap-1 rounded-lg border p-0.5 ${
                        isLight
                          ? "border-slate-200 bg-slate-100"
                          : "border-white/[0.08] bg-[#07070B]"
                      }`}
                    >
                      {(["BRL", "USD", "EUR"] as const).map((curr) => (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => setCurrency(curr)}
                          className={`px-2 py-1 rounded-md text-[10px] font-mono transition-colors cursor-pointer ${
                            currency === curr
                              ? isLight
                                ? "bg-white text-slate-900 font-semibold shadow-xs"
                                : "bg-white/15 text-white font-semibold"
                              : isLight
                              ? "text-slate-500 hover:text-slate-800"
                              : "text-zinc-500 hover:text-zinc-300"
                          }`}
                        >
                          {curr}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* BRL 12x Card Installments Choice */}
                  {canOfferInstallments && formattedInstallment12x && (
                    <div
                      className={`rounded-xl border p-3 space-y-2 ${
                        isLight
                          ? "border-emerald-200 bg-emerald-50/70"
                          : "border-emerald-400/25 bg-emerald-500/10"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold ${
                            isLight ? "text-emerald-900" : "text-emerald-200"
                          }`}
                        >
                          Parcelamento em até 12x no cartão
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            isLight ? "text-emerald-700" : "text-emerald-300"
                          }`}
                        >
                          12x {formattedInstallment12x}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPaymentChoice("installments")}
                          className={`rounded-lg py-1.5 px-2 text-[10.5px] font-medium border transition-colors cursor-pointer ${
                            paymentChoice === "installments"
                              ? isLight
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-emerald-500/25 border-emerald-400/60 text-white"
                              : isLight
                              ? "bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-100/60"
                              : "bg-black/20 border-white/10 text-zinc-300 hover:text-white"
                          }`}
                        >
                          Até 12x no cartão
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentChoice("recurring")}
                          className={`rounded-lg py-1.5 px-2 text-[10.5px] font-medium border transition-colors cursor-pointer ${
                            paymentChoice === "recurring"
                              ? isLight
                                ? "bg-slate-900 border-slate-900 text-white"
                                : "bg-white/15 border-white/30 text-white"
                              : isLight
                              ? "bg-white border-emerald-200 text-emerald-900 hover:bg-emerald-100/60"
                              : "bg-black/20 border-white/10 text-zinc-300 hover:text-white"
                          }`}
                        >
                          Assinatura recorrente
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Price Breakdown */}
                  <div
                    className={`pt-4 border-t space-y-2.5 ${
                      isLight ? "border-slate-200" : "border-white/[0.08]"
                    }`}
                  >
                    <div
                      className={`flex items-baseline justify-between text-xs ${
                        isLight ? "text-slate-600" : "text-zinc-400"
                      }`}
                    >
                      <span>{copy.equivalentLabel}</span>
                      <span
                        className={`font-mono ${isLight ? "text-slate-900" : "text-zinc-200"}`}
                      >
                        {formattedMonthly ?? "—"}/mês
                      </span>
                    </div>
                    {canOfferInstallments && formattedInstallment12x && (
                      <div
                        className={`flex items-baseline justify-between text-[11px] ${
                          isLight ? "text-emerald-700" : "text-emerald-300"
                        }`}
                      >
                        <span>No cartão</span>
                        <span className="font-mono font-semibold">
                          ou em até 12x de {formattedInstallment12x}/mês no cartão
                        </span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between">
                      <span
                        className={`text-xs font-semibold ${
                          isLight ? "text-slate-900" : "text-white"
                        }`}
                      >
                        {copy.totalDueLabel}
                      </span>
                      <span
                        className={`text-2xl font-semibold tabular-nums ${
                          isLight ? "text-slate-900" : "text-white"
                        }`}
                      >
                        {formattedTotal ?? "—"}
                      </span>
                    </div>
                  </div>

                  {/* Key Limits */}
                  <div
                    className={`pt-4 border-t grid grid-cols-2 gap-2.5 text-[11px] ${
                      isLight ? "border-slate-200" : "border-white/[0.08]"
                    }`}
                  >
                    {[
                      {
                        label: copy.leads,
                        value: formatNumber(PLAN_PRICING_MATRIX[selectedPlan].maxLeads, locale),
                        accent: false,
                      },
                      { label: copy.whatsapp, value: String(maxWhatsapp), accent: true },
                      {
                        label: copy.users,
                        value: formatNumber(planObj.limits.max_users, locale),
                        accent: false,
                      },
                      {
                        label: copy.aiCredits,
                        value: formatNumber(planObj.limits.ai_credits_monthly, locale),
                        accent: false,
                      },
                    ].map((lim) => (
                      <div
                        key={lim.label}
                        className={`rounded-xl border p-2.5 ${
                          isLight
                            ? "border-slate-200 bg-slate-50"
                            : "border-white/[0.07] bg-[#0F0F16]"
                        }`}
                      >
                        <p className={isLight ? "text-slate-500" : "text-zinc-500"}>
                          {lim.label}
                        </p>
                        <p
                          className={`font-mono font-semibold mt-0.5 ${
                            lim.accent
                              ? isLight
                                ? "text-emerald-700"
                                : "text-emerald-300"
                              : isLight
                              ? "text-slate-900"
                              : "text-white"
                          }`}
                        >
                          {lim.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Top Plan Features */}
                  <ul
                    className={`pt-4 border-t space-y-2 ${
                      isLight ? "border-slate-200" : "border-white/[0.08]"
                    }`}
                  >
                    {(localizedPlan?.features ?? planObj.features).slice(0, 5).map((feat) => (
                      <li
                        key={feat}
                        className={`flex items-start gap-2 text-xs ${
                          isLight ? "text-slate-700" : "text-zinc-300"
                        }`}
                      >
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isLight ? "text-blue-600" : "text-[#A78BFA]"
                          }`}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Security Badges */}
                <div
                  className={`rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[10.5px] ${
                    isLight
                      ? "border-slate-200 bg-white/90 text-slate-600"
                      : "border-white/[0.07] bg-[#09090D] text-zinc-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Lock className={`w-3.5 h-3.5 shrink-0 ${isLight ? "text-emerald-600" : "text-emerald-400"}`} />
                    <span>{copy.secureTls}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CreditCard className={`w-3.5 h-3.5 shrink-0 ${isLight ? "text-blue-600" : "text-[#A78BFA]"}`} />
                    <span>{copy.stripePowered}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Webhook className={`w-3.5 h-3.5 shrink-0 ${isLight ? "text-sky-600" : "text-sky-400"}`} />
                    <span>{copy.webhookActive}</span>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Inline Account Step + Embedded Stripe Payment Element */}
              <div className="lg:col-span-7">
                <div
                  className={`rounded-2xl border p-6 sm:p-7 space-y-6 ${
                    isLight
                      ? "border-slate-200 bg-white/95 shadow-[0_24px_70px_rgba(15,23,42,0.08)]"
                      : "border-white/[0.11] bg-[#0B0B12] shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
                  }`}
                >
                  {/* Step indicator */}
                  <div
                    className={`flex items-center gap-3 pb-4 border-b text-xs ${
                      isLight ? "border-slate-200" : "border-white/[0.08]"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        userEmail
                          ? isLight
                            ? "text-emerald-700"
                            : "text-emerald-300"
                          : isLight
                          ? "text-slate-900"
                          : "text-white"
                      }`}
                    >
                      {userEmail ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <UserIcon className={`w-4 h-4 ${isLight ? "text-blue-600" : "text-[#A78BFA]"}`} />
                      )}
                      <span>{copy.step1}</span>
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isLight ? "text-slate-400" : "text-zinc-600"}`} />
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        userEmail
                          ? isLight
                            ? "text-slate-900"
                            : "text-white"
                          : isLight
                          ? "text-slate-400"
                          : "text-zinc-500"
                      }`}
                    >
                      <CreditCard
                        className={`w-4 h-4 ${
                          userEmail
                            ? isLight
                              ? "text-blue-600"
                              : "text-[#A78BFA]"
                            : isLight
                            ? "text-slate-400"
                            : "text-zinc-600"
                        }`}
                      />
                      <span>{copy.step2}</span>
                    </span>
                  </div>

                  {authChecking ? (
                    <div
                      className={`py-16 flex flex-col items-center justify-center gap-3 text-xs ${
                        isLight ? "text-slate-600" : "text-zinc-400"
                      }`}
                    >
                      <Loader2
                        className={`w-5 h-5 animate-spin ${
                          isLight ? "text-blue-600" : "text-[#A78BFA]"
                        }`}
                      />
                      <span>{copy.loadingIntent}</span>
                    </div>
                  ) : !userEmail ? (
                    <div className="space-y-5">
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={authBusy}
                        className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-white/[0.14] bg-white hover:bg-zinc-200 py-3 px-4 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[#7C3AED]" />
                        <span>{copy.googleBtn}</span>
                      </button>

                      <div className="flex items-center gap-3 text-[10px] font-mono uppercase text-zinc-500">
                        <span className="h-px flex-1 bg-white/[0.08]" />
                        <span>ou</span>
                        <span className="h-px flex-1 bg-white/[0.08]" />
                      </div>

                      {authMode !== "otp" && (
                        <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#07070B] p-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode("register");
                              setAuthError(null);
                            }}
                            className={`rounded-lg py-2 font-medium transition-colors cursor-pointer ${
                              authMode === "register"
                                ? "bg-white/12 text-white"
                                : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            {copy.tabRegister}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode("login");
                              setAuthError(null);
                            }}
                            className={`rounded-lg py-2 font-medium transition-colors cursor-pointer ${
                              authMode === "login"
                                ? "bg-white/12 text-white"
                                : "text-zinc-400 hover:text-white"
                            }`}
                          >
                            {copy.tabLogin}
                          </button>
                        </div>
                      )}

                      {authError && (
                        <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                          {authError}
                        </div>
                      )}
                      {authMessage && (
                        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                          {authMessage}
                        </div>
                      )}

                      {authMode === "otp" ? (
                        <form onSubmit={handleVerifyOtp} className="space-y-4">
                          <div className="text-xs text-zinc-300 space-y-1">
                            <p className="font-semibold text-white">{copy.verifyTitle}</p>
                            <p className="text-zinc-400">{copy.verifyDesc}</p>
                          </div>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                            placeholder="000000"
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-center text-lg font-mono tracking-[0.35em] text-white outline-none focus:border-[#8B5CF6]"
                          />
                          <button
                            type="submit"
                            disabled={authBusy}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                          >
                            {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                            <span>{copy.verifyBtn}</span>
                          </button>
                        </form>
                      ) : authMode === "register" ? (
                        <form onSubmit={handleRegister} className="space-y-3.5">
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder={copy.namePlaceholder}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#8B5CF6]"
                          />
                          <input
                            type="email"
                            required
                            value={emailInput}
                            onChange={(e) => setEmailInput(e.target.value)}
                            placeholder={copy.emailPlaceholder}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#8B5CF6]"
                          />
                          <input
                            type="password"
                            required
                            minLength={12}
                            value={passwordInput}
                            onChange={(e) => setPasswordInput(e.target.value)}
                            placeholder={copy.passwordPlaceholder}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#8B5CF6]"
                          />
                          <button
                            type="submit"
                            disabled={authBusy}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                          >
                            {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                            <span>{copy.createBtn}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </form>
                      ) : (
                        <form onSubmit={handleLogin} className="space-y-3.5">
                          <input
                            type="email"
                            required
                            value={emailInput}
                            onChange={(e) => setEmailInput(e.target.value)}
                            placeholder={copy.emailPlaceholder}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#8B5CF6]"
                          />
                          <input
                            type="password"
                            required
                            value={passwordInput}
                            onChange={(e) => setPasswordInput(e.target.value)}
                            placeholder={copy.loginPasswordPlaceholder}
                            className="w-full rounded-xl border border-white/[0.12] bg-[#0A0A10] px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#8B5CF6]"
                          />
                          <button
                            type="submit"
                            disabled={authBusy}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] py-3 text-sm font-semibold text-white transition-colors cursor-pointer"
                          >
                            {authBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                            <span>{copy.loginBtn}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </form>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
                          isLight
                            ? "border-slate-200 bg-slate-50"
                            : "border-white/[0.08] bg-[#0A0A10]"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Mail
                            className={`w-4 h-4 shrink-0 ${
                              isLight ? "text-blue-600" : "text-[#A78BFA]"
                            }`}
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-[10px] ${
                                isLight ? "text-slate-500" : "text-zinc-500"
                              }`}
                            >
                              {copy.connectedAs}
                            </p>
                            <p
                              className={`font-medium truncate ${
                                isLight ? "text-slate-900" : "text-zinc-100"
                              }`}
                            >
                              {userName ? `${userName} (${userEmail})` : userEmail}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className={`text-[11px] underline underline-offset-4 cursor-pointer shrink-0 ${
                            isLight
                              ? "text-slate-500 hover:text-slate-900"
                              : "text-zinc-400 hover:text-white"
                          }`}
                        >
                          {copy.switchAccount}
                        </button>
                      </div>

                      {installmentsFallback && (
                        <div
                          className={`rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${
                            isLight
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : "border-amber-400/30 bg-amber-500/10 text-amber-200"
                          }`}
                        >
                          O parcelamento nativo está em ativação na conta Stripe; carregamos a assinatura recorrente segura para você concluir agora.
                        </div>
                      )}

                      {intentLoading ? (
                        <div
                          className={`py-14 flex flex-col items-center justify-center gap-3 text-xs ${
                            isLight ? "text-slate-600" : "text-zinc-400"
                          }`}
                        >
                          <Loader2
                            className={`w-5 h-5 animate-spin ${
                              isLight ? "text-blue-600" : "text-[#A78BFA]"
                            }`}
                          />
                          <span>{copy.loadingIntent}</span>
                        </div>
                      ) : intentError || !clientSecret || !subscriptionId || !stripePromise ? (
                        <div className="space-y-4">
                          <div
                            className={`rounded-xl border p-4 text-xs leading-relaxed ${
                              isLight
                                ? "border-amber-300 bg-amber-50 text-amber-900"
                                : "border-amber-400/30 bg-amber-500/10 text-amber-200"
                            }`}
                          >
                            {intentError ||
                              "O formulário incorporado está indisponível neste ambiente. Você pode concluir pelo checkout oficial da Stripe."}
                          </div>
                          <button
                            type="button"
                            onClick={handleHostedFallback}
                            disabled={hostedLoading}
                            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-colors cursor-pointer ${
                              isLight
                                ? "bg-slate-900 hover:bg-slate-800 text-white"
                                : "bg-white hover:bg-zinc-200 text-[#09090B]"
                            }`}
                          >
                            {hostedLoading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <CreditCard className="w-4 h-4" />
                            )}
                            <span>{copy.hostedFallbackBtn}</span>
                          </button>
                        </div>
                      ) : (
                        <Elements
                          key={`${clientSecret}-${activeTheme}`}
                          stripe={stripePromise}
                          options={{
                            clientSecret,
                            appearance: isLight
                              ? FLOWIK_STRIPE_LIGHT_APPEARANCE
                              : FLOWIK_STRIPE_APPEARANCE,
                            locale: locale === "pt-BR" ? "pt-BR" : locale === "es" ? "es" : "en",
                          }}
                        >
                          <StripePaymentForm
                            subscriptionId={subscriptionId}
                            paymentIntentId={paymentIntentId}
                            paymentMode={paymentMode}
                            isLight={isLight}
                            planSlug={selectedPlan}
                            billingInterval={billingInterval}
                            formattedTotal={formattedTotal ?? ""}
                            userEmail={userEmail}
                            ctaLabel={copy.payCta}
                            processingLabel={copy.processing}
                            onSuccess={confirmAndRedirect}
                            onFallbackHosted={handleHostedFallback}
                            fallbackLabel={copy.hostedFallback}
                          />
                        </Elements>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
