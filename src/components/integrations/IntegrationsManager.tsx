"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Plug,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  WifiOff,
} from "lucide-react";

type ChannelKey =
  | "whatsapp_waha"
  | "whatsapp_meta"
  | "instagram_direct"
  | "facebook_messenger"
  | "olx"
  | "webmotors";

type ChannelStatus = "connected" | "disconnected" | "error";

interface ChannelDTO {
  channel: ChannelKey;
  group: "whatsapp" | "instagram" | "facebook" | "olx" | "webmotors";
  label: string;
  providerLabel: string;
  supportsMetaChallenge: boolean;
  configured: boolean;
  status: ChannelStatus;
  publicConfig: Record<string, unknown>;
  secretsMasked: Record<string, string>;
  webhookToken: string | null;
  webhookUrl: string | null;
  syncEnabled: boolean;
  lastTestedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
}

interface WebhookEventDTO {
  id: string;
  channel: string;
  event_type: string;
  external_event_id: string | null;
  status: string;
  lead_id: string | null;
  error_message: string | null;
  payload_summary: Record<string, unknown>;
  created_at: string;
}

interface BillingStateDTO {
  isActive: boolean;
  planStatus: string;
  hasStripeCustomer: boolean;
}

interface FieldSpec {
  name: string;
  label: string;
  placeholder: string;
  type: "text" | "url" | "password";
  required?: boolean;
  helper?: string;
}

const CHANNEL_FIELDS: Record<ChannelKey, FieldSpec[]> = {
  whatsapp_waha: [
    {
      name: "instanceUrl",
      label: "URL da instância WAHA (HTTPS)",
      placeholder: "https://waha.seudominio.com.br",
      type: "url",
      required: true,
      helper: "Somente HTTPS público (endereços privados/localhost são bloqueados por proteção SSRF).",
    },
    {
      name: "sessionName",
      label: "Nome da sessão",
      placeholder: "ex.: comercial-principal",
      type: "text",
      required: true,
    },
    {
      name: "apiKey",
      label: "API Key do WAHA",
      placeholder: "Chave configurada em WAHA_API_KEY",
      type: "password",
      required: true,
      helper: "Armazenada com criptografia AES-256-GCM no servidor.",
    },
  ],
  whatsapp_meta: [
    {
      name: "phoneNumberId",
      label: "Phone Number ID (Meta)",
      placeholder: "ex.: 104293847561029",
      type: "text",
      required: true,
    },
    {
      name: "wabaId",
      label: "WABA ID (WhatsApp Business Account)",
      placeholder: "ex.: 192837465564738",
      type: "text",
      required: true,
    },
    {
      name: "accessToken",
      label: "Access Token permanente (Meta Graph API)",
      placeholder: "EAAG...",
      type: "password",
      required: true,
    },
    {
      name: "appSecret",
      label: "App Secret (opcional, valida X-Hub-Signature-256)",
      placeholder: "App Secret do painel Meta Developers",
      type: "password",
    },
  ],
  instagram_direct: [
    {
      name: "igAccountId",
      label: "Instagram Business Account ID",
      placeholder: "ex.: 17841400000000000",
      type: "text",
      required: true,
    },
    {
      name: "pageId",
      label: "Facebook Page ID vinculado (opcional)",
      placeholder: "ex.: 1029384756",
      type: "text",
    },
    {
      name: "accessToken",
      label: "Access Token (instagram_manage_messages)",
      placeholder: "EAAG...",
      type: "password",
      required: true,
    },
    {
      name: "appSecret",
      label: "App Secret (valida assinatura do webhook)",
      placeholder: "App Secret do painel Meta Developers",
      type: "password",
    },
  ],
  facebook_messenger: [
    {
      name: "pageId",
      label: "Facebook Page ID",
      placeholder: "ex.: 1029384756",
      type: "text",
      required: true,
    },
    {
      name: "pageAccessToken",
      label: "Page Access Token (pages_messaging)",
      placeholder: "EAAG...",
      type: "password",
      required: true,
    },
    {
      name: "appSecret",
      label: "App Secret (valida assinatura do webhook)",
      placeholder: "App Secret do painel Meta Developers",
      type: "password",
    },
  ],
  olx: [
    {
      name: "apiBaseUrl",
      label: "Endpoint Base da API OLX (HTTPS)",
      placeholder: "https://apps.olx.com.br",
      type: "url",
      required: true,
      helper: "Validado em tempo real via HTTPS autenticado.",
    },
    {
      name: "clientId",
      label: "Client ID (OAuth OLX)",
      placeholder: "Client ID fornecido pela OLX",
      type: "text",
      required: true,
    },
    {
      name: "accountId",
      label: "Account ID / ID do anunciante (opcional)",
      placeholder: "ex.: 884210",
      type: "text",
    },
    {
      name: "accessToken",
      label: "Access Token (Bearer OAuth)",
      placeholder: "Token de acesso ativo da API OLX",
      type: "password",
      required: true,
    },
    {
      name: "webhookSecret",
      label: "Segredo de webhook (opcional)",
      placeholder: "Token adicional de validação",
      type: "password",
    },
  ],
  webmotors: [
    {
      name: "apiBaseUrl",
      label: "Endpoint Base da API Webmotors (HTTPS)",
      placeholder: "https://portal.webmotors.com.br",
      type: "url",
      required: true,
    },
    {
      name: "dealerId",
      label: "Dealer ID (ID da loja)",
      placeholder: "ex.: 123456",
      type: "text",
      required: true,
    },
    {
      name: "apiKey",
      label: "API Key / Token de integração",
      placeholder: "Chave de API fornecida pela Webmotors",
      type: "password",
      required: true,
    },
    {
      name: "webhookSecret",
      label: "Segredo de webhook (opcional)",
      placeholder: "Token adicional de validação",
      type: "password",
    },
  ],
};

