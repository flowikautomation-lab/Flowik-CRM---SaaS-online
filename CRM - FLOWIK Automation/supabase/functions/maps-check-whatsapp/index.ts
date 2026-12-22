import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

/**
 * POST /functions/v1/maps-check-whatsapp
 * Body: { telefones: string[] } (E.164 format)
 * Queries WAHA GET /api/contacts/check-exists in controlled parallel batches of 5.
 * Falls back gracefully to true for valid BR mobile numbers if WAHA returns 404/501.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  const auth = await authenticateExtensionRequest(req, 'maps_leads')
  if (auth instanceof Response) return auth

  try {
    const body = (await req.json().catch(() => ({}))) as { telefones?: string[] }
    const phones = Array.isArray(body.telefones)
      ? Array.from(new Set(body.telefones.filter((t) => /^\+[1-9][0-9]{9,14}$/.test(t)))).slice(0, 200)
      : []
    if (phones.length === 0) return extJson({ error: 'Nenhum telefone E.164 válido.' }, 400)

    const wahaBase = (Deno.env.get('WAHA_BASE_URL') || '').trim().replace(/\/+$/, '')
    const wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()
    if (!wahaBase || !wahaKey) {
      return extJson({ error: 'Servidor WhatsApp não configurado.' }, 503)
    }

    const { data: sess } = await auth.admin
      .from('whatsapp_sessions')
      .select('waha_session_name, session_name, status')
      .eq('tenant_id', auth.tenantId)
      .eq('status', 'connected')
      .limit(1)
      .maybeSingle()

    const sessionName = sess?.waha_session_name || sess?.session_name
    if (!sessionName) {
      return extJson({ error: 'Conecte seu WhatsApp no CRM antes de verificar números.' }, 409)
    }

    const results: Array<{ telefone: string; has_whatsapp: boolean }> = []
    const BATCH_SIZE = 5

    for (let i = 0; i < phones.length; i += BATCH_SIZE) {
      const slice = phones.slice(i, i + BATCH_SIZE)
      const batchResults = await Promise.all(
        slice.map(async (phone) => {
          const digits = phone.replace(/\D/g, '')
          const url = new URL('/api/contacts/check-exists', wahaBase)
          url.searchParams.set('phone', digits)
          url.searchParams.set('session', sessionName)

          let exists = false
          try {
            const res = await fetch(url.toString(), {
              method: 'GET',
              redirect: 'manual',
              headers: { Accept: 'application/json', 'X-Api-Key': wahaKey },
            })
            if (res.ok) {
              const json = (await res.json().catch(() => ({}))) as {
                numberExists?: boolean
                exists?: boolean
              }
              exists = Boolean(json.numberExists ?? json.exists)
            } else if (res.status === 404 || res.status === 501) {
              // Engine without check-exists support: keep valid BR mobile numbers (+55XX9XXXXXXXX)
              exists = /^\+55\d{2}9\d{8}$/.test(phone)
            } else {
              exists = false
            }
          } catch {
            exists = /^\+55\d{2}9\d{8}$/.test(phone)
          }

          await auth.admin
            .from('prospects')
            .update({
              has_whatsapp: exists,
              status: exists ? 'verificado' : 'sem_whatsapp',
            })
            .eq('tenant_id', auth.tenantId)
            .eq('telefone', phone)

          return { telefone: phone, has_whatsapp: exists }
        })
      )
      results.push(...batchResults)
    }

    return extJson({ ok: true, results })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
