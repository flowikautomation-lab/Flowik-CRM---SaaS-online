import type { Locale } from "@/types/saas";
import { normalizeLocale } from "@/i18n/config";
import { onboardingEn } from "./en";
import { onboardingEs } from "./es";
import { onboardingPtBR, type OnboardingCopy } from "./pt-BR";

const ONBOARDING_DICTIONARIES: Record<Locale, OnboardingCopy> = {
  "pt-BR": onboardingPtBR,
  en: onboardingEn,
  es: onboardingEs,
};

export function getOnboardingCopy(locale?: string | null): OnboardingCopy {
  const normalized = normalizeLocale(locale);
  return ONBOARDING_DICTIONARIES[normalized] ?? onboardingEn;
}

export { onboardingPtBR, onboardingEn, onboardingEs };
export type { OnboardingCopy };
