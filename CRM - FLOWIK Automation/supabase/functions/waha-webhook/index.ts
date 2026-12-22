import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-webhook-secret, x-webhook-hmac, x-webhook-hmac-algorithm',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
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

async function verifyHmacHex(rawBody: string, secret: string, signatureHex: string, algHeader: string | null): Promise<boolean> {
  const alg = (algHeader || 'sha512').toLowerCase() === 'sha256' ? 'SHA-256' : 'SHA-512'
  const cleanHex = signatureHex.trim().toLowerCase().replace(/^sha(256|512)=/, '')
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: alg }, false, ['sign'])
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody))
  const computed = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('')
  return timingSafeEqualStr(computed, cleanHex)
}

function mapStatus(raw: unknown): string {
  const s = String(raw || '').trim().toUpperCase()
  switch (s) {
    case 'WORKING':
    case 'CONNECTED':
      return 'connected'
    case 'SCAN_QR_CODE':
    case 'SCAN_QR':
    case 'QR':
      return 'scan_qr'
    case 'STARTING':
    case 'CONNECTING':
    case 'AUTHENTICATED':
    case 'OPENING':
      return 'connecting'
    case 'FAILED':
    case 'ERROR':
    case 'CRASHED':
      return 'failed'
    default:
      return 'disconnected'
  }
}

