import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'

const ACTIVE_STATUSES = ['pending', 'scan_qr', 'connecting', 'connected']

function mapWahaStatus(raw: unknown): { connectionStatus: string; legacyStatus: string } {
  const s = String(raw || '').trim().toUpperCase()
  switch (s) {
    case 'WORKING':
    case 'CONNECTED':
      return { connectionStatus: 'connected', legacyStatus: 'WORKING' }
    case 'SCAN_QR_CODE':
    case 'SCAN_QR':
    case 'QR':
      return { connectionStatus: 'scan_qr', legacyStatus: 'SCAN_QR_CODE' }
    case 'STARTING':
    case 'CONNECTING':
    case 'AUTHENTICATED':
    case 'OPENING':
      return { connectionStatus: 'connecting', legacyStatus: 'STARTING' }
    case 'FAILED':
    case 'ERROR':
    case 'CRASHED':
      return { connectionStatus: 'failed', legacyStatus: 'FAILED' }
    default:
      return { connectionStatus: 'disconnected', legacyStatus: 'STOPPED' }
  }
}

function isCoreLimit(status: number, text: string): boolean {
  if (status !== 422 && status !== 400) return false
  const lower = text.toLowerCase()
  return (
    lower.includes('core') ||
    lower.includes("only 'default'") ||
    lower.includes('only one session') ||
    (lower.includes('default') && lower.includes('session'))
  )
}

