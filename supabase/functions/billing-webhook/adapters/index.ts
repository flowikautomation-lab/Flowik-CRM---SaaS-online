import { parseGenericWebhook } from './generic.ts'
import { parseStripeWebhook } from './stripe.ts'
import type { AdapterResult } from './types.ts'

export async function parseBillingWebhook(req: Request, rawBody: string): Promise<AdapterResult> {
  const providerParam = (new URL(req.url).searchParams.get('provider') || '').trim().toLowerCase()
  if (providerParam === 'stripe' || req.headers.has('stripe-signature')) {
    return parseStripeWebhook(req, rawBody)
  }
  return parseGenericWebhook(req, rawBody)
}
