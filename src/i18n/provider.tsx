"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Locale } from "@/types/saas";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE_NAME,
  LOCALE_META,
  getDictionary,
  normalizeLocale,
  type Dictionary,
} from "./index";

const MANUAL_LOCALE_KEY = "flowik_locale_manual";

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
  setLocale: (nextLocale: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  initialLocale?: Locale;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>(normalizeLocale(initialLocale));

  useEffect(() => {
    try {
      // Explicit ?lang= query param always wins
      const params = new URLSearchParams(window.location.search);
      const queryLang = params.get("lang");
      if (queryLang) {
        const normalized = normalizeLocale(queryLang);
        setLocaleState(normalized);
        window.localStorage.setItem(LOCALE_COOKIE_NAME, normalized);
        window.localStorage.setItem(MANUAL_LOCALE_KEY, "1");
        document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(normalized)}; path=/; max-age=31536000; SameSite=Lax`;
        return;
      }

      // Only override server's geo-detected locale if the user explicitly chose a language before
      const isManual = window.localStorage.getItem(MANUAL_LOCALE_KEY) === "1";
      if (isManual) {
        const stored = window.localStorage.getItem(LOCALE_COOKIE_NAME);
        if (stored) {
          const normalized = normalizeLocale(stored);
          if (normalized !== locale) {
            setLocaleState(normalized);
          }
        }
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = LOCALE_META[locale].htmlLang;
  }, [locale]);

  const setLocale = useCallback((nextLocale: Locale) => {
    const normalized = normalizeLocale(nextLocale);
    setLocaleState(normalized);
    try {
      window.localStorage.setItem(LOCALE_COOKIE_NAME, normalized);
      window.localStorage.setItem(MANUAL_LOCALE_KEY, "1");
      document.cookie = `${LOCALE_COOKIE_NAME}=${encodeURIComponent(normalized)}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore storage/cookie errors
    }
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      dict: getDictionary(locale),
      setLocale,
    }),
    [locale, setLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within an I18nProvider");
  }
  return ctx;
}
