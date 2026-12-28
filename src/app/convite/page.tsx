"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { CrmBrandLogo } from "@/components/crm/CrmBrandLogo";
import { CheckCircle2, Loader2, Lock, Mail, ShieldCheck, Users } from "lucide-react";

interface InviteMeta {
  valid: boolean;
  email: string;
  invitedName: string | null;
  role: string;
  companyName: string;
  teamNames: string[];
  alreadyRegistered: boolean;
  expiresAt: string | null;
}

function ConviteForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";

  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<InviteMeta | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState<"setup" | "otp" | "done">("setup");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("Link de convite ausente ou inválido.");
      setLoading(false);
      return;
    }
    let active = true;
    fetch(`/api/team/invite/validate?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as InviteMeta & { error?: string };
        if (!active) return;
        if (!res.ok || !data.valid) {
          setError(data.error || "Convite inválido ou expirado.");
        } else {
          setInvite(data);
          if (data.invitedName) setFullName(data.invitedName);
        }
      })
      .catch(() => {
        if (active) setError("Não foi possível validar o convite agora.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/team/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_code",
          token,
          fullName: fullName.trim(),
          password,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; code?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível enviar o código.");
        return;
      }
      setStep("otp");
    } catch {
      setError("Erro de rede ao enviar código.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAndLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/team/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_and_join",
          token,
          code: otpCode.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || "Código inválido ou expirado.");
        return;
      }

      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        await supabase.auth.signInWithPassword({
          email: invite.email,
          password,
        });
      }
      setStep("done");
      setTimeout(() => {
        router.replace("/crm/dashboard");
      }, 900);
    } catch {
      setError("Erro ao validar o código.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleExistingLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);
    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase indisponível.");
      const { error: loginErr } = await supabase.auth.signInWithPassword({
        email: invite.email,
        password,
      });
      if (loginErr) throw new Error("Senha incorreta para esta conta.");

      const res = await fetch("/api/team/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept_existing", token }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Não foi possível aceitar o convite.");
      router.replace("/crm/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3 text-[#A4ABB8]">
        <Loader2 className="w-6 h-6 animate-spin" />
        <p className="text-sm">Validando seu convite...</p>
      </div>
    );
  }

  if (!invite) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-xl font-semibold text-[#F8F9FB]">Convite indisponível</h1>
        <p className="text-sm text-[#A4ABB8]">{error || "Link inválido."}</p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#F8F9FB] text-[#0D0D12] text-sm font-semibold"
        >
          Ir para o login
        </Link>
      </div>
    );
  }

  if (step === "done") {
    return (
      <div className="space-y-3 text-center py-6">
        <CheckCircle2 className="w-10 h-10 text-[#40C4AA] mx-auto" />
        <h1 className="text-xl font-semibold text-[#F8F9FB]">Acesso liberado!</h1>
        <p className="text-sm text-[#A4ABB8]">
          Redirecionando você para o workspace de <strong>{invite.companyName}</strong>...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1A1B25] border border-[#272835] text-xs font-medium text-[#40C4AA]">
          <Users className="w-3.5 h-3.5" />
          <span>Convite para {invite.companyName}</span>
        </div>
        <h1 className="text-2xl font-semibold text-[#F8F9FB]">
          {step === "otp" ? "Confirme seu e-mail" : "Acesse sua equipe"}
        </h1>
        <p className="text-sm text-[#A4ABB8]">
          {step === "otp"
            ? `Enviamos um código de 6 dígitos para ${invite.email}.`
            : invite.alreadyRegistered
            ? `Informe sua senha existente para entrar em ${invite.companyName}.`
            : "Seu e-mail já está confirmado pelo convite. Crie sua senha para continuar."}
        </p>
        {invite.teamNames.length > 0 && (
          <p className="text-xs text-[#808897]">
            Equipes: {invite.teamNames.join(" · ")}
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#DF1C41]/40 bg-[#DF1C41]/10 px-4 py-3 text-sm text-[#FF8A9E]">
          {error}
        </div>
      )}

      {step === "otp" ? (
        <form onSubmit={handleVerifyAndLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">
              Código de confirmação (6 dígitos)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              className="w-full h-12 px-4 rounded-xl border border-[#272835] bg-[#1A1B25] text-[#F8F9FB] text-center text-xl tracking-[0.4em] tabular-nums focus:outline-none focus:border-[#40C4AA]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || otpCode.length !== 6}
            className="w-full h-11 rounded-xl bg-[#F8F9FB] text-[#0D0D12] text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Confirmar e entrar no CRM</span>
          </button>
        </form>
      ) : invite.alreadyRegistered ? (
        <form onSubmit={handleExistingLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">E-mail convidado</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#808897] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                readOnly
                value={invite.email}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#272835] bg-[#0D0D12] text-[#A4ABB8] text-sm"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">Sua senha</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#808897] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha atual"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#272835] bg-[#1A1B25] text-[#F8F9FB] text-sm focus:outline-none focus:border-[#40C4AA]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#F8F9FB] text-[#0D0D12] text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Entrar e aceitar convite</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleSendCode} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">E-mail convidado (salvo)</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#808897] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                readOnly
                value={invite.email}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#272835] bg-[#0D0D12] text-[#A4ABB8] text-sm"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">Seu nome completo</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome e sobrenome"
              className="w-full h-11 px-4 rounded-xl border border-[#272835] bg-[#1A1B25] text-[#F8F9FB] text-sm focus:outline-none focus:border-[#40C4AA]"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#A4ABB8]">
              Crie sua senha (mínimo 12 caracteres)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#808897] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Crie uma senha forte"
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#272835] bg-[#1A1B25] text-[#F8F9FB] text-sm focus:outline-none focus:border-[#40C4AA]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 rounded-xl bg-[#F8F9FB] text-[#0D0D12] text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Enviar código de confirmação</span>
          </button>
          <p className="text-[11px] text-[#808897] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#40C4AA]" />
            <span>A assinatura do CRM é gerenciada pelo administrador que te convidou.</span>
          </p>
        </form>
      )}
    </div>
  );
}

export default function ConvitePage() {
  return (
    <main className="relative min-h-screen w-full bg-[#060609] flex items-center justify-center p-4 overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-starfield opacity-80" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 chemicly-spotlight opacity-55" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[360px] blur-3xl opacity-65"
        style={{
          background:
            "radial-gradient(ellipse 60% 55% at 50% 0%, rgba(124,58,237,0.32), rgba(37,99,235,0.12) 48%, transparent 76%)",
        }}
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/[0.10] bg-[#0B0B11]/85 backdrop-blur-xl p-7 space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <div className="flex justify-center">
          <CrmBrandLogo />
        </div>
        <Suspense
          fallback={
            <div className="flex justify-center py-10 text-[#A4ABB8]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          }
        >
          <ConviteForm />
        </Suspense>
      </div>
    </main>
  );
}
