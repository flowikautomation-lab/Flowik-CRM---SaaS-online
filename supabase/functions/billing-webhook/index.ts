import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'
import { parseBillingWebhook } from './adapters/index.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, stripe-signature, x-billing-signature',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const rawBody = await req.text()
  const parsed = await parseBillingWebhook(req, rawBody)
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, parsed.status)
  }

  const event = parsed.event

  // 1) Idempotency via unique (provider, event_id)
  const { data: inserted, error: insertErr } = await admin
    .from('billing_events')
    .insert({
      provider: event.provider,
      event_id: event.event_id,
      tipo: event.tipo,
      payload: (event.raw ?? event) as Record<string, unknown>,
      status: 'recebido',
    })
    .select('id')
    .maybeSingle()

  if (insertErr) {
    if (insertErr.code === '23505') {
      return jsonResponse({ received: true, duplicate: true }, 200)
    }
    return jsonResponse({ error: insertErr.message }, 500)
  }

  const billingEventRowId = inserted?.id

  try {
    if (event.tipo === 'ignorado') {
      if (billingEventRowId) {
        await admin
          .from('billing_events')
          .update({ status: 'ignorado', processado_em: new Date().toISOString() })
          .eq('id', billingEventRowId)
      }
      return jsonResponse({ received: true, ignored: true }, 200)
    }

    // 2) Resolve workspace (tenant_id / organization_id -> subscription/customer id -> owner email)
    let tenantId: string | null = null
    let organizationId: string | null = null

    if (event.tenant_id) {
      const { data: tRow } = await admin
        .from('tenants')
        .select('id, organization_id')
        .eq('id', event.tenant_id)
        .maybeSingle()
      if (tRow) {
        tenantId = tRow.id
        organizationId = tRow.organization_id
      }
    }

    if (!organizationId && event.organization_id) {
      const { data: tRow } = await admin
        .from('tenants')
        .select('id, organization_id')
        .eq('organization_id', event.organization_id)
        .maybeSingle()
      if (tRow) {
        tenantId = tRow.id
        organizationId = tRow.organization_id
      } else {
        organizationId = event.organization_id
      }
    }

    if (!organizationId && event.subscription_id) {
      const { data: sRow } = await admin
        .from('subscriptions')
        .select('tenant_id, organization_id')
        .or(`provider_subscription_id.eq.${event.subscription_id},stripe_subscription_id.eq.${event.subscription_id}`)
        .limit(1)
        .maybeSingle()
      if (sRow) {
        tenantId = sRow.tenant_id
        organizationId = sRow.organization_id
      }
    }

    if (!organizationId && event.customer_id) {
      const { data: sRow } = await admin
        .from('subscriptions')
        .select('tenant_id, organization_id')
        .or(`provider_customer_id.eq.${event.customer_id},stripe_customer_id.eq.${event.customer_id}`)
        .limit(1)
        .maybeSingle()
      if (sRow) {
        tenantId = sRow.tenant_id
        organizationId = sRow.organization_id
      }
    }

    if (!organizationId && event.email) {
      const { data: profileRow } = await admin
        .from('profiles')
        .select('id')
        .ilike('email', event.email.trim())
        .limit(1)
        .maybeSingle()
      if (profileRow?.id) {
        const { data: memberRow } = await admin
          .from('tenant_members')
          .select('tenant_id, tenants(organization_id)')
          .eq('user_id', profileRow.id)
          .order('criado_em', { ascending: true })
          .limit(1)
          .maybeSingle()
        if (memberRow?.tenant_id) {
          tenantId = memberRow.tenant_id
          const tObj = Array.isArray(memberRow.tenants) ? memberRow.tenants[0] : memberRow.tenants
          organizationId = (tObj as { organization_id?: string } | null)?.organization_id ?? null
        }
      }
    }

    if (!organizationId) {
      if (billingEventRowId) {
        await admin
          .from('billing_events')
          .update({ status: 'ignorado', erro: 'workspace_nao_encontrado', processado_em: new Date().toISOString() })
          .eq('id', billingEventRowId)
      }
      return jsonResponse({ received: true, ignored: true }, 200)
    }

    // 3) Resolve plan_id strictly from public.plans catalog
    let planId: string | null = null
    if (event.plano_provider_id) {
      const { data: allPlans } = await admin
        .from('plans')
        .select('id, slug, stripe_price_id, provider_ids, limits')
      const matched = (allPlans || []).find((p) => {
        if (p.stripe_price_id === event.plano_provider_id) return true
        const serialized = JSON.stringify(p.provider_ids || {}) + JSON.stringify((p.limits as Record<string, unknown> | null)?.stripe_prices || {})
        return serialized.includes(event.plano_provider_id!)
      })
      planId = matched?.id ?? null
    }
    if (!planId && event.plan_slug) {
      const normalized = event.plan_slug.toLowerCase() === 'start' ? 'starter' : event.plan_slug.toLowerCase()
      const { data: bySlug } = await admin
        .from('plans')
        .select('id')
        .eq('slug', normalized)
        .maybeSingle()
      planId = bySlug?.id ?? null
    }

    const now = new Date()
    const defaultPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
    const periodEnd = event.periodo_fim || defaultPeriodEnd

    const { data: existingSub } = await admin
      .from('subscriptions')
      .select('id, plan_id')
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!planId && existingSub?.plan_id) {
      planId = existingSub.plan_id
    }
    if (!planId) {
      const { data: fallbackPlan } = await admin
        .from('plans')
        .select('id')
        .eq('slug', 'starter')
        .maybeSingle()
      planId = fallbackPlan?.id ?? null
    }

    const basePatch: Record<string, unknown> = {
      organization_id: organizationId,
      ...(tenantId ? { tenant_id: tenantId } : {}),
      ...(planId ? { plan_id: planId } : {}),
      provider: event.provider,
      ...(event.customer_id ? { provider_customer_id: event.customer_id } : {}),
      ...(event.subscription_id ? { provider_subscription_id: event.subscription_id } : {}),
    }

    if (event.tipo === 'pagamento_aprovado' || event.tipo === 'assinatura_ativada') {
      Object.assign(basePatch, {
        status: 'active',
        current_period_end: periodEnd,
        cancel_at_period_end: false,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
      })
    } else if (event.tipo === 'renovacao') {
      Object.assign(basePatch, {
        status: 'active',
        current_period_end: periodEnd,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
      })
    } else if (event.tipo === 'pagamento_atrasado') {
      Object.assign(basePatch, {
        status: 'past_due',
      })
    } else if (event.tipo === 'cancelamento') {
      Object.assign(basePatch, {
        status: 'canceled',
        cancel_at_period_end: true,
      })
    } else if (event.tipo === 'reembolso' || event.tipo === 'chargeback') {
      Object.assign(basePatch, {
        status: 'expired',
        current_period_end: now.toISOString(),
        read_only_mode: true,
        ai_paused: true,
        ai_paused_reason: event.tipo,
      })
    }

    const { error: subErr } = await admin
      .from('subscriptions')
      .upsert(basePatch, { onConflict: 'organization_id' })
    if (subErr) throw subErr

    if (billingEventRowId) {
      await admin
        .from('billing_events')
        .update({
          tenant_id: tenantId,
          organization_id: organizationId,
          status: 'processado',
          processado_em: new Date().toISOString(),
        })
        .eq('id', billingEventRowId)
    }

    return jsonResponse({ received: true, processed: true, tipo: event.tipo }, 200)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro interno'
    if (billingEventRowId) {
      await admin
        .from('billing_events')
        .update({ status: 'erro', erro: message, processado_em: new Date().toISOString() })
        .eq('id', billingEventRowId)
    }
    return jsonResponse({ error: message }, 500)
  }
})
