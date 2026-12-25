import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { AiCrmPageView } from "@/components/landing/AiCrmPageView";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "AI-Integrated CRM | Convert Leads 24/7",
  description:
    "Answer every lead in under 5 seconds across WhatsApp, SMS, and phone calls. Qualify buyers automatically and let your sales team step in only to close.",
  alternates: { canonical: "/ai" },
};

export default function AiCrmPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main>
        <AiCrmPageView />
        <IntegrationsStrip />
      </main>
      <FooterSection showCta />
    </div>
  );
}
