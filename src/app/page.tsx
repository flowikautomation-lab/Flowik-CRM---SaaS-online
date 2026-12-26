import React, { Suspense } from "react";
import dynamic from "next/dynamic";
import { headers } from "next/headers";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSection } from "@/components/landing/HeroSection";
import { ChannelsShowcaseSection } from "@/components/landing/ChannelsShowcaseSection";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";

const ChemiclyBentoSection = dynamic(() =>
  import("@/components/landing/ChemiclyBentoSection").then((m) => m.ChemiclyBentoSection)
);
const MetricsSection = dynamic(() =>
  import("@/components/landing/MetricsSection").then((m) => m.MetricsSection)
);
const PricingSection = dynamic(() =>
  import("@/components/landing/PricingSection").then((m) => m.PricingSection)
);
const TestimonialsSection = dynamic(() =>
  import("@/components/landing/TestimonialsSection").then((m) => m.TestimonialsSection)
);
const FAQSection = dynamic(() =>
  import("@/components/landing/FAQSection").then((m) => m.FAQSection)
);
const FooterSection = dynamic(() =>
  import("@/components/landing/FooterSection").then((m) => m.FooterSection)
);

export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "FLOWIK CRM",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: "https://flowik.online",
    description:
      "CRM com Inteligência Artificial para WhatsApp: agentes autônomos, qualificação de leads, pipeline comercial, fluxos automatizados, agenda integrada e gestão de equipes em ambiente multi-tenant.",
    publisher: {
      "@type": "Organization",
      name: "FLOWIK",
    },
  };

  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <script
        async
        nonce={nonce}
        src="https://flowik.online/api/offers/pixel.js?key=1fa6ee13f69a48cd94d4fa9018f9edafee47aa29aaac495f9945d139b967f4bd"
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main>
        <HeroSection />
        <ChannelsShowcaseSection />
        <IntegrationsStrip />
        <ChemiclyBentoSection />
        <MetricsSection />
        <Suspense fallback={<div className="py-24 bg-[#060609]" />}>
          <PricingSection />
        </Suspense>
        <TestimonialsSection />
        <FAQSection />
      </main>
      <FooterSection />
    </div>
  );
}
