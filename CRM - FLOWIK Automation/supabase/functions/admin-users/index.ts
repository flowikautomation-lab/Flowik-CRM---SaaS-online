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
    if (!isSuper) return jsonResponse({ error: 'Acesso restrito a Super Admin' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    const body = await req.json()

    if (body.action === 'create') {
      const { email, password, nome, is_super_admin = false, tenant_id, role = 'agente' } = body
      if (!email || !password) return jsonResponse({ error: 'E-mail e senha são obrigatórios' }, 400)

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { nome: nome || email.split('@')[0] },
      })
      if (createErr) throw createErr

      if (is_super_admin) {
        await admin
          .from('profiles')
          .update({ is_super_admin: true, nome: nome || email.split('@')[0] })
          .eq('id', created.user.id)
      }

      if (tenant_id) {
        await admin
          .from('tenant_members')
          .insert({ tenant_id, user_id: created.user.id, role })
      }

      return jsonResponse({ user: created.user })
    }

    if (body.action === 'delete') {
      const { user_id } = body
      if (!user_id) return jsonResponse({ error: 'user_id obrigatório' }, 400)
      const { error: delErr } = await admin.auth.admin.deleteUser(user_id)
      if (delErr) throw delErr
      return jsonResponse({ ok: true })
    }

    return jsonResponse({ error: 'Ação inválida' }, 400)
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
