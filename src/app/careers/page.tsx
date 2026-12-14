import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { CareersPageView } from "@/components/landing/CareersPageView";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Careers",
  description: "Explore open engineering, design, and AI roles at FLOWIK.",
  alternates: { canonical: "/careers" },
};

export default function CareersPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <CareersPageView />
      </main>
      <FooterSection showCta />
    </div>
  );
}
