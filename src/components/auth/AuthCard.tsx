"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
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

export function AuthCard({ mode }: { mode: "login" | "register" }) {
  const { dict } = useI18n();
  const searchParams = useSearchParams();
  const [selectedPlan, setSelectedPlan] = useState<PlanSlug | null>(null);
  const [selectedBilling, setSelectedBilling] = useState<BillingInterval>("annual");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [authView, setAuthView] = useState<"default" | "forgot" | "verify_otp">("default");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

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
    setLoading(true);
    const supabase = createSupabaseBrowserClient();

    if (!supabase) {
      setErrorMsg("Supabase environment variables are not configured.");
      setLoading(false);
      return;
    }

    const origin = window.location.origin;
    const callbackUrl = new URL("/auth/callback", origin);
    if (selectedPlan) {
      callbackUrl.searchParams.set("plan", selectedPlan);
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
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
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
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          setErrorMsg("Supabase environment variables are not configured.");
          setLoading(false);
          return;
        }
        const redirectTo = `${window.location.origin}/auth/reset-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo,
        });
        if (error) {
          setErrorMsg(error.message);
        } else {
          setInfoMsg("Email de recuperação enviado. Verifique sua caixa de entrada.");
        }
        setLoading(false);
        return;
      }

      if (mode === "register") {
        const cleanEmail = email.trim();
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: cleanEmail,
            password,
            selectedPlan: selectedPlan ?? undefined,
            billingInterval: selectedBilling,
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

      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setErrorMsg("Supabase environment variables are not configured.");
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          setErrorMsg("Seu e-mail ainda não foi confirmado.");
          setShowUnconfirmedAction(true);
        } else {
          setErrorMsg(error.message);
        }
        setLoading(false);
        return;
      }

      if (!data.session) {
        setErrorMsg("Sessão não criada. Verifique se o seu e-mail foi confirmado.");
        setLoading(false);
        return;
      }

      await finalizePostLogin(data.session);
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

  return (
    <div className="crm-theme crm-grid-bg min-h-screen w-full flex flex-col justify-between text-[#F8F9FB]">
      {/* Minimal Figma Auth Top Header */}
      <header className="w-full px-5 sm:px-8 py-4 flex items-center justify-between border-b border-[#272835]/70 bg-[#0D0D12]/90">
        <FlowikLogo href="/" size="sm" />
        <LanguageSelector align="right" compact />
      </header>

      {/* Centered Fintech Auth Card (1:1 with Figma e-mail verificação / forms / butons) */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#272835] bg-[#14161F] p-7 sm:p-8">
          <div className="text-center space-y-2 mb-6">
            <div className="mx-auto w-12 h-12 rounded-full border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#F8F9FB]">
              {authView === "forgot" || authView === "verify_otp" ? (
                <Mail className="w-5 h-5" />
              ) : mode === "register" ? (
                <User className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
              {authView === "verify_otp"
                ? "Confirme seu e-mail"
                : authView === "forgot"
                ? "Recuperar acesso"
                : mode === "register"
                ? dict.auth.registerTitle
                : dict.auth.loginTitle}
            </h1>
            <p className="text-[13px] text-[#A4ABB8]">
              {authView === "verify_otp"
                ? `Digite o código de 6 dígitos enviado para ${otpEmail || email.trim()}.`
                : authView === "forgot"
                ? "Informe seu email para receber o link de redefinição."
                : mode === "register"
                ? dict.auth.registerSubtitle
                : dict.auth.loginSubtitle}
            </p>
          </div>

          {selectedPlanName && authView === "default" && (
            <div className="mb-5 rounded-xl border border-[rgba(64,196,170,0.28)] bg-[rgba(64,196,170,0.08)] px-3.5 py-2.5 flex items-center justify-between text-[12px]">
              <span className="text-[#A4ABB8]">Plano selecionado</span>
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
                <label className="text-[12px] font-medium text-[#A4ABB8]">Nome completo</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                  <input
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
              <label className="text-[12px] font-medium text-[#A4ABB8]">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                <input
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
                <label className="text-[12px] font-medium text-[#A4ABB8]">Senha</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#808897]" />
                  <input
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
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#808897] hover:text-[#F8F9FB] cursor-pointer"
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
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
                  />
                  <span>Manter conectado</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAuthView("forgot")}
                  className="text-[#F8F9FB] hover:text-[#A4ABB8] font-medium cursor-pointer"
                >
                  Esqueceu a senha?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#F8F9FB] hover:bg-[#DFE1E6] disabled:opacity-60 py-2.5 px-4 text-[14px] font-semibold text-[#0D0D12] transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authView === "forgot"
                  ? "Enviar link de recuperação"
                  : mode === "register"
                  ? "Criar conta"
                  : "Entrar"}
              </span>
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
                disabled={loading}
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
            <div className="inline-flex items-center justify-center gap-1.5 text-[11px] text-[#808897]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#40C4AA]" />
              <span>{dict.auth.securityNote}</span>
            </div>
          </div>
        </div>
      </main>

      {/* Minimal Figma Auth Footer */}
      <footer className="w-full px-5 sm:px-8 py-4 flex items-center justify-between text-[12px] text-[#808897]">
        <span>© 2026 FLOWIK CRM</span>
        <Link
          href="/status"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#272835] bg-[#14161F] hover:bg-[#1A1B25] px-3 py-1.5 text-[12px] text-[#A4ABB8] hover:text-[#F8F9FB] transition-colors"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          Suporte
        </Link>
      </footer>
    </div>
  );
}
