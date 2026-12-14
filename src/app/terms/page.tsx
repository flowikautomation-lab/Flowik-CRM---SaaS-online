import type { Metadata } from "next";
import { Navbar } from "@/components/landing/Navbar";
import { FooterSection } from "@/components/landing/FooterSection";

export const metadata: Metadata = {
  title: "Terms of Service",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#060609] text-[#F5F5F7] chemicly-spotlight relative overflow-hidden">
      <div className="absolute inset-0 chemicly-starfield pointer-events-none" />
      <div className="absolute inset-x-0 top-10 h-[320px] chemicly-dot-halo pointer-events-none" />

      <Navbar />
      <main className="relative mx-auto max-w-2xl px-4 sm:px-6 pt-36 pb-24 space-y-8">
        <div className="text-center space-y-2.5">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            Terms of Service
          </h1>
          <p className="text-xs font-mono text-zinc-400">Last Updated: December 2026</p>
        </div>

        <div className="space-y-7 text-sm text-zinc-400 leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">1. Acceptance of Terms</h2>
            <p>
              By accessing or using FLOWIK CRM, you acknowledge that you have read, understood, and
              agree to be bound by these Terms. If you do not agree, you should not use our
              services.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">2. User Accounts</h2>
            <p>
              To access FLOWIK CRM workspaces, you must register an account and maintain an active
              monthly subscription. You agree to provide accurate, current, and complete
              information during onboarding.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">3. Privacy Policy</h2>
            <p>
              Our Privacy Policy outlines how we collect, isolate, and protect your data. By using
              FLOWIK CRM, you consent to our handling of workspace records as described in the
              Privacy Policy.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">4. User Responsibilities</h2>
            <p>
              You are responsible for maintaining the confidentiality of your account credentials
              and for all activities that occur inside your organization. Notify us immediately of
              any unauthorized access.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">5. Content Ownership</h2>
            <p>
              All leads, messages, and pipeline content created or uploaded by you remain your
              property. By using the platform, you grant FLOWIK a limited license to process that
              content solely to deliver the CRM and AI automation features.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">6. Subscriptions &amp; Termination</h2>
            <p>
              Subscriptions renew monthly until canceled via the Stripe Customer Portal. We reserve
              the right to suspend access if recurring billing fails or for conduct that violates
              these Terms.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">7. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, FLOWIK shall not be liable for any indirect,
              incidental, or consequential damages arising out of or related to your use of our
              services.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-white">8. Changes to Terms</h2>
            <p>
              We may revise these Terms from time to time. We will notify you of material changes
              by posting updated Terms on our website or sending an email to contact@flowik.com
              subscribers.
            </p>
          </section>
        </div>
      </main>
      <FooterSection showCta={false} />
    </div>
  );
}
