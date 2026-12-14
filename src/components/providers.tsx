"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { I18nProvider } from "@/i18n/provider";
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
      <I18nProvider initialLocale={initialLocale}>{children}</I18nProvider>
    </MotionConfig>
  );
}