function formatDate(iso: string | null): string {
  if (!iso) return "Nunca";
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function StatusBadge({ status }: { status: ChannelStatus }) {
  if (status === "connected") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(64,196,170,0.32)] bg-[rgba(64,196,170,0.14)] px-2.5 py-0.5 text-[11px] font-medium text-[#40C4AA]">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Conectado
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.14)] px-2.5 py-0.5 text-[11px] font-medium text-[#ED8296]">
        <AlertCircle className="w-3.5 h-3.5" />
        Erro
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#272835] bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-white/60">
      <WifiOff className="w-3.5 h-3.5" />
      Desconectado
    </span>
  );
}

function ChannelIcon({ group }: { group: ChannelDTO["group"] }) {
  switch (group) {
    case "whatsapp":
      return <MessageCircle className="w-5 h-5 text-[#40C4AA]" />;
    case "instagram":
      return <Camera className="w-5 h-5 text-blue-400" />;
    case "facebook":
      return <MessagesSquare className="w-5 h-5 text-sky-400" />;
    case "olx":
      return <ShoppingBag className="w-5 h-5 text-blue-400" />;
    case "webmotors":
      return <Car className="w-5 h-5 text-rose-400" />;
  }
}

export function IntegrationsManager() {
  const [channels, setChannels] = useState<ChannelDTO[]>([]);
  const [events, setEvents] = useState<WebhookEventDTO[]>([]);
  const [billing, setBilling] = useState<BillingStateDTO | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [readOnlyWorkspace, setReadOnlyWorkspace] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [whatsappMode, setWhatsappMode] = useState<"whatsapp_waha" | "whatsapp_meta">("whatsapp_waha");
  const [activeKey, setActiveKey] = useState<ChannelKey>("whatsapp_waha");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [syncEnabled, setSyncEnabled] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/integrations/channels", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || "Não foi possível carregar as integrações.");
        return;
      }
      setChannels(data.channels ?? []);
      setEvents(data.recentEvents ?? []);
      setBilling(data.billing ?? null);
      setCanManage(Boolean(data.permissions?.canManage));
      setReadOnlyWorkspace(Boolean(data.permissions?.readOnlyWorkspace));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Erro de rede.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeChannel = useMemo(
    () => channels.find((c) => c.channel === activeKey) ?? null,
    [channels, activeKey]
  );

  // Sync form inputs whenever active channel changes
  useEffect(() => {
    if (!activeChannel) return;
    const next: Record<string, string> = {};
    for (const field of CHANNEL_FIELDS[activeChannel.channel]) {
      const pubVal = activeChannel.publicConfig[field.name];
      if (field.type !== "password" && typeof pubVal === "string") {
        next[field.name] = pubVal;
      } else if (field.name === "apiBaseUrl" && !pubVal) {
        next[field.name] =
          activeChannel.channel === "olx"
            ? "https://apps.olx.com.br"
            : activeChannel.channel === "webmotors"
              ? "https://portal.webmotors.com.br"
              : "";
      } else {
        next[field.name] = "";
      }
    }
    setFormValues(next);
    setSyncEnabled(activeChannel.configured ? activeChannel.syncEnabled : true);
    setFeedback(null);
  }, [activeChannel]);

  const counts = useMemo(() => {
    let connected = 0;
    let errored = 0;
    let disconnected = 0;
    for (const c of channels) {
      if (c.status === "connected") connected++;
      else if (c.status === "error") errored++;
      else disconnected++;
    }
    return { connected, errored, disconnected };
  }, [channels]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveAndValidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannel || !canManage) return;
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/integrations/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: activeChannel.channel,
          syncEnabled,
          validateNow: true,
          config: formValues,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error || "Falha ao salvar integração." });
        return;
      }
      if (data.liveTest?.ok) {
        const identity = data.liveTest.identity
          ? Object.entries(data.liveTest.identity)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" · ")
          : "";
        setFeedback({
          kind: "success",
          text: `Conexão validada em tempo real com sucesso! ${identity}`,
        });
      } else {
        setFeedback({
          kind: "error",
          text: `Credenciais salvas, mas a validação real falhou: ${
            data.liveTest?.error || "verifique os dados e tente novamente."
          }`,
        });
      }
      await loadData();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Erro ao comunicar com o servidor.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestNow = async () => {
    if (!activeChannel || !canManage) return;
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/integrations/channels/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: activeChannel.channel }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error || "Não foi possível testar a conexão." });
        return;
      }
      if (data.ok) {
        const identity = data.identity
          ? Object.entries(data.identity)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" · ")
          : "";
        setFeedback({
          kind: "success",
          text: `API respondeu HTTP ${data.httpStatus ?? 200}. ${identity}`,
        });
      } else {
        setFeedback({
          kind: "error",
          text: `Falha no teste real${data.httpStatus ? ` (HTTP ${data.httpStatus})` : ""}: ${
            data.error || "erro desconhecido"
          }`,
        });
      }
      await loadData();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Erro de rede ao testar conexão.",
      });
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!activeChannel || !canManage) return;
    setDisconnecting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/integrations/channels?channel=${encodeURIComponent(activeChannel.channel)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ kind: "error", text: data.error || "Erro ao desconectar canal." });
        return;
      }
      setFeedback({ kind: "success", text: `${activeChannel.label} desconectado e segredos removidos.` });
      await loadData();
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof Error ? err.message : "Erro de rede ao desconectar.",
      });
    } finally {
      setDisconnecting(false);
    }
  };

  const navCards: Array<{ group: ChannelDTO["group"]; title: string; subtitle: string; key: ChannelKey }> = [
    {
      group: "whatsapp",
      title: "WhatsApp",
      subtitle: whatsappMode === "whatsapp_waha" ? "WAHA (instância própria)" : "Meta Cloud API (oficial)",
      key: whatsappMode,
    },
    {
      group: "instagram",
      title: "Instagram Direct",
      subtitle: "Meta Graph API",
      key: "instagram_direct",
    },
    {
      group: "facebook",
      title: "Facebook Messenger",
      subtitle: "Meta Graph API",
      key: "facebook_messenger",
    },
    {
      group: "olx",
      title: "OLX",
      subtitle: "API + Webhook de leads",
      key: "olx",
    },
    {
      group: "webmotors",
      title: "Webmotors",
      subtitle: "API + Webhook de leads",
      key: "webmotors",
    },
  ];

  const verifiedIdentity =
    activeChannel?.publicConfig?.verifiedIdentity &&
    typeof activeChannel.publicConfig.verifiedIdentity === "object"
      ? (activeChannel.publicConfig.verifiedIdentity as Record<string, string>)
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Plug className="w-6 h-6 text-blue-400" />
            <h1 className="text-2xl font-semibold text-white">Integrações de Canais</h1>
          </div>
          <p className="text-sm text-white/55 mt-1">
            Conecte canais reais de entrada de leads com credenciais criptografadas (AES-256-GCM) e validação ao vivo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#272835] bg-[#14161F] px-4 py-2 text-xs font-medium text-white hover:bg-white/5 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Atualizar status real
        </button>
      </div>

      {/* Live counters + billing state */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[rgba(64,196,170,0.28)] bg-[#14161F] p-4">
          <p className="text-xs text-white/50">Conectados</p>
          <p className="text-2xl font-semibold text-[#40C4AA] mt-1">{counts.connected}</p>
        </div>
        <div className="rounded-2xl border border-[rgba(223,28,65,0.28)] bg-[#14161F] p-4">
          <p className="text-xs text-white/50">Com erro</p>
          <p className="text-2xl font-semibold text-[#ED8296] mt-1">{counts.errored}</p>
        </div>
        <div className="rounded-2xl border border-[#272835] bg-[#14161F] p-4">
          <p className="text-xs text-white/50">Desconectados</p>
          <p className="text-2xl font-semibold text-white/80 mt-1">{counts.disconnected}</p>
        </div>
        <div className="rounded-2xl border border-blue-500/25 bg-[#14161F] p-4">
          <p className="text-xs text-white/50">Status Stripe (Supabase)</p>
          <p className="text-sm font-mono uppercase tracking-wide text-blue-200 mt-2">
            {billing ? `${billing.planStatus} · ${billing.isActive ? "Ativo" : "Restrito"}` : "—"}
          </p>
        </div>
      </div>

      {(!canManage || readOnlyWorkspace) && (
        <div className="rounded-2xl border border-[rgba(255,189,76,0.32)] bg-[rgba(255,189,76,0.12)] p-4 flex items-start gap-3 text-xs text-[#FFBD4C]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            {!canManage
              ? "Apenas owner e admin do workspace podem alterar ou testar credenciais de integração."
              : "Seu workspace está em modo somente leitura (assinatura pendente/expirada). Reative no faturamento para editar credenciais."}
          </div>
        </div>
      )}

      {loadError && (
        <div className="rounded-2xl border border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.12)] p-4 text-xs text-[#ED8296]">
          {loadError}
        </div>
      )}

      {loading && channels.length === 0 ? (
        <div className="rounded-2xl border border-[#272835] bg-[#14161F] p-12 flex items-center justify-center">
          <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left selector column */}
          <div className="lg:col-span-4 space-y-2.5">
            {navCards.map((card) => {
              const row =
                card.group === "whatsapp"
                  ? channels.find((c) => c.channel === whatsappMode) ??
                    channels.find((c) => c.channel === "whatsapp_waha")
                  : channels.find((c) => c.channel === card.key);
              const isSelected =
                card.group === "whatsapp"
                  ? activeKey === "whatsapp_waha" || activeKey === "whatsapp_meta"
                  : activeKey === card.key;
              return (
                <button
                  key={card.group}
                  type="button"
                  onClick={() => setActiveKey(card.group === "whatsapp" ? whatsappMode : card.key)}
                  className={`w-full text-left rounded-2xl border p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? "border-blue-500/55 bg-blue-500/10"
                      : "border-[#272835] bg-[#14161F] hover:border-white/25"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="rounded-xl border border-[#272835] bg-[#0D0D12] p-2.5 shrink-0">
                        <ChannelIcon group={card.group} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{card.title}</p>
                        <p className="text-[11px] text-white/50 truncate">{card.subtitle}</p>
                      </div>
                    </div>
                    <StatusBadge status={row?.status ?? "disconnected"} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right real configuration panel */}
          {activeChannel && (
            <div className="lg:col-span-8 rounded-2xl border border-[#272835] bg-[#14161F] p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#272835]">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-[#272835] bg-[#0D0D12] p-2.5">
                    <ChannelIcon group={activeChannel.group} />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-white">{activeChannel.label}</h2>
                    <p className="text-xs text-white/55">{activeChannel.providerLabel}</p>
                  </div>
                </div>
                <StatusBadge status={activeChannel.status} />
              </div>

              {/* WhatsApp Mode Switcher (WAHA vs Meta Official Cloud API) */}
              {activeChannel.group === "whatsapp" && (
                <div className="flex flex-wrap gap-2 rounded-xl border border-[#272835] bg-[#0D0D12] p-1.5 w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsappMode("whatsapp_waha");
                      setActiveKey("whatsapp_waha");
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      activeKey === "whatsapp_waha"
                        ? "bg-blue-600 text-white"
                        : "text-white/60 hover:text-white"
                    }`}
                  >
                    WAHA (Instância própria)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsappMode("whatsapp_meta");
                      setActiveKey("whatsapp_meta");
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      activeKey === "whatsapp_meta"
                        ? "bg-blue-600 text-white"
                        : "text-white/60 hover:text-white"
                    }`}
                  >
                    API Oficial da Meta (Cloud API)
                  </button>
                </div>
              )}

              {/* Real diagnostic metadata */}
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[#272835] bg-[#0D0D12]/70 px-3.5 py-2.5">
                  <p className="text-white/40">Último teste ao vivo</p>
                  <p className="text-white/85 font-mono mt-0.5">{formatDate(activeChannel.lastTestedAt)}</p>
                </div>
                <div className="rounded-xl border border-[#272835] bg-[#0D0D12]/70 px-3.5 py-2.5">
                  <p className="text-white/40">Última sincronização / webhook</p>
                  <p className="text-white/85 font-mono mt-0.5">{formatDate(activeChannel.lastSyncedAt)}</p>
                </div>
              </div>

              {verifiedIdentity && (
                <div className="rounded-xl border border-[rgba(64,196,170,0.28)] bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
                  <p className="font-medium mb-1">Identidade verificada pelo provedor:</p>
                  <p className="font-mono break-all">
                    {Object.entries(verifiedIdentity)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ")}
                  </p>
                </div>
              )}

              {activeChannel.lastError && (
                <div className="rounded-xl border border-[rgba(223,28,65,0.32)] bg-[rgba(223,28,65,0.12)] px-4 py-3 text-xs text-[#ED8296] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{activeChannel.lastError}</span>
                </div>
              )}

              {feedback && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs ${
                    feedback.kind === "success"
                      ? "border-[rgba(64,196,170,0.32)] bg-[rgba(64,196,170,0.14)] text-emerald-200"
                      : "border-[rgba(223,28,65,0.35)] bg-[rgba(223,28,65,0.14)] text-[#ED8296]"
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Real credential form */}
              <form onSubmit={handleSaveAndValidate} className="space-y-4">
                {CHANNEL_FIELDS[activeChannel.channel].map((field) => {
                  const masked = activeChannel.secretsMasked[field.name];
                  const isSecret = field.type === "password";
                  const mustRequire = Boolean(field.required && !masked);
                  return (
                    <div key={field.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`field-${activeChannel.channel}-${field.name}`}
                          className="text-xs font-medium text-white/85"
                        >
                          {field.label}
                          {field.required && <span className="text-rose-400 ml-1">*</span>}
                        </label>
                        {isSecret && masked && (
                          <span className="text-[11px] font-mono text-[#40C4AA]">
                            Salvo: {masked}
                          </span>
                        )}
                      </div>
                      <input
                        id={`field-${activeChannel.channel}-${field.name}`}
                        type={field.type}
                        required={mustRequire}
                        disabled={!canManage || readOnlyWorkspace || saving}
                        value={formValues[field.name] ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))
                        }
                        placeholder={
                          isSecret && masked
                            ? "Deixe em branco para manter a chave atual"
                            : field.placeholder
                        }
                        className="w-full rounded-xl border border-[#272835] bg-[#0D0D12] px-3.5 py-2.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-blue-500/70 disabled:opacity-50"
                      />
                      {field.helper && <p className="text-[11px] text-white/45">{field.helper}</p>}
                    </div>
                  );
                })}

                <label className="inline-flex items-center gap-2.5 pt-1 text-xs text-white/80 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncEnabled}
                    disabled={!canManage || readOnlyWorkspace}
                    onChange={(e) => setSyncEnabled(e.target.checked)}
                    className="rounded border-white/30 bg-[#0D0D12] text-blue-500"
                  />
                  <span>Ativar sincronização e ingestão automática via webhook</span>
                </label>

                {/* Copyable real webhook details */}
                {activeChannel.webhookUrl && (
                  <div className="rounded-xl border border-[#272835] bg-[#0D0D12]/80 p-4 space-y-3">
                    <p className="text-xs font-medium text-white/80">
                      Configuração de Webhook (multi-tenant)
                    </p>
                    <div className="space-y-1">
                      <p className="text-[11px] text-white/45">Callback URL</p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 rounded-lg border border-[#272835] bg-black/40 px-3 py-1.5 text-[11px] text-blue-200 truncate">
                          {activeChannel.webhookUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopy("url", activeChannel.webhookUrl || "")}
                          className="rounded-lg border border-[#272835] p-2 text-white/70 hover:text-white cursor-pointer"
                          aria-label="Copiar URL do webhook"
                        >
                          {copiedId === "url" ? (
                            <Check className="w-3.5 h-3.5 text-[#40C4AA]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    {activeChannel.webhookToken && (
                      <div className="space-y-1">
                        <p className="text-[11px] text-white/45">
                          {activeChannel.supportsMetaChallenge
                            ? "Verify Token (hub.verify_token)"
                            : "Token de autenticação do webhook"}
                        </p>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 rounded-lg border border-[#272835] bg-black/40 px-3 py-1.5 text-[11px] text-white/80 truncate">
                            {activeChannel.webhookToken}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopy("token", activeChannel.webhookToken || "")}
                            className="rounded-lg border border-[#272835] p-2 text-white/70 hover:text-white cursor-pointer"
                            aria-label="Copiar token"
                          >
                            {copiedId === "token" ? (
                              <Check className="w-3.5 h-3.5 text-[#40C4AA]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={!canManage || readOnlyWorkspace || saving}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Salvar e validar conexão
                  </button>

                  {activeChannel.configured && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleTestNow()}
                        disabled={!canManage || readOnlyWorkspace || testing}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#272835] bg-white/5 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                      >
                        {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Testar conexão agora
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDisconnect()}
                        disabled={!canManage || readOnlyWorkspace || disconnecting}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[rgba(223,28,65,0.32)] bg-[rgba(223,28,65,0.12)] px-4 py-2.5 text-xs font-medium text-[#ED8296] hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer sm:ml-auto"
                      >
                        {disconnecting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        Desconectar
                      </button>
                    </>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Real Webhook & Sync Telemetry Log */}
      <section className="rounded-2xl border border-[#272835] bg-[#14161F] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-blue-400" />
          <h2 className="text-base font-semibold text-white">Eventos recentes de webhooks e sincronização</h2>
        </div>

        {events.length === 0 ? (
          <p className="text-xs text-white/45 py-4">
            Nenhum evento recebido ainda. Assim que um canal conectado enviar um lead real, ele aparecerá aqui.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-white/45 border-b border-[#272835]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Data</th>
                  <th className="py-2 pr-4 font-medium">Canal</th>
                  <th className="py-2 pr-4 font-medium">Evento</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-white/80">
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-4 font-mono whitespace-nowrap">{formatDate(ev.created_at)}</td>
                    <td className="py-2.5 pr-4 font-mono">{ev.channel}</td>
                    <td className="py-2.5 pr-4">{ev.event_type}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                          ev.status === "processed"
                            ? "bg-[rgba(64,196,170,0.14)] text-[#40C4AA]"
                            : ev.status === "error" || ev.status === "rejected"
                              ? "bg-[rgba(223,28,65,0.14)] text-[#ED8296]"
                              : "bg-white/10 text-white/70"
                        }`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-white/55 truncate max-w-xs">
                      {ev.error_message || JSON.stringify(ev.payload_summary)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
