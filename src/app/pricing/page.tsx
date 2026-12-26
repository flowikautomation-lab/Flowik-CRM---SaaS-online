import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { PricingSection } from "@/components/landing/PricingSection";
import { FAQSection } from "@/components/landing/FAQSection";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Compare FLOWIK CRM monthly subscription plans: Starter, Professional, and Business.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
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
