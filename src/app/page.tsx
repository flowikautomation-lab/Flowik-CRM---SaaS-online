import React from "react";
import { headers } from "next/headers";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";
import { ChemiclyBentoSection } from "@/components/landing/ChemiclyBentoSection";
import { MetricsSection } from "@/components/landing/MetricsSection";
import { PricingSection } from "@/components/landing/PricingSection";
import { TestimonialsSection } from "@/components/landing/TestimonialsSection";
import { FAQSection } from "@/components/landing/FAQSection";
import { FooterSection } from "@/components/landing/FooterSection";

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "FLOWIK CRM",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "An AI-powered omnichannel CRM that turns conversations into customers — uniting WhatsApp, Instagram, Messenger, SMS, Email, and AI Voice Calls.",
    publisher: {
      "@type": "Organization",
      name: "FLOWIK",
    },
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main>
        <HeroSection />
        <IntegrationsStrip />
        <ChemiclyBentoSection />
        <MetricsSection />
        <PricingSection />
        <TestimonialsSection />
        <FAQSection />
      </main>
      <FooterSection />
    </div>
  );
}
