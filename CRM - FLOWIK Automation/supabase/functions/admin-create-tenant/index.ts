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
    const { data: isSuper } = await userClient.rpc('is_super_admin')
    if (!isSuper) return jsonResponse({ error: 'Apenas super admin' }, 403)

    const { nome, owner_email, plano = 'free' } = await req.json()
    if (!nome || !owner_email) return jsonResponse({ error: 'Dados obrigatórios' }, 400)

    const admin = createClient(supabaseUrl, serviceKey)
    const slug = `${nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomUUID().slice(0, 6)}`
    const { data: tenant, error: tErr } = await admin
      .from('tenants')
      .insert({ nome, slug, plano })
      .select()
      .single()

    if (tErr) throw tErr

    const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(owner_email)
    if (invErr) throw invErr

    await admin.from('tenant_members').insert({
      tenant_id: tenant.id,
      user_id: invited.user.id,
      role: 'owner',
    })

    return jsonResponse({ tenant, owner_id: invited.user.id })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
