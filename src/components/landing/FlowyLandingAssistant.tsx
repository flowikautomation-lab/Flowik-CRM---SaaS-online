"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  Send,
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

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestedAction?: {
    type: "navigate" | "open_demo";
    label: string;
    href?: string;
  } | null;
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

const STARTER_PROMPTS = [
  "Como o Agente de IA atende no WhatsApp e Instagram?",
  "Quais planos existem e como funcionam os 3 dias grátis?",
  "Como funciona o Programa de Associados 20% + 5%?",
];

export function FlowyLandingAssistant() {
  const pathname = usePathname() || "/";
  const prefersReducedMotion = useReducedMotion();
  const visible = isPublicMarketingPath(pathname);

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<"chat" | "demo">("chat");

  // Live AI chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading]);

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

  if (!visible) return null;

  const sendChatMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/public/flowy-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        suggestedAction?: ChatMessage["suggestedAction"];
      };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            data.reply ||
            data.error ||
            "Posso tirar dúvidas sobre o Flowik CRM ou agendar sua demonstração gratuita.",
          suggestedAction: data.suggestedAction ?? null,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            "Tive uma oscilação momentânea. Você pode tentar novamente ou clicar em Agendar demonstração.",
          suggestedAction: { type: "open_demo", label: "Agendar demonstração" },
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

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
          "Agendamento confirmado! Enviamos uma mensagem no seu WhatsApp e um dos nossos assessores entrará em contato em até 12h.",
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
          <span className="text-[10px] text-zinc-400">Dúvidas ou Agendar</span>
        </span>
      </motion.button>

      {/* Right-Side Chat Drawer (default) with proportional half-screen expand toggle */}
      <AnimatePresence>
        {open && (
          <>
            {expanded && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setExpanded(false)}
                className="fixed inset-0 z-[68] bg-black/45 backdrop-blur-[2px]"
              />
            )}
            <motion.aside
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 24, y: 12 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 20, y: 10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={
                expanded
                  ? "fixed right-3 sm:right-5 bottom-4 z-[70] w-[calc(100vw-1.5rem)] sm:w-[min(680px,52vw)] h-[min(720px,84vh)] rounded-3xl border border-white/[0.14] bg-[#0B0B12]/98 backdrop-blur-2xl text-white shadow-[0_28px_90px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
                  : "fixed right-3 sm:right-5 bottom-4 z-[70] w-[calc(100vw-1.5rem)] sm:w-[400px] h-[min(580px,82vh)] rounded-2xl border border-white/[0.14] bg-[#0B0B12]/95 backdrop-blur-2xl text-white shadow-[0_24px_70px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
              }
            >
              {/* Clean Top Bar (no mascot boxed inside) */}
              <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <h2 className="text-sm font-semibold text-white truncate">Flowy AI</h2>
                  <span className="text-[10px] font-medium text-zinc-400 hidden sm:inline">
                    Assistente Flowik
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    aria-label={expanded ? "Reduzir painel" : "Expandir painel"}
                    title={expanded ? "Voltar ao tamanho compacto" : "Expandir painel"}
                    className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  >
                    {expanded ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setExpanded(false);
                    }}
                    aria-label="Fechar assistente"
                    className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Minimal Mode Switcher */}
              <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setTab("chat")}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === "chat"
                      ? "bg-white text-[#09090B]"
                      : "bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Tirar dúvidas
                </button>
                <button
                  type="button"
                  onClick={() => setTab("demo")}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === "demo"
                      ? "bg-[#8B5CF6] text-white"
                      : "bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]"
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Agendar demonstração
                </button>
              </div>

              {/* Body */}
              {tab === "chat" ? (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                    {messages.length === 0 ? (
                      <div className={`mx-auto ${expanded ? "max-w-2xl py-8" : "py-2"} space-y-5`}>
                        {/* Mascot FREE outside any box, just like CRM Assistant */}
                        <div className="flex items-center justify-between gap-3">
                          <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B5FD]">
                              Powered by Flowy AI
                            </span>
                            <h3 className="text-lg font-semibold text-white leading-snug">
                              Como posso te ajudar hoje?
                            </h3>
                            <p className="text-xs text-zinc-400 leading-relaxed">
                              Pergunte sobre o Agente de IA, planos, Meta Ads ou Programa de
                              Associados.
                            </p>
                          </div>
                          <img
                            src="/images/flowy/flowy-assistant.png"
                            alt="Flowy AI"
                            className={`${
                              expanded ? "w-32 h-32" : "w-24 h-24"
                            } object-contain shrink-0 drop-shadow-[0_12px_28px_rgba(139,92,246,0.35)]`}
                          />
                        </div>

                        <div className="space-y-2">
                          {STARTER_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => void sendChatMessage(prompt)}
                              className="w-full text-left rounded-xl border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/[0.18] px-3.5 py-2.5 text-xs text-zinc-200 transition-colors flex items-center justify-between gap-2"
                            >
                              <span>{prompt}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={`space-y-3 ${expanded ? "mx-auto max-w-2xl" : ""}`}>
                        {messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed space-y-2 ${
                                msg.role === "user"
                                  ? "bg-[#7C3AED] text-white"
                                  : "bg-white/[0.05] border border-white/[0.09] text-zinc-100"
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{msg.content}</p>
                              {msg.suggestedAction && (
                                <div className="pt-1">
                                  {msg.suggestedAction.type === "open_demo" ? (
                                    <button
                                      type="button"
                                      onClick={() => setTab("demo")}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                                    >
                                      <Calendar className="w-3 h-3" />
                                      {msg.suggestedAction.label}
                                    </button>
                                  ) : msg.suggestedAction.href ? (
                                    <Link
                                      href={msg.suggestedAction.href}
                                      onClick={() => {
                                        setOpen(false);
                                        setExpanded(false);
                                      }}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                                    >
                                      <span>{msg.suggestedAction.label}</span>
                                      <ArrowRight className="w-3 h-3" />
                                    </Link>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                        {chatLoading && (
                          <div className="flex justify-start">
                            <div className="inline-flex items-center gap-2 rounded-2xl bg-white/[0.05] border border-white/[0.09] px-3.5 py-2.5 text-xs text-zinc-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A78BFA]" />
                              Flowy está respondendo...
                            </div>
                          </div>
                        )}
                        <div ref={chatEndRef} />
                      </div>
                    )}
                  </div>

                  {/* Clean Chat Input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendChatMessage(draft);
                    }}
                    className="p-3 border-t border-white/[0.08]"
                  >
                    <div
                      className={`flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 focus-within:border-[#8B5CF6] ${
                        expanded ? "mx-auto max-w-2xl" : ""
                      }`}
                    >
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="Pergunte qualquer coisa ao Flowy AI..."
                        className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={chatLoading || !draft.trim()}
                        aria-label="Enviar mensagem"
                        className="p-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 disabled:opacity-40 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </form>
                </div>
              ) : bookedInfo ? (
                <div className="flex-1 overflow-y-auto px-5 py-8 text-center space-y-4">
                  <img
                    src="/images/flowy/flowy-success.png"
                    alt="Agendamento confirmado"
                    className="w-28 h-28 object-contain mx-auto"
                  />
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Reunião confirmada
                  </div>
                  <h3 className="text-lg font-semibold text-white">Tudo certo! Nos vemos em breve</h3>
                  {bookedInfo.scheduledLabel && (
                    <p className="text-xs font-medium text-[#C4B5FD]">{bookedInfo.scheduledLabel}</p>
                  )}
                  <p className="text-xs text-zinc-300 max-w-sm mx-auto leading-relaxed">
                    {bookedInfo.message}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        setExpanded(false);
                      }}
                      className="rounded-xl bg-white text-[#09090B] hover:bg-zinc-200 px-5 py-2 text-xs font-semibold transition-colors"
                    >
                      Fechar
                    </button>
                    <Link
                      href="/login?trial=1"
                      onClick={() => {
                        setOpen(false);
                        setExpanded(false);
                      }}
                      className="rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-medium text-white transition-colors"
                    >
                      Criar conta grátis
                    </Link>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleBook}
                  className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5"
                >
                  <div className={`space-y-3.5 ${expanded ? "mx-auto max-w-xl" : ""}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        <span className="text-[11px] font-medium text-zinc-300">E-mail</span>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@empresa.com"
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </label>
                    </div>

                    <div className="space-y-1">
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

                    <div className="space-y-1">
                      <span className="text-[11px] font-medium text-zinc-300">Nicho *</span>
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

                    <div className="space-y-1">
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
                        className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                      />
                    </div>

                    <div className="space-y-2 rounded-xl border border-white/[0.09] bg-white/[0.02] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
                          Data e horário disponíveis (BRT)
                        </span>
                        {slotsLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
                      </div>

                      {slotsError && <p className="text-[11px] text-rose-300">{slotsError}</p>}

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
                          <div className="grid grid-cols-4 gap-1.5">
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
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-50 px-4 py-2.5 text-xs font-semibold text-[#09090B] transition-colors"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <MessageCircle className="w-4 h-4" />
                      )}
                      {submitting ? "Confirmando..." : "Confirmar demonstração gratuita"}
                    </button>
                  </div>
                </form>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
