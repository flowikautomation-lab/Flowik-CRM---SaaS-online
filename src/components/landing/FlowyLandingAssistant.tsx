"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";

const MARKETING_PREFIXES = ["/", "/features", "/pricing", "/about", "/ai", "/associados", "/legal"];

function isPublicMarketingPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return MARKETING_PREFIXES.some(
    (p) => p !== "/" && (pathname === p || pathname.startsWith(`${p}/`))
  );
}

interface FreeSlot {
  startIso: string;
  endIso: string;
  dateKey: string;
  dayLabel: string;
  timeLabel: string;
  fullLabel: string;
}

const ROLE_OPTIONS = ["Dono / CEO", "Diretor Comercial", "Gerente", "Marketing", "Outro"];
const NICHE_OPTIONS = [
  "Clínica / Saúde",
  "Imobiliária",
  "Infoproduto / Educação",
  "E-commerce",
  "Agência / Serviços",
  "Outro",
];
const PAIN_OPTIONS = [
  "Demoro para responder leads no WhatsApp",
  "Perco vendas por falta de follow-up",
  "Preciso qualificar leads automaticamente com IA",
  "Quero rastrear anúncios Meta Ads em tempo real",
];

const QUICK_QA = [
  {
    id: "ia-whatsapp",
    label: "Como funciona a IA no WhatsApp?",
    answer:
      "O Agente de IA do Flowik CRM responde leads em segundos 24h por dia no WhatsApp, Instagram e Facebook, entende áudios e imagens, qualifica o interesse e agenda reuniões automaticamente no Google Calendar.",
    href: "/ai",
    cta: "Ver IA no CRM",
  },
  {
    id: "precos-trial",
    label: "Preços e 3 dias grátis",
    answer:
      "Você pode testar o Flowik CRM por 3 dias grátis criando sua conta agora. Depois, escolha entre Start, Professional, Business ou um plano sob medida para sua operação.",
    href: "/pricing",
    cta: "Ver todos os planos",
  },
  {
    id: "ofertas-meta",
    label: "Rastreio de anúncios Meta Ads",
    answer:
      "Na página Ofertas você conecta o Meta Ads com 1 clique e acompanha em tempo real em qual etapa do funil cada visitante está, com taxa de conversão e abandono por anúncio.",
    href: "/features",
    cta: "Explorar funcionalidades",
  },
  {
    id: "associados",
    label: "Programa de Associados (20%)",
    answer:
      "Clientes ativos podem ativar seu link exclusivo de Associado dentro do CRM e ganhar 20% de comissão por cada venda fechada via Stripe, com saque via PIX direto no painel.",
    href: "/associados",
    cta: "Conhecer programa de Associados",
  },
  {
    id: "sobre-flowik",
    label: "Sobre a Flowik.com.br",
    answer:
      "Além do Flowik CRM, a Flowik.com.br entrega automação de processos com IA, desenvolvimento de sites com IA integrada e consultoria de implementação de IA para empresas.",
    href: "/about",
    cta: "Conhecer a Flowik",
  },
];

