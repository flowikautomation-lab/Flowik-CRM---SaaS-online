import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { ContactPageView } from "@/components/landing/ContactPageView";
import { IntegrationsStrip } from "@/components/landing/IntegrationsStrip";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the FLOWIK CRM team for enterprise demos and integrations.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <ContactPageView />
        <IntegrationsStrip />
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
