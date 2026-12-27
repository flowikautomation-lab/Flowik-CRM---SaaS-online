"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "@/i18n/provider";
import { CookieBanner } from "@/components/legal/CookieBanner";
import { FlowyLandingAssistant } from "@/components/landing/FlowyLandingAssistant";
import type { Locale } from "@/types/saas";

export function AppProviders({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider initialLocale={initialLocale}>
        {children}
        <FlowyLandingAssistant />
        <CookieBanner />
      </I18nProvider>
    </MotionConfig>
  );
}
