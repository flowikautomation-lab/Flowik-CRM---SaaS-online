import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

function extractPhoneLast4(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const digits = String(raw).replace(/@.*$/, '').replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : null
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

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

    if (!wahaUrl) return jsonResponse({ error: 'Servidor WAHA não configurado' }, 503)

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const sessionId = body.session_id ? String(body.session_id).trim() : null
    if (!tenantId) return jsonResponse({ error: 'tenant_id obrigatório' }, 400)

    const { data: isMember } = await userClient.rpc('is_member', { t: tenantId })
    if (!isMember) return jsonResponse({ error: 'Sem permissão' }, 403)

    // Look up session strictly scoped to tenant_id (never trust client session_name)
    const admin = createClient(supabaseUrl, serviceKey)
    let query = admin
      .from('whatsapp_sessions')
      .select('id, waha_session_name, session_name, connection_status')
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
    const headers: Record<string, string> = {
      Accept: 'image/png',
      ...(wahaKey ? { 'X-Api-Key': wahaKey } : {}),
    }

    const res = await fetch(`${wahaUrl}/api/${encoded}/auth/qr?format=image`, { headers })

    if (res.status === 404) {
      await admin.rpc('update_whatsapp_session_status', {
        p_waha_session_name: wahaSessionName,
        p_status: 'disconnected',
        p_phone_last4: null,
      })
      return jsonResponse({ error: 'Sessão removida no WAHA. Gere um novo QR Code.', status: 'disconnected' }, 404)
    }

    if (res.status === 409 || res.status === 422) {
      const stRes = await fetch(`${wahaUrl}/api/sessions/${encoded}`, {
        headers: wahaKey ? { 'X-Api-Key': wahaKey } : {},
      })
      if (stRes.ok) {
        const stJson = await stRes.json().catch(() => ({}))
        if (String(stJson?.status || '').toUpperCase() === 'WORKING') {
          const last4 = extractPhoneLast4(stJson?.me?.id ?? stJson?.me?.user)
          await admin.rpc('update_whatsapp_session_status', {
            p_waha_session_name: wahaSessionName,
            p_status: 'connected',
            p_phone_last4: last4,
          })
          return jsonResponse({ connected: true, status: 'WORKING', phoneLast4: last4 }, 200)
        }
      }
      return jsonResponse({ error: 'QR Code ainda não está pronto' }, res.status)
    }

    if (!res.ok) {
      return jsonResponse({ error: 'QR Code indisponível ou expirado' }, res.status)
    }

    const buf = new Uint8Array(await res.arrayBuffer())
    const base64 = uint8ToBase64(buf)
    return jsonResponse({ qr: `data:image/png;base64,${base64}` })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
