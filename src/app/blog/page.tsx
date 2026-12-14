import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { BlogPageView } from "@/components/landing/BlogPageView";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "AI insights, omnichannel CRM playbooks, and product updates from the FLOWIK team.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <Navbar />
      <main className="pt-16">
        <BlogPageView />
      </main>
      <FooterSection showCta />
    </div>
  );
}
