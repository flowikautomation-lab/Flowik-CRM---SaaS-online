"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { PasswordStrengthBar } from "@/components/crm/fintech-ui";
import { useI18n } from "@/i18n/provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  PLAN_PRICING_MATRIX,
  isValidBillingInterval,
  isValidPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import type { PlanSlug } from "@/types/saas";

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  supabase_not_configured:
    "Configuração do Supabase ausente no servidor. Verifique NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY nas variáveis de Runtime da Cloudflare.",
  oauth_canceled: "Autenticação cancelada. Tente novamente.",
  oauth_exchange_failed: "Não foi possível concluir a autenticação. Tente novamente.",
  session_expired: "Sua sessão expirou. Faça login novamente.",
};

export function AuthCard({ mode: initialMode }: { mode: "login" | "register" }) {
  const { locale, dict } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const wantsTrialSignup =
    searchParams.get("trial") === "1" || searchParams.get("mode") === "signup";
  const mode: "login" | "register" =
    initialMode === "register" || wantsTrialSignup ? "register" : "login";
  const [selectedPlan, setSelectedPlan] = useState<PlanSlug | null>(null);
  const [selectedBilling, setSelectedBilling] = useState<BillingInterval>("annual");
  const [checkoutMode, setCheckoutMode] = useState<"trial" | "direct">("trial");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [authView, setAuthView] = useState<"default" | "forgot" | "verify_otp">("default");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [lastLoginMethod, setLastLoginMethod] = useState<"google" | "email" | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("flowik_last_login_method");
      if (saved === "google" || saved === "email") {
        setLastLoginMethod(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpResending, setOtpResending] = useState(false);
  const [showUnconfirmedAction, setShowUnconfirmedAction] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const oauthError = searchParams.get("error");
  const oauthErrorMessage = oauthError
    ? AUTH_ERROR_MESSAGES[oauthError] ?? oauthError
    : null;
  const hasExplicitUrlPlan = isValidPlanSlug(searchParams.get("plan"));

  useEffect(() => {
    const queryBilling = searchParams.get("billing");
    if (isValidBillingInterval(queryBilling)) {
      setSelectedBilling(queryBilling);
      try {
        window.sessionStorage.setItem("flowik_billing_interval", queryBilling);
      } catch {
        // Ignore storage errors
      }
    } else if (mode === "register" || hasExplicitUrlPlan) {
      try {
        const storedBilling = window.sessionStorage.getItem("flowik_billing_interval");
        if (isValidBillingInterval(storedBilling)) {
          setSelectedBilling(storedBilling);
        }
      } catch {
        // Ignore storage errors
      }
    }

    const queryMode = searchParams.get("mode");
    if (queryMode === "direct" || queryMode === "trial") {
      setCheckoutMode(queryMode);
      try {
        window.sessionStorage.setItem("flowik_checkout_mode", queryMode);
      } catch {
        // Ignore storage errors
      }
    } else if (mode === "register" || hasExplicitUrlPlan) {
      try {
        const storedMode = window.sessionStorage.getItem("flowik_checkout_mode");
        if (storedMode === "direct" || storedMode === "trial") {
          setCheckoutMode(storedMode);
        }
      } catch {
        // Ignore storage errors
      }
    }

    const queryPlan = searchParams.get("plan");
    if (isValidPlanSlug(queryPlan)) {
      setSelectedPlan(queryPlan);
      try {
        window.sessionStorage.setItem("flowik_selected_plan", queryPlan);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    if (mode !== "register") {
      setSelectedPlan(null);
      return;
    }

    try {
      const stored = window.sessionStorage.getItem("flowik_selected_plan");
      if (isValidPlanSlug(stored)) {
        setSelectedPlan(stored);
      }
    } catch {
      // Ignore storage errors
    }
  }, [searchParams, mode, hasExplicitUrlPlan]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setTimeout(() => setOtpCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpCooldown]);

  const computeSafeNext = () => {
    const redirectParam = searchParams.get("redirect");
    const isValidRedirect =
      redirectParam &&
      redirectParam.startsWith("/") &&
      !redirectParam.startsWith("//") &&
      redirectParam !== "/login" &&
      !redirectParam.startsWith("/login?");

    return isValidRedirect
      ? redirectParam
      : hasExplicitUrlPlan && selectedPlan
      ? `/onboarding?plan=${selectedPlan}&billing=${selectedBilling}`
      : "/crm/dashboard";
  };

  const finalizePostLogin = async (session: {
    user?: { user_metadata?: Record<string, unknown> };
  }) => {
    const supabase = createSupabaseBrowserClient();
    const currentAvatarMeta = session.user?.user_metadata?.avatar_url;
    if (
      supabase &&
      typeof currentAvatarMeta === "string" &&
      (/^data:/i.test(currentAvatarMeta.trim()) || currentAvatarMeta.length > 512)
    ) {
      try {
        await supabase.auth.updateUser({ data: { avatar_url: null } });
        await supabase.auth.refreshSession();
      } catch {
        // Non-fatal self-healing attempt to shrink oversized JWT cookies
      }
    }

    try {
      window.sessionStorage.removeItem("flowik_selected_plan");
      window.sessionStorage.removeItem("flowik_billing_interval");
      window.sessionStorage.removeItem("flowik_checkout_mode");
      document.cookie = "flowik_returning_user=1; path=/; max-age=15552000; SameSite=Lax";
    } catch {
      // Ignore storage errors
    }

    let safeNext = computeSafeNext();
    try {
      const res = await fetch("/api/auth/post-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          redirect: searchParams.get("redirect"),
          plan: selectedPlan,
          billing: selectedBilling,
          mode: checkoutMode,
        }),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { nextPath?: unknown } | null;
        if (
          typeof data?.nextPath === "string" &&
          data.nextPath.startsWith("/") &&
          !data.nextPath.startsWith("//")
        ) {
          safeNext = data.nextPath;
        }
      }
    } catch {
      // Fallback to computeSafeNext() when offline or transient failure
    }
    window.location.replace(safeNext);
  };

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setShowUnconfirmedAction(false);
    if (mode === "register" && !acceptedTerms) {
      setErrorMsg(
        "Você precisa aceitar os Termos de Uso, a Política de Privacidade e confirmar ser maior de 18 anos para criar sua conta."
      );
      return;
    }
    setLoading(true);
    const supabase = createSupabaseBrowserClient();

    if (!supabase) {
      setErrorMsg("Supabase environment variables are not configured.");
      setLoading(false);
      return;
    }

    const origin = window.location.origin;
    try {
      window.localStorage.setItem("flowik_last_login_method", "google");
    } catch {
      // Ignore storage errors
    }
    const callbackUrl = new URL("/auth/callback", origin);
    if (selectedPlan) {
      callbackUrl.searchParams.set("plan", selectedPlan);
      callbackUrl.searchParams.set("billing", selectedBilling);
      callbackUrl.searchParams.set("mode", checkoutMode);
    }
    const redirectParam = searchParams.get("redirect");
    if (
      redirectParam &&
      redirectParam.startsWith("/") &&
      !redirectParam.startsWith("//") &&
      redirectParam !== "/login" &&
      !redirectParam.startsWith("/login?")
    ) {
      callbackUrl.searchParams.set("redirect", redirectParam);
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl.toString(),
        scopes:
          "openid email profile https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/gmail.readonly",
        queryParams: {
          access_type: "offline",
          include_granted_scopes: "true",
          prompt: "select_account consent",
        },
      },
    });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 6).split("");
      setOtpDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < 6; i++) {
          next[i] = sliced[i] ?? "";
        }
        return next;
      });
      const targetIndex = Math.min(5, sliced.length - 1);
      otpRefs.current[targetIndex]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleResendOtp = async (overrideEmail?: string) => {
    const targetEmail = (overrideEmail ?? otpEmail ?? email).trim();
    if (!targetEmail) return;

    setErrorMsg(null);
    setInfoMsg(null);
    setOtpResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        resendCooldownSeconds?: number;
        retryAfterSeconds?: number;
      };

      if (!res.ok) {
        if (typeof data.retryAfterSeconds === "number" && data.retryAfterSeconds > 0) {
          setOtpCooldown(data.retryAfterSeconds);
        }
        setErrorMsg(data.error || "Não foi possível reenviar o código agora.");
        return;
      }

      setOtpEmail(targetEmail);
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpCooldown(data.resendCooldownSeconds ?? 60);
      setShowUnconfirmedAction(false);
      setAuthView("verify_otp");
      setInfoMsg(data.message || "Novo código enviado para seu e-mail.");
      window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch {
      setErrorMsg("Erro de conexão ao reenviar o código.");
    } finally {
      setOtpResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const code = otpDigits.join("");
    if (code.length !== 6) {
      setErrorMsg("Digite os 6 dígitos enviados para o seu e-mail.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: otpEmail, code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        error?: string;
      };

      if (!res.ok || !data.verified) {
        setErrorMsg(data.error || "Código inválido ou expirado.");
        setLoading(false);
        return;
      }

      const supabase = createSupabaseBrowserClient();
      if (supabase && password) {
        const signInRes = await supabase.auth.signInWithPassword({
          email: otpEmail,
          password,
        });
        if (!signInRes.error && signInRes.data.session) {
          await finalizePostLogin(signInRes.data.session);
          return;
        }
      }

      setOtpDigits(["", "", "", "", "", ""]);
      setAuthView("default");
      setInfoMsg("E-mail confirmado com sucesso! Agora faça login.");
      setLoading(false);
    } catch {
      setErrorMsg("Erro de conexão ao validar o código.");
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setShowUnconfirmedAction(false);
    setLoading(true);

    try {
      if (authView === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
        };
        if (res.status === 429) {
          setErrorMsg(
            data.error || "Muitas solicitações de recuperação. Aguarde alguns minutos."
          );
        } else {
          // Always show the exact same generic message whether the account exists or not
          setInfoMsg(
            data.message ||
              "Se existir uma conta associada a este e-mail, enviamos um link de recuperação."
          );
        }
        setLoading(false);
        return;
      }

      if (mode === "register") {
        if (!acceptedTerms) {
          setErrorMsg(
            "Você precisa aceitar os Termos de Uso, a Política de Privacidade e confirmar ser maior de 18 anos para criar sua conta."
          );
          setLoading(false);
          return;
        }
        const cleanEmail = email.trim();
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: cleanEmail,
            password,
            acceptedTerms: true,
            selectedPlan: selectedPlan ?? undefined,
            billingInterval: selectedBilling,
            checkoutMode,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          resendCooldownSeconds?: number;
        };

        if (!res.ok || !data.ok) {
          setErrorMsg(data.error || "Não foi possível criar sua conta agora.");
          setLoading(false);
          return;
        }

        setOtpEmail(cleanEmail);
        setOtpDigits(["", "", "", "", "", ""]);
        setOtpCooldown(data.resendCooldownSeconds ?? 60);
        setAuthView("verify_otp");
        setInfoMsg("Enviamos um código de 6 dígitos para o seu e-mail.");
        setLoading(false);
        window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
        return;
      }

      const loginRes = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const loginData = (await loginRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: { user_metadata?: Record<string, unknown> };
      };

      if (!loginRes.ok || !loginData.ok) {
        setErrorMsg(loginData.error || "E-mail ou senha inválidos.");
        if (loginRes.status === 401) {
          setShowUnconfirmedAction(true);
        }
        setLoading(false);
        return;
      }

      try {
        window.localStorage.setItem("flowik_last_login_method", "email");
      } catch {
        // Ignore storage errors
      }
      await finalizePostLogin({ user: loginData.user });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao autenticar.");
      setLoading(false);
    }
  };

  const billingLabel =
    selectedBilling === "biennial"
      ? "24 meses"
      : selectedBilling === "annual"
      ? "Anual"
      : "Mensal";

  const normalizedPlanKey = selectedPlan === "start" ? "starter" : selectedPlan;
  const selectedPlanName =
    normalizedPlanKey && normalizedPlanKey in PLAN_PRICING_MATRIX
      ? PLAN_PRICING_MATRIX[normalizedPlanKey as keyof typeof PLAN_PRICING_MATRIX]?.name
      : null;

  const backdropCopy =
    locale === "pt-BR"
      ? {
          badge: "Flowik CRM · Inteligência Artificial & WhatsApp",
          headline: "Atendimento inteligente, funil organizado e vendas no piloto automático.",
          sub: "Um único workspace isolado e rápido para sua equipe responder, qualificar e fechar negócios 24/7.",
          backHome: "Voltar ao site",
        }
      : locale === "es"
      ? {
          badge: "Flowik CRM · Inteligencia Artificial y WhatsApp",
          headline: "Atención inteligente, embudo organizado y ventas en piloto automático.",
          sub: "Un único espacio privado y rápido para que tu equipo responda, califique y cierre negocios 24/7.",
          backHome: "Volver al sitio",
        }
      : {
          badge: "Flowik CRM · AI & WhatsApp",
          headline: "Intelligent conversations, organized pipeline, and sales on autopilot.",
          sub: "One fast, isolated workspace where your team responds, qualifies, and closes deals 24/7.",
          backHome: "Back to site",
        };

  const ease = [0.22, 1, 0.36, 1] as const;
  const backdropSlides = [
    { src: "/images/login-backdrop.png", alt: "Flowik CRM workspace atmosphere 1" },
    { src: "/images/login-backdrop-2.png", alt: "Flowik CRM workspace atmosphere 2" },
    { src: "/images/login-backdrop-3.png", alt: "Flowik CRM workspace atmosphere 3" },
  ];
  const [backdropIdx, setBackdropIdx] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setBackdropIdx((prev) => (prev + 1) % backdropSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, backdropSlides.length]);

  return (
    <div className="crm-theme relative min-h-screen w-full bg-[#060609] text-[#F5F5F7] grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
      {/* Main site signature ambient dots & violet/white spotlight */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-starfield opacity-70" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-spotlight opacity-45" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-[520px] h-[520px] rounded-full blur-3xl opacity-45"
        style={{
          background:
            "radial-gradient(circle, rgba(124,58,237,0.34) 0%, rgba(37,99,235,0.14) 48%, transparent 74%)",
        }}
      />

      {/* Left Auth Column */}
      <div className="relative z-10 lg:col-span-5 flex flex-col justify-between min-h-screen bg-transparent">
        <header className="w-full px-6 sm:px-8 py-5 flex items-center justify-between gap-3">
          <FlowikLogo href="/?landing=1" size="sm" />
          <div className="flex items-center gap-2.5">
            <Link
              href="/?landing=1"
              className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backdropCopy.backHome}</span>
            </Link>
            <LanguageSelector align="right" compact />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-6 sm:px-8 py-6">
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease }}
            className="w-full max-w-[420px] rounded-2xl border border-white/[0.10] bg-[#0B0B11]/85 backdrop-blur-xl p-6 sm:p-7 shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-6"
          >
            <div className="space-y-2">
              <div className="w-11 h-11 rounded-full border border-[#232636] bg-[#12141D] flex items-center justify-center text-[#F8F9FB] overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={authView === "default" ? mode : authView}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                    transition={{ duration: 0.2, ease }}
                    className="inline-flex items-center justify-center"
                  >
                    {authView === "forgot" || authView === "verify_otp" ? (
                      <Mail className="w-5 h-5" />
                    ) : mode === "register" ? (
                      <User className="w-5 h-5" />
                    ) : (
                      <Lock className="w-5 h-5" />
                    )}
                  </motion.span>
                </AnimatePresence>
              </div>
              <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[#F8F9FB] pt-1">
                {authView === "verify_otp"
                  ? "Confirme seu e-mail"
                  : authView === "forgot"
                  ? "Recuperar acesso"
                  : mode === "register"
                  ? dict.auth.registerTitle
                  : dict.auth.loginTitle}
              </h1>
              <p className="text-[14px] leading-[20px] text-[#A4ABB8]">
                {authView === "verify_otp"
                  ? `Digite o código de 6 dígitos enviado para ${otpEmail || email.trim()}.`
                  : authView === "forgot"
                  ? "Informe seu email para receber o link de redefinição."
                  : mode === "register"
                  ? dict.auth.registerSubtitle
                  : dict.auth.loginSubtitle}
              </p>
            </div>

            <div>

          {selectedPlanName && authView === "default" && (
            <div className="mb-5 rounded-xl border border-[rgba(64,196,170,0.28)] bg-[rgba(64,196,170,0.08)] px-3.5 py-2.5 flex items-center justify-between text-[12px]">
              <span className="text-[#A4ABB8]">
                {checkoutMode === "direct" ? "Assinatura direta" : "Teste grátis (3 dias)"}
              </span>
              <span className="font-semibold text-[#40C4AA]">
                {selectedPlanName} · {billingLabel}
              </span>
            </div>
          )}

          {(errorMsg || oauthErrorMessage) && (
            <div className="mb-4 rounded-lg border border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.12)] px-3.5 py-2.5 space-y-2 text-[12px] text-[#ED8296]">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg || oauthErrorMessage}</span>
              </div>
              {showUnconfirmedAction && authView === "default" && (
                <button
                  type="button"
                  disabled={otpResending}
                  onClick={() => handleResendOtp(email)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[rgba(237,130,150,0.4)] bg-[rgba(223,28,65,0.16)] px-3 py-1.5 text-[12px] font-medium text-[#F8F9FB] hover:bg-[rgba(223,28,65,0.28)] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {otpResending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Enviar código de confirmação</span>
                </button>
              )}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 rounded-lg border border-[rgba(64,196,170,0.35)] bg-[rgba(64,196,170,0.12)] px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-[#40C4AA]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {authView === "verify_otp" ? (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <div
                className="flex items-center justify-between gap-2"
                role="group"
                aria-label="Código de verificação de 6 dígitos"
              >
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      otpRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    aria-label={`Dígito ${index + 1} de 6`}
                    className="w-12 h-14 text-center text-[22px] font-semibold tabular-nums rounded-lg border border-[#272835] bg-[#1A1B25] text-[#F8F9FB] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={loading || otpDigits.join("").length !== 6}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F8F9FB] hover:bg-[#DFE1E6] disabled:opacity-60 py-2.5 px-4 text-[14px] font-semibold text-[#0D0D12] transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Confirmar e-mail</span>
              </button>

              <div className="flex items-center justify-between text-[12px] pt-1">
                <button
                  type="button"
                  disabled={otpResending || otpCooldown > 0}
                  onClick={() => handleResendOtp()}
                  className="text-[#F8F9FB] hover:text-[#A4ABB8] disabled:text-[#808897] font-medium cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  {otpResending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {otpCooldown > 0
                      ? `Reenviar código em ${otpCooldown}s`
                      : "Reenviar código"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthView("default");
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="text-[#A4ABB8] hover:text-[#F8F9FB] cursor-pointer"
                >
                  Voltar
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === "register" && authView === "default" && (
              <div className="space-y-1.5">
                <label htmlFor="auth-fullname" className="text-[12px] font-medium text-[#A4ABB8]">Nome completo</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full rounded-lg border border-[#272835] bg-[#1A1B25] pl-9 pr-3.5 py-2.5 text-[14px] text-[#F8F9FB] placeholder:text-[#808897] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="auth-email" className="text-[12px] font-medium text-[#A4ABB8]">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com"
                  className="w-full rounded-lg border border-[#272835] bg-[#1A1B25] pl-9 pr-3.5 py-2.5 text-[14px] text-[#F8F9FB] placeholder:text-[#808897] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>

            {authView === "default" && (
              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="text-[12px] font-medium text-[#A4ABB8]">Senha</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={mode === "register" ? 12 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[#272835] bg-[#1A1B25] pl-9 pr-10 py-2.5 text-[14px] text-[#F8F9FB] placeholder:text-[#808897] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md text-[#808897] hover:text-[#F8F9FB] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {mode === "register" && <PasswordStrengthBar password={password} />}
              </div>
            )}

            {mode === "login" && authView === "default" && (
              <div className="flex items-center justify-between text-[12px]">
                <label className="inline-flex items-center gap-2 text-[#A4ABB8] cursor-pointer select-none">
                  <input
                    id="auth-remember"
                    type="checkbox"
                    aria-label="Manter conectado"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#2563EB] cursor-pointer"
                  />
                  <span>Manter conectado</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAuthView("forgot")}
                  className="min-h-[24px] inline-flex items-center text-[#F8F9FB] hover:text-[#A4ABB8] font-medium cursor-pointer"
                >
                  Esqueceu a senha?
                </button>
              </div>
            )}

            {mode === "register" && authView === "default" && (
              <label className="flex items-start gap-2.5 text-[11.5px] leading-[17px] text-[#A4ABB8] cursor-pointer select-none pt-0.5">
                <input
                  id="auth-accept-terms"
                  type="checkbox"
                  aria-label="Aceitar Termos de Uso, Política de Privacidade e confirmar maioridade"
                  required
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-[#2563EB] cursor-pointer shrink-0"
                />
                <span>
                  Declaro ter 18 anos ou mais e concordo com os{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F8F9FB] underline hover:text-[#60A5FA]"
                  >
                    Termos de Uso
                  </Link>{" "}
                  e a{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#F8F9FB] underline hover:text-[#60A5FA]"
                  >
                    Política de Privacidade
                  </Link>{" "}
                  (LGPD).
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading || (mode === "register" && authView === "default" && !acceptedTerms)}
              className="relative w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F8F9FB] hover:bg-[#DFE1E6] disabled:opacity-60 py-2.5 px-4 text-[14px] font-semibold text-[#0D0D12] transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authView === "forgot"
                  ? "Enviar link de recuperação"
                  : mode === "register"
                  ? "Criar conta"
                  : "Entrar"}
              </span>
              {mode === "login" && authView === "default" && lastLoginMethod === "email" && (
                <span className="ml-1 rounded-full bg-violet-600/15 border border-violet-600/30 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                  Último login usado
                </span>
              )}
            </button>

            {authView === "forgot" && (
              <button
                type="button"
                onClick={() => setAuthView("default")}
                className="w-full text-center text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] pt-1 cursor-pointer"
              >
                Voltar para o login
              </button>
            )}
          </form>
          )}

          {authView === "default" && (
            <>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-[#272835]" />
                <span className="text-[11px] uppercase tracking-wider text-[#808897]">ou</span>
                <div className="h-px flex-1 bg-[#272835]" />
              </div>

              <button
                type="button"
                disabled={loading || (mode === "register" && authView === "default" && !acceptedTerms)}
                onClick={handleGoogleAuth}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-[#272835] bg-[#1A1B25] hover:bg-[#272835] hover:border-[#353849] disabled:opacity-60 py-2.5 px-4 text-[13px] font-medium text-[#F8F9FB] transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{dict.auth.continueWithGoogle}</span>
                {mode === "login" && authView === "default" && lastLoginMethod === "google" && (
                  <span className="ml-1 rounded-full bg-violet-500/20 border border-violet-400/35 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                    Último login usado
                  </span>
                )}
              </button>
            </>
          )}

            <div className="mt-6 text-center space-y-3">
              <Link
                href={mode === "login" ? "/register" : "/login"}
                className="block text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
              >
                {mode === "login" ? dict.auth.switchToRegister : dict.auth.switchToLogin}
              </Link>
            </div>
            </div>
          </motion.div>
        </main>

        <footer className="w-full px-6 sm:px-8 py-4 flex items-center justify-between text-[12px] text-[#808897]">
          <span>© 2026 FLOWIK CRM</span>
          <Link
            href="/status"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#232636] bg-[#12141D] hover:bg-[#1A1D2B] px-3 py-1.5 text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Suporte
          </Link>
        </footer>
      </div>

      {/* Right Editorial Artwork Showcase — smooth 3-image realistic loop */}
      <aside className="relative z-10 hidden lg:block lg:col-span-7 p-3 lg:p-4 bg-transparent">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease }}
          className="relative h-full min-h-[calc(100vh-2rem)] w-full rounded-[28px] overflow-hidden border border-white/10"
        >
          <AnimatePresence mode="sync" initial={false}>
            <motion.img
              key={backdropSlides[backdropIdx].src}
              src={backdropSlides[backdropIdx].src}
              alt={backdropSlides[backdropIdx].alt}
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease }}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-[#08090D]/90 via-[#08090D]/20 to-[#08090D]/35" />

          <div className="relative z-10 h-full flex flex-col justify-between p-10">
            <div className="inline-flex items-center gap-2 self-start rounded-full border border-white/20 bg-black/30 backdrop-blur-md px-4 py-1.5 text-[12px] font-medium text-white/95">
              <span className="w-1.5 h-1.5 rounded-full bg-[#40C4AA]" />
              <span>{backdropCopy.badge}</span>
            </div>

            <div className="flex items-end justify-between gap-6">
              <div className="max-w-xl space-y-3">
                <h2 className="text-[34px] leading-[40px] font-semibold tracking-[-0.025em] text-white">
                  {backdropCopy.headline}
                </h2>
                <p className="text-[15px] leading-[22px] text-white/80">
                  {backdropCopy.sub}
                </p>
              </div>

              <div className="flex items-center gap-1 pb-1 shrink-0" aria-label="Galeria">
                {backdropSlides.map((slide, idx) => (
                  <button
                    key={slide.src}
                    type="button"
                    onClick={() => setBackdropIdx(idx)}
                    aria-label={`Imagem ${idx + 1}`}
                    className="min-w-[24px] min-h-[24px] inline-flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        idx === backdropIdx
                          ? "w-6 bg-white"
                          : "w-1.5 bg-white/40 hover:bg-white/70"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </aside>
    </div>
  );
}
