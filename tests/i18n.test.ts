import { describe, it, expect } from "vitest";
import { en } from "@/i18n/dictionaries/en";
import { es } from "@/i18n/dictionaries/es";
import { ptBR } from "@/i18n/dictionaries/pt-BR";
import { formatCurrency, normalizeLocale } from "@/i18n";

function collectKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    return [prefix];
  }
  return Object.entries(obj).flatMap(([key, val]) =>
    collectKeys(val, prefix ? `${prefix}.${key}` : key)
  );
}

describe("Internationalization (en, es, pt-BR)", () => {
  it("has 100% key parity across en, es, and pt-BR dictionaries", () => {
    const enKeys = collectKeys(en).sort();
    const esKeys = collectKeys(es).sort();
    const ptKeys = collectKeys(ptBR).sort();

    expect(esKeys).toEqual(enKeys);
    expect(ptKeys).toEqual(enKeys);
  });

  it("normalizes locale variants cleanly", () => {
    expect(normalizeLocale("en-US")).toBe("en");
    expect(normalizeLocale("es-MX")).toBe("es");
    expect(normalizeLocale("pt")).toBe("pt-BR");
    expect(normalizeLocale("pt-BR")).toBe("pt-BR");
    expect(normalizeLocale(undefined)).toBe("en");
  });

  it("formats currency without inventing prices for null values", () => {
    expect(formatCurrency(null, "USD", "en")).toBeNull();
    expect(formatCurrency(99, "USD", "en")).toContain("99");
    expect(formatCurrency(249, "BRL", "pt-BR")).toContain("249");
  });
});
