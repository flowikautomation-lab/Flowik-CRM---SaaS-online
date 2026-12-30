"use client";

import { useCallback, useEffect, useRef } from "react";
import { useReportWebVitals } from "next/web-vitals";

/**
 * Reports real Core Web Vitals (`CLS`, `LCP`, `INP`, `FCP`, `TTFB`) from `/onboarding`
 * at most once per metric name per mount (prevents 429 rate-limit loops on re-renders).
 */
export function OnboardingWebVitals({ qualityTier }: { qualityTier: string }) {
  const sentMetrics = useRef(new Set<string>());
  const qualityTierRef = useRef(qualityTier);

  useEffect(() => {
    qualityTierRef.current = qualityTier;
  }, [qualityTier]);

  const handleMetric = useCallback(
    (metric: { name: string; value: number; rating?: string }) => {
      if (!["CLS", "LCP", "INP", "FCP", "TTFB"].includes(metric.name)) {
        return;
      }
      if (sentMetrics.current.has(metric.name)) return;
      sentMetrics.current.add(metric.name);

      const payload = JSON.stringify({
        eventName: "web_vital_recorded",
        qualityTier: qualityTierRef.current,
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
    },
    []
  );

  useReportWebVitals(handleMetric);

  return null;
}
