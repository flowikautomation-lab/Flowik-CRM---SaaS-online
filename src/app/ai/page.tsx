import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { AiCrmPageView } from "@/components/landing/AiCrmPageView";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "AI-Integrated CRM",
  description:
    "Discover FLOWIK's core differentiator: AI natively built into the CRM pipeline for instant lead qualification, automatic field updates, voice briefs, and guardrailed n8n orchestration.",
  alternates: { canonical: "/ai" },
};

export default function AiCrmPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <AiCrmPageView />
        <IntegrationsStrip />
      </main>
      <FooterSection showCta />
    </div>
  );
}
