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
    const appOrigin = (Deno.env.get('APP_PUBLIC_URL') || 'https://flowik.online').replace(/\/+$/, '')

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const addon = String(body.addon || '').trim().toLowerCase()
    const rawSlug = String(body.plan_slug || 'starter').trim().toLowerCase()
    const planSlug = rawSlug === 'start' ? 'starter' : rawSlug
    const interval = String(body.billing_interval || 'annual').trim().toLowerCase()

    if (!tenantId) return jsonResponse({ error: 'tenant_id obrigatório' }, 400)

    const { data: hasRole } = await userClient.rpc('has_role', {
      t: tenantId,
      roles: ['owner', 'admin'],
    })
    if (!hasRole) {
      return jsonResponse({ error: 'Apenas owner ou admin podem iniciar o checkout.' }, 403)
    }

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: tenantRow } = await admin
      .from('tenants')
      .select('id, organization_id')
      .eq('id', tenantId)
      .maybeSingle()
    if (!tenantRow) return jsonResponse({ error: 'Workspace não encontrado' }, 404)

    // Add-on checkout: 'leads_500' (R$ 150/mês — teto de 500 números no Google Maps)
    if (addon === 'leads_500') {
      const addonUrl = (Deno.env.get('BILLING_CHECKOUT_URL_ADDON_LEADS_500') || '').trim()
      if (addonUrl) {
        const target = new URL(addonUrl)
        target.searchParams.set('tenant_id', tenantId)
        target.searchParams.set('addon', 'leads_500')
        return jsonResponse({ checkoutUrl: target.toString(), provider: 'external_link', addon: 'leads_500' })
      }
      const fallback = new URL('/crm/configuracoes', appOrigin)
      fallback.searchParams.set('tab', 'billing')
      fallback.searchParams.set('addon', 'leads_500')
      return jsonResponse({ checkoutUrl: fallback.toString(), provider: 'app_billing', addon: 'leads_500' })
    }

    const { data: planRow } = await admin
      .from('plans')
      .select('id, slug')
      .eq('slug', planSlug)
      .eq('is_active', true)
      .maybeSingle()
    if (!planRow) return jsonResponse({ error: 'Plano inválido' }, 404)

    const envKey = `BILLING_CHECKOUT_URL_${planSlug.toUpperCase()}`
    const directExternalUrl = (
      Deno.env.get(envKey) ||
      Deno.env.get('BILLING_CHECKOUT_URL') ||
      ''
    ).trim()

    let checkoutUrl: string
    if (directExternalUrl) {
      const target = new URL(directExternalUrl)
      target.searchParams.set('tenant_id', tenantId)
      if (tenantRow.organization_id) {
        target.searchParams.set('organization_id', tenantRow.organization_id)
      }
      target.searchParams.set('plan', planSlug)
      target.searchParams.set('interval', interval)
      checkoutUrl = target.toString()
    } else {
      const target = new URL('/crm/configuracoes', appOrigin)
      target.searchParams.set('tab', 'billing')
      target.searchParams.set('checkout_plan', planSlug)
      target.searchParams.set('billing', interval)
      checkoutUrl = target.toString()
    }

    return jsonResponse({
      checkoutUrl,
      provider: directExternalUrl ? 'external_link' : 'app_billing',
      planSlug,
    })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
