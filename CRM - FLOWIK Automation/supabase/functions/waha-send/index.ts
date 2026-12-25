import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

function resolveWahaOutboundChatId(
  chatId?: string | null,
  telefone?: string | null
): string {
  const cleanChatId = String(chatId ?? '').trim()
  if (cleanChatId.endsWith('@g.us')) return cleanChatId
  const digits = String(telefone ?? '').replace(/\D/g, '')
  if ((!cleanChatId || cleanChatId.endsWith('@lid')) && digits.length >= 8) {
    return `${digits}@c.us`
  }
  if (cleanChatId.endsWith('@s.whatsapp.net') || cleanChatId.endsWith('@c.us')) {
    const jidDigits = cleanChatId.split('@')[0].split(':')[0].replace(/\D/g, '')
    if (jidDigits.length >= 8) return `${jidDigits}@c.us`
  }
  if (digits.length >= 8) return `${digits}@c.us`
  return cleanChatId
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

    const { tenant_id, contact_id, text } = await req.json()
    if (!tenant_id || !contact_id || !text) {
      return jsonResponse({ error: 'Parâmetros obrigatórios ausentes' }, 400)
    }

    const { data: isMember } = await userClient.rpc('is_member', { t: tenant_id })
    if (!isMember) return jsonResponse({ error: 'Sem permissão' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: accessLevel } = await admin.rpc('tenant_access', { t: tenant_id })
    if (accessLevel === 'bloqueado') {
      return jsonResponse(
        {
          error: 'Período de teste expirado ou assinatura inativa. Regularize seu plano em Billing para enviar mensagens.',
          code: 'subscription_blocked',
        },
        403
      )
    }

    if (accessLevel === 'trial') {
      const { count: outboundCount } = await admin
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant_id)
        .eq('direcao', 'out')
      if ((outboundCount ?? 0) >= 50) {
        return jsonResponse(
          {
            error: 'Limite de 50 mensagens do período de teste atingido. Assine um plano em Configurações > Billing.',
            code: 'trial_quota_exceeded',
          },
          402
        )
      }
    }

    const { data: contact } = await admin
      .from('contacts')
      .select('id, chat_id, telefone, session_id')
      .eq('id', contact_id)
      .eq('tenant_id', tenant_id)
      .maybeSingle()

    if (!contact) return jsonResponse({ error: 'Contato não encontrado' }, 404)

    const { data: session } = await admin
      .from('whatsapp_sessions')
      .select('id, waha_session_name, session_name, connection_status, status')
      .eq('tenant_id', tenant_id)
      .or('connection_status.eq.connected,status.eq.WORKING,status.eq.connected')
      .order('connected_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!session) {
      return jsonResponse({ error: 'Nenhuma sessão de WhatsApp conectada neste workspace.' }, 409)
    }

    const wahaSessionName = session.waha_session_name || session.session_name
    const targetChatId = resolveWahaOutboundChatId(contact.chat_id, contact.telefone)
    const sendRes = await fetch(`${wahaUrl}/api/sendText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(wahaKey ? { 'X-Api-Key': wahaKey } : {}),
      },
      body: JSON.stringify({
        chatId: targetChatId,
        text,
        session: wahaSessionName,
      }),
    })

    if (!sendRes.ok) {
      if (sendRes.status === 404 || sendRes.status === 422) {
        await admin.rpc('update_whatsapp_session_status', {
          p_waha_session_name: wahaSessionName,
          p_status: 'disconnected',
          p_phone_last4: null,
        })
      }
      return jsonResponse({ error: 'Falha ao enviar mensagem pelo WhatsApp. Verifique se o aparelho está conectado.' }, 502)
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
