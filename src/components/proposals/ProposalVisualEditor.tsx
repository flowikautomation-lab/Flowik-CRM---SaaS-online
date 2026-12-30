"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CreditCard,
  FileText,
  ImagePlus,
  Link2,
  Loader2,
  Palette,
  PenTool,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Type,
  Wrench,
  X,
} from "lucide-react";

type SectionKey = "header" | "meta" | "services" | "pix" | "notes" | "signature" | "footer";

interface ServiceItem {
  nome: string;
  descricao: string;
  valor: number;
}

interface PaymentSettings {
  pix_key: string;
  pix_key_type: "cpf" | "cnpj" | "email" | "telefone" | "aleatoria" | "link";
  pix_holder_name: string;
  pix_link: string;
  accepted_methods: string[];
  payment_notes: string;
}

interface ProposalSettings {
  ai_enabled: boolean;
  ai_consent_accepted: boolean;
  proposal_title: string;
  seller_name: string;
  company_name: string;
  company_cnpj: string;
  company_phone: string;
  company_email: string;
  company_address: string;
  logo_url: string;
  custom_route_prefix: string;
  validity_days: number;
  allow_discount: boolean;
  show_signature: boolean;
  payment_size: "compact" | "normal" | "large";
  service_items: ServiceItem[];
  clauses: string[];
  primary_color: string;
  accent_color: string;
  bg_color: string;
  default_notes: string;
  footer_text: string;
}

const DEFAULT_PAY: PaymentSettings = {
  pix_key: "",
  pix_key_type: "aleatoria",
  pix_holder_name: "",
  pix_link: "",
  accepted_methods: ["Pix", "Cartão de crédito"],
  payment_notes: "",
};

const DEFAULT_PROP: ProposalSettings = {
  ai_enabled: false,
  ai_consent_accepted: false,
  proposal_title: "Proposta Comercial",
  seller_name: "",
  company_name: "",
  company_cnpj: "",
  company_phone: "",
  company_email: "",
  company_address: "",
  logo_url: "",
  custom_route_prefix: "",
  validity_days: 7,
  allow_discount: true,
  show_signature: false,
  payment_size: "normal",
  service_items: [],
  clauses: [],
  primary_color: "#0D0D12",
  accent_color: "#2563EB",
  bg_color: "#f4f6f8",
  default_notes: "",
  footer_text: "",
};

const METHOD_OPTIONS = [
  "Pix",
  "Cartão de crédito",
  "Cartão de débito",
  "Boleto",
  "Transferência",
];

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

function sanitizeSlugPreview(raw: string): string {
  return sanitizeSlugInput(raw).replace(/-+$/, "");
}

const SECTIONS: Array<{ key: SectionKey; label: string; icon: typeof Palette }> = [
  { key: "header", label: "Cabeçalho", icon: Palette },
  { key: "meta", label: "URL e Validade", icon: Link2 },
  { key: "services", label: "Serviços", icon: Wrench },
  { key: "pix", label: "Pix e Pagamento", icon: CreditCard },
  { key: "notes", label: "Cláusulas", icon: FileText },
  { key: "signature", label: "Assinatura", icon: PenTool },
  { key: "footer", label: "Rodapé", icon: Type },
];

