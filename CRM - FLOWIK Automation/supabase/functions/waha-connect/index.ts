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
    const n8nWebhookUrl = Deno.env.get('N8N_WEBHOOK_URL') || ''

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const { tenant_id, waha_url: customWahaUrl } = await req.json()
    if (!tenant_id) return jsonResponse({ error: 'tenant_id obrigatório' }, 400)

    // Valida se é owner/admin do tenant
    const { data: hasRole } = await userClient.rpc('has_role', {
      t: tenant_id,
      roles: ['owner', 'admin'],
    })
    if (!hasRole) return jsonResponse({ error: 'Sem permissão' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)
    const sessionName = `t_${tenant_id.replace(/-/g, '').slice(0, 8)}`

    const { data: sessionRow, error: sessErr } = await admin
      .from('whatsapp_sessions')
      .upsert(
        { tenant_id, session_name: sessionName, status: 'STARTING' },
        { onConflict: 'session_name' }
      )
      .select()
      .single()

    if (sessErr) throw sessErr

    const { data: secretRow } = await admin
      .from('whatsapp_session_secrets')
      .select('webhook_secret')
      .eq('session_id', sessionRow.id)
      .single()

    const baseUrl = customWahaUrl || wahaUrl
    if (!baseUrl) {
      return jsonResponse({ error: 'WAHA_URL não configurada no servidor', session: sessionRow }, 503)
    }

    const statusWebhook = `${supabaseUrl}/functions/v1/waha-webhook`
    const webhooks = [
      {
        url: statusWebhook,
        events: ['session.status'],
        customHeaders: [{ name: 'X-Webhook-Secret', value: secretRow?.webhook_secret || '' }],
      },
    ]
    if (n8nWebhookUrl) {
      webhooks.push({
        url: n8nWebhookUrl,
        events: ['message'],
        customHeaders: [{ name: 'X-Webhook-Secret', value: secretRow?.webhook_secret || '' }],
      })
    }

    const wahaRes = await fetch(`${baseUrl}/api/sessions/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(wahaKey ? { 'X-Api-Key': wahaKey } : {}),
      },
      body: JSON.stringify({
        name: sessionName,
        config: { webhooks },
      }),
    })

    if (!wahaRes.ok) {
      const errText = await wahaRes.text()
      const isCoreLimit = wahaRes.status === 422 || errText.toLowerCase().includes('core')
      return jsonResponse(
        {
          error: isCoreLimit
            ? 'Limite do WAHA Core atingido (apenas 1 sessão simultânea). Use WAHA Plus ou outra instância.'
            : `Erro no WAHA (${wahaRes.status}): ${errText}`,
        },
        wahaRes.status
      )
    }

    const wahaData = await wahaRes.json()
    return jsonResponse({ session: sessionRow, waha: wahaData })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
