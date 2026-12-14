import type { Locale } from "@/types/saas";
import { DEFAULT_LOCALE, normalizeLocale } from "./config";
import { en, type Dictionary } from "./dictionaries/en";
import { es } from "./dictionaries/es";
import { ptBR } from "./dictionaries/pt-BR";

const DICTIONARIES: Record<Locale, Dictionary> = {
  en,
  es,
  "pt-BR": ptBR,
};

export function getDictionary(locale?: string | null): Dictionary {
  const normalized = normalizeLocale(locale ?? DEFAULT_LOCALE);
  return DICTIONARIES[normalized] ?? en;
}

export * from "./config";
export type { Dictionary };
