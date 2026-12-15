"use client";

import { useRef } from "react";
import { useReportWebVitals } from "next/web-vitals";

/**
 * Reports real Core Web Vitals (`CLS`, `LCP`, `INP`, `FCP`, `TTFB`) from `/onboarding`
 * non-blockingly using `keepalive: true`.
 */
export function OnboardingWebVitals({ qualityTier }: { qualityTier: string }) {
  const sentKeys = useRef(new Set<string>());

  useReportWebVitals((metric) => {
    const key = `${metric.name}:${metric.id}`;
    if (sentKeys.current.has(key)) return;
    sentKeys.current.add(key);

    if (!["CLS", "LCP", "INP", "FCP", "TTFB"].includes(metric.name)) {
      return;
    }

    const payload = JSON.stringify({
      eventName: "web_vital_recorded",
      qualityTier,
      metadata: {
        name: metric.name,
        value: metric.value,
        rating: metric.rating,
      },
    });

    void fetch("/api/onboarding/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  });

  return null;
}
