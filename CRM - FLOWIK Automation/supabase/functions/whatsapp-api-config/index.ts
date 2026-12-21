import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { encryptSecret, maskSecret } from '../_shared/crypto.ts'

const VALID_PROVIDERS = ['w-api', 'z-api', 'evolution', 'custom'] as const

const SAFE_COLUMNS =
  'id, tenant_id, provider, nome, base_url, instance_id, token_masked, client_token_masked, ativo, criado_em, atualizado_em'

function isSafeExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:') return false
    const h = parsed.hostname.toLowerCase()
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.endsWith('.internal') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.')
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userErr } = await userClient.auth.getUser()
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'Sessão inválida' }, 401)
    }

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const action = String(body.action || 'list')

    if (!tenantId) {
      return jsonResponse({ error: 'tenant_id é obrigatório' }, 400)
    }

    const { data: isMember } = await userClient.rpc('is_member', { t: tenantId })
    if (!isMember) {
      return jsonResponse({ error: 'Sem permissão neste workspace' }, 403)
    }

    if (action !== 'list') {
      const { data: hasRole } = await userClient.rpc('has_role', {
        t: tenantId,
        roles: ['owner', 'admin'],
      })
      if (!hasRole) {
        return jsonResponse({ error: 'Apenas administradores podem gerenciar integrações.' }, 403)
      }
    }

    const admin = createClient(supabaseUrl, serviceKey)

    if (action === 'list') {
      const { data, error } = await admin
        .from('whatsapp_api_configs')
        .select(SAFE_COLUMNS)
        .eq('tenant_id', tenantId)
        .order('criado_em', { ascending: false })

      if (error) throw error
      return jsonResponse({ configs: data || [] })
    }

    if (action === 'create') {
      const provider = String(body.provider || 'w-api') as (typeof VALID_PROVIDERS)[number]
      const nome = String(body.nome || '').trim()
      const baseUrl = String(body.base_url || '').trim()
      const instanceId = String(body.instance_id || '').trim()
      const tokenRaw = String(body.token || '').trim()
      const clientTokenRaw = String(body.client_token || '').trim()

      if (!VALID_PROVIDERS.includes(provider)) {
        return jsonResponse({ error: 'Provedor inválido' }, 400)
      }
      if (!nome || !baseUrl || !tokenRaw) {
        return jsonResponse({ error: 'Nome, URL Base e Token são obrigatórios' }, 400)
      }
      if (!isSafeExternalHttpsUrl(baseUrl)) {
        return jsonResponse({ error: 'URL da API deve usar HTTPS público válido.' }, 400)
      }

      const encryptedToken = await encryptSecret(tokenRaw)
      const tokenMasked = maskSecret(tokenRaw)
      const encryptedClientToken = clientTokenRaw ? await encryptSecret(clientTokenRaw) : ''
      const clientTokenMasked = clientTokenRaw ? maskSecret(clientTokenRaw) : ''

      const { data, error } = await admin
        .from('whatsapp_api_configs')
        .insert({
          tenant_id: tenantId,
          provider,
          nome,
          base_url: baseUrl,
          instance_id: instanceId,
          token: encryptedToken,
          token_masked: tokenMasked,
          client_token: encryptedClientToken,
          client_token_masked: clientTokenMasked,
          ativo: true,
        })
        .select(SAFE_COLUMNS)
        .single()

      if (error) throw error
      return jsonResponse({ config: data })
    }

    if (action === 'toggle') {
      const id = String(body.id || '').trim()
      if (!id) return jsonResponse({ error: 'id obrigatório' }, 400)

      const { data, error } = await admin
        .from('whatsapp_api_configs')
        .update({ ativo: Boolean(body.ativo) })
        .eq('id', id)
        .eq('tenant_id', tenantId)
        .select(SAFE_COLUMNS)
        .single()

      if (error) throw error
      return jsonResponse({ config: data })
    }

    if (action === 'delete') {
      const id = String(body.id || '').trim()
      if (!id) return jsonResponse({ error: 'id obrigatório' }, 400)

      const { error } = await admin
        .from('whatsapp_api_configs')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId)

      if (error) throw error
      return jsonResponse({ ok: true })
    }

    return jsonResponse({ error: 'Ação inválida' }, 400)
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
