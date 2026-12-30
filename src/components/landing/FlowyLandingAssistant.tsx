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

const THINKING_PHASES = [
  "Pensando na melhor resposta...",
  "Consultando recursos do Flowik CRM...",
  "Escrevendo sua resposta...",
];

function AnimatedRevealTitle({ text, className }: { text: string; className?: string }) {
  const prefersReduced = useReducedMotion();
  const words = text.split(" ");
  if (prefersReduced) {
    return <h3 className={className}>{text}</h3>;
  }
  return (
    <h3 className={className}>
      {words.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 8, filter: "blur(3px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.28, delay: idx * 0.045, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block mr-1.5"
        >
          {word}
        </motion.span>
      ))}
    </h3>
  );
}

export function FlowyLandingAssistant() {
  const pathname = usePathname() || "/";
  const prefersReducedMotion = useReducedMotion();
  const visible = isPublicMarketingPath(pathname);

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [tab, setTab] = useState<"chat" | "demo">("chat");

  // Live AI chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [thinkingStep, setThinkingStep] = useState(0);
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

  // Listen to global "Agendar demonstração" navbar trigger -> opens FULLSCREEN modal
  useEffect(() => {
    if (!visible) return;
    const onOpenDemo = () => {
      setTab("demo");
      setBookedInfo(null);
      setSubmitError(null);
      setFullscreen(true);
      setExpanded(false);
      setOpen(true);
    };
    window.addEventListener("flowik:open-demo-modal", onOpenDemo);
    return () => window.removeEventListener("flowik:open-demo-modal", onOpenDemo);
  }, [visible]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading, thinkingStep]);

  // Cycle thinking phases while waiting for AI reply
  useEffect(() => {
    if (!chatLoading) {
      setThinkingStep(0);
      return;
    }
    const interval = window.setInterval(() => {
      setThinkingStep((prev) => (prev + 1) % THINKING_PHASES.length);
    }, 950);
    return () => window.clearInterval(interval);
  }, [chatLoading]);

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
      const [res] = await Promise.all([
        fetch("/api/public/flowy-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: clean,
            history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          }),
        }),
        // Brief natural thinking beat so the thinking/typing bubbles are smoothly visible
        new Promise((resolve) => window.setTimeout(resolve, 650)),
      ]);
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

  const closePanel = () => {
    setOpen(false);
    setExpanded(false);
    setFullscreen(false);
  };

  const containerClasses = fullscreen
    ? "fixed inset-3 sm:inset-6 z-[70] rounded-3xl border border-white/[0.14] bg-[#0B0B12] text-white shadow-[0_32px_100px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
    : expanded
      ? "fixed right-3 sm:right-5 bottom-4 z-[70] w-[calc(100vw-1.5rem)] sm:w-[min(640px,calc(100vw-2.5rem))] h-[min(720px,84vh)] rounded-3xl border border-white/[0.14] bg-[#0B0B12]/98 backdrop-blur-2xl text-white shadow-[0_28px_90px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
      : "fixed right-3 sm:right-5 bottom-4 z-[70] w-[calc(100vw-1.5rem)] sm:w-[400px] h-[min(580px,82vh)] rounded-2xl border border-white/[0.14] bg-[#0B0B12]/95 backdrop-blur-2xl text-white shadow-[0_24px_70px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden";

  return (
    <>
      {/* Floating Mascot-Only Launcher Bubble (zero text, proportional circular AI assistant bubble) */}
      <motion.button
        type="button"
        onClick={() => {
          setTab("chat");
          setFullscreen(false);
          setOpen(true);
        }}
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.85, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
        transition={{ duration: 0.3 }}
        aria-label="Abrir Assistente Flowy AI"
        title="Falar com Flowy AI"
        className="fixed bottom-5 right-5 z-[60] group w-16 h-16 rounded-full border border-[#8B5CF6]/45 bg-[#0D0D16]/95 hover:bg-[#141424] flex items-center justify-center shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_28px_rgba(139,92,246,0.28)] backdrop-blur-xl transition-colors cursor-pointer"
      >
        <img
          src="/images/flowy/flowy-assistant.png"
          alt="Flowy AI"
          className="w-12 h-12 object-contain drop-shadow-[0_6px_14px_rgba(139,92,246,0.5)] group-hover:-translate-y-0.5 transition-transform"
        />
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0D0D16] animate-pulse"
        />
      </motion.button>

      {/* Assistant Drawer (Right) / Half-Screen / Fullscreen Modal (from Navbar "Agendar demonstração") */}
      <AnimatePresence>
        {open && (
          <>
            {(expanded || fullscreen) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={closePanel}
                className="fixed inset-0 z-[68] bg-black/55 backdrop-blur-sm"
              />
            )}
            <motion.aside
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : fullscreen
                    ? { opacity: 0, scale: 0.97, y: 12 }
                    : { opacity: 0, x: 24, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : fullscreen
                    ? { opacity: 0, scale: 0.97, y: 10 }
                    : { opacity: 0, x: 20, y: 10 }
              }
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className={containerClasses}
            >
              {/* Clean Top Bar */}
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
                    onClick={() => {
                      if (fullscreen) {
                        setFullscreen(false);
                        setExpanded(false);
                      } else {
                        setExpanded((v) => !v);
                      }
                    }}
                    aria-label={expanded || fullscreen ? "Reduzir painel" : "Expandir painel"}
                    title={expanded || fullscreen ? "Voltar ao tamanho compacto" : "Expandir painel"}
                    className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    {expanded || fullscreen ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={closePanel}
                    aria-label="Fechar assistente"
                    className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setTab("chat")}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
                  <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]">
                    {messages.length === 0 ? (
                      <div
                        className={`mx-auto ${expanded || fullscreen ? "max-w-2xl py-8" : "py-2"} space-y-5`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B5FD]">
                              Powered by Flowy AI
                            </span>
                            <AnimatedRevealTitle
                              text="Como posso te ajudar hoje?"
                              className="text-lg font-semibold text-white leading-snug"
                            />
                            <p className="text-xs text-zinc-400 leading-relaxed">
                              Pergunte sobre o Agente de IA, planos, Meta Ads ou Programa de
                              Associados.
                            </p>
                          </div>
                          <img
                            src="/images/flowy/flowy-assistant.png"
                            alt="Flowy AI"
                            className={`${
                              expanded || fullscreen ? "w-32 h-32" : "w-24 h-24"
                            } object-contain shrink-0 drop-shadow-[0_12px_28px_rgba(139,92,246,0.35)]`}
                          />
                        </div>

                        <div className="space-y-2">
                          {STARTER_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => void sendChatMessage(prompt)}
                              className="w-full text-left rounded-xl border border-white/[0.09] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/[0.18] px-3.5 py-2.5 text-xs text-zinc-200 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <span>{prompt}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className={`space-y-3.5 ${expanded || fullscreen ? "mx-auto max-w-2xl" : ""}`}>
                        {messages.map((msg) => (
                          <motion.div
                            key={msg.id}
                            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                            className={`flex items-end gap-2 ${
                              msg.role === "user" ? "justify-end" : "justify-start"
                            }`}
                          >
                            {msg.role === "assistant" && (
                              <img
                                src="/images/flowy/flowy-assistant.png"
                                alt="Flowy AI"
                                className="w-9 h-9 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(139,92,246,0.4)]"
                              />
                            )}
                            <div
                              className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed space-y-2 ${
                                msg.role === "user"
                                  ? "bg-[#7C3AED] text-white rounded-br-sm"
                                  : "bg-white/[0.06] border border-white/[0.1] text-zinc-100 rounded-bl-sm"
                              }`}
                            >
                              <p className="whitespace-pre-wrap">{msg.content}</p>
                              {msg.suggestedAction && (
                                <div className="pt-1">
                                  {msg.suggestedAction.type === "open_demo" ? (
                                    <button
                                      type="button"
                                      onClick={() => setTab("demo")}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer"
                                    >
                                      <Calendar className="w-3 h-3" />
                                      {msg.suggestedAction.label}
                                    </button>
                                  ) : msg.suggestedAction.href ? (
                                    <Link
                                      href={msg.suggestedAction.href}
                                      onClick={closePanel}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                                    >
                                      <span>{msg.suggestedAction.label}</span>
                                      <ArrowRight className="w-3 h-3" />
                                    </Link>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        ))}

                        {/* Animated Thinking / Typing Bubbles with Flowy Avatar */}
                        {chatLoading && (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-end gap-2 justify-start"
                          >
                            <motion.img
                              src="/images/flowy/flowy-help.png"
                              alt="Flowy pensando"
                              animate={prefersReducedMotion ? undefined : { y: [0, -3, 0] }}
                              transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                              className="w-9 h-9 object-contain shrink-0"
                            />
                            <div className="space-y-1.5">
                              <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-white/[0.06] border border-[#8B5CF6]/30 px-3.5 py-2 text-xs text-[#C4B5FD]">
                                <span className="flex items-center gap-1">
                                  {[0, 1, 2].map((dot) => (
                                    <motion.span
                                      key={dot}
                                      animate={
                                        prefersReducedMotion
                                          ? undefined
                                          : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }
                                      }
                                      transition={{
                                        duration: 0.85,
                                        repeat: Infinity,
                                        delay: dot * 0.16,
                                      }}
                                      className="w-1.5 h-1.5 rounded-full bg-[#A78BFA]"
                                    />
                                  ))}
                                </span>
                                <AnimatePresence mode="wait">
                                  <motion.span
                                    key={thinkingStep}
                                    initial={{ opacity: 0, y: 4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    transition={{ duration: 0.2 }}
                                    className="text-[11.5px] font-medium"
                                  >
                                    {THINKING_PHASES[thinkingStep]}
                                  </motion.span>
                                </AnimatePresence>
                              </div>
                            </div>
                          </motion.div>
                        )}
                        <div ref={chatEndRef} />
                      </div>
                    )}
                  </div>

                  {/* Chat Input */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void sendChatMessage(draft);
                    }}
                    className="p-3 border-t border-white/[0.08]"
                  >
                    <div
                      className={`flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 focus-within:border-[#8B5CF6] ${
                        expanded || fullscreen ? "mx-auto max-w-2xl" : ""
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
                        className="p-1.5 rounded-lg bg-white text-[#09090B] hover:bg-zinc-200 disabled:opacity-40 transition-colors cursor-pointer"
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
                  <AnimatedRevealTitle
                    text="Tudo certo! Nos vemos em breve"
                    className="text-lg font-semibold text-white"
                  />
                  {bookedInfo.scheduledLabel && (
                    <p className="text-xs font-medium text-[#C4B5FD]">{bookedInfo.scheduledLabel}</p>
                  )}
                  <p className="text-xs text-zinc-300 max-w-sm mx-auto leading-relaxed">
                    {bookedInfo.message}
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={closePanel}
                      className="rounded-xl bg-white text-[#09090B] hover:bg-zinc-200 px-5 py-2 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Fechar
                    </button>
                    <Link
                      href="/login?trial=1"
                      onClick={closePanel}
                      className="rounded-xl border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] px-4 py-2 text-xs font-medium text-white transition-colors"
                    >
                      Criar conta grátis
                    </Link>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleBook}
                  className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]"
                >
                  <div
                    className={`space-y-4 ${
                      fullscreen ? "mx-auto max-w-3xl" : expanded ? "mx-auto max-w-xl" : ""
                    }`}
                  >
                    {/* Animated Intro Header with Flowy */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3 }}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.09] bg-white/[0.03] p-4"
                    >
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C4B5FD]">
                          <Sparkles className="w-3 h-3" />
                          Demonstração personalizada · 100% gratuita
                        </span>
                        <AnimatedRevealTitle
                          text="Vamos agendar sua demonstração ao vivo"
                          className="text-base sm:text-xl font-semibold text-white leading-snug"
                        />
                        <p className="text-xs text-zinc-400">
                          Escolha o melhor horário na agenda real e receba a confirmação no
                          WhatsApp.
                        </p>
                      </div>
                      <img
                        src="/images/flowy/flowy-tour.png"
                        alt="Flowy AI"
                        className="w-16 h-16 sm:w-20 sm:h-20 object-contain shrink-0 hidden sm:block"
                      />
                    </motion.div>

                    {/* Step 1: Seus dados */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.08 }}
                      className="space-y-2.5"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        1 · Seus dados de contato
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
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
                    </motion.div>

                    {/* Step 2: Perfil e dor */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.14 }}
                      className="space-y-3"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        2 · Sobre sua operação
                      </p>
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-zinc-300">Sua função *</span>
                        <div className="flex flex-wrap gap-1.5">
                          {ROLE_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setRole(opt)}
                              className={`rounded-full px-3 py-1 text-[11px] border transition-colors cursor-pointer ${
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

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-zinc-300">Nicho *</span>
                        <div className="flex flex-wrap gap-1.5">
                          {NICHE_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setNiche(opt)}
                              className={`rounded-full px-3 py-1 text-[11px] border transition-colors cursor-pointer ${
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

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-medium text-zinc-300">
                          Principal desafio que quer resolver *
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {PAIN_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setPainPoint(opt)}
                              className={`rounded-full px-3 py-1 text-[11px] border transition-colors cursor-pointer ${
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
                          aria-label="Descreva o principal desafio que quer resolver"
                          placeholder="Descreva brevemente seu principal desafio comercial ou de atendimento..."
                          value={painPoint}
                          onChange={(e) => setPainPoint(e.target.value)}
                          className="w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#8B5CF6]"
                        />
                      </div>
                    </motion.div>

                    {/* Step 3: Data e horário */}
                    <motion.div
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.2 }}
                      className="space-y-2.5 rounded-2xl border border-white/[0.09] bg-white/[0.02] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[#A78BFA]" />
                          3 · Escolha data e horário disponíveis (BRT)
                        </span>
                        {slotsLoading && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />
                        )}
                      </div>

                      {slotsError && <p className="text-[11px] text-rose-300">{slotsError}</p>}

                      {groupedDates.length > 0 && (
                        <>
                          <div className="flex gap-1.5 overflow-x-auto pb-1.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.16)_transparent]">
                            {groupedDates.map((group) => (
                              <button
                                key={group.dateKey}
                                type="button"
                                onClick={() => {
                                  setSelectedDateKey(group.dateKey);
                                  if (group.slots[0]) setSelectedSlotIso(group.slots[0].startIso);
                                }}
                                className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                                  selectedDateKey === group.dateKey
                                    ? "bg-white text-[#09090B] border-white"
                                    : "bg-white/[0.04] text-zinc-300 border-white/[0.1] hover:bg-white/[0.08]"
                                }`}
                              >
                                {group.dayLabel}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                            {activeDaySlots.map((slot) => (
                              <button
                                key={slot.startIso}
                                type="button"
                                onClick={() => setSelectedSlotIso(slot.startIso)}
                                className={`rounded-xl py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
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
                    </motion.div>

                    {submitError && (
                      <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                        {submitError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !selectedSlotIso}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-50 px-4 py-3 text-xs font-semibold text-[#09090B] transition-colors cursor-pointer"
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
