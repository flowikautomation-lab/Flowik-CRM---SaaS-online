import type { AdapterResult, NormalizedBillingEventType } from './types.ts'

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

function mapGenericEventType(raw: unknown): NormalizedBillingEventType {
  const s = String(raw || '').trim().toLowerCase()
  switch (s) {
    case 'pagamento_aprovado':
    case 'payment_approved':
    case 'order_paid':
    case 'paid':
    case 'purchase_approved':
      return 'pagamento_aprovado'
    case 'assinatura_ativada':
    case 'subscription_activated':
    case 'subscription_created':
      return 'assinatura_ativada'
    case 'renovacao':
    case 'subscription_renewed':
    case 'invoice_paid':
    case 'renewed':
      return 'renovacao'
    case 'pagamento_atrasado':
    case 'payment_overdue':
    case 'payment_failed':
    case 'past_due':
      return 'pagamento_atrasado'
    case 'cancelamento':
    case 'subscription_canceled':
    case 'subscription_cancelled':
    case 'canceled':
      return 'cancelamento'
    case 'reembolso':
    case 'refund':
    case 'refunded':
      return 'reembolso'
    case 'chargeback':
    case 'dispute':
      return 'chargeback'
    default:
      return 'ignorado'
  }
}

export async function parseGenericWebhook(req: Request, rawBody: string): Promise<AdapterResult> {
  const secret = (Deno.env.get('BILLING_WEBHOOK_SECRET') || '').trim()
  const sigHeaderName = (
    Deno.env.get('BILLING_WEBHOOK_SIG_HEADER') || 'x-billing-signature'
  ).trim()
  const providedSig = (req.headers.get(sigHeaderName) || '').trim().replace(/^sha256=/i, '').toLowerCase()

  if (!secret || !providedSig) {
    return { ok: false, status: 401, error: 'Assinatura inválida' }
  }

  const expected = await computeHmacSha256Hex(rawBody, secret)
  if (!timingSafeEqualStr(expected, providedSig)) {
    return { ok: false, status: 401, error: 'Assinatura inválida' }
  }

  let body: Record<string, unknown>
  try {
    body = JSON.parse(rawBody)
  } catch {
    return { ok: false, status: 400, error: 'JSON inválido' }
  }

  const eventId = String(body.event_id || body.id || '').trim()
  if (!eventId) {
    return { ok: false, status: 400, error: 'event_id ausente' }
  }

  const provider = String(body.provider || new URL(req.url).searchParams.get('provider') || 'generic')
    .trim()
    .toLowerCase()
    .slice(0, 40)

  const metadata =
    body.metadata && typeof body.metadata === 'object'
      ? (body.metadata as Record<string, unknown>)
      : {}

  return {
    ok: true,
    event: {
      provider,
      event_id: eventId,
      tipo: mapGenericEventType(body.tipo || body.type || body.event),
      tenant_id: (body.tenant_id || metadata.tenant_id || null) as string | null,
      organization_id: (body.organization_id || metadata.organization_id || null) as string | null,
      email: (body.email || metadata.email || null) as string | null,
      plano_provider_id: (body.plano_provider_id || body.price_id || body.plan_id || null) as string | null,
      plan_slug: (body.plan_slug || metadata.plan_slug || null) as string | null,
      periodo_fim: (body.periodo_fim || body.current_period_end || null) as string | null,
      customer_id: (body.customer_id || null) as string | null,
      subscription_id: (body.subscription_id || null) as string | null,
      raw: body,
    },
  }
}
