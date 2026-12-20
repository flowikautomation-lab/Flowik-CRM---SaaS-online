import Stripe from "stripe";
import { readServerEnv } from "@/lib/env";

let stripeInstance: Stripe | null = null;
let cachedKey: string | null = null;

export function getStripeServerClient(): Stripe | null {
  const secretKey = readServerEnv("STRIPE_SECRET_KEY")?.trim();
  if (!secretKey) return null;

  if (!stripeInstance || cachedKey !== secretKey) {
    stripeInstance = new Stripe(secretKey, {
      typescript: true,
      httpClient: Stripe.createFetchHttpClient(),
    });
    cachedKey = secretKey;
  }
  return stripeInstance;
}
