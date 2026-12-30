"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Settings2, ShieldCheck, X } from "lucide-react";

export const COOKIE_CONSENT_NAME = "flowik_cookie_consent";
export const COOKIE_PREFS_NAME = "flowik_cookie_prefs";

export interface CookiePreferences {
  version: 2;
  essential: true;
  analytics: boolean;
  marketing: boolean;
  updatedAt: string;
}

declare global {
  interface Window {
    flowikSetConsent?: (accepted: boolean, prefs?: CookiePreferences) => void;
    flowikOpenCookieSettings?: () => void;
  }
}

export function readStoredCookiePreferences(): CookiePreferences | null {
  try {
    const raw = window.localStorage.getItem(COOKIE_PREFS_NAME);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
      if (typeof parsed.analytics === "boolean" && typeof parsed.marketing === "boolean") {
        return {
          version: 2,
          essential: true,
          analytics: parsed.analytics,
          marketing: parsed.marketing,
          updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore
  }
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_CONSENT_NAME}=([^;]*)`));
  if (match) {
    const val = decodeURIComponent(match[1]);
    if (val === "all") {
      return {
        version: 2,
        essential: true,
        analytics: true,
        marketing: true,
        updatedAt: new Date().toISOString(),
      };
    }
    if (val === "essential") {
      return {
        version: 2,
        essential: true,
        analytics: false,
        marketing: false,
        updatedAt: new Date().toISOString(),
      };
    }
  }
  return null;
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const existing = readStoredCookiePreferences();
    if (!existing) {
      setVisible(true);
    } else {
      setAnalytics(existing.analytics);
      setMarketing(existing.marketing);
    }

    const handleOpen = () => {
      const current = readStoredCookiePreferences();
      setAnalytics(current?.analytics ?? false);
      setMarketing(current?.marketing ?? false);
      setShowPrefs(true);
      setVisible(true);
    };
    window.flowikOpenCookieSettings = handleOpen;
    window.addEventListener("flowik:open-cookie-settings", handleOpen);
    return () => {
      window.removeEventListener("flowik:open-cookie-settings", handleOpen);
    };
  }, []);

  const persistConsent = (nextAnalytics: boolean, nextMarketing: boolean) => {
    const prefs: CookiePreferences = {
      version: 2,
      essential: true,
      analytics: nextAnalytics,
      marketing: nextMarketing,
      updatedAt: new Date().toISOString(),
    };
    const level: "all" | "essential" = nextAnalytics ? "all" : "essential";
    const maxAge = 60 * 60 * 24 * 180;
    const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";

    document.cookie = `${COOKIE_CONSENT_NAME}=${level}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag}`;
    document.cookie = `${COOKIE_PREFS_NAME}=${encodeURIComponent(
      JSON.stringify({ v: 2, a: nextAnalytics ? 1 : 0, m: nextMarketing ? 1 : 0 })
    )}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag}`;

    try {
      window.localStorage.setItem(COOKIE_CONSENT_NAME, level);
      window.localStorage.setItem(COOKIE_PREFS_NAME, JSON.stringify(prefs));
    } catch {
      // ignore
    }

    // If user rejected analytics, immediately clean any existing offer pixel identifiers
    if (!nextAnalytics) {
      try {
        Object.keys(window.localStorage).forEach((k) => {
          if (k.startsWith("fwk_vid_") || k.startsWith("fwk_attr_")) {
            window.localStorage.removeItem(k);
          }
        });
      } catch {
        // ignore
      }
      try {
        document.cookie.split(";").forEach((c) => {
          const name = c.split("=")[0]?.trim();
          if (name && (name.startsWith("fwk_vid_") || name.startsWith("fwk_attr_"))) {
            document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
          }
        });
      } catch {
        // ignore
      }
    }

    if (typeof window.flowikSetConsent === "function") {
      window.flowikSetConsent(nextAnalytics, prefs);
    }
    window.dispatchEvent(
      new CustomEvent("flowik:cookie-consent", {
        detail: { level, accepted: nextAnalytics, prefs },
      })
    );
    setShowPrefs(false);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Preferências de cookies e privacidade"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-lg z-[70] rounded-2xl border border-white/15 bg-[#0D0E14]/98 backdrop-blur-xl p-5 shadow-2xl"
    >
      <div className="flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
        <div className="space-y-3 flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">Sua privacidade e cookies</h2>
            {showPrefs && (
              <button
                type="button"
                aria-label="Fechar preferências"
                onClick={() => setShowPrefs(false)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs leading-relaxed text-white/80">
            Utilizamos cookies estritamente necessários para segurança e sessão. Nenhum script de
            rastreamento, métrica ou pixel de oferta é carregado antes do seu aceite explícito.
            Consulte nossa{" "}
            <Link href="/privacy" className="underline text-white hover:text-violet-300">
              Política de Privacidade
            </Link>{" "}
            e{" "}
            <Link href="/terms" className="underline text-white hover:text-violet-300">
              Termos de Uso
            </Link>{" "}
            (LGPD / ANPD).
          </p>

          {showPrefs && (
            <div className="space-y-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-white">Estritamente necessários</p>
                  <p className="text-[11px] text-white/60">
                    Autenticação, proteção CSRF, idioma e segurança da sessão.
                  </p>
                </div>
                <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                  Sempre ativo
                </span>
              </div>

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
                <div>
                  <p className="font-semibold text-white">Métricas e rastreamento de funil</p>
                  <p className="text-[11px] text-white/60">
                    Pixel de atribuição de ofertas e análise agregada de navegação.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="w-4 h-4 accent-violet-500 cursor-pointer shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 pt-2 border-t border-white/10 cursor-pointer">
                <div>
                  <p className="font-semibold text-white">Marketing e atribuição de anúncios</p>
                  <p className="text-[11px] text-white/60">
                    Parâmetros de campanha (UTM / Meta Ads) para mensurar resultados.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="w-4 h-4 accent-violet-500 cursor-pointer shrink-0"
                />
              </label>
            </div>
          )}

          {/* ANPD rule: equal visual prominence for Accept and Reject, no dark patterns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => persistConsent(true, true)}
              className="w-full rounded-lg border border-white/25 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-white/90 transition-colors cursor-pointer"
            >
              Aceitar todos
            </button>
            <button
              type="button"
              onClick={() => persistConsent(false, false)}
              className="w-full rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              Rejeitar não essenciais
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            {showPrefs ? (
              <button
                type="button"
                onClick={() => persistConsent(analytics, marketing)}
                className="text-[11px] font-semibold text-violet-300 hover:text-violet-200 underline underline-offset-2 cursor-pointer"
              >
                Salvar minhas preferências
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPrefs(true)}
                className="inline-flex items-center gap-1.5 text-[11px] text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Configurar preferências</span>
              </button>
            )}
            <span className="text-[10.5px] text-white/50">Você pode alterar quando quiser</span>
          </div>
        </div>
      </div>
    </div>
  );
}
