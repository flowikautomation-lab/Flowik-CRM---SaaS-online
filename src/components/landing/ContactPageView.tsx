"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/provider";

export function ContactPageView() {
  const { locale } = useI18n();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const copy =
    locale === "pt-BR"
      ? {
          title: "Fale com a equipe FLOWIK",
          subtitle: "Dúvidas sobre planos, implantação ou integrações? Nosso time está pronto para ajudar!",
          firstName: "Nome",
          lastName: "Sobrenome",
          email: "Email",
          phone: "Telefone",
          message: "Mensagem",
          placeholderMsg: "Deixe sua mensagem...",
          submit: "Enviar mensagem",
          sentTitle: "Mensagem registrada!",
          sentBody:
            "Obrigado pelo contato. Caso prefira atendimento imediato, envie para contact@flowik.com.",
          policyPrefix: "Ao enviar este formulário, você concorda com nossa ",
          policyLink: "política de privacidade.",
        }
      : locale === "es"
      ? {
          title: "Ponte en contacto con nosotros",
          subtitle: "¿Tienes preguntas o necesitas ayuda? ¡Nuestro equipo está listo para ayudarte!",
          firstName: "Nombre",
          lastName: "Apellido",
          email: "Email",
          phone: "Teléfono",
          message: "Mensaje",
          placeholderMsg: "Déjanos un mensaje...",
          submit: "Enviar mensaje",
          sentTitle: "¡Mensaje registrado!",
          sentBody:
            "Gracias por escribirnos. También puedes contactarnos directamente en contact@flowik.com.",
          policyPrefix: "Al enviar este formulario aceptas nuestra ",
          policyLink: "política de privacidad.",
        }
      : {
          title: "Get in Touch with Us",
          subtitle: "Have questions or need assistance? Our team is here to help!",
          firstName: "First name",
          lastName: "Last name",
          email: "Email",
          phone: "Phone number",
          message: "Message",
          placeholderMsg: "Leave us a message...",
          submit: "Send message",
          sentTitle: "Message received!",
          sentBody:
            "Thank you for reaching out. You can also email us directly at contact@flowik.com.",
          policyPrefix: "By submitting this form you agree to our friendly ",
          policyLink: "privacy policy.",
        };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <section className="relative py-20 sm:py-28 bg-[#060609] chemicly-spotlight overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-12 h-[340px] chemicly-dot-halo pointer-events-none" />

      <div className="relative mx-auto max-w-md px-4 sm:px-6">
        <div className="text-center mb-10">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {copy.title}
          </h1>
          <p className="mt-3 text-sm text-zinc-400">{copy.subtitle}</p>
        </div>

        {submitted ? (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <h2 className="text-base font-semibold text-white">{copy.sentTitle}</h2>
            <p className="text-xs text-zinc-300 leading-relaxed">{copy.sentBody}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {copy.firstName}
                </label>
                <input
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder={copy.firstName}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  {copy.lastName}
                </label>
                <input
                  type="text"
                  required
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={copy.lastName}
                  className="w-full rounded-lg border border-white/[0.10] bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">{copy.email}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg border border-white/[0.10] bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">{copy.phone}</label>
              <div className="flex items-center rounded-lg border border-white/[0.10] bg-[#141419] focus-within:border-[#8B5CF6]">
                <span className="inline-flex items-center gap-1 pl-3 pr-2 text-xs text-zinc-400 border-r border-white/[0.08] py-2.5">
                  <ChevronDown className="w-3.5 h-3.5" />
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="w-full bg-transparent px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                {copy.message}
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={copy.placeholderMsg}
                className="w-full rounded-lg border border-white/[0.10] bg-[#141419] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#8B5CF6] focus:outline-none resize-none"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-zinc-200 py-2.5 px-4 text-sm font-semibold text-[#09090B] transition-colors cursor-pointer"
            >
              <span>{copy.submit}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <p className="text-center text-[11px] text-zinc-500">
              {copy.policyPrefix}
              <Link href="/privacy" className="underline hover:text-white">
                {copy.policyLink}
              </Link>
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
