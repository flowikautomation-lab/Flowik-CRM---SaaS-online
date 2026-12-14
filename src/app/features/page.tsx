import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { FeaturesPageView } from "@/components/landing/FeaturesPageView";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore AI omnichannel support, AI voice calls, lead qualification, automated workflows, and multi-tenant CRM in FLOWIK CRM.",
  alternates: { canonical: "/features" },
};

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <FeaturesPageView />
      </main>
      <FooterSection />
    </div>
  );
}
