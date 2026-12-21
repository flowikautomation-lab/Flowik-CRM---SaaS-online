import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const wahaUrl = (Deno.env.get('WAHA_BASE_URL') || Deno.env.get('WAHA_URL') || '').trim().replace(/\/+$/, '')
    const wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const sessionId = body.session_id ? String(body.session_id).trim() : null
    if (!tenantId) return jsonResponse({ error: 'tenant_id obrigatório' }, 400)

    const { data: hasRole } = await userClient.rpc('has_role', {
      t: tenantId,
      roles: ['owner', 'admin'],
    })
    if (!hasRole) return jsonResponse({ error: 'Sem permissão' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    let query = admin
      .from('whatsapp_sessions')
      .select('id, workspace_id, waha_session_name, session_name')
      .eq('tenant_id', tenantId)
    if (sessionId) {
      query = query.eq('id', sessionId)
    } else {
      query = query.order('created_at', { ascending: false }).limit(1)
    }
    const { data: session } = await query.maybeSingle()
    if (!session) return jsonResponse({ error: 'Sessão não encontrada' }, 404)

    const wahaSessionName = session.waha_session_name || session.session_name
    const encoded = encodeURIComponent(wahaSessionName)

    if (wahaUrl) {
      const headers: Record<string, string> = wahaKey ? { 'X-Api-Key': wahaKey } : {}
      await fetch(`${wahaUrl}/api/sessions/${encoded}/logout`, { method: 'POST', headers }).catch(() => undefined)
      await fetch(`${wahaUrl}/api/sessions/${encoded}/stop`, { method: 'POST', headers }).catch(() => undefined)
      await fetch(`${wahaUrl}/api/sessions/${encoded}`, { method: 'DELETE', headers }).catch(() => undefined)
    }

    await admin
      .from('whatsapp_sessions')
      .update({
        connection_status: 'disconnected',
        status: 'STOPPED',
        phone_last4: null,
        numero: null,
        nome_perfil: null,
        connected_at: null,
        last_seen_at: new Date().toISOString(),
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', session.id)
      .eq('tenant_id', tenantId)

    if (session.workspace_id) {
      await admin
        .from('channel_integrations')
        .update({
          status: 'disconnected',
          sync_enabled: false,
          updated_at: new Date().toISOString(),
        })
        .eq('organization_id', session.workspace_id)
        .eq('channel', 'whatsapp_waha')
    }

    return jsonResponse({ ok: true, status: 'disconnected' })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
