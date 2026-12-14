import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const wahaUrl = Deno.env.get('WAHA_URL')
    const wahaKey = Deno.env.get('WAHA_API_KEY') || ''

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { tenant_id, session_name } = await req.json()
    if (!tenant_id || !session_name) return jsonResponse({ error: 'Parâmetros inválidos' }, 400)

    const { data: isMember } = await userClient.rpc('is_member', { t: tenant_id })
    if (!isMember) return jsonResponse({ error: 'Sem permissão' }, 403)
    if (!wahaUrl) return jsonResponse({ error: 'WAHA_URL não configurada' }, 503)

    const res = await fetch(`${wahaUrl}/api/${session_name}/auth/qr?format=image`, {
      headers: wahaKey ? { 'X-Api-Key': wahaKey } : {},
    })

    if (!res.ok) {
      return jsonResponse({ error: 'QR Code indisponível ou expirado' }, res.status)
    }

    const buf = await res.arrayBuffer()
    const base64 = btoa(String.fromCharCode(...new Uint8Array(buf)))
    return jsonResponse({ qr: `data:image/png;base64,${base64}` })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