function extractPhoneLast4(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const digits = String(raw).replace(/@.*$/, '').replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    // Never accept waha_url from client body (prevents SSRF)
    const wahaBaseRaw = Deno.env.get('WAHA_BASE_URL') || Deno.env.get('WAHA_URL') || ''
    const wahaUrl = wahaBaseRaw.trim().replace(/\/+$/, '')
    const wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()
    const hmacSecret = (Deno.env.get('WAHA_WEBHOOK_HMAC_SECRET') || '').trim()
    const n8nWebhookUrl = (Deno.env.get('N8N_WEBHOOK_URL') || '').trim()

    if (!wahaUrl) {
      return jsonResponse({ error: 'Servidor WAHA não configurado.' }, 503)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return jsonResponse({ error: 'Sessão inválida' }, 401)

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    if (!tenantId) return jsonResponse({ error: 'tenant_id obrigatório' }, 400)

    const { data: hasRole } = await userClient.rpc('has_role', {
      t: tenantId,
      roles: ['owner', 'admin'],
    })
    if (!hasRole) return jsonResponse({ error: 'Sem permissão' }, 403)

    const admin = createClient(supabaseUrl, serviceKey)

    const { data: tenantRow } = await admin
      .from('tenants')
      .select('id, organization_id')
      .eq('id', tenantId)
      .maybeSingle()
    if (!tenantRow) return jsonResponse({ error: 'Workspace não encontrado' }, 404)

    const workspaceId = tenantRow.organization_id || null
    const existingRes = await admin
      .from('whatsapp_sessions')
      .select('id, waha_session_name, session_name, connection_status, status')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const reusable = existingRes.data
    let targetName =
      reusable?.waha_session_name ||
      reusable?.session_name ||
      `ws_${crypto.randomUUID().replace(/-/g, '')}`

    const statusWebhook = `${supabaseUrl}/functions/v1/waha-webhook`
    const webhooks: Array<Record<string, unknown>> = [
      {
        url: statusWebhook,
        events: ['session.status', 'message'],
        ...(hmacSecret ? { hmac: { key: hmacSecret } } : {}),
        retries: { policy: 'exponential', delaySeconds: 2, attempts: 5 },
      },
    ]
    if (n8nWebhookUrl) {
      webhooks.push({
        url: n8nWebhookUrl,
        events: ['message'],
      })
    }

    const sessionConfig = {
      noweb: { store: { enabled: true, fullSync: false } },
      webhooks,
    }

    const wahaHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(wahaKey ? { 'X-Api-Key': wahaKey } : {}),
    }

    const attemptStart = async (name: string) => {
      const encoded = encodeURIComponent(name)
      const createRes = await fetch(`${wahaUrl}/api/sessions`, {
        method: 'POST',
        headers: wahaHeaders,
        body: JSON.stringify({ name, start: true, config: sessionConfig }),
      })
      if (createRes.ok) {
        return { ok: true as const, data: await createRes.json().catch(() => ({})) }
      }
      const errText = await createRes.text().catch(() => '')
      if (isCoreLimit(createRes.status, errText)) {
        return { ok: false as const, coreLimit: true, status: createRes.status, errText }
      }
      if (createRes.status === 409 || (createRes.status === 422 && errText.toLowerCase().includes('already'))) {
        await fetch(`${wahaUrl}/api/sessions/${encoded}`, {
          method: 'PUT',
          headers: wahaHeaders,
          body: JSON.stringify({ config: sessionConfig }),
        }).catch(() => undefined)
        await fetch(`${wahaUrl}/api/sessions/${encoded}/start`, {
          method: 'POST',
          headers: wahaHeaders,
        }).catch(() => undefined)
        const getRes = await fetch(`${wahaUrl}/api/sessions/${encoded}`, { headers: wahaHeaders })
        if (getRes.ok) {
          return { ok: true as const, data: await getRes.json().catch(() => ({})) }
        }
      }
      return { ok: false as const, coreLimit: false, status: createRes.status, errText }
    }

    let result = await attemptStart(targetName)
    if (!result.ok && result.coreLimit && targetName !== 'default') {
      // Check no OTHER tenant actively holds "default"
      const { data: defRow } = await admin
        .from('whatsapp_sessions')
        .select('id, tenant_id, connection_status')
        .eq('waha_session_name', 'default')
        .in('connection_status', ACTIVE_STATUSES)
        .limit(1)
        .maybeSingle()

      let canClaim = !defRow || defRow.tenant_id === tenantId
      if (!canClaim && defRow) {
        const liveCheck = await fetch(`${wahaUrl}/api/sessions/default`, { headers: wahaHeaders })
        if (liveCheck.status === 404) {
          await admin.rpc('update_whatsapp_session_status', {
            p_waha_session_name: 'default',
            p_status: 'disconnected',
            p_phone_last4: null,
          })
          canClaim = true
        }
      }

      if (canClaim) {
        targetName = 'default'
        result = await attemptStart('default')
      }
    }

    if (!result.ok) {
      return jsonResponse(
        {
          error: result.coreLimit
            ? 'Limite do servidor WAHA Core atingido (1 sessão ativa simultânea).'
            : 'Não foi possível iniciar a sessão no WAHA.',
          code: result.coreLimit ? 'no_capacity' : 'waha_unavailable',
        },
        result.coreLimit ? 503 : 502
      )
    }

    const mapped = mapWahaStatus((result.data as Record<string, unknown>)?.status || 'SCAN_QR_CODE')
    const me = (result.data as Record<string, unknown>)?.me as Record<string, unknown> | undefined
    const phoneLast4 = extractPhoneLast4(me?.id ?? me?.user)
    const nowIso = new Date().toISOString()

    const payload = {
      tenant_id: tenantId,
      workspace_id: workspaceId,
      user_id: user.id,
      waha_session_name: targetName,
      session_name: targetName,
      connection_status: mapped.connectionStatus,
      status: mapped.legacyStatus,
      phone_last4: mapped.connectionStatus === 'disconnected' ? null : phoneLast4,
      connected_at: mapped.connectionStatus === 'connected' ? nowIso : null,
      last_seen_at: nowIso,
      atualizado_em: nowIso,
    }

    const { data: saved, error: saveErr } = reusable?.id
      ? await admin.from('whatsapp_sessions').update(payload).eq('id', reusable.id).eq('tenant_id', tenantId).select('id, connection_status, status, phone_last4, connected_at, last_seen_at, created_at').single()
      : await admin.from('whatsapp_sessions').insert(payload).select('id, connection_status, status, phone_last4, connected_at, last_seen_at, created_at').single()

    if (saveErr) throw saveErr

    return jsonResponse({
      session: {
        id: saved.id,
        status: saved.connection_status,
        phoneLast4: saved.phone_last4,
        connectedAt: saved.connected_at,
        lastSeenAt: saved.last_seen_at,
        createdAt: saved.created_at,
      },
    })
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
