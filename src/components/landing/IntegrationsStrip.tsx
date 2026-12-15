"use client";

import React from "react";
import { useI18n } from "@/i18n/provider";

function LogoWhatsApp() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12.04 2a9.94 9.94 0 0 0-8.46 15.16L2.4 21.6l4.58-1.16A9.95 9.95 0 1 0 12.04 2Zm0 18.13a8.16 8.16 0 0 1-4.16-1.14l-.3-.18-2.72.69.72-2.65-.19-.31a8.18 8.18 0 1 1 6.65 3.59Zm4.49-6.11c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.79.96-.14.17-.29.19-.54.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.36-1.7c-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.06s.89 2.39 1.01 2.55c.13.17 1.75 2.67 4.24 3.74.59.25 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.66-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.16-.47-.29Z" />
    </svg>
  );
}

function LogoInstagram() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M7.8 2h8.4A5.8 5.8 0 0 1 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8A5.8 5.8 0 0 1 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2Zm0 2A3.8 3.8 0 0 0 4 7.8v8.4A3.8 3.8 0 0 0 7.8 20h8.4a3.8 3.8 0 0 0 3.8-3.8V7.8A3.8 3.8 0 0 0 16.2 4H7.8Zm4.2 3.2A4.8 4.8 0 1 1 7.2 12 4.8 4.8 0 0 1 12 7.2Zm0 2A2.8 2.8 0 1 0 14.8 12 2.8 2.8 0 0 0 12 9.2Zm5.1-3.1a1.1 1.1 0 1 1-1.1 1.1 1.1 1.1 0 0 1 1.1-1.1Z" />
    </svg>
  );
}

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

function LogoOpenAI() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M12 2.5a4.4 4.4 0 0 1 3.8 2.2 4.4 4.4 0 0 1 3.5 5.4 4.4 4.4 0 0 1-1.9 6.1A4.4 4.4 0 0 1 12 21.5a4.4 4.4 0 0 1-3.8-2.2 4.4 4.4 0 0 1-3.5-5.4 4.4 4.4 0 0 1 1.9-6.1A4.4 4.4 0 0 1 12 2.5Zm0 2a2.4 2.4 0 0 0-2.1 1.2l3.8 2.2v4.1l-3.4-2a2.4 2.4 0 0 0 1.7 4.4l3.8-2.2V8.1l-1.9-1.1A2.4 2.4 0 0 0 12 4.5Z" />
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

function LogoHubSpot() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M16.5 8.2V5.8a1.9 1.9 0 1 0-1.8 0v2.4a4.7 4.7 0 0 0-2.3 1.1L7.8 6.4a2.2 2.2 0 1 0-1 1.5l4.4 2.8a4.6 4.6 0 0 0 0 4.6l-1.9 1.9a1.8 1.8 0 1 0 1.3 1.3l1.9-1.9a4.6 4.6 0 1 0 4-8.4Zm-.9 6.6a2.3 2.3 0 1 1 0-4.6 2.3 2.3 0 0 1 0 4.6Z" />
    </svg>
  );
}

function LogoGoogleCloud() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M7.2 18.5h9.9a4.3 4.3 0 0 0 .5-8.57A5.6 5.6 0 0 0 6.7 8.4a4.7 4.7 0 0 0 .5 10.1Zm0-2a2.7 2.7 0 0 1-.2-5.39l.9-.08.2-.88a3.6 3.6 0 0 1 6.95-.34l.3.78.84.12a2.3 2.3 0 0 1-.29 4.79H7.2Z" />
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
      <path
        d="M7 11l3.2-3.1M7 13l3.2 3.1M13.8 7.9L17 11M13.8 16.1L17 13"
        stroke="currentColor"
        strokeWidth="1.8"
      />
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

function LogoResend() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M4 5h10.5a4.5 4.5 0 0 1 1.4 8.78L19.8 19H16l-3.4-4.7H7.5V19H4V5Zm3.5 2.8v3.7h6.6a1.85 1.85 0 1 0 0-3.7H7.5Z" />
    </svg>
  );
}

