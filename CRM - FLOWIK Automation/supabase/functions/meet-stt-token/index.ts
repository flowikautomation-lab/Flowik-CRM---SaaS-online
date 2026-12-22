import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

/**
 * GET /functions/v1/meet-stt-token?q=...
 *   Lists CRM contacts so the user picks which contact/lead the meeting belongs to.
 * POST /functions/v1/meet-stt-token
 *   Body: { contact_id?, titulo?, participantes_avisados: true, estimated_minutes?: number }
 *   1. Requires participantes_avisados === true
 *   2. Reserves minutes atomically via consume_meet_minutes (60 trial / 600 paid)
 *   3. Creates a public.meetings row (NO audio stored)
 *   4. Returns a temporary Deepgram STT token (or Web Speech fallback flag if STT_API_KEY not set)
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })

  const auth = await authenticateExtensionRequest(req, 'meet_assistant')
  if (auth instanceof Response) return auth

  if (req.method === 'GET') {
    const url = new URL(req.url)
    const q = (url.searchParams.get('q') || '').trim()
    let query = auth.admin
      .from('contacts')
      .select('id, nome, telefone, empresa, lead_temperature, tags')
      .eq('tenant_id', auth.tenantId)
      .order('atualizado_em', { ascending: false })
      .limit(20)

    if (q) {
      query = query.or(`nome.ilike.%${q}%,telefone.ilike.%${q}%,empresa.ilike.%${q}%`)
    }
    const { data: contacts } = await query
    return extJson({ ok: true, contacts: contacts || [] })
  }

  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  try {
    const body = (await req.json().catch(() => ({}))) as {
      contact_id?: string | null
      titulo?: string
      participantes_avisados?: boolean
      estimated_minutes?: number
    }

    if (body.participantes_avisados !== true) {
      return extJson(
        { error: 'Confirme que você avisou os participantes antes de iniciar a transcrição.' },
        400
      )
    }

    const minutesToReserve = Math.max(1, Math.min(180, Number(body.estimated_minutes || 1)))
    const { data: quotaRaw, error: qErr } = await auth.admin.rpc('consume_meet_minutes', {
      p_tenant: auth.tenantId,
      p_minutes: minutesToReserve,
    })
    if (qErr) {
      return extJson({ error: 'Erro ao validar limite de minutos.' }, 500)
    }
    const quota = (quotaRaw || {}) as {
      allowed?: boolean
      usado?: number
      limite?: number
      restante?: number
    }
    if (!quota.allowed) {
      return extJson(
        {
          error: `Limite de minutos atingido (${quota.usado}/${quota.limite} min).`,
          code: 'quota_exceeded',
          ...quota,
        },
        403
      )
    }

    const { data: meeting, error: mErr } = await auth.admin
      .from('meetings')
      .insert({
        tenant_id: auth.tenantId,
        user_id: auth.userId,
        contact_id: body.contact_id || null,
        titulo: String(body.titulo || 'Reunião Google Meet').slice(0, 160),
        status: 'em_andamento',
        participantes_avisados: true,
      })
      .select('id, titulo, status, started_at')
      .single()

    if (mErr || !meeting) {
      return extJson({ error: 'Erro ao iniciar registro da reunião.' }, 500)
    }

    // Configurable STT provider (Deepgram temporary key if configured; never expose master key)
    const deepgramKey = (Deno.env.get('DEEPGRAM_API_KEY') || '').trim()
    const deepgramProjectId = (Deno.env.get('DEEPGRAM_PROJECT_ID') || '').trim()
    let sttProvider: 'deepgram' | 'manual_fallback' = 'manual_fallback'
    let tempToken: string | null = null

    if (deepgramKey && deepgramProjectId) {
      try {
        const dgRes = await fetch(
          `https://api.deepgram.com/v1/projects/${encodeURIComponent(deepgramProjectId)}/keys`,
          {
            method: 'POST',
            redirect: 'manual',
            headers: {
              Authorization: `Token ${deepgramKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              comment: `flowik-meet-${meeting.id}`,
              scopes: ['usage:write'],
              time_to_live_in_seconds: 3600,
            }),
          }
        )
        if (dgRes.ok) {
          const dgData = (await dgRes.json().catch(() => ({}))) as { key?: string }
          if (dgData.key) {
            tempToken = dgData.key
            sttProvider = 'deepgram'
          }
        }
      } catch {
        sttProvider = 'manual_fallback'
      }
    }

    return extJson({
      ok: true,
      meeting,
      quota,
      stt: {
        provider: sttProvider,
        token: tempToken,
        language: 'pt-BR',
        ws_url:
          sttProvider === 'deepgram'
            ? 'wss://api.deepgram.com/v1/listen?language=pt-BR&model=nova-2&punctuate=true&interim_results=true&encoding=linear16&sample_rate=16000'
            : null,
      },
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
