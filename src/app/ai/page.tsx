import type { Metadata } from "next";
import { headers } from "next/headers";
import { Navbar } from "@/components/landing/Navbar";
import { AiCrmPageView } from "@/components/landing/AiCrmPageView";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";
import { FooterSection } from "@/components/landing/FooterSection";
import { ConsentGatedOfferPixel } from "@/components/legal/ConsentGatedOfferPixel";

export const metadata: Metadata = {
  title: "AI-Integrated CRM | Convert Leads 24/7",
  description:
    "Answer every lead in under 5 seconds across WhatsApp, SMS, and phone calls. Qualify buyers automatically and let your sales team step in only to close.",
  alternates: { canonical: "/ai" },
};

export default async function AiCrmPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <ConsentGatedOfferPixel
        pixelKey="1fa6ee13f69a48cd94d4fa9018f9edafee47aa29aaac495f9945d139b967f4bd"
        nonce={nonce}
      />
      <Navbar />
      <main>
        <AiCrmPageView />
        <IntegrationsStrip />
      </main>
      <FooterSection showCta />
    </div>
  );
}
