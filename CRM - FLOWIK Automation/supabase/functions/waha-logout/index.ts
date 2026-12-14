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
    const wahaUrl = Deno.env.get('WAHA_URL')
    const wahaKey = Deno.env.get('WAHA_API_KEY') || ''

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { tenant_id, session_name } = await req.json()
    if (!tenant_id || !session_name) return jsonResponse({ error: 'Parâmetros inválidos' }, 400)

    const { data: hasRole } = await userClient.rpc('has_role', {
      t: tenant_id,
      roles: ['owner', 'admin'],
    })
    if (!hasRole) return jsonResponse({ error: 'Sem permissão' }, 403)

    if (wahaUrl) {
      await fetch(`${wahaUrl}/api/sessions/${session_name}/logout`, {
        method: 'POST',
        headers: wahaKey ? { 'X-Api-Key': wahaKey } : {},
      })
    }

    const admin = createClient(supabaseUrl, serviceKey)
    await admin
      .from('whatsapp_sessions')
      .update({ status: 'STOPPED' })
      .eq('tenant_id', tenant_id)
      .eq('session_name', session_name)

    return jsonResponse({ ok: true })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
