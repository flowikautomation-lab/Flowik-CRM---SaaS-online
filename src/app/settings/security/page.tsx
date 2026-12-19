"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Key, LogOut, Download, Trash2 } from "lucide-react";
import { AppShell } from "@/components/crm/AppShell";

interface SessionItem {
  id: string;
  device_label: string;
  last_activity_at: string;
  expires_at: string;
}

interface ApiKeyItem {
  id: string;
  label: string;
  key_prefix: string;
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
}

export default function SecuritySettingsPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadData = async () => {
    const [sessRes, keyRes] = await Promise.all([
      fetch("/api/security/sessions", { cache: "no-store" }),
      fetch("/api/security/api-keys", { cache: "no-store" }),
    ]);
    if (sessRes.ok) {
      const s = await sessRes.json();
      setSessions(s.sessions ?? []);
    }
    if (keyRes.ok) {
      const k = await keyRes.json();
      setApiKeys(k.keys ?? []);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSignOutAll = async () => {
    const res = await fetch("/api/security/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revokeAll: true }),
    });
    if (res.ok) {
      setStatusMessage("Todas as sessões foram revogadas com segurança.");
      loadData();
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyLabel.trim()) return;
    const res = await fetch("/api/security/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: newKeyLabel.trim(),
        scopes: ["leads:read", "inbox:read"],
        expiresInDays: 90,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setCreatedToken(data.secretTokenOnce);
      setNewKeyLabel("");
      loadData();
    } else {
      setStatusMessage(data.error || "Não foi possível criar a chave.");
    }
  };

  const handlePrivacyExport = async () => {
    const res = await fetch("/api/privacy/export", { method: "POST" });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "flowik-workspace-export.json";
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handlePrivacyDelete = async () => {
    const res = await fetch("/api/privacy/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmPhrase: "DELETE_WORKSPACE", reason: "Owner request via security panel" }),
    });
    const data = await res.json();
    setStatusMessage(data.message || data.error || "Solicitação registrada.");
  };

  return (
    <AppShell>
      {(ctx) => (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold text-white">Segurança, Sessões & Privacidade</h1>
              <p className="text-sm text-white/55 mt-1">
                MFA TOTP ({ctx.mfaLevel === "aal2" ? "Ativo — AAL2" : "Pendente — AAL1"}), sessões ativas, chaves de API e LGPD/RGPD.
              </p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#272835] bg-white/5 px-3 py-1 text-xs font-mono text-white/80">
              <ShieldCheck className="w-4 h-4 text-[#40C4AA]" />
              MFA: {ctx.mfaLevel ?? "aal1"}
            </span>
          </div>

          {statusMessage && (
            <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
              {statusMessage}
            </div>
          )}

          {/* Sessions */}
          <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-medium text-white">Sessões e Dispositivos Ativos</h2>
                <p className="text-xs text-white/50">
                  Expiração automática em 30 min de inatividade e 12 horas absolutas.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOutAll}
                className="inline-flex items-center gap-2 rounded-xl border border-[rgba(223,28,65,0.32)] bg-[rgba(223,28,65,0.12)] px-3.5 py-2 text-xs font-medium text-[#ED8296] hover:bg-rose-500/20 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair de todos os dispositivos
              </button>
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-white/45">Sessão atual protegida via cookie httpOnly.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-xl border border-[#272835] px-3 py-2">
                    <span>{s.device_label}</span>
                    <span className="font-mono text-white/50">
                      Expira: {new Date(s.expires_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* API Keys */}
          <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-base font-medium text-white">Chaves de API do Workspace</h2>
            </div>
            <form onSubmit={handleCreateApiKey} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Nome da integração (ex: ERP Interno)"
                className="flex-1 min-w-[220px] rounded-xl border border-[#272835] bg-[#0D0D12] px-3.5 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
              >
                Gerar chave (90d)
              </button>
            </form>
            {createdToken && (
              <div className="rounded-xl border border-amber-500/40 bg-[rgba(255,189,76,0.12)] p-3 text-xs font-mono text-[#FFBD4C] break-all">
                Copie agora (exibida apenas uma vez): {createdToken}
              </div>
            )}
            <div className="space-y-2">
              {apiKeys.map((k) => (
                <div key={k.id} className="flex items-center justify-between rounded-xl border border-[#272835] px-3 py-2 text-xs">
                  <span>
                    <strong className="text-white">{k.label}</strong>{" "}
                    <span className="font-mono text-white/50">({k.key_prefix}...)</span>
                  </span>
                  <span className="font-mono text-white/50">
                    {k.revoked_at ? "REVOGADA" : k.scopes.join(", ")}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* LGPD / GDPR Privacy */}
          <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-medium text-white">Privacidade & LGPD / RGPD</h2>
              <p className="text-xs text-white/55">
                Exporte todos os dados do workspace em JSON ou solicite a exclusão definitiva.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrivacyExport}
                className="inline-flex items-center gap-2 rounded-xl border border-[#272835] bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Exportar Dados (LGPD)
              </button>
              <button
                type="button"
                onClick={handlePrivacyDelete}
                className="inline-flex items-center gap-2 rounded-xl border border-[rgba(223,28,65,0.32)] bg-[rgba(223,28,65,0.12)] px-3.5 py-2 text-xs font-medium text-[#ED8296] hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Solicitar Exclusão
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
