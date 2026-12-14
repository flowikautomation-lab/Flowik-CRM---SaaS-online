import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { IntegrationsPageView } from "@/components/landing/IntegrationsPageView";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Integrations",
  description:
    "Connect WhatsApp, Instagram, Messenger, Twilio SMS, Vapi AI Voice, n8n, Resend, Stripe, and Supabase in FLOWIK CRM.",
  alternates: { canonical: "/integrations" },
};

export default function IntegrationsPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <IntegrationsPageView />
      </main>
      <FooterSection />
    </div>
  );
}
