"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/provider";

export function Navbar() {
  const { locale, dict } = useI18n();
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const homeLabel = locale === "pt-BR" ? "Início" : locale === "es" ? "Inicio" : "Home";
  const aboutLabel = locale === "pt-BR" ? "Sobre" : locale === "es" ? "Nosotros" : "About";
  const aiLabel = locale === "pt-BR" ? "IA no CRM" : locale === "es" ? "IA en CRM" : "AI CRM";
  const associatesLabel =
    locale === "pt-BR" ? "Associados" : locale === "es" ? "Asociados" : "Associates";
  const demoLabel =
    locale === "pt-BR"
      ? "Agendar demonstração"
      : locale === "es"
      ? "Agendar demo"
      : "Book a demo";

  const openDemoModal = () => {
    setMobileOpen(false);
    window.dispatchEvent(new CustomEvent("flowik:open-demo-modal"));
  };

  const navLinks = [
    { href: "/", label: homeLabel },
    { href: "/features", label: dict.nav.features },
    { href: "/pricing", label: dict.nav.pricing },
    { href: "/about", label: aboutLabel },
    { href: "/ai", label: aiLabel },
    { href: "/associados", label: associatesLabel },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-50 px-3 sm:px-5 pt-3.5 sm:pt-4 pointer-events-none">
      <div className="mx-auto max-w-6xl xl:max-w-[1320px] pointer-events-auto">
        <div
          className={`flex items-center justify-between gap-2 xl:gap-3 h-14 px-3.5 xl:px-5 rounded-full border backdrop-blur-xl backdrop-saturate-150 transition-all duration-300 ${
            scrolled
              ? "bg-[#09090F]/65 border-white/[0.16] shadow-[0_12px_40px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.12)]"
              : "bg-[#0B0B12]/45 border-white/[0.12] shadow-[0_8px_32px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.09)]"
          }`}
        >
          <div className="shrink-0 flex items-center whitespace-nowrap">
            <FlowikLogo href="/" size="sm" />
            <span
              className="hidden sm:block h-5 w-px bg-white/[0.15] mx-2 xl:mx-2.5"
              aria-hidden="true"
            />
            <span
              className="hidden sm:inline-flex items-center gap-1.5 select-none"
              title="Meta Business Partner"
              aria-label="Meta Business Partner"
            >
              <svg
                viewBox="0 0 36 22"
                fill="none"
                className="w-6 h-4 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="metaLoopGradNav" x1="0%" y1="50%" x2="100%" y2="50%">
                    <stop offset="0%" stopColor="#0081FB" />
                    <stop offset="55%" stopColor="#0064E0" />
                    <stop offset="100%" stopColor="#0081FB" />
                  </linearGradient>
                </defs>
                <path
                  d="M4.2 15.6C4.2 11.4 6.9 5.2 11.2 5.2C14.1 5.2 16.2 7.8 18 11.2C19.8 14.6 21.9 17.2 24.8 17.2C29.1 17.2 31.8 11 31.8 6.8C31.8 4.9 30.6 3.8 29 3.8C26.4 3.8 24 6.4 21.8 10.6L20.1 13.8"
                  stroke="url(#metaLoopGradNav)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M31.8 6.8C31.8 11 29.1 17.2 24.8 17.2C21.9 17.2 19.8 14.6 18 11.2C16.2 7.8 14.1 5.2 11.2 5.2C6.9 5.2 4.2 11.4 4.2 15.6C4.2 17.5 5.4 18.6 7 18.6C9.6 18.6 12 16 14.2 11.8L15.9 8.6"
                  stroke="#0081FB"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeOpacity="0.92"
                />
              </svg>
              <span className="flex flex-col leading-none text-left">
                <span className="text-[11px] font-semibold tracking-tight text-white">Meta</span>
                <span className="text-[8px] font-medium tracking-[0.02em] text-zinc-300/90 mt-[1px]">
                  Business Partner
                </span>
              </span>
            </span>
          </div>

          <nav
            className="hidden xl:flex items-center justify-center gap-0.5 2xl:gap-1 min-w-0"
            aria-label="Main navigation"
          >
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap px-2.5 2xl:px-3 py-1.5 rounded-full text-[12.5px] 2xl:text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-white/[0.09] text-white"
                      : "text-zinc-300/85 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden xl:flex items-center gap-1.5 2xl:gap-2 shrink-0 whitespace-nowrap">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={openDemoModal}
              className="px-2.5 2xl:px-3 py-1.5 rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 text-[12px] font-medium text-[#E9D5FF] whitespace-nowrap transition-colors"
            >
              {demoLabel}
            </button>
            <Link
              href="/login"
              className="px-2 py-1.5 text-[12.5px] 2xl:text-[13px] font-medium text-zinc-300 hover:text-white whitespace-nowrap transition-colors"
            >
              {dict.nav.login}
            </Link>
            <Link
              href="/login?trial=1"
              className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-[#09090B] whitespace-nowrap shrink-0 transition-colors"
            >
              <span>{dict.nav.getStarted}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex xl:hidden items-center gap-2 shrink-0">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={openDemoModal}
              className="hidden md:inline-flex items-center rounded-full border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 px-3 py-1.5 text-xs font-medium text-[#E9D5FF] whitespace-nowrap transition-colors"
            >
              {demoLabel}
            </button>
            <Link
              href="/login?trial=1"
              className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white hover:bg-zinc-200 px-3.5 py-1.5 text-xs font-semibold text-[#09090B] whitespace-nowrap transition-colors"
            >
              <span>{dict.nav.getStarted}</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              className="p-2 rounded-full border border-white/[0.12] bg-white/[0.06] backdrop-blur-md text-white/85 hover:text-white transition-colors"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-2 xl:hidden max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-2xl border border-white/[0.16] bg-[#0B0B12]/98 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.85)]"
            >
              <div className="px-4 py-4 space-y-2">
                {navLinks.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`min-h-[44px] flex items-center px-3 py-2 rounded-xl text-sm transition-colors ${
                        active
                          ? "bg-white/[0.09] text-white font-medium"
                          : "text-zinc-300 hover:text-white hover:bg-white/[0.05]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
                <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={openDemoModal}
                    className="w-full text-center py-2.5 rounded-full border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-sm font-medium text-[#E9D5FF] hover:bg-[#8B5CF6]/25 transition-colors"
                  >
                    {demoLabel}
                  </button>
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="w-full text-center py-2.5 rounded-full border border-white/15 bg-white/[0.04] text-sm font-medium text-white hover:bg-white/[0.08] transition-colors"
                  >
                    {dict.nav.login}
                  </Link>
                  <Link
                    href="/login?trial=1"
                    onClick={() => setMobileOpen(false)}
                    className="w-full text-center py-2.5 rounded-full bg-white text-sm font-semibold text-[#09090B] hover:bg-zinc-200 transition-colors"
                  >
                    {dict.nav.getStarted}
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
