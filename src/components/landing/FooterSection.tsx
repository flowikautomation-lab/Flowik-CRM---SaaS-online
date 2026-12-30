"use client";

import React from "react";
import Link from "next/link";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/provider";

function XTwitterIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

export function FooterSection({ showCta = true }: { showCta?: boolean }) {
  const { locale, dict } = useI18n();

  const labels =
    locale === "pt-BR"
      ? {
          home: "Início",
          about: "Sobre",
          careers: "Carreiras",
          blog: "Blog",
          integrations: "Integrações",
          aiCrm: "IA no CRM",
          secondaryAiCta: "Conhecer IA no CRM",
          privacy: "Privacidade",
          terms: "Termos",
        }
      : locale === "es"
      ? {
          home: "Inicio",
          about: "Nosotros",
          careers: "Carreras",
          blog: "Blog",
          integrations: "Integraciones",
          aiCrm: "IA en CRM",
          secondaryAiCta: "Explorar IA en CRM",
          privacy: "Privacidad",
          terms: "Términos",
        }
      : {
          home: "Home",
          about: "About us",
          careers: "Careers",
          blog: "Blog",
          integrations: "Integrations",
          aiCrm: "AI CRM",
          secondaryAiCta: "Explore AI CRM",
          privacy: "Privacy Policy",
          terms: "Terms of Service",
        };

  return (
    <>
      {showCta && (
        <section className="py-24 border-t border-white/[0.06] bg-[#060609] relative overflow-hidden">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="relative rounded-3xl border border-[#8B5CF6]/30 bg-gradient-to-b from-[#4C1D95]/45 via-[#1C1033]/55 to-[#09090D] px-5 py-12 sm:px-12 sm:py-20 text-center overflow-hidden shadow-[0_24px_90px_-18px_rgba(124,58,237,0.42)]">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C4B5FD]/80 to-transparent" />
              <div className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[720px] max-w-[95%] h-[300px] rounded-full bg-gradient-to-b from-[#A855F7]/65 via-[#7C3AED]/35 to-transparent blur-3xl" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#8B5CF6]/15 via-transparent to-[#060609]/80" />

              <div className="relative mx-auto max-w-2xl">
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
                  {dict.finalCta.title}
                </h2>
                <p className="mt-4 text-sm sm:text-base text-zinc-300 max-w-xl mx-auto leading-relaxed">
                  {dict.finalCta.subtitle}
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                  <Link
                    href="/pricing"
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-white hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#09090B] transition-colors shadow-lg"
                  >
                    {dict.finalCta.primaryCta}
                  </Link>
                  <Link
                    href="/ai"
                    className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-white/[0.16] bg-white/[0.06] hover:bg-white/[0.12] backdrop-blur-md px-6 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors"
                  >
                    {labels.secondaryAiCta}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <footer className="border-t border-white/[0.08] bg-[#060609] py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col items-center text-center gap-7">
          {/* Row 1: 4 Monochrome Social Icons */}
          <div className="flex items-center gap-4 text-white/85">
            <Link href="/blog" aria-label={labels.blog} title={labels.blog} className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:text-white transition-colors">
              <XTwitterIcon className="w-4 h-4" />
            </Link>
            <Link href="/integrations" aria-label={labels.integrations} title={labels.integrations} className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:text-white transition-colors">
              <GithubIcon className="w-4 h-4" />
            </Link>
            <a
              href="mailto:support@flowik.online"
              aria-label="Enviar e-mail para suporte Flowik"
              title="support@flowik.online"
              className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:text-white transition-colors"
            >
              <LinkedinIcon className="w-4 h-4" />
            </a>
            <Link href="/ai" aria-label={labels.aiCrm} title={labels.aiCrm} className="min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md hover:text-white transition-colors">
              <DiscordIcon className="w-4 h-4" />
            </Link>
          </div>

          {/* Row 2: Single-row Footer Nav Links */}
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-zinc-400">
            <Link href="/" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.home}
            </Link>
            <Link href="/features" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {dict.nav.features}
            </Link>
            <Link href="/about" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.about}
            </Link>
            <Link href="/careers" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.careers}
            </Link>
            <Link href="/blog" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.blog}
            </Link>
            <Link href="/pricing" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {dict.nav.pricing}
            </Link>
            <Link href="/integrations" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.integrations}
            </Link>
            <Link href="/ai" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {labels.aiCrm}
            </Link>
            <Link href="/associados" className="min-h-[24px] inline-flex items-center hover:text-white transition-colors">
              {locale === "pt-BR" ? "Associados" : locale === "es" ? "Asociados" : "Associates"}
            </Link>
          </nav>

          {/* Row 3: Brand + Language Selector */}
          <div className="flex flex-wrap items-center justify-center gap-4">
            <FlowikLogo href="/" size="sm" />
            <LanguageSelector compact />
          </div>

          {/* Row 4: Copyright + Legal */}
          <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-zinc-600">
            <span>
              © {new Date().getFullYear()} {dict.footer.companyName}, Inc. {dict.footer.rights}
            </span>
            <span>•</span>
            <Link href="/privacy" className="hover:text-zinc-400 transition-colors">
              {labels.privacy}
            </Link>
            <span>•</span>
            <Link href="/terms" className="hover:text-zinc-400 transition-colors">
              {labels.terms}
            </Link>
            <span>•</span>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("flowik:open-cookie-settings"))}
              className="hover:text-zinc-400 transition-colors cursor-pointer"
            >
              {locale === "pt-BR"
                ? "Preferências de cookies"
                : locale === "es"
                ? "Preferencias de cookies"
                : "Cookie preferences"}
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
