"use client";

import React from "react";
import { motion } from "framer-motion";
import { useI18n } from "@/i18n/provider";

function LogoTwilio() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 17.4A7.4 7.4 0 1 1 19.4 12 7.4 7.4 0 0 1 12 19.4ZM9.3 8.1a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Zm5.4 0a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Zm-5.4 5.4a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Zm5.4 0a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Z" />
    </svg>
  );
}

function LogoVapi() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M4 5h3.5l4.5 10.5L16.5 5H20l-6.4 14h-3.2L4 5Z" />
    </svg>
  );
}

function LogoResend() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M4 5h10.5a4.5 4.5 0 0 1 1.4 8.78L19.8 19H16l-3.4-4.7H7.5V19H4V5Zm3.5 2.8v3.7h6.6a1.85 1.85 0 1 0 0-3.7H7.5Z" />
    </svg>
  );
}

function LogoMeta() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M7.2 6.5c-2.6 0-4.7 2.5-4.7 5.8 0 3.1 1.8 5.2 4.1 5.2 1.8 0 3.1-1 4.9-3.9l.5-.8.5.8c1.8 2.9 3.1 3.9 4.9 3.9 2.3 0 4.1-2.1 4.1-5.2 0-3.3-2.1-5.8-4.7-5.8-1.9 0-3.3 1.2-4.8 3.6-1.5-2.4-2.9-3.6-4.8-3.6Zm0 2.5c1 0 1.9.8 3.2 2.8l.4.6-.4.7c-1.3 2-2.2 2.8-3.2 2.8-1.2 0-2.1-1.2-2.1-3.1 0-2 1-3.8 2.1-3.8Zm9.6 0c1.1 0 2.1 1.8 2.1 3.8 0 1.9-.9 3.1-2.1 3.1-1 0-1.9-.8-3.2-2.8l-.4-.7.4-.6c1.3-2 2.2-2.8 3.2-2.8Z" />
    </svg>
  );
}

function LogoN8n() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <circle cx="5" cy="12" r="2.5" />
      <circle cx="12" cy="6.5" r="2.5" />
      <circle cx="12" cy="17.5" r="2.5" />
      <circle cx="19" cy="12" r="2.5" />
      <path d="M7 11l3.2-3.1M7 13l3.2 3.1M13.8 7.9L17 11M13.8 16.1L17 13" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function LogoSupabase() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M13.3 21.1c-.5.6-1.5.3-1.5-.5v-7.2H5.6c-1 0-1.6-1.2-.9-2L12.7 2.9c.5-.6 1.5-.3 1.5.5v7.2h6.2c1 0 1.6 1.2.9 2l-8 8.5Z" />
    </svg>
  );
}

function LogoStripe() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M4 7.5 20 4v4.2L4 11.7V7.5Zm0 6.8 16-3.5V15L4 18.5v-4.2Z" />
    </svg>
  );
}

function LogoWebhooks() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 3a3.5 3.5 0 0 1 3.32 4.6l-1.9-1.1a1.5 1.5 0 1 0-2.84 0L6.8 13.06a3.5 3.5 0 1 1-1.73-1l3.78-6.54A3.5 3.5 0 0 1 12 3Zm6.5 9.5a3.5 3.5 0 1 1-2.5 5.95H8.5v-2h7.5a1.5 1.5 0 1 0 1.06-2.56l1.44-1.39Z" />
    </svg>
  );
}

const ECOSYSTEM_LOGOS = [
  { name: "Twilio", Logo: LogoTwilio },
  { name: "Vapi AI", Logo: LogoVapi },
  { name: "Resend", Logo: LogoResend },
  { name: "Meta", Logo: LogoMeta },
  { name: "n8n Flow", Logo: LogoN8n },
  { name: "Supabase", Logo: LogoSupabase },
  { name: "Stripe", Logo: LogoStripe },
  { name: "Webhooks", Logo: LogoWebhooks },
];

export function IntegrationsStrip() {
  const { locale } = useI18n();

  const subtitle =
    locale === "pt-BR"
      ? "Infraestrutura confiável para as equipes comerciais mais inovadoras"
      : locale === "es"
      ? "Infraestructura confiable para los equipos comerciales más innovadores"
      : "Trusted by the world\u2019s most innovative teams";

  return (
    <section className="py-16 bg-[#060609] border-t border-white/[0.06]">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 text-center">
        <p className="text-xs text-zinc-500 font-medium">{subtitle}</p>

        <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-x-10 gap-y-8 items-center justify-items-center">
          {ECOSYSTEM_LOGOS.map(({ name, Logo }, idx) => (
            <motion.div
              key={name}
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.3, delay: idx * 0.04 }}
              className="inline-flex items-center gap-2.5 text-white/90 hover:text-white transition-colors select-none"
            >
              <Logo />
              <span className="text-[15px] font-bold tracking-tight">{name}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
