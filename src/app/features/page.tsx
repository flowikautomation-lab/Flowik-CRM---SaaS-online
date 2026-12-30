import type { Metadata } from "next";
import { headers } from "next/headers";
import { Navbar } from "@/components/landing/Navbar";
import { FeaturesPageView } from "@/components/landing/FeaturesPageView";
import { FooterSection } from "@/components/landing/FooterSection";
import { ConsentGatedOfferPixel } from "@/components/legal/ConsentGatedOfferPixel";

export const metadata: Metadata = {
  title: "Features",
  description:
    "Explore AI omnichannel support, AI voice calls, lead qualification, automated workflows, and multi-tenant CRM in FLOWIK CRM.",
  alternates: { canonical: "/features" },
};

export default async function FeaturesPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7]">
      <ConsentGatedOfferPixel
        pixelKey="1fa6ee13f69a48cd94d4fa9018f9edafee47aa29aaac495f9945d139b967f4bd"
        nonce={nonce}
      />
      <Navbar />
      <main>
        <FeaturesPageView />
      </main>
      <FooterSection />
    </div>
  );
}
