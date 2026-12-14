"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ShieldCheck,
  Loader2,
  Sparkles,
  Mail,
  Lock,
  User,
  CheckCircle2,
  Inbox,
  Search,
  MessageSquare,
  PhoneCall,
  GitBranch,
  Bot,
  ChevronDown,
} from "lucide-react";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  PLAN_PRICING_MATRIX,
  isValidBillingInterval,
  isValidPlanSlug,
  type BillingInterval,
} from "@/lib/billing/plan-catalog";
import type { PlanSlug } from "@/types/saas";

export function AuthCard({ mode }: { mode: "login" | "register" }) {
  const { dict } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedPlan, setSelectedPlan] = useState<PlanSlug | null>(null);
  const [selectedBilling, setSelectedBilling] = useState<BillingInterval>("annual");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [authView, setAuthView] = useState<"default" | "forgot">("default");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);

  const oauthError = searchParams.get("error");

  useEffect(() => {
    const queryBilling = searchParams.get("billing");
    if (isValidBillingInterval(queryBilling)) {
      setSelectedBilling(queryBilling);
      try {
        window.sessionStorage.setItem("flowik_billing_interval", queryBilling);
      } catch {
        // Ignore storage errors
      }
    } else {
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

    try {
      const stored = window.sessionStorage.getItem("flowik_selected_plan");
      if (isValidPlanSlug(stored)) {
        setSelectedPlan(stored);
      }
    } catch {
      // Ignore storage errors
    }
  }, [searchParams]);

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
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

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase environment variables are not configured.");
      setLoading(false);
      return;
    }

    try {
      if (authView === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) throw error;
        setInfoMsg("Password recovery instructions sent. Check your inbox.");
        setAuthView("default");
        return;
      }

      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.split("@")[0],
              nome: fullName.trim() || email.split("@")[0],
            },
            emailRedirectTo: `${window.location.origin}/auth/callback${
              selectedPlan ? `?plan=${encodeURIComponent(selectedPlan)}` : ""
            }`,
          },
        });
        if (error) throw error;

        if (data.session) {
          if (selectedPlan) {
            router.push(
              `/billing?checkout_plan=${encodeURIComponent(selectedPlan)}&billing=${encodeURIComponent(selectedBilling)}`
            );
          } else {
            router.push("/billing");
          }
        } else {
          setInfoMsg("Account created! Check your email to confirm your address before signing in.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;

        if (selectedPlan) {
          router.push(
            `/billing?checkout_plan=${encodeURIComponent(selectedPlan)}&billing=${encodeURIComponent(selectedBilling)}`
          );
        } else {
          window.location.assign("/crm/dashboard");
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Authentication failed.";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] flex">
      {/* Left Column: Chemicly Spotlight + Centered Brand & Auth Form */}
      <div className="w-full lg:w-1/2 min-h-screen flex flex-col justify-between p-6 sm:p-10 chemicly-spotlight relative">
        <div className="flex items-center justify-end">
          <LanguageSelector compact />
        </div>

        <div className="mx-auto w-full max-w-[360px] my-8">
          <div className="flex justify-center mb-6">
            <FlowikLogo href="/" size="md" />
          </div>

          <div className="text-center mb-7">
            <h1 className="text-2xl sm:text-[26px] font-semibold tracking-[-0.02em] text-white">
              {authView === "forgot"
                ? "Reset your password"
                : mode === "register"
                ? dict.auth.registerTitle
                : dict.auth.loginTitle}
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-zinc-400">
              {authView === "forgot"
                ? "Enter your account email and we will send a recovery link."
                : mode === "register"
                ? dict.auth.registerSubtitle
                : dict.auth.loginSubtitle}
            </p>
          </div>

          {selectedPlan && authView === "default" ? (
            <div className="mb-5 rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" />
                <span className="text-zinc-300">{dict.auth.selectedPlanBanner}</span>
              </div>
              <span className="text-[11px] font-mono font-semibold uppercase text-white">
                {selectedPlan}
              </span>
            </div>
          ) : (
            mode === "register" &&
            authView === "default" && (
              <div className="mb-5 rounded-lg border border-white/[0.08] bg-[#0E0E13] px-3.5 py-2.5 text-xs text-zinc-400">
                {dict.auth.noPlanSelected}
              </div>
            )
          )}

          {(oauthError || errorMsg) && (
            <div className="mb-5 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3.5 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-200 space-y-0.5">
                <p className="font-medium">{dict.auth.oauthErrorTitle}</p>
                <p className="text-rose-200/80">{errorMsg ?? dict.auth.oauthErrorBody}</p>
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3.5 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-xs text-emerald-200">{infoMsg}</p>
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === "register" && authView === "default" && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-lg border border-white/[0.10] bg-[#141419] pl-9 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  className="w-full rounded-lg border border-white/[0.10] bg-[#141419] pl-9 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                />
              </div>
            </div>

            {authView === "default" && (
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-white/[0.10] bg-[#141419] pl-9 pr-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === "login" && authView === "default" && (
              <div className="flex items-center justify-between text-xs pt-0.5">
                <label className="inline-flex items-center gap-2 text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-3.5 h-3.5 rounded accent-white cursor-pointer"
                  />
                  <span>Remember for 30 days</span>
                </label>
                <button
                  type="button"
                  onClick={() => setAuthView("forgot")}
                  className="text-zinc-300 hover:text-white font-medium cursor-pointer"
                >
                  Forgot password
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-60 py-2.5 px-4 text-sm font-semibold text-[#09090B] transition-colors cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {authView === "forgot"
                  ? "Send Recovery Email"
                  : mode === "register"
                  ? "Create Account"
                  : "Sign in"}
              </span>
            </button>

            {authView === "forgot" && (
              <button
                type="button"
                onClick={() => setAuthView("default")}
                className="w-full text-center text-xs text-zinc-400 hover:text-white pt-1 cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {authView === "default" && (
            <>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[11px] font-mono uppercase text-zinc-500">or</span>
                <div className="h-px flex-1 bg-white/[0.08]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-white/[0.12] bg-[#141419] hover:bg-white/[0.06] disabled:opacity-60 py-2.5 px-4 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer"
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
              className="block text-xs text-zinc-400 hover:text-white transition-colors"
            >
              {mode === "login" ? dict.auth.switchToRegister : dict.auth.switchToLogin}
            </Link>
            <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-mono text-zinc-500">
              <ShieldCheck className="w-3.5 h-3.5 text-[#A78BFA]" />
              <span>{dict.auth.securityNote}</span>
            </div>
          </div>
        </div>

        <div className="text-[11px] text-zinc-600 font-mono text-center lg:text-left">
          FLOWIK CRM • app.flowik.com
        </div>
      </div>

      {/* Right Column: Full-Bleed Retro-Futuristic Backdrop + Overlapping Dark Inbox Window */}
      <div className="hidden lg:flex lg:w-1/2 p-4 bg-[#060609]">
        <div className="relative w-full h-full rounded-2xl border border-white/[0.08] overflow-hidden bg-[#0E1E24]">
          <img
            src="/images/login-backdrop.png"
            alt="FLOWIK Futuristic Workspace"
            className="absolute inset-0 w-full h-full object-cover"
          />

          {/* Overlapping Dark CRM Inbox Window matching 1. Login.png */}
          <div className="absolute top-28 left-14 right-0 bottom-0 rounded-tl-xl border-t border-l border-white/[0.16] bg-[#0B0B0F] shadow-[0_32px_90px_rgba(0,0,0,0.9)] overflow-hidden grid grid-cols-12">
            <div className="col-span-5 border-r border-white/[0.08] bg-[#09090D] p-4 space-y-1 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#141419] px-3 py-2 font-medium text-white mb-4">
                <span className="truncate">FLOWIK Ops</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              </div>
              {[
                { icon: Inbox, label: "Inbox", count: "128", active: true },
                { icon: MessageSquare, label: "WhatsApp", count: "64", active: false },
                { icon: PhoneCall, label: "AI Voice", count: "19", active: false },
                { icon: GitBranch, label: "Qualified", count: "42", active: false },
                { icon: Bot, label: "OS AI", count: "AI", active: false },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-2 ${
                      row.active ? "bg-white/[0.08] text-white font-medium" : "text-zinc-400"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" />
                      <span>{row.label}</span>
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">{row.count}</span>
                  </div>
                );
              })}
            </div>

            <div className="col-span-7 bg-[#0B0B0F] p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <span className="text-sm font-semibold text-white">Inbox</span>
                <div className="flex items-center gap-1 rounded-md bg-white/[0.05] p-0.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-white text-[#09090B] font-semibold">
                    All mail
                  </span>
                  <span className="px-2 py-0.5 text-zinc-400">Unread</span>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#141419] px-3 py-1.5 text-xs text-zinc-500">
                <Search className="w-3.5 h-3.5" />
                <span>Search</span>
              </div>
              {[
                {
                  name: "William Smith",
                  title: "Meeting Tomorrow",
                  snippet: "Hi, let's have a meeting tomorrow to discuss the CRM rollout...",
                  tags: ["meeting", "work", "important"],
                },
                {
                  name: "Alice Smith",
                  title: "Re: Project Update",
                  snippet: "Thank you for the qualification summary. Progress is impressive...",
                  tags: ["work", "important"],
                },
                {
                  name: "Bob Johnson",
                  title: "WhatsApp Integration",
                  snippet: "Connected WAHA and n8n webhooks to our sales pipeline...",
                  tags: ["personal"],
                },
                {
                  name: "Emily Davis",
                  title: "Re: Question about Budget",
                  snippet: "Looking to upgrade our team to Business tier this quarter...",
                  tags: ["sql"],
                },
              ].map((item) => (
                <div
                  key={item.name}
                  className="rounded-lg border border-white/[0.07] bg-[#111117] p-3 space-y-1.5"
                >
                  <p className="text-xs font-semibold text-white">{item.name}</p>
                  <p className="text-[11px] text-zinc-300">{item.title}</p>
                  <p className="text-[11px] text-zinc-500 line-clamp-1">{item.snippet}</p>
                  <div className="flex gap-1.5 pt-1">
                    {item.tags.map((t, i) => (
                      <span
                        key={t}
                        className={`px-2 py-0.5 rounded text-[10px] ${
                          i === 1 || (item.tags.length === 1 && i === 0)
                            ? "bg-white text-[#09090B] font-semibold"
                            : "bg-white/[0.07] text-zinc-300"
                        }`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