function LogoSlack() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M6.2 14.5a1.8 1.8 0 1 1-1.8-1.8h1.8v1.8Zm.9 0a1.8 1.8 0 1 1 3.6 0v4.5a1.8 1.8 0 1 1-3.6 0v-4.5Zm2.7-8.3a1.8 1.8 0 1 1 1.8-1.8v1.8H9.8Zm0 .9a1.8 1.8 0 1 1 0 3.6H5.3a1.8 1.8 0 1 1 0-3.6h4.5Zm8 2.4a1.8 1.8 0 1 1 1.8 1.8h-1.8V9.5Zm-.9 0a1.8 1.8 0 1 1-3.6 0V5a1.8 1.8 0 1 1 3.6 0v4.5Zm-2.7 8.3a1.8 1.8 0 1 1-1.8 1.8v-1.8h1.8Zm0-.9a1.8 1.8 0 1 1 0-3.6h4.5a1.8 1.8 0 1 1 0 3.6h-4.5Z" />
    </svg>
  );
}

function LogoCalendly() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M7 3v2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2V3h-2v2H9V3H7Zm12 6H5v10h14V9Zm-3.2 2.2-4.4 4.4-2.2-2.2-1.4 1.4 3.6 3.6 5.8-5.8-1.4-1.4Z" />
    </svg>
  );
}

function LogoZapier() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
      <path d="M11 3h2v6.2l4.4-4.4 1.4 1.4L14.4 10.6H21v2h-6.6l4.4 4.4-1.4 1.4-4.4-4.4V21h-2v-6.6l-4.4 4.4-1.4-1.4 4.4-4.4H3v-2h6.6L5.2 6.6l1.4-1.4 4.4 4.4V3Z" />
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

const TOP_ROW_LOGOS = [
  { name: "WhatsApp", Logo: LogoWhatsApp },
  { name: "Instagram", Logo: LogoInstagram },
  { name: "Twilio", Logo: LogoTwilio },
  { name: "Vapi AI", Logo: LogoVapi },
  { name: "OpenAI", Logo: LogoOpenAI },
  { name: "Stripe", Logo: LogoStripe },
  { name: "HubSpot", Logo: LogoHubSpot },
  { name: "Google Cloud", Logo: LogoGoogleCloud },
];

const BOTTOM_ROW_LOGOS = [
  { name: "Meta", Logo: LogoMeta },
  { name: "n8n Flow", Logo: LogoN8n },
  { name: "Supabase", Logo: LogoSupabase },
  { name: "Resend", Logo: LogoResend },
  { name: "Slack", Logo: LogoSlack },
  { name: "Calendly", Logo: LogoCalendly },
  { name: "Zapier", Logo: LogoZapier },
  { name: "Webhooks", Logo: LogoWebhooks },
];

function MarqueeRow({
  items,
  direction,
}: {
  items: typeof TOP_ROW_LOGOS;
  direction: "right" | "left";
}) {
  const repeated = [...items, ...items];
  const animationClass = direction === "right" ? "animate-marquee-right" : "animate-marquee-left";

  return (
    <div className="overflow-hidden marquee-edge-fade group">
      <div
        className={`flex w-max items-center ${animationClass} group-hover:[animation-play-state:paused]`}
      >
        {repeated.map(({ name, Logo }, idx) => (
          <div
            key={`${name}-${idx}`}
            aria-hidden={idx >= items.length}
            className="shrink-0 px-6 sm:px-8"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.06] bg-white/[0.02] px-4 py-2 text-white/85 hover:text-white hover:border-white/[0.14] hover:bg-white/[0.04] transition-colors select-none">
              <Logo />
              <span className="text-[14px] sm:text-[15px] font-bold tracking-tight whitespace-nowrap">
                {name}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IntegrationsStrip() {
  const { locale } = useI18n();

  const subtitle =
    locale === "pt-BR"
      ? "Infraestrutura confiável para as equipes comerciais mais inovadoras"
      : locale === "es"
      ? "Infraestructura confiable para los equipos comerciales más innovadores"
      : "Trusted by the world\u2019s most innovative teams";

  return (
    <section className="py-16 bg-[#060609] border-t border-white/[0.06] overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center">
        <p className="text-xs text-zinc-500 font-medium">{subtitle}</p>
      </div>

      <div className="mt-9 mx-auto max-w-6xl space-y-4">
        <MarqueeRow items={TOP_ROW_LOGOS} direction="right" />
        <MarqueeRow items={BOTTOM_ROW_LOGOS} direction="left" />
      </div>
    </section>
  );
}
