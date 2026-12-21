import type { AdapterResult, NormalizedBillingEventType } from './types.ts'

const MAX_REPLAY_AGE_SECONDS = 300

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ab = enc.encode(a)
  const bb = enc.encode(b)
  if (ab.length !== bb.length) return false
  let diff = 0
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i]
  return diff === 0
}

async function computeHmacSha256Hex(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload))
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function parseStripeSignatureHeader(header: string): { timestamp: number | null; signatures: string[] } {
  let timestamp: number | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const [rawK, rawV] = part.trim().split('=', 2)
    if (rawK === 't') {
      const n = Number(rawV)
      if (Number.isFinite(n)) timestamp = n
    } else if (rawK === 'v1' && rawV) {
      signatures.push(rawV.toLowerCase())
    }
  }
  return { timestamp, signatures }
}

function toIsoFromUnix(val: unknown): string | null {
  return typeof val === 'number' && Number.isFinite(val)
    ? new Date(val * 1000).toISOString()
    : null
}

function mapStripeEventType(type: string, obj: Record<string, unknown>): NormalizedBillingEventType {
  switch (type) {
    case 'checkout.session.completed':
      return 'pagamento_aprovado'
    case 'customer.subscription.created':
      return 'assinatura_ativada'
    case 'invoice.paid':
      return 'renovacao'
    case 'invoice.payment_failed':
      return 'pagamento_atrasado'
    case 'customer.subscription.deleted':
      return 'cancelamento'
    case 'charge.refunded':
      return 'reembolso'
    case 'charge.dispute.created':
      return 'chargeback'
    case 'customer.subscription.updated': {
      const status = String(obj.status || '').toLowerCase()
      if (status === 'active') return 'renovacao'
      if (status === 'past_due' || status === 'unpaid') return 'pagamento_atrasado'
      if (status === 'canceled') return 'cancelamento'
      return 'ignorado'
    }
    default:
      return 'ignorado'
  }
}

export async function parseStripeWebhook(req: Request, rawBody: string): Promise<AdapterResult> {
  const secret = (Deno.env.get('STRIPE_WEBHOOK_SECRET') || '').trim()
  const sigHeader = (req.headers.get('stripe-signature') || '').trim()
  if (!secret || !sigHeader) {
    return { ok: false, status: 401, error: 'Assinatura Stripe inválida' }
  }

  const { timestamp, signatures } = parseStripeSignatureHeader(sigHeader)
  if (!timestamp || signatures.length === 0) {
    return { ok: false, status: 401, error: 'Assinatura Stripe inválida' }
  }

  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - timestamp)
  if (ageSeconds > MAX_REPLAY_AGE_SECONDS) {
    return { ok: false, status: 401, error: 'Timestamp Stripe expirado' }
  }

  const expected = await computeHmacSha256Hex(`${timestamp}.${rawBody}`, secret)
  const valid = signatures.some((sig) => timingSafeEqualStr(expected, sig))
  if (!valid) {
    return { ok: false, status: 401, error: 'Assinatura Stripe inválida' }
  }

  let body: Record<string, unknown>
  try {
    body = JSON.parse(rawBody)
  } catch {
    return { ok: false, status: 400, error: 'JSON inválido' }
  }

  const eventId = String(body.id || '').trim()
  const type = String(body.type || '').trim()
  const data = (body.data && typeof body.data === 'object' ? body.data : {}) as Record<string, unknown>
  const obj = (data.object && typeof data.object === 'object' ? data.object : {}) as Record<string, unknown>
  const metadata = (obj.metadata && typeof obj.metadata === 'object' ? obj.metadata : {}) as Record<string, unknown>
  const items = (obj.items && typeof obj.items === 'object' ? obj.items : {}) as Record<string, unknown>
  const itemsData = Array.isArray(items.data) ? (items.data as Array<Record<string, unknown>>) : []
  const firstItem = itemsData[0] || {}
  const firstPrice = (firstItem.price && typeof firstItem.price === 'object' ? firstItem.price : {}) as Record<string, unknown>
  const customerDetails = (obj.customer_details && typeof obj.customer_details === 'object'
    ? obj.customer_details
    : {}) as Record<string, unknown>

  const parent = (obj.parent && typeof obj.parent === 'object' ? obj.parent : {}) as Record<string, unknown>
  const subDetails = (parent.subscription_details && typeof parent.subscription_details === 'object'
    ? parent.subscription_details
    : {}) as Record<string, unknown>

  return {
    ok: true,
    event: {
      provider: 'stripe',
      event_id: eventId,
      tipo: mapStripeEventType(type, obj),
      tenant_id: (metadata.tenant_id || null) as string | null,
      organization_id: (metadata.organization_id || obj.client_reference_id || null) as string | null,
      email: (customerDetails.email || obj.customer_email || obj.receipt_email || null) as string | null,
      plano_provider_id: (firstPrice.id || null) as string | null,
      plan_slug: (metadata.plan_slug || null) as string | null,
      periodo_fim: toIsoFromUnix(firstItem.current_period_end ?? obj.current_period_end),
      customer_id: typeof obj.customer === 'string' ? obj.customer : null,
      subscription_id:
        typeof obj.subscription === 'string'
          ? obj.subscription
          : typeof subDetails.subscription === 'string'
            ? subDetails.subscription
            : type.startsWith('customer.subscription.') && typeof obj.id === 'string'
              ? obj.id
              : null,
      raw: body,
    },
  }
}