export function ProposalVisualEditor({ tenantId }: { tenantId: string }) {
  const [pay, setPay] = useState<PaymentSettings>(DEFAULT_PAY);
  const [prop, setProp] = useState<ProposalSettings>(DEFAULT_PROP);
  const [activeSection, setActiveSection] = useState<SectionKey>("header");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/proposals/settings?tenantId=${tenantId}`, {
        credentials: "same-origin",
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        tenantName?: string;
        payment_settings?: Partial<PaymentSettings>;
        proposal_settings?: Partial<ProposalSettings>;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ type: "err", text: json.error || "Não foi possível carregar as configurações." });
        return;
      }
      setPay({ ...DEFAULT_PAY, ...(json.payment_settings || {}) });
      setProp({
        ...DEFAULT_PROP,
        company_name: json.tenantName || "",
        ...(json.proposal_settings || {}),
        service_items: Array.isArray(json.proposal_settings?.service_items)
          ? (json.proposal_settings.service_items as ServiceItem[])
          : [],
        clauses: Array.isArray(json.proposal_settings?.clauses)
          ? (json.proposal_settings.clauses as string[])
          : [],
        payment_size:
          json.proposal_settings?.payment_size === "compact" ||
          json.proposal_settings?.payment_size === "large"
            ? json.proposal_settings.payment_size
            : "normal",
      });
      setDirty(false);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateProp = (patch: Partial<ProposalSettings>) => {
    setProp((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const updatePay = (patch: Partial<PaymentSettings>) => {
    setPay((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const saveAll = async (overrideProp?: ProposalSettings) => {
    const nextProp = overrideProp || prop;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/proposals/settings", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          payment_settings: pay,
          proposal_settings: {
            ...nextProp,
            custom_route_prefix: sanitizeSlugPreview(nextProp.custom_route_prefix),
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ type: "err", text: json.error || "Erro ao salvar alterações." });
        return;
      }
      setProp((p) => ({
        ...nextProp,
        custom_route_prefix: sanitizeSlugPreview(nextProp.custom_route_prefix || p.custom_route_prefix),
      }));
      setDirty(false);
      setFeedback({ type: "ok", text: "Proposta salva com sucesso!" });
      setTimeout(() => setFeedback((f) => (f?.type === "ok" ? null : f)), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (file: File) => {
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append("tenantId", tenantId);
      fd.append("file", file);
      const res = await fetch("/api/proposals/upload-logo", {
        method: "POST",
        credentials: "same-origin",
        body: fd,
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        logoUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.logoUrl) {
        setFeedback({ type: "err", text: json.error || "Erro ao importar logo." });
        return;
      }
      setProp((p) => ({ ...p, logo_url: json.logoUrl! }));
      setFeedback({ type: "ok", text: "Logo importada e salva!" });
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const slugPreview = sanitizeSlugPreview(prop.custom_route_prefix) || "proposta-exemplo";
  const servicesTotal = (prop.service_items || []).reduce((acc, s) => acc + (Number(s.valor) || 0), 0);
  const previewSubtotal = 1200 + servicesTotal;
  const previewTotal = prop.allow_discount ? Math.max(0, previewSubtotal - 100) : previewSubtotal;
  const fmtBRL = (v: number) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const paymentPadClass =
    prop.payment_size === "compact"
      ? "p-3 space-y-2 text-xs"
      : prop.payment_size === "large"
        ? "p-7 space-y-4 text-base"
        : "p-5 space-y-3 text-sm";

  const ringClass = (key: SectionKey) =>
    `relative cursor-pointer transition-all rounded-lg ${
      activeSection === key
        ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-white"
        : "hover:ring-2 hover:ring-blue-400/50 hover:ring-offset-1"
    }`;

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-100 flex items-center justify-center">
        <div className="flex items-center gap-2 text-zinc-600 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Carregando editor visual da proposta...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-100 text-zinc-900">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 bg-white border-b border-zinc-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/crm/roteadores"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 px-2.5 py-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar ao CRM</span>
          </a>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-zinc-900 truncate">
              Editor Visual da Proposta Comercial
            </h1>
            <p className="text-[11px] text-zinc-500 truncate">
              Clique em qualquer seção da proposta para editar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 text-[11.5px] text-zinc-500 bg-zinc-100 border border-zinc-200 px-2.5 py-1 rounded-md max-w-[260px] truncate">
            <Link2 className="w-3 h-3 shrink-0" />
            <span className="truncate">/p/{slugPreview}</span>
          </span>
          {feedback && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-md ${
                feedback.type === "ok"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {feedback.type === "ok" && <Check className="w-3.5 h-3.5" />}
              <span>{feedback.text}</span>
            </span>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveAll()}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{dirty ? "Salvar alterações" : "Salvar"}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Left/Center WYSIWYG Live Canvas */}
        <main
          className="flex-1 p-5 sm:p-10 overflow-y-auto"
          style={{ backgroundColor: prop.bg_color || "#f4f6f8" }}
        >
          <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-md border border-zinc-200 overflow-hidden">
            {/* Clickable Header */}
            <div
              onClick={() => setActiveSection("header")}
              className={`${ringClass("header")} rounded-none`}
              title="Clique para editar logo, empresa, vendedor e cores"
            >
              <div
                className="px-8 py-7 text-white flex flex-wrap items-center justify-between gap-4"
                style={{ backgroundColor: prop.primary_color }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  {prop.logo_url ? (
                    <img
                      src={prop.logo_url}
                      alt={prop.company_name || "Logo"}
                      className="w-14 h-14 rounded-xl object-contain bg-white p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-white/15 border border-dashed border-white/50 flex flex-col items-center justify-center text-[10px] shrink-0">
                      <ImagePlus className="w-4 h-4 mb-0.5" />
                      <span>Logo</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs uppercase tracking-widest opacity-70">Proposta Comercial</p>
                    <h2 className="text-2xl font-bold mt-0.5 truncate">
                      {prop.proposal_title?.trim() || "Proposta Comercial"} - Nome do Cliente
                    </h2>
                    <p className="text-sm opacity-85 mt-0.5">
                      {prop.company_name || "Nome da sua empresa"}
                      {prop.company_cnpj ? ` | CNPJ/CPF: ${prop.company_cnpj}` : ""}
                      {prop.seller_name ? ` | Consultor: ${prop.seller_name}` : " | Clique para adicionar consultor"}
                    </p>
                  </div>
                </div>
                <span className="px-3.5 py-2 rounded-lg bg-white text-zinc-900 text-xs font-semibold shrink-0">
                  Baixar / Imprimir PDF
                </span>
              </div>
              {activeSection === "header" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando cabeçalho
                </span>
              )}
            </div>

            {/* Clickable Meta / Validity / URL */}
            <div
              onClick={() => setActiveSection("meta")}
              className={`${ringClass("meta")} rounded-none px-8 py-6 border-b border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm`}
              title="Clique para editar URL personalizada, validade e desconto"
            >
              <div>
                <p className="text-zinc-500 text-xs uppercase tracking-wide">Cliente</p>
                <p className="font-semibold text-zinc-900 mt-0.5">João Silva (exemplo)</p>
                <p className="text-zinc-600">Empresa do Lead</p>
              </div>
              <div>
                <p className="text-zinc-500 text-xs uppercase tracking-wide">Emitida em</p>
                <p className="font-semibold text-zinc-900 mt-0.5">
                  {new Date().toLocaleDateString("pt-BR")}
                </p>
              </div>
              <div>
                <p className="text-zinc-500 text-xs uppercase tracking-wide">Validade</p>
                <p className="font-semibold text-zinc-900 mt-0.5">{prop.validity_days} dias</p>
              </div>
              {activeSection === "meta" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando URL e validade
                </span>
              )}
            </div>

            {/* Sample Items & Services Preview */}
            <section
              onClick={() => setActiveSection("services")}
              className={`${ringClass("services")} rounded-none px-8 py-6`}
              title="Clique para adicionar serviços / mão de obra"
            >
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="pb-2.5">Item / Serviço</th>
                    <th className="pb-2.5 text-center w-16">Qtd</th>
                    <th className="pb-2.5 text-right w-28">Unitário</th>
                    <th className="pb-2.5 text-right w-28">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  <tr>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-zinc-900">Produto ou Serviço Principal</p>
                      <p className="text-xs text-zinc-500">Descrição configurada ao gerar a proposta</p>
                    </td>
                    <td className="py-3 text-center text-zinc-700">1</td>
                    <td className="py-3 text-right text-zinc-700">R$ 1.200,00</td>
                    <td className="py-3 text-right font-semibold text-zinc-900">R$ 1.200,00</td>
                  </tr>
                  {prop.service_items.map((svc, idx) => (
                    <tr key={idx} className="bg-blue-50/40">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-zinc-900">{svc.nome || "Serviço / Mão de obra"}</p>
                        {svc.descricao && <p className="text-xs text-zinc-500">{svc.descricao}</p>}
                      </td>
                      <td className="py-3 text-center text-zinc-700">1</td>
                      <td className="py-3 text-right text-zinc-700">{fmtBRL(svc.valor)}</td>
                      <td className="py-3 text-right font-semibold text-zinc-900">{fmtBRL(svc.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-5 pt-4 border-t border-zinc-200 flex flex-col items-end gap-1 text-sm">
                <div className="flex justify-between w-60 text-zinc-600">
                  <span>Subtotal</span>
                  <span>{fmtBRL(previewSubtotal)}</span>
                </div>
                {prop.allow_discount && (
                  <div className="flex justify-between w-60 text-emerald-700">
                    <span>Desconto (opcional)</span>
                    <span>- R$ 100,00</span>
                  </div>
                )}
                <div
                  className="flex justify-between w-60 pt-2 border-t border-zinc-200 text-lg font-bold"
                  style={{ color: prop.primary_color }}
                >
                  <span>Total</span>
                  <span>{fmtBRL(previewTotal)}</span>
                </div>
              </div>
              {activeSection === "services" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando serviços
                </span>
              )}
            </section>

            {/* Clickable Pix & Payment Section */}
            <div
              onClick={() => setActiveSection("pix")}
              className={`${ringClass("pix")} mx-8 mb-6 ${paymentPadClass} rounded-xl border border-zinc-200 bg-zinc-50`}
              title="Clique para editar chave Pix, formas de pagamento e tamanho do bloco"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className="text-xs font-bold uppercase tracking-wide"
                  style={{ color: prop.accent_color }}
                >
                  Pagamento via Pix e Formas Aceitas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {pay.accepted_methods.map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-medium text-zinc-700"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
              <div className="bg-white border border-zinc-200 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-500">
                    Chave Pix ({pay.pix_key_type})
                    {pay.pix_holder_name ? ` | ${pay.pix_holder_name}` : ""}
                  </p>
                  <p className="text-sm font-semibold text-zinc-900 break-all">
                    {pay.pix_key || "Clique aqui para informar sua chave Pix"}
                  </p>
                </div>
                <span className="px-3 py-1.5 rounded-md bg-zinc-900 text-white text-xs font-medium shrink-0">
                  Copiar Pix
                </span>
              </div>
              {pay.pix_link && (
                <span
                  className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-semibold text-white"
                  style={{ backgroundColor: prop.accent_color }}
                >
                  Abrir link de pagamento Pix
                </span>
              )}
              {pay.payment_notes && (
                <p className="text-xs text-zinc-600 whitespace-pre-wrap">{pay.payment_notes}</p>
              )}
              {activeSection === "pix" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando Pix
                </span>
              )}
            </div>

            {/* Clickable Conditions / Clauses */}
            <div
              onClick={() => setActiveSection("notes")}
              className={`${ringClass("notes")} rounded-none px-8 py-5 bg-zinc-50 border-t border-zinc-200 text-sm text-zinc-700 space-y-3`}
              title="Clique para editar condições e cláusulas"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                Condições, cláusulas e observações
              </p>
              <p className={`whitespace-pre-wrap ${prop.default_notes ? "text-zinc-700" : "text-zinc-400 italic"}`}>
                {prop.default_notes || "Clique aqui para escrever condições padrão, garantia, prazos ou observações."}
              </p>
              {prop.clauses.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-zinc-200">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                    Cláusulas contratuais
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-zinc-700">
                    {prop.clauses.map((cl, idx) => (
                      <li key={idx} className="whitespace-pre-wrap">{cl}</li>
                    ))}
                  </ol>
                </div>
              )}
              {activeSection === "notes" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando cláusulas
                </span>
              )}
            </div>

            {/* Clickable Signature Block */}
            <div
              onClick={() => setActiveSection("signature")}
              className={`${ringClass("signature")} rounded-none px-8 py-6 border-t border-zinc-200 bg-white`}
              title="Clique para ativar ou desativar os campos de assinatura"
            >
              {prop.show_signature ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-6">
                  <div className="text-center">
                    <div className="border-t border-zinc-400 pt-2">
                      <p className="text-xs font-semibold text-zinc-800">{prop.company_name || "Contratada"}</p>
                      <p className="text-[11px] text-zinc-500">
                        {prop.company_cnpj ? `CNPJ/CPF: ${prop.company_cnpj}` : "CPF / CNPJ"}
                      </p>
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="border-t border-zinc-400 pt-2">
                      <p className="text-xs font-semibold text-zinc-800">Contratante / Cliente</p>
                      <p className="text-[11px] text-zinc-500">Assinatura e CPF / CNPJ</p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-center text-xs text-zinc-400 italic">
                  Campos de assinatura desativados (clique aqui para ativar)
                </p>
              )}
              {activeSection === "signature" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando assinatura
                </span>
              )}
            </div>

            {/* Legal Notice (always visible) */}
            <div className="px-8 py-3 bg-amber-50 border-t border-amber-200 text-[10.5px] leading-relaxed text-amber-900">
              <strong>Aviso Legal:</strong> Os valores, serviços, cláusulas, condições e eventuais assinaturas presentes neste documento são de responsabilidade jurídica exclusiva do emissor ({prop.company_name || "empresa remetente"}). A plataforma Flowik CRM atua apenas como ferramenta tecnológica e não possui vínculo ou responsabilidade jurídica sobre o negócio firmado entre as partes.
            </div>

            {/* Clickable Footer */}
            <div
              onClick={() => setActiveSection("footer")}
              className={`${ringClass("footer")} rounded-none px-8 py-4 text-center text-xs text-zinc-500 border-t border-zinc-200 bg-white`}
              title="Clique para editar o rodapé"
            >
              {prop.footer_text || "Gerado com Flowik CRM (clique para personalizar o rodapé)"}
              {activeSection === "footer" && (
                <span className="absolute top-2 right-2 text-[10px] font-semibold bg-blue-600 text-white px-2 py-0.5 rounded">
                  Editando rodapé
                </span>
              )}
            </div>
          </div>
        </main>

        {/* Right Inspector Sidebar */}
        <aside className="w-full lg:w-[380px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-zinc-200 flex flex-col max-h-[60vh] lg:max-h-[calc(100vh-56px)] lg:sticky lg:top-14">
          <nav className="flex flex-wrap gap-1 p-3 border-b border-zinc-200 bg-zinc-50">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const active = activeSection === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setActiveSection(s.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors ${
                    active
                      ? "bg-zinc-900 text-white"
                      : "bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            {activeSection === "header" && (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-700 block">
                    Logo da empresa (importar do computador)
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadLogo(f);
                    }}
                  />
                  <div className="flex items-center gap-3">
                    {prop.logo_url ? (
                      <img
                        src={prop.logo_url}
                        alt="Logo atual"
                        className="w-16 h-16 rounded-xl object-contain border border-zinc-200 bg-zinc-50 p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 flex items-center justify-center text-zinc-400 shrink-0">
                        <ImagePlus className="w-5 h-5" />
                      </div>
                    )}
                    <div className="flex-1 space-y-1.5">
                      <button
                        type="button"
                        disabled={uploadingLogo}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full h-9 px-3 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {uploadingLogo ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="w-3.5 h-3.5" />
                        )}
                        <span>{uploadingLogo ? "Importando..." : "Escolher arquivo da pasta"}</span>
                      </button>
                      {prop.logo_url && (
                        <button
                          type="button"
                          onClick={() => updateProp({ logo_url: "" })}
                          className="inline-flex items-center gap-1 text-[11.5px] text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remover logo</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    PNG, JPG, WEBP ou GIF até 3 MB. Fundo transparente recomendado.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Título da proposta</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={prop.proposal_title}
                    onChange={(e) => updateProp({ proposal_title: e.target.value })}
                    placeholder="Ex.: Proposta Comercial, Orçamento de Serviço..."
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Nome da empresa</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={prop.company_name}
                    onChange={(e) => updateProp({ company_name: e.target.value })}
                    placeholder="Ex.: Sua Empresa Ltda"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Nome do vendedor / consultor</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={prop.seller_name}
                    onChange={(e) => updateProp({ seller_name: e.target.value })}
                    placeholder="Ex.: João Silva"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <label className="space-y-1 text-[11px] font-medium text-zinc-600">
                    <span>Principal</span>
                    <input
                      type="color"
                      value={prop.primary_color}
                      onChange={(e) => updateProp({ primary_color: e.target.value })}
                      className="w-full h-10 rounded-lg border border-zinc-300 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] font-medium text-zinc-600">
                    <span>Destaque</span>
                    <input
                      type="color"
                      value={prop.accent_color}
                      onChange={(e) => updateProp({ accent_color: e.target.value })}
                      className="w-full h-10 rounded-lg border border-zinc-300 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] font-medium text-zinc-600">
                    <span>Fundo</span>
                    <input
                      type="color"
                      value={prop.bg_color}
                      onChange={(e) => updateProp({ bg_color: e.target.value })}
                      className="w-full h-10 rounded-lg border border-zinc-300 cursor-pointer"
                    />
                  </label>
                </div>
              </>
            )}

            {activeSection === "meta" && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-700">
                      URL personalizada (prefixo da rota)
                    </label>
                    <span className="text-[11px] text-zinc-400 tabular-nums">
                      {prop.custom_route_prefix.length}/32
                    </span>
                  </div>
                  <input
                    type="text"
                    maxLength={32}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={prop.custom_route_prefix}
                    onChange={(e) =>
                      updateProp({ custom_route_prefix: sanitizeSlugInput(e.target.value) })
                    }
                    placeholder="ex: sua-empresa"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm font-mono"
                  />
                  <p className="text-[11px] text-zinc-500">
                    Apenas letras minúsculas, números e hífen (-). Espaços viram hífen automaticamente.
                  </p>
                  <p className="text-[11px] text-zinc-500 break-all">
                    Seus links ficarão em:{" "}
                    <strong className="text-zinc-800">https://flowik.online/p/{slugPreview}</strong>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Validade padrão (dias)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={prop.validity_days}
                    onChange={(e) =>
                      updateProp({ validity_days: Math.max(1, Math.min(90, Number(e.target.value) || 7)) })
                    }
                    className="w-28 h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-zinc-800">Permitir desconto</p>
                    <p className="text-[11px] text-zinc-500">Habilita campo de desconto nas propostas.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prop.allow_discount}
                    onChange={(e) => updateProp({ allow_discount: e.target.checked })}
                    className="w-4 h-4 accent-zinc-900"
                  />
                </label>

                <div className="p-3 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-zinc-800">IA pode gerar propostas</p>
                    <p className="text-[11px] text-zinc-500">Cria card em Activities ao enviar.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prop.ai_enabled}
                    onChange={(e) => {
                      const next = e.target.checked;
                      if (next && !prop.ai_consent_accepted) {
                        setConsentChecked(false);
                        setConsentOpen(true);
                      } else {
                        updateProp({ ai_enabled: next });
                      }
                    }}
                    className="w-4 h-4 accent-zinc-900 cursor-pointer"
                  />
                </div>
              </>
            )}

            {activeSection === "services" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Responsabilidade legal:</strong> ao adicionar serviços, mão de obra ou cláusulas, você e sua empresa assumem integral responsabilidade jurídica pelo conteúdo. A Flowik CRM não se responsabiliza juridicamente por propostas emitidas.
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-zinc-700">
                    Serviços e mão de obra
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateProp({
                        service_items: [
                          ...prop.service_items,
                          { nome: "", descricao: "", valor: 0 },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar serviço</span>
                  </button>
                </div>

                {prop.service_items.length === 0 ? (
                  <p className="text-xs text-zinc-500 border border-dashed border-zinc-300 rounded-xl p-4 text-center">
                    Nenhum serviço fixo cadastrado ainda. Adicione mão de obra, instalação ou taxa de serviço.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {prop.service_items.map((svc, idx) => (
                      <div key={idx} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-zinc-500">Serviço #{idx + 1}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateProp({
                                service_items: prop.service_items.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-red-500 hover:text-red-700 cursor-pointer"
                            aria-label="Remover serviço"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={svc.nome}
                          onChange={(e) =>
                            updateProp({
                              service_items: prop.service_items.map((item, i) =>
                                i === idx ? { ...item, nome: e.target.value } : item
                              ),
                            })
                          }
                          placeholder="Ex.: Mão de obra / Instalação"
                          className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={svc.descricao}
                          onChange={(e) =>
                            updateProp({
                              service_items: prop.service_items.map((item, i) =>
                                i === idx ? { ...item, descricao: e.target.value } : item
                              ),
                            })
                          }
                          placeholder="Descrição opcional"
                          className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={svc.valor}
                          onChange={(e) =>
                            updateProp({
                              service_items: prop.service_items.map((item, i) =>
                                i === idx ? { ...item, valor: Number(e.target.value) || 0 } : item
                              ),
                            })
                          }
                          placeholder="Valor (R$)"
                          className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 bg-white text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSection === "pix" && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Tamanho do bloco de pagamento</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["compact", "Compacto"],
                        ["normal", "Padrão"],
                        ["large", "Grande"],
                      ] as const
                    ).map(([sz, label]) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateProp({ payment_size: sz })}
                        className={`h-8 rounded-lg text-xs font-medium border cursor-pointer ${
                          prop.payment_size === sz
                            ? "bg-zinc-900 text-white border-transparent"
                            : "bg-zinc-50 text-zinc-700 border-zinc-300"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Tipo da chave Pix</label>
                  <select
                    value={pay.pix_key_type}
                    onChange={(e) =>
                      updatePay({ pix_key_type: e.target.value as PaymentSettings["pix_key_type"] })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  >
                    <option value="cpf">CPF</option>
                    <option value="cnpj">CNPJ</option>
                    <option value="email">E-mail</option>
                    <option value="telefone">Telefone</option>
                    <option value="aleatoria">Chave aleatória</option>
                    <option value="link">Link de pagamento</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Chave / Número Pix</label>
                  <input
                    type="text"
                    value={pay.pix_key}
                    onChange={(e) => updatePay({ pix_key: e.target.value })}
                    placeholder="Informe sua chave Pix"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Titular / Favorecido</label>
                  <input
                    type="text"
                    value={pay.pix_holder_name}
                    onChange={(e) => updatePay({ pix_holder_name: e.target.value })}
                    placeholder="Nome do titular da conta"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Link de pagamento Pix (opcional)</label>
                  <input
                    type="url"
                    value={pay.pix_link}
                    onChange={(e) => updatePay({ pix_link: e.target.value })}
                    placeholder="https://..."
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700 block">Formas aceitas</label>
                  <div className="flex flex-wrap gap-1.5">
                    {METHOD_OPTIONS.map((m) => {
                      const active = pay.accepted_methods.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            updatePay({
                              accepted_methods: active
                                ? pay.accepted_methods.filter((x) => x !== m)
                                : [...pay.accepted_methods, m],
                            })
                          }
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer ${
                            active
                              ? "bg-zinc-900 text-white border-transparent"
                              : "bg-zinc-50 text-zinc-600 border-zinc-300"
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Instruções de pagamento</label>
                  <textarea
                    rows={3}
                    value={pay.payment_notes}
                    onChange={(e) => updatePay({ payment_notes: e.target.value })}
                    placeholder="Ex.: Envie o comprovante por aqui após o pagamento."
                    className="w-full p-2.5 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>
              </>
            )}

            {activeSection === "notes" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Aviso jurídico:</strong> todas as cláusulas inseridas aqui são de responsabilidade exclusiva do usuário emissor. A Flowik CRM não valida nem assume responsabilidade jurídica sobre cláusulas contratuais criadas pelos usuários.
                  </span>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-zinc-700">
                    Condições padrão, garantia e observações
                  </label>
                  <textarea
                    rows={5}
                    value={prop.default_notes}
                    onChange={(e) => updateProp({ default_notes: e.target.value })}
                    placeholder="Escreva garantia, prazos de entrega, forma de faturamento e demais termos exibidos nas propostas."
                    className="w-full p-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm leading-relaxed"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-700">Cláusulas editáveis</label>
                    <button
                      type="button"
                      onClick={() => updateProp({ clauses: [...prop.clauses, ""] })}
                      className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar cláusula</span>
                    </button>
                  </div>
                  {prop.clauses.length === 0 ? (
                    <p className="text-xs text-zinc-500 border border-dashed border-zinc-300 rounded-xl p-3 text-center">
                      Nenhuma cláusula adicional. Clique em Adicionar cláusula para incluir termos personalizados.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {prop.clauses.map((cl, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-zinc-500">
                            <span>Cláusula {idx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateProp({ clauses: prop.clauses.filter((_, i) => i !== idx) })
                              }
                              className="text-red-500 hover:text-red-700 cursor-pointer"
                              aria-label="Remover cláusula"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={3}
                            maxLength={1200}
                            value={cl}
                            onChange={(e) =>
                              updateProp({
                                clauses: prop.clauses.map((item, i) =>
                                  i === idx ? e.target.value : item
                                ),
                              })
                            }
                            placeholder="Descreva esta cláusula..."
                            className="w-full p-2.5 rounded-lg border border-zinc-300 bg-zinc-50 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeSection === "signature" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Responsabilidade legal:</strong> o uso de campos de assinatura na proposta não substitui assinatura eletrônica qualificada nem assessoria jurídica. A responsabilidade pelo contrato é inteiramente do remetente.
                  </span>
                </div>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 cursor-pointer">
                  <div>
                    <p className="text-xs font-semibold text-zinc-800">Exibir campos de assinatura</p>
                    <p className="text-[11px] text-zinc-500">
                      Adiciona linhas para Contratada e Contratante (com CPF/CNPJ) no final da proposta e PDF.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prop.show_signature}
                    onChange={(e) => updateProp({ show_signature: e.target.checked })}
                    className="w-4 h-4 accent-zinc-900"
                  />
                </label>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-zinc-700">Título da proposta (para contratos)</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={prop.proposal_title}
                    onChange={(e) => updateProp({ proposal_title: e.target.value })}
                    placeholder="Ex.: Proposta e Contrato de Prestação de Serviço"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                  />
                </div>
              </div>
            )}

            {activeSection === "footer" && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-700">
                  Texto do rodapé personalizado
                </label>
                <input
                  type="text"
                  value={prop.footer_text}
                  onChange={(e) => updateProp({ footer_text: e.target.value })}
                  placeholder="Ex.: Minha Empresa | CNPJ 00.000.000/0001-00"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-zinc-50 text-sm"
                />
                <p className="text-[11px] text-zinc-500">
                  Exibido no final da página pública e no PDF impresso.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {consentOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setConsentOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-zinc-900">
                <ShieldCheck className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-semibold">Autorizar IA a gerar propostas</h3>
              </div>
              <button
                type="button"
                onClick={() => setConsentOpen(false)}
                className="p-1 rounded hover:bg-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Ao ativar, seu Agente de IA poderá montar e enviar propostas comerciais usando sua logo, cores e chave Pix configuradas aqui. Sempre que uma proposta for enviada ou aceita, um card será criado em <strong>Activities</strong> para confirmação de pagamento.
            </p>
            <label className="flex items-start gap-2.5 text-xs text-zinc-800 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5"
              />
              <span>Li e autorizo o Agente de IA a gerar e enviar propostas comerciais.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConsentOpen(false)}
                className="h-9 px-3 rounded-lg border border-zinc-200 text-xs font-medium hover:bg-zinc-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!consentChecked}
                onClick={() => {
                  const next = { ...prop, ai_enabled: true, ai_consent_accepted: true };
                  setProp(next);
                  setConsentOpen(false);
                  void saveAll(next);
                }}
                className="h-9 px-4 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
              >
                Confirmar e ativar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
