import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const secret = req.headers.get('X-Webhook-Secret')
    if (!secret) return jsonResponse({ error: 'Secret ausente' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(supabaseUrl, serviceKey)

    const payload = await req.json()
    const sessionName = payload.session
    if (!sessionName) return jsonResponse({ error: 'session ausente' }, 400)

    const { data: sess } = await admin
      .from('whatsapp_sessions')
      .select('id')
      .eq('session_name', sessionName)
      .single()

    if (!sess) return jsonResponse({ error: 'Sessão não encontrada' }, 404)

    const { data: sec } = await admin
      .from('whatsapp_session_secrets')
      .select('webhook_secret')
      .eq('session_id', sess.id)
      .single()

    if (!sec || sec.webhook_secret !== secret) {
      return jsonResponse({ error: 'Secret inválido' }, 403)
    }

    if (payload.event === 'session.status' && payload.payload) {
      const status = payload.payload.status
      const me = payload.me || payload.payload.me
      await admin
        .from('whatsapp_sessions')
        .update({
          status,
          numero: me?.id ? String(me.id).split('@')[0] : undefined,
          nome_perfil: me?.pushName || undefined,
        })
        .eq('id', sess.id)
    }

    return jsonResponse({ ok: true })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
