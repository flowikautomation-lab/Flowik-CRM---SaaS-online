import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

const ALLOWED_ROLES = ['owner', 'admin', 'agente'] as const
type MemberRole = (typeof ALLOWED_ROLES)[number]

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

    const {
      data: { user },
      error: authErr,
    } = await userClient.auth.getUser()
    if (authErr || !user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const email = String(body.email || '').trim().toLowerCase()
    const rawRole = String(body.role || 'agente').trim().toLowerCase()
    const role: MemberRole = ALLOWED_ROLES.includes(rawRole as MemberRole)
      ? (rawRole as MemberRole)
      : 'agente'

    if (!tenantId || !email || !email.includes('@')) {
      return jsonResponse({ error: 'Dados inválidos (tenant_id, email).' }, 400)
    }

    const [{ data: isSuperAdmin }, { data: isOwner }, { data: isAdmin }] = await Promise.all([
      userClient.rpc('is_super_admin'),
      userClient.rpc('has_role', { t: tenantId, roles: ['owner'] }),
      userClient.rpc('has_role', { t: tenantId, roles: ['admin'] }),
    ])

    if (!isSuperAdmin && !isOwner && !isAdmin) {
      return jsonResponse({ error: 'Apenas owner ou admin podem convidar membros.' }, 403)
    }

    if (role === 'owner' && !isSuperAdmin && !isOwner) {
      return jsonResponse({ error: 'Apenas o owner pode atribuir o papel owner.' }, 403)
    }

    if (!isSuperAdmin) {
      const { data: unlocked } = await userClient.rpc('page_liberada', {
        t: tenantId,
        p_slug: 'equipe',
      })
      if (!unlocked) {
        return jsonResponse({ error: 'Recurso Equipe bloqueado no plano atual.' }, 403)
      }
    }

    const admin = createClient(supabaseUrl, serviceKey)

    let targetUserId: string | null = null
    let alreadyRegistered = false

    const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(email)
    if (invErr) {
      const msg = (invErr.message || '').toLowerCase()
      const existsHint =
        msg.includes('already') || msg.includes('registered') || msg.includes('exists')
      if (!existsHint) {
        return jsonResponse({ error: invErr.message }, 400)
      }
      const { data: existingProfile } = await admin
        .from('profiles')
        .select('id')
        .ilike('email', email)
        .limit(1)
        .maybeSingle()
      if (!existingProfile?.id) {
        return jsonResponse(
          { error: 'Usuário já registrado no Auth, mas perfil não localizado.' },
          409
        )
      }
      targetUserId = existingProfile.id
      alreadyRegistered = true
    } else {
      targetUserId = invited.user?.id ?? null
    }

    if (!targetUserId) {
      return jsonResponse({ error: 'Não foi possível resolver o usuário convidado.' }, 500)
    }

    const { error: memErr } = await admin
      .from('tenant_members')
      .upsert(
        { tenant_id: tenantId, user_id: targetUserId, role },
        { onConflict: 'tenant_id,user_id' }
      )
    if (memErr) throw memErr

    await admin.from('audit_logs').insert({
      tenant_id: tenantId,
      user_id: user.id,
      user_email: user.email ?? null,
      acao: 'INVITE',
      tabela: 'tenant_members',
      registro_id: targetUserId,
      detalhes: { invited_email: email, role, already_registered: alreadyRegistered },
    })

    return jsonResponse({
      ok: true,
      user_id: targetUserId,
      role,
      already_registered: alreadyRegistered,
    })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
