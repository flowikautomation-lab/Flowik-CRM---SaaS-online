import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const { data: isSuperAdmin } = await userClient.rpc('is_super_admin')
    if (!isSuperAdmin) {
      return jsonResponse({ error: 'Restrito ao super admin da plataforma.' }, 403)
    }

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const action = String(body.action || '').trim().toLowerCase()
    const rawPlanSlug = String(body.plan_slug || 'professional').trim().toLowerCase()
    const planSlug = rawPlanSlug === 'start' ? 'starter' : rawPlanSlug
    const days = Math.max(1, Math.min(365, Number(body.days || 3)))
    const reason = String(body.reason || '').trim().slice(0, 500)

    if (!tenantId || !['activate', 'extend_trial', 'expire'].includes(action)) {
      return jsonResponse({ error: 'Parâmetros inválidos (tenant_id, action).' }, 400)
    }

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: tenantRow } = await admin
      .from('tenants')
      .select('id, organization_id')
      .eq('id', tenantId)
      .maybeSingle()
    if (!tenantRow?.organization_id) {
      return jsonResponse({ error: 'Workspace não encontrado.' }, 404)
    }

    const { data: planRow } = await admin
      .from('plans')
      .select('id, slug')
      .eq('slug', planSlug)
      .maybeSingle()

    const now = new Date()
    const patch: Record<string, unknown> = {
      organization_id: tenantRow.organization_id,
      tenant_id: tenantRow.id,
      provider: 'admin_manual',
    }
    if (planRow?.id) patch.plan_id = planRow.id

    if (action === 'activate') {
      const validUntil = body.valido_ate
        ? new Date(String(body.valido_ate)).toISOString()
        : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
      Object.assign(patch, {
        status: 'active',
        current_period_end: validUntil,
        cancel_at_period_end: false,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
      })
    } else if (action === 'extend_trial') {
      const trialEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
      Object.assign(patch, {
        status: 'trialing',
        trial_ends_at: trialEnd,
        current_period_end: trialEnd,
        read_only_mode: false,
        ai_paused: false,
        ai_paused_reason: null,
      })
    } else if (action === 'expire') {
      Object.assign(patch, {
        status: 'expired',
        trial_ends_at: now.toISOString(),
        current_period_end: now.toISOString(),
        read_only_mode: true,
        ai_paused: true,
        ai_paused_reason: 'admin_expired',
      })
    }

    const { error: subErr } = await admin
      .from('subscriptions')
      .upsert(patch, { onConflict: 'organization_id' })
    if (subErr) throw subErr

    await admin.from('billing_events').insert({
      provider: 'admin_manual',
      event_id: `admin_${crypto.randomUUID()}`,
      tipo: action,
      tenant_id: tenantRow.id,
      organization_id: tenantRow.organization_id,
      payload: { actor_user_id: user.id, plan_slug: planSlug, days, reason, patch },
      status: 'processado',
      processado_em: now.toISOString(),
    })

    return jsonResponse({ ok: true, action, tenant_id: tenantRow.id })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
