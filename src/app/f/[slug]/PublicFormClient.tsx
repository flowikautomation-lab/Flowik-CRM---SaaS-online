"use client";

import React, { useState } from "react";

export interface PublicFormField {
  id: string;
  name: string;
  label: string;
  type: "text" | "tel" | "email" | "textarea" | "select";
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface PublicFormConfig {
  slug: string;
  title: string;
  subtitle: string | null;
  button_label: string;
  success_message: string;
  accent_color: string;
  background_style: "light" | "dark" | "gradient";
  card_style: "elevated" | "bordered" | "minimal";
  fields: PublicFormField[];
}

export function PublicFormClient({ form }: { form: PublicFormConfig }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hp, setHp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isDark = form.background_style === "dark";
  const bgClass =
    form.background_style === "dark"
      ? "bg-[#09090B] text-zinc-100"
      : form.background_style === "gradient"
        ? "bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 text-slate-900"
        : "bg-[#F8FAFC] text-slate-900";

  const cardClass =
    form.card_style === "minimal"
      ? isDark
        ? "bg-transparent"
        : "bg-transparent"
      : form.card_style === "bordered"
        ? isDark
          ? "bg-zinc-900/90 border border-zinc-800"
          : "bg-white border border-slate-200"
        : isDark
          ? "bg-zinc-900 border border-zinc-800 shadow-2xl"
          : "bg-white border border-slate-200/80 shadow-xl shadow-slate-900/5";

  const inputClass = isDark
    ? "w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2"
    : "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const res = await fetch(`/api/forms/${encodeURIComponent(form.slug)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          _hp: hp,
          utm_source: params.get("utm_source"),
          utm_campaign: params.get("utm_campaign"),
          page_url: window.location.href,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        successMessage?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || "Não foi possível enviar o formulário.");
        return;
      }
      setSubmittedMessage(json.successMessage || form.success_message);
    } catch {
      setError("Erro de conexão ao enviar. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 ${bgClass}`}>
      <div className={`w-full max-w-lg rounded-2xl p-6 sm:p-8 ${cardClass}`}>
        {submittedMessage ? (
          <div className="text-center py-6 space-y-4">
            <div
              className="mx-auto w-12 h-12 rounded-full flex items-center justify-center text-white text-xl font-bold"
              style={{ backgroundColor: form.accent_color || "#2563EB" }}
            >
              ✓
            </div>
            <h1 className="text-xl font-bold">{form.title}</h1>
            <p className={`text-sm leading-relaxed ${isDark ? "text-zinc-300" : "text-slate-600"}`}>
              {submittedMessage}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <header className="space-y-1.5 mb-2">
              <h1 className="text-2xl font-bold tracking-tight">{form.title}</h1>
              {form.subtitle && (
                <p className={`text-sm leading-relaxed ${isDark ? "text-zinc-400" : "text-slate-600"}`}>
                  {form.subtitle}
                </p>
              )}
            </header>

            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={hp}
              onChange={(e) => setHp(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            {form.fields.map((field) => (
              <div key={field.id} className="space-y-1.5">
                <label
                  htmlFor={`f-${field.id}`}
                  className={`block text-xs font-semibold ${isDark ? "text-zinc-300" : "text-slate-700"}`}
                >
                  {field.label}
                  {field.required && <span className="text-rose-500 ml-0.5">*</span>}
                </label>

                {field.type === "textarea" ? (
                  <textarea
                    id={`f-${field.id}`}
                    rows={3}
                    required={field.required}
                    placeholder={field.placeholder || ""}
                    value={answers[field.name] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className={inputClass}
                  />
                ) : field.type === "select" ? (
                  <select
                    id={`f-${field.id}`}
                    required={field.required}
                    value={answers[field.name] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className={inputClass}
                  >
                    <option value="">Selecione...</option>
                    {(field.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`f-${field.id}`}
                    type={field.type}
                    required={field.required}
                    placeholder={field.placeholder || ""}
                    value={answers[field.name] || ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [field.name]: e.target.value }))
                    }
                    className={inputClass}
                  />
                )}
              </div>
            ))}

            {error && (
              <p className="text-xs font-medium text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl py-3 px-4 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: form.accent_color || "#2563EB" }}
            >
              {submitting ? "Enviando..." : form.button_label || "Enviar"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