export function FlowyLandingAssistant() {
  const pathname = usePathname() || "/";
  const prefersReducedMotion = useReducedMotion();
  const visible = isPublicMarketingPath(pathname);

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"chat" | "demo">("chat");
  const [selectedQaId, setSelectedQaId] = useState<string>("ia-whatsapp");

  // Booking state
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slots, setSlots] = useState<FreeSlot[]>([]);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string>("");
  const [selectedSlotIso, setSelectedSlotIso] = useState<string>("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [role, setRole] = useState(ROLE_OPTIONS[0]);
  const [niche, setNiche] = useState(NICHE_OPTIONS[0]);
  const [painPoint, setPainPoint] = useState(PAIN_OPTIONS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [bookedInfo, setBookedInfo] = useState<{
    scheduledLabel: string;
    message: string;
  } | null>(null);

  // Track affiliate referral (?ref=CODE) once per session
  useEffect(() => {
    if (!visible) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref")?.trim();
      if (!ref || ref.length < 4) return;
      const key = `flowik_ref_tracked_${ref.toUpperCase()}`;
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
      fetch("/api/affiliates/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: ref }),
      }).catch(() => undefined);
    } catch {
      // Non-fatal
    }
  }, [visible, pathname]);

  // Listen to global "Agendar demonstração" trigger event
  useEffect(() => {
    if (!visible) return;
    const onOpenDemo = () => {
      setTab("demo");
      setBookedInfo(null);
      setSubmitError(null);
      setOpen(true);
    };
    window.addEventListener("flowik:open-demo-modal", onOpenDemo);
    return () => window.removeEventListener("flowik:open-demo-modal", onOpenDemo);
  }, [visible]);

  // Load real Google Calendar free slots whenever demo tab opens
  useEffect(() => {
    if (!open || tab !== "demo" || bookedInfo) return;
    let cancelled = false;
    setSlotsLoading(true);
    setSlotsError(null);
    fetch("/api/public/demo-booking", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { slots?: FreeSlot[]; error?: string }) => {
        if (cancelled) return;
        const list = Array.isArray(data.slots) ? data.slots : [];
        setSlots(list);
        if (list.length > 0) {
          setSelectedDateKey((prev) =>
            prev && list.some((s) => s.dateKey === prev) ? prev : list[0].dateKey
          );
          setSelectedSlotIso((prev) =>
            prev && list.some((s) => s.startIso === prev) ? prev : list[0].startIso
          );
        } else if (data.error) {
          setSlotsError(data.error);
        }
      })
      .catch(() => {
        if (!cancelled) setSlotsError("Não foi possível carregar os horários disponíveis.");
      })
      .finally(() => {
        if (!cancelled) setSlotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, bookedInfo]);

  const groupedDates = useMemo(() => {
    const map = new Map<string, { dateKey: string; dayLabel: string; slots: FreeSlot[] }>();
    for (const slot of slots) {
      if (!map.has(slot.dateKey)) {
        map.set(slot.dateKey, { dateKey: slot.dateKey, dayLabel: slot.dayLabel, slots: [] });
      }
      map.get(slot.dateKey)!.slots.push(slot);
    }
    return Array.from(map.values());
  }, [slots]);

  const activeDaySlots = useMemo(() => {
    return groupedDates.find((g) => g.dateKey === selectedDateKey)?.slots ?? [];
  }, [groupedDates, selectedDateKey]);

  const selectedQa = QUICK_QA.find((q) => q.id === selectedQaId) || QUICK_QA[0];

  if (!visible) return null;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!selectedSlotIso) {
      setSubmitError("Selecione uma data e horário disponível.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/public/demo-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          companyName: companyName.trim(),
          role: role.trim(),
          niche: niche.trim(),
          painPoint: painPoint.trim(),
          scheduledStart: selectedSlotIso,
          source: "landing_page",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        scheduledLabel?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setSubmitError(data.error || "Não foi possível confirmar o agendamento.");
        return;
      }
      setBookedInfo({
        scheduledLabel: data.scheduledLabel || "",
        message:
          data.message ||
          "Um dos nossos assessores de atendimento entrará em contato pelo WhatsApp em até 12h.",
      });
    } catch {
      setSubmitError("Erro de conexão ao agendar. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating Flowy AI Button (bottom-right) */}
      <motion.button
        type="button"
        onClick={() => {
          setTab("chat");
          setOpen(true);
        }}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.9, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        aria-label="Abrir Assistente Flowy AI"
        className="fixed bottom-5 right-5 z-[60] group flex items-center gap-2.5 rounded-full border border-[#8B5CF6]/40 bg-[#0D0D14]/90 hover:bg-[#13131E] pl-2 pr-4 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_24px_rgba(139,92,246,0.22)] backdrop-blur-xl transition-all"
      >
        <img
          src="/images/flowy/flowy-assistant.png"
          alt="Flowy AI"
          className="w-10 h-10 object-contain drop-shadow-[0_4px_12px_rgba(139,92,246,0.45)] group-hover:-translate-y-0.5 transition-transform"
        />
        <span className="flex flex-col text-left leading-tight">
          <span className="text-xs font-semibold text-white flex items-center gap-1">
            Flowy AI
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </span>
          <span className="text-[10px] text-zinc-400">Dúvidas ou Demo</span>
        </span>
      </motion.button>

      {/* Medium Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl max-h-[90vh] overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B12] text-white shadow-[0_28px_80px_rgba(0,0,0,0.85)] flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] bg-gradient-to-r from-[#8B5CF6]/15 via-transparent to-[#22D3EE]/10">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={bookedInfo ? "/images/flowy/flowy-success.png" : "/images/flowy/flowy-assistant.png"}
                    alt="Flowy AI"
                    className="w-11 h-11 object-contain shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                      Flowy AI
                    </h2>
                    <p className="text-xs text-zinc-400 truncate">
                      {tab === "chat"
                        ? "Tire dúvidas rápidas e navegue pelo Flowik CRM"
                        : "Agende uma demonstração com agenda real"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar modal"
                  className="p-2 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-zinc-300 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-2 px-5 pt-3.5 pb-2">
                <button
                  type="button"
                  onClick={() => setTab("chat")}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                    tab === "chat"
                      ? "bg-white text-[#09090B]"
                      : "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Tirar dúvidas
                </button>
                <button
                  type="button"
                  onClick={() => setTab("demo")}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                    tab === "demo"
                      ? "bg-[#8B5CF6] text-white"
                      : "bg-white/[0.05] text-zinc-300 hover:bg-white/[0.09]"
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Agendar demonstração
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 pb-5 pt-2">
                {tab === "chat" ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-white/[0.09] bg-white/[0.03] p-4">
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        Olá! Eu sou o <strong className="text-white">Flowy AI</strong>. Escolha um
                        tópico abaixo para saber como o Flowik CRM pode escalar seu atendimento ou
                        agende uma demonstração gratuita com nossa equipe.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {QUICK_QA.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedQaId(item.id)}
                          className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                            selectedQaId === item.id
                              ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/20 text-white"
                              : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:text-white hover:bg-white/[0.08]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    <motion.div
                      key={selectedQa.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/[0.07] p-4 space-y-3"
                    >
                      <p className="text-xs sm:text-sm text-zinc-100 leading-relaxed">
                        {selectedQa.answer}
                      </p>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                          href={selectedQa.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold transition-colors"
                        >
                          <span>{selectedQa.cta}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href="/login?trial=1"
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-3.5 py-2 text-xs font-medium text-white transition-colors"
                        >
                          Começar com 3 dias grátis
                        </Link>
                      </div>
                    </motion.div>

                    <button
                      type="button"
                      onClick={() => setTab("demo")}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6366F1] hover:opacity-95 px-4 py-3 text-xs sm:text-sm font-semibold text-white transition-opacity"
                    >
                      <Calendar className="w-4 h-4" />
                      Agendar demonstração gratuita no Google Agenda
                    </button>
                  </div>
                ) : bookedInfo ? (
                  <motion.div
                    initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="py-6 text-center space-y-4"
                  >
                    <img
                      src="/images/flowy/flowy-success.png"
                      alt="Agendamento confirmado"
                      className="w-28 h-28 object-contain mx-auto"
                    />
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-medium text-emerald-300">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Reunião confirmada
                    </div>
                    <h3 className="text-lg font-semibold text-white">
                      Tudo certo! Nos vemos em breve
                    </h3>
                    {bookedInfo.scheduledLabel && (
                      <p className="text-xs font-medium text-[#C4B5FD]">
                        {bookedInfo.scheduledLabel}
                      </p>
                    )}
                    <p className="text-xs sm:text-sm text-zinc-300 max-w-md mx-auto leading-relaxed">
                      {bookedInfo.message}
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="rounded-xl bg-white text-[#09090B] hover:bg-zinc-200 px-5 py-2.5 text-xs font-semibold transition-colors"
                      >
                        Fechar
                      </button>
                      <Link
                        href="/login?trial=1"
                        onClick={() => setOpen(false)}
                        className="rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2.5 text-xs font-medium text-white transition-colors"
                      >
                        Criar conta grátis agora
                      </Link>
                    </div>
                  </motion.div>
                ) : (
                  <form onSubmit={handleBook} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-zinc-300">Seu nome *</span>
                        <input
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Ex.: Mariana Silva"
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-zinc-300">WhatsApp *</span>
                        <input
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(41) 99999-9999"
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-zinc-300">Empresa *</span>
                        <input
                          required
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Nome da sua empresa"
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-zinc-300">E-mail (opcional)</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@empresa.com"
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                    </div>

                    {/* Role chips */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-zinc-300">Sua função *</span>
                      <div className="flex flex-wrap gap-1.5">
                        {ROLE_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setRole(opt)}
                            className={`rounded-full px-2.5 py-1 text-[11px] border transition-colors ${
                              role === opt
                                ? "border-[#8B5CF6] bg-[#8B5CF6]/20 text-white"
                                : "border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Niche chips */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-zinc-300">Nicho da empresa *</span>
                      <div className="flex flex-wrap gap-1.5">
                        {NICHE_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setNiche(opt)}
                            className={`rounded-full px-2.5 py-1 text-[11px] border transition-colors ${
                              niche === opt
                                ? "border-[#8B5CF6] bg-[#8B5CF6]/20 text-white"
                                : "border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Pain point */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-medium text-zinc-300">
                        Principal dor que quer resolver *
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PAIN_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setPainPoint(opt)}
                            className={`rounded-full px-2.5 py-1 text-[11px] border transition-colors ${
                              painPoint === opt
                                ? "border-[#22D3EE]/60 bg-[#22D3EE]/15 text-white"
                                : "border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <textarea
                        required
                        rows={2}
                        value={painPoint}
                        onChange={(e) => setPainPoint(e.target.value)}
                        placeholder="Descreva rapidamente o que quer automatizar..."
                        className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                      />
                    </div>

                    {/* Google Calendar live slots */}
                    <div className="space-y-2 rounded-xl border border-white/[0.09] bg-white/[0.02] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
                          Escolha data e horário disponíveis (BRT)
                        </span>
                        {slotsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
                      </div>

                      {slotsError && (
                        <p className="text-[11px] text-rose-300">{slotsError}</p>
                      )}

                      {!slotsLoading && groupedDates.length === 0 && !slotsError && (
                        <p className="text-[11px] text-zinc-400">
                          Sem horários livres nos próximos dias. Fale conosco pelo WhatsApp.
                        </p>
                      )}

                      {groupedDates.length > 0 && (
                        <>
                          <div className="flex gap-1.5 overflow-x-auto pb-1">
                            {groupedDates.map((group) => (
                              <button
                                key={group.dateKey}
                                type="button"
                                onClick={() => {
                                  setSelectedDateKey(group.dateKey);
                                  if (group.slots[0]) setSelectedSlotIso(group.slots[0].startIso);
                                }}
                                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-medium border transition-colors ${
                                  selectedDateKey === group.dateKey
                                    ? "bg-white text-[#09090B] border-white"
                                    : "bg-white/[0.04] text-zinc-300 border-white/[0.1] hover:bg-white/[0.08]"
                                }`}
                              >
                                {group.dayLabel}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
                            {activeDaySlots.map((slot) => (
                              <button
                                key={slot.startIso}
                                type="button"
                                onClick={() => setSelectedSlotIso(slot.startIso)}
                                className={`rounded-lg py-1.5 text-[11px] font-medium border transition-colors ${
                                  selectedSlotIso === slot.startIso
                                    ? "bg-[#8B5CF6] text-white border-[#8B5CF6]"
                                    : "bg-white/[0.04] text-zinc-300 border-white/[0.1] hover:bg-white/[0.08]"
                                }`}
                              >
                                {slot.timeLabel}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {submitError && (
                      <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                        {submitError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !selectedSlotIso}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MessageCircle className="w-4 h-4" />
                      )}
                      {submitting ? "Confirmando agendamento..." : "Confirmar demonstração gratuita"}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
