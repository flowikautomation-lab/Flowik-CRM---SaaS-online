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
    nativeLabel: "Português (BR)",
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
