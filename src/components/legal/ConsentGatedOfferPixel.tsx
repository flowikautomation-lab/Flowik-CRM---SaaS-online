"use client";

import { useEffect } from "react";
import { readStoredCookiePreferences } from "@/components/legal/CookieBanner";

const SCRIPT_ID = "flowik-consent-gated-offer-pixel";

/**
 * Strictly opt-in loader for the Flowik Offer tracking pixel.
 * Never requests, injects, or executes pixel.js until the visitor explicitly
 * accepts analytics/funnel cookies via the ANPD-compliant CookieBanner.
 */
export function ConsentGatedOfferPixel({
  pixelKey,
  nonce,
}: {
  pixelKey: string;
  nonce?: string;
}) {
  useEffect(() => {
    const mountPixel = () => {
      if (document.getElementById(SCRIPT_ID)) return;
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.async = true;
      if (nonce) script.nonce = nonce;
      script.setAttribute("data-require-consent", "true");
      script.src = `/api/offers/pixel.js?key=${encodeURIComponent(pixelKey)}`;
      document.head.appendChild(script);
    };

    const unmountPixel = () => {
      const existing = document.getElementById(SCRIPT_ID);
      if (existing?.parentNode) existing.parentNode.removeChild(existing);
      if (typeof window.flowikSetConsent === "function") {
        window.flowikSetConsent(false);
      }
    };

    const initial = readStoredCookiePreferences();
    if (initial?.analytics) {
      mountPixel();
    }

    const onConsentChange = (ev: Event) => {
      const detail = (ev as CustomEvent<{ accepted?: boolean; prefs?: { analytics?: boolean } }>)
        .detail;
      const granted = Boolean(detail?.prefs?.analytics ?? detail?.accepted);
      if (granted) {
        mountPixel();
      } else {
        unmountPixel();
      }
    };

    window.addEventListener("flowik:cookie-consent", onConsentChange);
    return () => {
      window.removeEventListener("flowik:cookie-consent", onConsentChange);
    };
  }, [pixelKey, nonce]);

  return null;
}
