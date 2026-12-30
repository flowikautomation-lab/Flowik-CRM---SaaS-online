"use client";

import React, { useEffect, useRef, useState } from "react";
import { CreditCard, FileText, GitBranch, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";

export interface OnboardingRuleDraft {
  condicao: "palavra_chave" | "primeiro_contato" | "horario" | "sempre";
  valor: string;
  destino: "atendimento" | "suporte" | "humano";
}

export interface CommercialSetupDraft {
  tenantId: string | null;
  rules: OnboardingRuleDraft[];
  pix_key_type: "cpf" | "cnpj" | "email" | "telefone" | "aleatoria" | "link";
  pix_key: string;
  pix_holder_name: string;
  pix_link: string;
  accepted_methods: string[];
  payment_notes: string;
  company_name: string;
  seller_name: string;
  logo_url: string;
  custom_route_prefix: string;
  validity_days: number;
  allow_discount: boolean;
  ai_enabled: boolean;
  ai_consent_accepted: boolean;
  primary_color: string;
  accent_color: string;
}

const METHOD_OPTIONS = ["Pix", "Cartão de crédito", "Cartão de débito", "Boleto", "Transferência"];

function sanitizeSlugInput(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/_/g, "")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 32);
}

export function StepCommercialConfig({
  workspaceId,
  value,
  onChange,
  canMutate,
}: {
  workspaceId: string;
  value: CommercialSetupDraft;
  onChange: (next: CommercialSetupDraft) => void;
  canMutate: boolean;
}) {
  const [subTab, setSubTab] = useState<"routing" | "pix" | "proposal">("routing");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoMsg, setLogoMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (workspaceId.startsWith("e2e-")) return;
    let active = true;
    void fetch(`/api/onboarding/commercial-setup?workspaceId=${encodeURIComponent(workspaceId)}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then(
        (json: {
          ok?: boolean;
          tenantId?: string;
          tenantName?: string;
          rules?: OnboardingRuleDraft[];
          payment_settings?: Record<string, unknown>;
          proposal_settings?: Record<string, unknown>;
        }) => {
          if (!active || !json?.ok) return;
          const pay = json.payment_settings || {};
          const prop = json.proposal_settings || {};
          onChange({
            ...value,
            tenantId: json.tenantId || null,
            rules:
              Array.isArray(json.rules) && json.rules.length > 0
                ? json.rules
                : value.rules,
            pix_key_type:
              (pay.pix_key_type as CommercialSetupDraft["pix_key_type"]) || value.pix_key_type,
            pix_key: String(pay.pix_key || value.pix_key || ""),
            pix_holder_name: String(pay.pix_holder_name || value.pix_holder_name || ""),
            pix_link: String(pay.pix_link || value.pix_link || ""),
            accepted_methods: Array.isArray(pay.accepted_methods)
              ? (pay.accepted_methods as string[])
              : value.accepted_methods,
            payment_notes: String(pay.payment_notes || value.payment_notes || ""),
            company_name: String(prop.company_name || json.tenantName || value.company_name || ""),
            seller_name: String(prop.seller_name || value.seller_name || ""),
            logo_url: String(prop.logo_url || value.logo_url || ""),
            custom_route_prefix: String(prop.custom_route_prefix || value.custom_route_prefix || ""),
            validity_days: Number(prop.validity_days || value.validity_days || 7),
            allow_discount: prop.allow_discount !== false,
            ai_enabled: Boolean(prop.ai_enabled),
            ai_consent_accepted: Boolean(prop.ai_consent_accepted),
            primary_color: String(prop.primary_color || value.primary_color || "#0D0D12"),
            accent_color: String(prop.accent_color || value.accent_color || "#2563EB"),
          });
        }
      )
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const patch = (p: Partial<CommercialSetupDraft>) => onChange({ ...value, ...p });

  const handleUploadLogo = async (file: File) => {
    if (!value.tenantId) {
      setLogoMsg("Aguarde carregar a conta para enviar a logo.");
      return;
    }
    setUploadingLogo(true);
    setLogoMsg(null);
    try {
      const fd = new FormData();
      fd.append("tenantId", value.tenantId);
      fd.append("file", file);
      const res = await fetch("/api/proposals/upload-logo", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; logoUrl?: string; error?: string };
      if (!res.ok || !json.logoUrl) {
        setLogoMsg(json.error || "Erro ao importar logo.");
        return;
      }
      patch({ logo_url: json.logoUrl });
      setLogoMsg("Logo importada!");
    } finally {
      setUploadingLogo(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl sm:text-2xl font-semibold text-[var(--onb-text)] tracking-tight">
          Roteamento, Pix e Proposta Comercial
        </h2>
        <p className="text-sm text-[var(--onb-text-muted)] mt-1">
          Configure em poucos segundos como a IA direciona atendimentos, recebe pagamentos via Pix e gera propostas.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] p-1">
        {[
          { id: "routing" as const, label: "Roteamento", icon: GitBranch },
          { id: "pix" as const, label: "Pix e Pagamento", icon: CreditCard },
          { id: "proposal" as const, label: "Proposta", icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--onb-surface)] text-[var(--onb-text)] shadow-xs border border-[var(--onb-border)]"
                  : "text-[var(--onb-text-muted)] hover:text-[var(--onb-text)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === "routing" && (
        <div className="space-y-3">
          {/* Flowy especialistas — 3ª pose explicando cada agente */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                img: "/images/flowy/agent-atendimento-1.png",
                title: "Atendimento Comercial",
                desc: "Recebe novos leads, qualifica e envia propostas com Pix.",
              },
              {
                img: "/images/flowy/agent-suporte-1.png",
                title: "Suporte Técnico",
                desc: "Diagnostica erros, pede prints e abre chamados com SLA.",
              },
              {
                img: "/images/flowy/agent-posvenda-1.png",
                title: "Pós-vendas",
                desc: "Assume após cada venda para onboarding, NPS e retenção.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] p-2.5 flex items-center gap-2.5"
              >
                <img
                  src={item.img}
                  alt={item.title}
                  className="w-11 h-11 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold text-[var(--onb-text)] leading-tight truncate">
                    {item.title}
                  </p>
                  <p className="text-[10.5px] text-[var(--onb-text-muted)] leading-snug mt-0.5 line-clamp-2">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
            {value.rules.map((r, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] p-2.5"
              >
                <select
                  value={r.condicao}
                  disabled={!canMutate}
                  onChange={(e) => {
                    const next = [...value.rules];
                    next[idx] = { ...r, condicao: e.target.value as OnboardingRuleDraft["condicao"] };
                    patch({ rules: next });
                  }}
                  className="sm:col-span-4 h-9 px-2 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface)] text-xs text-[var(--onb-text)]"
                >
                  <option value="primeiro_contato">1º contato do cliente</option>
                  <option value="palavra_chave">Palavra-chave</option>
                  <option value="horario">Fora do horário</option>
                  <option value="sempre">Sempre (fallback)</option>
                </select>
                {r.condicao === "palavra_chave" ? (
                  <input
                    type="text"
                    disabled={!canMutate}
                    value={r.valor}
                    onChange={(e) => {
                      const next = [...value.rules];
                      next[idx] = { ...r, valor: e.target.value };
                      patch({ rules: next });
                    }}
                    placeholder="Ex.: suporte, erro"
                    className="sm:col-span-3 h-9 px-2.5 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface)] text-xs text-[var(--onb-text)]"
                  />
                ) : (
                  <span className="sm:col-span-3 text-[11px] text-[var(--onb-text-subtle)] px-1 truncate">
                    Regra automática
                  </span>
                )}
                <select
                  value={r.destino}
                  disabled={!canMutate}
                  onChange={(e) => {
                    const next = [...value.rules];
                    next[idx] = { ...r, destino: e.target.value as OnboardingRuleDraft["destino"] };
                    patch({ rules: next });
                  }}
                  className="sm:col-span-4 h-9 px-2 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface)] text-xs text-[var(--onb-text)]"
                >
                  <option value="atendimento">Atendimento Comercial</option>
                  <option value="suporte">Suporte Técnico</option>
                  <option value="humano">Atendente humano</option>
                </select>
                <button
                  type="button"
                  disabled={!canMutate}
                  onClick={() => patch({ rules: value.rules.filter((_, i) => i !== idx) })}
                  className="sm:col-span-1 h-9 rounded-lg inline-flex items-center justify-center text-[var(--onb-text-subtle)] hover:text-red-500 cursor-pointer"
                  aria-label="Remover regra"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={!canMutate || value.rules.length >= 10}
            onClick={() =>
              patch({
                rules: [
                  ...value.rules,
                  { condicao: "palavra_chave", valor: "", destino: "suporte" },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar regra de roteamento
          </button>
        </div>
      )}

      {subTab === "pix" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={value.pix_key_type}
              disabled={!canMutate}
              onChange={(e) => patch({ pix_key_type: e.target.value as CommercialSetupDraft["pix_key_type"] })}
              className="h-9 px-2.5 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            >
              <option value="aleatoria">Chave aleatória</option>
              <option value="cpf">CPF</option>
              <option value="cnpj">CNPJ</option>
              <option value="email">E-mail</option>
              <option value="telefone">Telefone</option>
              <option value="link">Link Pix</option>
            </select>
            <input
              type="text"
              disabled={!canMutate}
              placeholder="Chave Pix ou número"
              value={value.pix_key}
              onChange={(e) => patch({ pix_key: e.target.value })}
              className="sm:col-span-2 h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              disabled={!canMutate}
              placeholder="Nome do titular / favorecido"
              value={value.pix_holder_name}
              onChange={(e) => patch({ pix_holder_name: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            />
            <input
              type="url"
              disabled={!canMutate}
              placeholder="Link de pagamento Pix (opcional)"
              value={value.pix_link}
              onChange={(e) => patch({ pix_link: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {METHOD_OPTIONS.map((m) => {
              const active = value.accepted_methods.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  disabled={!canMutate}
                  onClick={() =>
                    patch({
                      accepted_methods: active
                        ? value.accepted_methods.filter((x) => x !== m)
                        : [...value.accepted_methods, m],
                    })
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                    active
                      ? "bg-[var(--onb-pill-bg)] text-[var(--onb-pill-fg)] border-transparent"
                      : "bg-[var(--onb-surface-2)] text-[var(--onb-text-muted)] border-[var(--onb-border)]"
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
          <textarea
            rows={2}
            disabled={!canMutate}
            placeholder="Instruções extras (ex.: enviar comprovante após o Pix)"
            value={value.payment_notes}
            onChange={(e) => patch({ payment_notes: e.target.value })}
            className="w-full p-2.5 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
          />
        </div>
      )}

      {subTab === "proposal" && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadLogo(f);
              }}
            />
            {value.logo_url ? (
              <img
                src={value.logo_url}
                alt="Logo"
                className="w-12 h-12 rounded-xl object-contain border border-[var(--onb-border)] bg-white p-1 shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl border border-dashed border-[var(--onb-border-strong)] flex items-center justify-center text-[var(--onb-text-subtle)] shrink-0">
                <ImagePlus className="w-4 h-4" />
              </div>
            )}
            <div className="space-y-1">
              <button
                type="button"
                disabled={uploadingLogo || !canMutate}
                onClick={() => fileRef.current?.click()}
                className="h-8 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs font-medium text-[var(--onb-text)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--onb-surface)]"
              >
                {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                <span>{uploadingLogo ? "Importando..." : "Importar logo do computador"}</span>
              </button>
              {logoMsg && <p className="text-[11px] text-[var(--onb-text-muted)]">{logoMsg}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              maxLength={80}
              disabled={!canMutate}
              placeholder="Nome da empresa"
              value={value.company_name}
              onChange={(e) => patch({ company_name: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            />
            <input
              type="text"
              maxLength={80}
              disabled={!canMutate}
              placeholder="Consultor (Ex.: João Silva)"
              value={value.seller_name}
              onChange={(e) => patch({ seller_name: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs text-[var(--onb-text)]"
            />
          </div>

          <div className="space-y-1">
            <input
              type="text"
              maxLength={32}
              spellCheck={false}
              autoCapitalize="none"
              disabled={!canMutate}
              placeholder="URL personalizada (ex.: sua-empresa)"
              value={value.custom_route_prefix}
              onChange={(e) => patch({ custom_route_prefix: sanitizeSlugInput(e.target.value) })}
              className="w-full h-9 px-3 rounded-lg border border-[var(--onb-border)] bg-[var(--onb-surface-2)] text-xs font-mono text-[var(--onb-text)]"
            />
            <p className="text-[11px] text-[var(--onb-text-subtle)]">
              flowik.online/p/<strong className="text-[var(--onb-text)]">{value.custom_route_prefix || "sua-empresa"}</strong> (minúsculas, números e hífen, máx. 32)
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[var(--onb-border)] bg-[var(--onb-surface-2)] p-3 text-xs text-[var(--onb-text)] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canMutate}
              checked={value.ai_enabled}
              onChange={(e) =>
                patch({ ai_enabled: e.target.checked, ai_consent_accepted: e.target.checked })
              }
              className="mt-0.5"
            />
            <span>
              Permitir que a IA gere e envie propostas comerciais com Pix automaticamente (cria card em <strong>Activities</strong> para confirmar pagamento).
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
