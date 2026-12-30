import React, { Suspense } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Navbar } from "@/components/landing/Navbar";
import { PricingSection } from "@/components/landing/PricingSection";
import { FAQSection } from "@/components/landing/FAQSection";
import { FooterSection } from "@/components/landing/FooterSection";
import { ConsentGatedOfferPixel } from "@/components/legal/ConsentGatedOfferPixel";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Compare FLOWIK CRM monthly subscription plans: Starter, Professional, and Business.",
  alternates: { canonical: "/pricing" },
};

export default async function PricingPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
      <ConsentGatedOfferPixel
        pixelKey="1fa6ee13f69a48cd94d4fa9018f9edafee47aa29aaac495f9945d139b967f4bd"
        nonce={nonce}
      />
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <Navbar />
      <main className="relative">
        <Suspense fallback={<div className="pt-32 pb-24" />}>
          <PricingSection showBillingToggle showComparisonTable showIncludedStrip standalone />
        </Suspense>
        <FAQSection />
      </main>
      <FooterSection showCta />
    </div>
  );
}
