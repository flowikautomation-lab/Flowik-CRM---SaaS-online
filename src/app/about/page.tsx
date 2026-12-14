import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { AboutPageView } from "@/components/landing/AboutPageView";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "About",
  description: "Learn about FLOWIK's mission, AI architecture, and leadership team.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <AboutPageView />
      </main>
      <FooterSection showCta />
    </div>
  );
}