function extractPhoneLast4(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const digits = String(raw).replace(/@.*$/, '').replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : null
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const hmacSecret = (Deno.env.get('WAHA_WEBHOOK_HMAC_SECRET') || '').trim()

    const rawBody = await req.text()
    let payload: Record<string, unknown>
    try {
      payload = JSON.parse(rawBody)
    } catch {
      return jsonResponse({ error: 'JSON inválido' }, 400)
    }

    const sessionName = String(payload.session || '').trim()
    if (!sessionName) return jsonResponse({ error: 'session ausente' }, 400)

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: sess } = await admin
      .from('whatsapp_sessions')
      .select('id, workspace_id, tenant_id, waha_session_name, session_name')
      .or(`waha_session_name.eq.${sessionName},session_name.eq.${sessionName}`)
      .limit(1)
      .maybeSingle()

    if (!sess) return jsonResponse({ error: 'Sessão não encontrada' }, 404)

    const headerSecret = req.headers.get('X-Webhook-Secret')
    const nativeHmac = req.headers.get('x-webhook-hmac')
    const nativeAlg = req.headers.get('x-webhook-hmac-algorithm')

    let authenticated = false
    if (nativeHmac && hmacSecret) {
      authenticated = await verifyHmacHex(rawBody, hmacSecret, nativeHmac, nativeAlg)
    } else if (headerSecret) {
      const { data: sec } = await admin
        .from('whatsapp_session_secrets')
        .select('webhook_secret')
        .eq('session_id', sess.id)
        .maybeSingle()
      if (sec?.webhook_secret && timingSafeEqualStr(sec.webhook_secret, headerSecret)) {
        authenticated = true
      }
    }

    if (!authenticated) {
      return jsonResponse({ error: 'Assinatura inválida' }, 401)
    }

    if (payload.event === 'session.status' && payload.payload && typeof payload.payload === 'object') {
      const p = payload.payload as Record<string, unknown>
      const mappedStatus = mapStatus(p.status)
      const me = (payload.me || p.me) as Record<string, unknown> | undefined
      const phoneLast4 = extractPhoneLast4(me?.id ?? me?.user)

      await admin.rpc('update_whatsapp_session_status', {
        p_waha_session_name: sess.waha_session_name || sess.session_name,
        p_status: mappedStatus,
        p_phone_last4: phoneLast4,
        p_event_at: new Date().toISOString(),
      })

      if (sess.workspace_id) {
        await admin
          .from('channel_integrations')
          .update({
            status:
              mappedStatus === 'connected'
                ? 'connected'
                : mappedStatus === 'failed'
                  ? 'error'
                  : 'disconnected',
            sync_enabled: mappedStatus === 'connected',
            updated_at: new Date().toISOString(),
          })
          .eq('organization_id', sess.workspace_id)
          .eq('channel', 'whatsapp_waha')
      }

      // Auto-pause active Google Maps outreach campaigns if WhatsApp session drops
      if (sess.tenant_id && (mappedStatus === 'failed' || mappedStatus === 'disconnected')) {
        await admin
          .from('outreach_campaigns')
          .update({
            status: 'pausada',
            paused_reason: 'whatsapp_desconectado',
            updated_at: new Date().toISOString(),
          })
          .eq('tenant_id', sess.tenant_id)
          .eq('status', 'ativa')
      }
    }

    if ((payload.event === 'message' || payload.event === 'message.any') && payload.payload && typeof payload.payload === 'object') {
      const msg = payload.payload as Record<string, unknown>
      if (!msg.fromMe) {
        const rawFrom = String(msg.from || '').trim()
        const isGroupOrBroadcast =
          !rawFrom ||
          rawFrom.endsWith('@g.us') ||
          rawFrom === 'status@broadcast' ||
          rawFrom.includes('@newsletter')

        // Direct DB ingestion so Inbox + Realtime Notifications work immediately even if n8n fails/lags
        if (!isGroupOrBroadcast) {
          try {
            const data = msg._data && typeof msg._data === 'object' ? (msg._data as Record<string, unknown>) : null
            const info = data?.Info && typeof data.Info === 'object' ? (data.Info as Record<string, unknown>) : null
            const key = data?.key && typeof data.key === 'object' ? (data.key as Record<string, unknown>) : null
            const media = msg.media && typeof msg.media === 'object' ? (msg.media as Record<string, unknown>) : null
            const senderAlt = String(info?.SenderAlt || key?.remoteJidAlt || data?.participant || msg.participant || '').trim()
            const phonePick =
              senderAlt && !senderAlt.endsWith('@lid') && !senderAlt.endsWith('@g.us')
                ? senderAlt
                : !rawFrom.endsWith('@lid') && !rawFrom.endsWith('@g.us')
                  ? rawFrom
                  : ''
            const telDigits = phonePick ? phonePick.split('@')[0].split(':')[0].replace(/\D/g, '') : ''
            const pushName = String(data?.notifyName || info?.PushName || msg.pushName || msg.notifyName || '').trim() || null
            const mimetype = String(media?.mimetype || msg.mimetype || data?.mimetype || '').toLowerCase()
            const rawType = String(msg.type || data?.type || '').toLowerCase()
            const tipo =
              mimetype.startsWith('image/') || rawType === 'image' || rawType === 'imagem'
                ? 'imagem'
                : mimetype.startsWith('audio/') || mimetype.includes('ogg') || rawType === 'audio' || rawType === 'ptt' || rawType === 'voice'
                  ? 'audio'
                  : mimetype === 'application/pdf' || rawType === 'pdf' || rawType === 'document' || rawType === 'documento'
                    ? 'pdf'
                    : msg.hasMedia === true && !String(msg.body || '').trim()
                      ? 'outro'
                      : 'texto'
            const externalId = String(msg.id || payload.id || '').trim()
            const bodyText = String(msg.body || data?.caption || '').trim()
            const mediaUrl = typeof media?.url === 'string' && media.url.trim() ? media.url.trim() : null
            const rawTs = Number(msg.timestamp ?? payload.timestamp ?? 0)
            const enviadaEm =
              Number.isFinite(rawTs) && rawTs > 0
                ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000).toISOString()
                : new Date().toISOString()

            if (externalId) {
              await admin.rpc('ingest_message', {
                p_session_name: sess.waha_session_name || sess.session_name,
                p_chat_id: rawFrom,
                p_telefone: telDigits,
                p_nome: pushName,
                p_direcao: 'in',
                p_remetente: 'lead',
                p_tipo: tipo,
                p_conteudo: bodyText || `[${tipo}]`,
                p_external_id: externalId,
                p_enviada_em: enviadaEm,
                p_media_url: mediaUrl,
              })
            }
          } catch {
            // Non-blocking: continue to opt-out & n8n forwarder
          }
        }
      }

      // Independent opt-out ("SAIR") & reply cancellation (does not depend on n8n)
      if (sess.tenant_id && !msg.fromMe) {
        const rawFrom = String(msg.from || '').trim()
        const digits = rawFrom.replace(/@.*$/, '').replace(/\D/g, '')
        const e164 = digits ? `+${digits}` : ''
        const bodyText = String(msg.body || '').trim()
        const isOptOut =
          /^\s*(sair|stop|parar|descadastrar|cancelar|remover)\s*[.!]?\s*$/i.test(bodyText) ||
          /\b(n[aã]o\s+quero\s+mais\s+receber|pode\s+me\s+remover|tire\s+meu\s+n[uú]mero)\b/i.test(
            bodyText
          )

        if (e164 && isOptOut) {
          await admin
            .from('opt_outs')
            .upsert(
              { tenant_id: sess.tenant_id, telefone: e164, motivo: bodyText.slice(0, 120) },
              { onConflict: 'tenant_id,telefone' }
            )
          await admin
            .from('outreach_queue')
            .update({ status: 'opt_out', last_error: 'opt_out' })
            .eq('tenant_id', sess.tenant_id)
            .eq('telefone', e164)
            .eq('status', 'pendente')
          await admin
            .from('prospects')
            .update({ status: 'opt_out' })
            .eq('tenant_id', sess.tenant_id)
            .eq('telefone', e164)
        } else if (e164) {
          await admin
            .from('outreach_queue')
            .update({ status: 'respondeu', last_error: 'lead_respondeu' })
            .eq('tenant_id', sess.tenant_id)
            .eq('telefone', e164)
            .eq('status', 'pendente')
          await admin
            .from('prospects')
            .update({ status: 'respondeu' })
            .eq('tenant_id', sess.tenant_id)
            .eq('telefone', e164)
        }
      }

      const n8nWebhookUrl = (Deno.env.get('N8N_WEBHOOK_URL') || '').trim()
      const bridgeSecret = (Deno.env.get('N8N_BRIDGE_SECRET') || '').trim()
      if (n8nWebhookUrl && bridgeSecret) {
        const fwd = await fetch(n8nWebhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-flowik-bridge-secret': bridgeSecret,
            senha: bridgeSecret,
          },
          body: rawBody,
        })
        if (!fwd.ok) return jsonResponse({ ok: false, forwarded: false, status: fwd.status }, 502)
        return jsonResponse({ ok: true, forwarded: true })
      }
    }

    return jsonResponse({ ok: true })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
