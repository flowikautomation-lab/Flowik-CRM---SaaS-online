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
    const { tenant_id, contact_id, text } = await req.json()
    if (!tenant_id || !contact_id || !text) {
      return jsonResponse({ error: 'Parâmetros obrigatórios ausentes' }, 400)
    }

    const { data: isMember } = await userClient.rpc('is_member', { t: tenant_id })
    if (!isMember) return jsonResponse({ error: 'Sem permissão' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: contact } = await admin
      .from('contacts')
      .select('id, chat_id, session_id')
      .eq('id', contact_id)
      .eq('tenant_id', tenant_id)
      .single()

    if (!contact) return jsonResponse({ error: 'Contato não encontrado' }, 404)

    const { data: session } = await admin
      .from('whatsapp_sessions')
      .select('session_name')
      .eq('tenant_id', tenant_id)
      .limit(1)
      .single()

    if (wahaUrl && session) {
      await fetch(`${wahaUrl}/api/sendText`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(wahaKey ? { 'X-Api-Key': wahaKey } : {}),
        },
        body: JSON.stringify({
          chatId: contact.chat_id,
          text,
          session: session.session_name,
        }),
      })
    }

    const { data: msg, error: msgErr } = await admin
      .from('messages')
      .insert({
        tenant_id,
        contact_id,
        direcao: 'out',
        remetente: 'humano',
        tipo: 'texto',
        conteudo: text,
        enviada_em: new Date().toISOString(),
      })
      .select()
      .single()

    if (msgErr) throw msgErr

    await admin
      .from('contacts')
      .update({ ia_pausada: true })
      .eq('id', contact_id)
      .eq('tenant_id', tenant_id)

    return jsonResponse({ message: msg })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
