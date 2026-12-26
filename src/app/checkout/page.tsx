import React, { Suspense } from "react";
import type { Metadata } from "next";
import { CustomCheckoutView } from "@/components/billing/CustomCheckoutView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout Seguro | Flowik CRM",
  description: "Finalize sua assinatura Flowik CRM com pagamento seguro via Stripe.",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#060609] flex items-center justify-center text-xs text-zinc-400">
          Carregando checkout...
        </div>
      }
    >
      <CustomCheckoutView />
    </Suspense>
  );
}
