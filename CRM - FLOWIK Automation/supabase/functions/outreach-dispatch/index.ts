import { getServiceAdminClient } from '../_shared/extension-auth.ts'

function jsonRes(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const ab = enc.encode(a)
  const bb = enc.encode(b)
  if (ab.length !== bb.length) return false
  let diff = 0
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i]
  return diff === 0
}

/**
 * POST /functions/v1/outreach-dispatch
 * Triggered every minute by pg_cron (or internal scheduler) with x-dispatch-secret.
 * Sends AT MOST 1 message per active WAHA session using claim_next_outreach_item
 * (Mon-Fri 9h-18h tenant TZ, max 25/day, min 2 min interval, FOR UPDATE SKIP LOCKED).
 * Auto-pauses campaigns if WAHA session drops or after 3 consecutive failures.
 */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return jsonRes({ error: 'Method not allowed' }, 405)

  const expected = (
    Deno.env.get('OUTREACH_DISPATCH_SECRET') ||
    Deno.env.get('FLOWIK_INTERNAL_DISPATCH_SECRET') ||
    ''
  ).trim()
  const provided = (req.headers.get('x-dispatch-secret') || '').trim()

  if (!expected || !provided || !timingSafeEqualStr(provided, expected)) {
    return jsonRes({ error: 'Unauthorized' }, 401)
  }

  const wahaBase = (Deno.env.get('WAHA_BASE_URL') || '').trim().replace(/\/+$/, '')
  const wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()
  if (!wahaBase || !wahaKey) {
    return jsonRes({ ok: false, reason: 'waha_not_configured' }, 503)
  }

  const admin = getServiceAdminClient()
  const { data: activeCampaigns } = await admin
    .from('outreach_campaigns')
    .select('tenant_id')
    .eq('status', 'ativa')

  const tenantIds = Array.from(new Set((activeCampaigns || []).map((c) => c.tenant_id)))
  const summary: Array<{ tenantId: string; status: string }> = []

  for (const tenantId of tenantIds) {
    const { data: sess } = await admin
      .from('whatsapp_sessions')
      .select('waha_session_name, session_name, status')
      .eq('tenant_id', tenantId)
      .eq('status', 'connected')
      .limit(1)
      .maybeSingle()

    const sessionName = sess?.waha_session_name || sess?.session_name
    if (!sessionName) {
      await admin
        .from('outreach_campaigns')
        .update({ status: 'pausada', paused_reason: 'whatsapp_desconectado', updated_at: new Date().toISOString() })
        .eq('tenant_id', tenantId)
        .eq('status', 'ativa')
      summary.push({ tenantId, status: 'paused_session_down' })
      continue
    }

    const { data: claimedRows } = await admin.rpc('claim_next_outreach_item', {
      p_tenant: tenantId,
      p_min_interval_seconds: 120,
      p_daily_limit: 25,
    })

    const item = Array.isArray(claimedRows) ? claimedRows[0] : claimedRows
    if (!item?.queue_id) {
      summary.push({ tenantId, status: 'nothing_to_send' })
      continue
    }

    const chatId = `${String(item.telefone).replace(/\D/g, '')}@c.us`
    let sentOk = false
    let errText = ''

    try {
      const res = await fetch(`${wahaBase}/api/sendText`, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-Key': wahaKey,
        },
        body: JSON.stringify({
          session: sessionName,
          chatId,
          text: item.mensagem_renderizada,
        }),
      })
      sentOk = res.ok
      if (!res.ok) errText = `WAHA_HTTP_${res.status}`
    } catch (err) {
      errText = err instanceof Error ? err.message.slice(0, 200) : 'network_error'
    }

    if (sentOk) {
      await admin
        .from('outreach_queue')
        .update({ status: 'enviado', sent_at: new Date().toISOString(), last_error: null })
        .eq('id', item.queue_id)

      if (item.prospect_id) {
        await admin
          .from('prospects')
          .update({ status: 'contatado' })
          .eq('id', item.prospect_id)
      }

      if (item.contact_id) {
        await admin.from('messages').insert({
          tenant_id: tenantId,
          contact_id: item.contact_id,
          direcao: 'out',
          remetente: 'humano',
          tipo: 'texto',
          conteudo: item.mensagem_renderizada,
        })
      }

      const { data: camp } = await admin
        .from('outreach_campaigns')
        .select('enviados')
        .eq('id', item.campaign_id)
        .maybeSingle()

      const { count: remaining } = await admin
        .from('outreach_queue')
        .select('id', { count: 'exact', head: true })
        .eq('campaign_id', item.campaign_id)
        .eq('status', 'pendente')

      await admin
        .from('outreach_campaigns')
        .update({
          enviados: Number(camp?.enviados || 0) + 1,
          falhas_consecutivas: 0,
          status: (remaining || 0) === 0 ? 'concluida' : 'ativa',
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.campaign_id)

      summary.push({ tenantId, status: 'sent' })
    } else {
      await admin
        .from('outreach_queue')
        .update({ status: 'falhou', last_error: errText })
        .eq('id', item.queue_id)

      const { data: camp } = await admin
        .from('outreach_campaigns')
        .select('falhas, falhas_consecutivas')
        .eq('id', item.campaign_id)
        .maybeSingle()

      const consecutive = Number(camp?.falhas_consecutivas || 0) + 1
      await admin
        .from('outreach_campaigns')
        .update({
          falhas: Number(camp?.falhas || 0) + 1,
          falhas_consecutivas: consecutive,
          status: consecutive >= 3 ? 'pausada' : 'ativa',
          paused_reason: consecutive >= 3 ? '3_falhas_consecutivas' : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.campaign_id)

      summary.push({ tenantId, status: consecutive >= 3 ? 'paused_3_failures' : 'failed' })
    }
  }

  return jsonRes({ ok: true, processed: summary.length, summary })
})
