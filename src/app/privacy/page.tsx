import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Privacy Policy",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[320px] chemicly-dot-halo pointer-events-none" />

      <Navbar />
      <main className="relative mx-auto max-w-2xl px-4 sm:px-6 pt-36 pb-24 space-y-8">
        <div className="text-center space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            Privacy Policy
          </h1>
          <p className="text-xs font-mono text-zinc-400">Last Updated: December 2026</p>
        </div>

        <div className="space-y-7 text-sm text-zinc-400 leading-relaxed">
          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">1. Information We Collect</h2>
            <p>We collect different types of information to improve our services, including:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                Personal Information – Name, email, company details, and contact information when
                you sign up.
              </li>
              <li>
                Usage Data – IP address, browser type, and workspace telemetry to enhance system
                reliability.
              </li>
              <li>
                Cookies &amp; Session Data – Authentication tokens and locale preferences for your
                active session.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">2. How We Use Your Information</h2>
            <p>We use the information we collect for various purposes, including:</p>
            <p>
              Service Improvement – To enhance our CRM, AI qualification, and automation pipelines
              based on customer needs.
            </p>
            <p>
              Communication – To send operational updates, billing notices, and onboarding
              information relevant to your workspace.
            </p>
            <p>
              Multi-Tenant Isolation – To isolate every organization inside PostgreSQL Row Level
              Security (RLS) boundaries.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">3. Sharing Your Information</h2>
            <p>We may share your information with trusted infrastructure providers:</p>
            <p>
              Service Providers – To facilitate core platform operations, including Stripe billing
              and Supabase hosting.
            </p>
            <p>
              Legal Requirements – When required by law or to protect our rights and customer
              workspaces.
            </p>
            <p>
              Business Transfers – In connection with a merger, acquisition, or reorganization under
              strict confidentiality.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">4. Data Security</h2>
            <p>We implement strict security controls to protect your organization&apos;s data:</p>
            <p>
              Encryption – Sensitive API tokens and LLM keys are encrypted server-side using
              AES-256-GCM.
            </p>
            <p>
              Access Controls – Limiting tenant access to authorized workspace members via
              role-based policies.
            </p>
            <p>
              Regular Audits – Conducting periodic reviews and webhook signature verification to
              ensure data protection.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">5. Your Rights</h2>
            <p>You retain full rights regarding your organization&apos;s records:</p>
            <p>Access – Request copies of your stored personal and workspace data.</p>
            <p>Rectification – Request correction of inaccurate or incomplete account records.</p>
            <p>
              Deletion – Request deletion of your workspace and personal records when no longer
              needed via contact@flowik.com.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-white">6. Changes to This Policy</h2>
            <p>We may update our privacy policy from time to time:</p>
            <p>Notification – Significant changes will be communicated via email or in-app notice.</p>
            <p>Review – We encourage users to periodically review this page for updates.</p>
            <p>
              Effective Date – The date of the latest revision is clearly stated at the top of this
              policy.
            </p>
          </section>
        </div>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
