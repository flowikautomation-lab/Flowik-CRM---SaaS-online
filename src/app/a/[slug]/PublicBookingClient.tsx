"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Clock, Loader2 } from "lucide-react";

export interface PublicBookingConfig {
  slug: string;
  titulo: string;
  descricao: string | null;
  duracao_minutos: number;
  dias_semana: number[];
  accent_color: string;
  primary_color?: string;
  bg_color?: string;
  company_name: string;
  logo_url?: string | null;
  footer_text?: string;
  button_label?: string;
}

const WEEKDAY_NAMES = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function buildNextDays(allowedDays: number[], count = 14): Array<{ iso: string; label: string; weekday: string }> {
  const result: Array<{ iso: string; label: string; weekday: string }> = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  let attempts = 0;
  while (result.length < count && attempts < 45) {
    attempts += 1;
    if (allowedDays.includes(d.getDay())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      result.push({
        iso: `${yyyy}-${mm}-${dd}`,
        label: `${dd}/${mm}`,
        weekday: WEEKDAY_NAMES[d.getDay()],
      });
    }
    d.setDate(d.getDate() + 1);
  }
  return result;
}

export function PublicBookingClient({ config }: { config: PublicBookingConfig }) {
  const days = useMemo(() => buildNextDays(config.dias_semana, 12), [config.dias_semana]);
  const [selectedDate, setSelectedDate] = useState(days[0]?.iso || "");
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedTime, setSelectedTime] = useState("");
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [notas, setNotas] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{ date: string; time: string } | null>(null);

  useEffect(() => {
    if (!selectedDate) return;
    let active = true;
    setLoadingSlots(true);
    setSelectedTime("");
    setError(null);
    fetch(`/api/booking/${encodeURIComponent(config.slug)}/slots?date=${encodeURIComponent(selectedDate)}`)
      .then((r) => r.json())
      .then((json: { slots?: string[]; error?: string }) => {
        if (!active) return;
        setSlots(Array.isArray(json.slots) ? json.slots : []);
      })
      .catch(() => {
        if (active) setSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [config.slug, selectedDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate || !selectedTime) {
      setError("Escolha uma data e um horário disponível.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/booking/${encodeURIComponent(config.slug)}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          time: selectedTime,
          nome,
          telefone,
          email: email.trim(),
          notas: notas.trim(),
          _hp: honeypot,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "Não foi possível confirmar o agendamento.");
        return;
      }
      setConfirmed({ date: selectedDate, time: selectedTime });
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmed) {
    const brDate = confirmed.date.split("-").reverse().join("/");
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: config.bg_color || "#f8fafc" }}>
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          {config.logo_url && (
            <img src={config.logo_url} alt={config.company_name} className="mx-auto w-14 h-14 rounded-xl object-contain bg-white border border-slate-200 p-1" />
          )}
          <div
            className="mx-auto w-14 h-14 rounded-full flex items-center justify-center text-white"
            style={{ backgroundColor: config.accent_color }}
          >
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Agendamento confirmado!</h1>
          <p className="text-sm text-slate-600">
            <strong>{config.titulo}</strong> com {config.company_name} em{" "}
            <strong>{brDate}</strong> às <strong>{confirmed.time}</strong> ({config.duracao_minutos} min).
          </p>
          <p className="text-xs text-slate-500">
            Você receberá a confirmação e o lembrete pelo WhatsApp informado.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-10 px-4" style={{ backgroundColor: config.bg_color || "#f8fafc" }}>
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div
          className="px-6 py-5 text-white flex items-center gap-4"
          style={{ backgroundColor: config.primary_color || config.accent_color }}
        >
          {config.logo_url && (
            <img
              src={config.logo_url}
              alt={config.company_name}
              className="w-12 h-12 rounded-xl object-contain bg-white p-1 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="text-xs font-medium opacity-90">{config.company_name}</p>
            <h1 className="text-2xl font-semibold mt-0.5 truncate">{config.titulo}</h1>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs opacity-95">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {config.duracao_minutos} minutos
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                Horário de Brasília (GMT-3)
              </span>
            </div>
            {config.descricao && (
              <p className="text-sm opacity-90 mt-2">{config.descricao}</p>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              1. Escolha o dia
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {days.map((d) => {
                const active = d.iso === selectedDate;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setSelectedDate(d.iso)}
                    className={`rounded-xl border px-2.5 py-2.5 text-center transition-colors cursor-pointer ${
                      active
                        ? "border-transparent text-white font-semibold"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                    style={active ? { backgroundColor: config.accent_color } : undefined}
                  >
                    <div className="text-[11px] opacity-80">{d.weekday}</div>
                    <div className="text-sm tabular-nums">{d.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block text-sm font-semibold text-slate-800">
              2. Escolha o horário
            </label>
            {loadingSlots ? (
              <div className="flex items-center gap-2 text-sm text-slate-500 py-3">
                <Loader2 className="w-4 h-4 animate-spin" />
                Buscando horários disponíveis...
              </div>
            ) : slots.length === 0 ? (
              <p className="text-sm text-slate-500 py-2">
                Sem horários disponíveis nesta data. Selecione outro dia acima.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {slots.map((time) => {
                  const active = time === selectedTime;
                  return (
                    <button
                      key={time}
                      type="button"
                      onClick={() => setSelectedTime(time)}
                      className={`rounded-lg border px-3 py-2 text-sm tabular-nums transition-colors cursor-pointer ${
                        active
                          ? "border-transparent text-white font-semibold"
                          : "border-slate-200 text-slate-700 hover:border-slate-400"
                      }`}
                      style={active ? { backgroundColor: config.accent_color } : undefined}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <label className="block text-sm font-semibold text-slate-800">
              3. Seus dados para confirmação
            </label>
            <input
              type="text"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Seu nome completo"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              <input
                type="tel"
                required
                placeholder="Seu WhatsApp com DDD"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
            <input
              type="email"
              placeholder="Seu e-mail (opcional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <textarea
              rows={2}
              placeholder="Alguma observação ou assunto da reunião? (opcional)"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !selectedTime}
            className="w-full h-11 rounded-xl text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-opacity disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: config.accent_color }}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {config.button_label || "Confirmar agendamento"}
          </button>

          <p className="text-center text-[11px] text-slate-400">
            {config.footer_text || "Agendamento inteligente via Flowik CRM"}
          </p>
        </form>
      </div>
    </div>
  );
}
