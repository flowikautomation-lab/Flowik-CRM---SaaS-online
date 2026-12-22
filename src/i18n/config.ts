import type { Locale, SupportedCurrency } from "@/types/saas";

export const DEFAULT_LOCALE: Locale = "en";

export const SUPPORTED_LOCALES: readonly Locale[] = ["en", "es", "pt-BR"] as const;

export const LOCALE_COOKIE_NAME = "flowik_locale";

export interface LocaleMeta {
  code: Locale;
  label: string;
  nativeLabel: string;
  htmlLang: string;
  hreflang: string;
  defaultCurrency: SupportedCurrency;
  intlLocale: string;
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: {
    code: "en",
    label: "English",
    nativeLabel: "English",
    htmlLang: "en",
    hreflang: "en",
    defaultCurrency: "USD",
    intlLocale: "en-US",
  },
  es: {
    code: "es",
    label: "Spanish",
    nativeLabel: "Español",
    htmlLang: "es",
    hreflang: "es",
    defaultCurrency: "EUR",
    intlLocale: "es-ES",
  },
  "pt-BR": {
    code: "pt-BR",
    label: "Portuguese (Brazil)",
    nativeLabel: "Português",
    htmlLang: "pt-BR",
    hreflang: "pt-BR",
    defaultCurrency: "BRL",
    intlLocale: "pt-BR",
  },
};

export function getCurrencyForLocale(locale: Locale): SupportedCurrency {
  return LOCALE_META[locale]?.defaultCurrency ?? "USD";
}

export function isValidLocale(value: string | null | undefined): value is Locale {
  if (!value) return false;
  return SUPPORTED_LOCALES.includes(value as Locale);
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (!value) return DEFAULT_LOCALE;
  if (isValidLocale(value)) return value;
  const lower = value.toLowerCase();
  if (lower.startsWith("pt")) return "pt-BR";
  if (lower.startsWith("es")) return "es";
  return DEFAULT_LOCALE;
}

const PORTUGUESE_COUNTRIES = new Set(["BR", "PT", "AO", "MZ", "CV", "GW", "ST", "TL"]);
const SPANISH_COUNTRIES = new Set([
  "ES", "MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "CU", "BO",
  "DO", "HN", "PY", "SV", "NI", "CR", "PA", "UY", "PR", "GQ",
]);

/**
 * Maps an ISO 3166-1 alpha-2 country code (e.g. from Cloudflare `cf-ipcountry`
 * or Vercel `x-vercel-ip-country`) to the corresponding Flowik CRM locale.
 */
export function detectLocaleFromCountry(countryCode: string | null | undefined): Locale | null {
  if (!countryCode) return null;
  const code = countryCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return null;
  if (PORTUGUESE_COUNTRIES.has(code)) return "pt-BR";
  if (SPANISH_COUNTRIES.has(code)) return "es";
  return "en";
}

export function detectLocaleFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const parts = header.split(",");
  for (const part of parts) {
    const tag = part.split(";")[0]?.trim().toLowerCase() ?? "";
    if (tag.startsWith("pt")) return "pt-BR";
    if (tag.startsWith("es")) return "es";
    if (tag.startsWith("en")) return "en";
  }
  return DEFAULT_LOCALE;
}

/**
 * Resolves the visitor's initial locale in strict priority order:
 * 1. Explicit `?lang=` query parameter
 * 2. Saved `flowik_locale` cookie (explicit user preference)
 * 3. Geo country header (`cf-ipcountry` / `x-vercel-ip-country`)
 * 4. `Accept-Language` browser header
 * 5. Default locale (`en`)
 */
export function resolveInitialLocale(params: {
  queryLang?: string | null;
  cookieLocale?: string | null;
  countryCode?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (params.queryLang) return normalizeLocale(params.queryLang);
  if (params.cookieLocale && isValidLocale(params.cookieLocale)) {
    return params.cookieLocale;
  }
  const fromCountry = detectLocaleFromCountry(params.countryCode);
  if (fromCountry) return fromCountry;
  if (params.acceptLanguage) return detectLocaleFromAcceptLanguage(params.acceptLanguage);
  return DEFAULT_LOCALE;
}

/**
 * Formats a currency amount using locale-aware Intl.NumberFormat.
 * When `amount` is null, returns null.
 */
export function formatCurrency(
  amount: number | null,
  currency: string = "USD",
  locale: Locale = "en"
): string | null {
  if (amount === null || Number.isNaN(amount)) return null;
  const intlLocale = LOCALE_META[locale]?.intlLocale ?? "en-US";
  try {
    return new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency: currency.toUpperCase(),
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency.toUpperCase()} ${amount}`;
  }
}

export function formatNumber(value: number, locale: Locale = "en"): string {
  const intlLocale = LOCALE_META[locale]?.intlLocale ?? "en-US";
  return new Intl.NumberFormat(intlLocale).format(value);
}
