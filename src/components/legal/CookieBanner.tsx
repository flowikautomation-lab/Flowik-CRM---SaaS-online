"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

const COOKIE_CONSENT_NAME = "flowik_cookie_consent";

declare global {
  interface Window {
    flowikSetConsent?: (accepted: boolean) => void;
  }
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const hasCookie = document.cookie
      .split(";")
      .some((c) => c.trim().startsWith(`${COOKIE_CONSENT_NAME}=`));
    let hasStorage = false;
    try {
      hasStorage = Boolean(window.localStorage.getItem(COOKIE_CONSENT_NAME));
    } catch {
      // ignore
    }
    if (!hasCookie && !hasStorage) {
      setVisible(true);
    }
  }, []);

  const acceptConsent = (level: "essential" | "all") => {
    const maxAge = 60 * 60 * 24 * 180;
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENT_NAME}=${level}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag}`;
    try {
      window.localStorage.setItem(COOKIE_CONSENT_NAME, level);
    } catch {
      // ignore
    }
    if (typeof window.flowikSetConsent === "function") {
      window.flowikSetConsent(level === "all");
    }
    window.dispatchEvent(
      new CustomEvent("flowik:cookie-consent", { detail: { level, accepted: level === "all" } })
    );
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Preferências de cookies e privacidade"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-2xl border border-white/15 bg-[#0D0E14]/95 backdrop-blur-xl p-4 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
        <div className="space-y-2.5">
          <p className="text-xs leading-relaxed text-white/80">
            Usamos cookies estritamente necessários em httpOnly para proteger sua sessão e, somente se você aceitar, métricas de navegação conforme nossos{" "}
            <Link href="/terms" className="underline text-white hover:text-violet-300">
              Termos
            </Link>{" "}
            e{" "}
            <Link href="/privacy" className="underline text-white hover:text-violet-300">
              Política de Privacidade
            </Link>{" "}
            (LGPD / RGPD).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => acceptConsent("all")}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-white/90 transition-colors cursor-pointer"
            >
              Aceitar cookies e termos
            </button>
            <button
              type="button"
              onClick={() => acceptConsent("essential")}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Apenas essenciais
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
