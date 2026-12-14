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

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { tenant_id, email, role = 'agente' } = await req.json()
    if (!tenant_id || !email) return jsonResponse({ error: 'Dados inválidos' }, 400)

    const { data: isOwner } = await userClient.rpc('has_role', {
      t: tenant_id,
      roles: ['owner'],
    })
    if (!isOwner) return jsonResponse({ error: 'Apenas o owner pode convidar' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(email)
    if (invErr) throw invErr

    const { error: memErr } = await admin
      .from('tenant_members')
      .upsert({ tenant_id, user_id: invited.user.id, role })

    if (memErr) throw memErr

    return jsonResponse({ ok: true, user_id: invited.user.id })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
