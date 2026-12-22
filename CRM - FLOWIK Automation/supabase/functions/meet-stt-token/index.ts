import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.split(',')[1] : b64
  const binary = atob(clean)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

/**
 * GET /functions/v1/meet-stt-token?q=...
 *   Lists CRM contacts so the user can link the meeting to a lead.
 * POST /functions/v1/meet-stt-token
 *   - action === 'transcribe_chunk': optional Groq/OpenAI Whisper transcription of an in-memory audio chunk (zero storage).
 *   - default: starts a meeting record, reserves minutes (unlimited for super-admin), and returns STT capabilities.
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
      action?: string
      audio_base64?: string
      mime_type?: string
      contact_id?: string | null
      titulo?: string
      participantes_avisados?: boolean
      estimated_minutes?: number
    }

    // Optional chunked Whisper transcription (zero audio stored anywhere)
    if (body.action === 'transcribe_chunk') {
      const audioB64 = String(body.audio_base64 || '').trim()
      if (!audioB64 || audioB64.length < 100) {
        return extJson({ ok: true, text: '', provider: 'browser' })
      }
      const mimeType = String(body.mime_type || 'audio/webm')
      const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm'

      const groqKey = (Deno.env.get('GROQ_API_KEY') || '').trim()
      const openaiKey = (Deno.env.get('OPENAI_API_KEY') || '').trim()

      if (!groqKey && !openaiKey) {
        return extJson({ ok: true, text: '', provider: 'browser' })
      }

      const bytes = base64ToBytes(audioB64)
      const arrayBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
      const blob = new Blob([arrayBuf], { type: mimeType })
      const form = new FormData()
      form.append('file', blob, `chunk.${ext}`)
      form.append('language', 'pt')
      form.append('response_format', 'json')

      const isGroq = Boolean(groqKey)
      form.append('model', isGroq ? 'whisper-large-v3-turbo' : 'whisper-1')
      const endpoint = isGroq
        ? 'https://api.groq.com/openai/v1/audio/transcriptions'
        : 'https://api.openai.com/v1/audio/transcriptions'

      const sttRes = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          Authorization: `Bearer ${isGroq ? groqKey : openaiKey}`,
        },
        body: form,
      })

      if (!sttRes.ok) {
        return extJson({ ok: true, text: '', provider: isGroq ? 'groq' : 'openai' })
      }
      const sttData = (await sttRes.json().catch(() => ({}))) as { text?: string }
      return extJson({
        ok: true,
        text: String(sttData.text || '').trim(),
        provider: isGroq ? 'groq' : 'openai',
      })
    }

    if (!auth.isSuperAdmin && body.participantes_avisados !== true) {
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
    if (!auth.isSuperAdmin && !quota.allowed) {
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

    const deepgramKey = (Deno.env.get('DEEPGRAM_API_KEY') || '').trim()
    const deepgramProjectId = (Deno.env.get('DEEPGRAM_PROJECT_ID') || '').trim()
    const whisperAvailable = Boolean(
      (Deno.env.get('GROQ_API_KEY') || '').trim() ||
        (Deno.env.get('OPENAI_API_KEY') || '').trim()
    )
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
        whisper_available: whisperAvailable,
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
