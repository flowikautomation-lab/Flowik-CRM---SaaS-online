import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

function renderTemplate(
  template: string,
  lead: { nome?: string | null; endereco?: string | null; categoria?: string | null }
): string {
  const cidadeMatch = (lead.endereco || '').match(/([A-Za-zÀ-ÿ\s]+)\s*[-–/]\s*[A-Z]{2}/)
  const cidade = cidadeMatch ? cidadeMatch[1].trim() : ''
  return template
    .replaceAll('{nome}', (lead.nome || 'tudo bem').trim())
    .replaceAll('{cidade}', cidade || 'sua região')
    .replaceAll('{categoria}', (lead.categoria || 'seu segmento').trim())
    .trim()
}

async function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

/**
 * POST /functions/v1/maps-campaign
 * Creates/reuses an outreach_campaign, upserts leads into public.contacts (tag: 'maps'),
 * avoids re-sending to already-contacted phones, and when auto_send_now === true dispatches
 * immediately via WAHA so the Flowik AI Agent can take over replies automatically.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  const auth = await authenticateExtensionRequest(req, 'maps_leads')
  if (auth instanceof Response) return auth

  try {
    const body = (await req.json().catch(() => ({}))) as {
      nome?: string
      mensagem_template?: string
      telefones?: string[]
      auto_send_now?: boolean
      leads_inline?: Array<{
        telefone: string
        nome?: string
        categoria?: string
        endereco?: string
      }>
    }

    const template = String(body.mensagem_template || '').trim()
    const phones = Array.isArray(body.telefones)
      ? Array.from(new Set(body.telefones.filter((t) => /^\+[1-9][0-9]{9,14}$/.test(t)))).slice(0, 500)
      : []

    if (!template || template.length < 5) {
      return extJson({ error: 'Escreva uma mensagem com pelo menos 5 caracteres.' }, 400)
    }
    if (phones.length === 0) {
      return extJson({ error: 'Nenhum lead com WhatsApp válido informado.' }, 400)
    }

    const autoSendNow = body.auto_send_now === true

    const [{ data: existingSent }, { data: prospects }, { data: firstStage }] = await Promise.all([
      auth.admin
        .from('outreach_queue')
        .select('telefone')
        .eq('tenant_id', auth.tenantId)
        .eq('status', 'enviado')
        .in('telefone', phones),
      auth.admin
        .from('prospects')
        .select('id, telefone, nome, categoria, endereco')
        .eq('tenant_id', auth.tenantId)
        .in('telefone', phones),
      auth.admin
        .from('pipeline_stages')
        .select('id')
        .eq('tenant_id', auth.tenantId)
        .order('ordem', { ascending: true })
        .limit(1)
        .maybeSingle(),
    ])

    const alreadySentSet = new Set((existingSent || []).map((r) => r.telefone))
    const inlineMap = new Map<string, { telefone: string; nome?: string; categoria?: string; endereco?: string }>()
    if (Array.isArray(body.leads_inline)) {
      for (const l of body.leads_inline) {
        if (l?.telefone) inlineMap.set(l.telefone, l)
      }
    }

    const prospectMap = new Map<
      string,
      { id: string | null; telefone: string; nome: string | null; categoria: string | null; endereco: string | null }
    >()
    for (const p of prospects || []) {
      prospectMap.set(p.telefone, p)
    }
    for (const phone of phones) {
      if (!prospectMap.has(phone)) {
        const inline = inlineMap.get(phone)
        prospectMap.set(phone, {
          id: null,
          telefone: phone,
          nome: inline?.nome || null,
          categoria: inline?.categoria || null,
          endereco: inline?.endereco || null,
        })
      }
    }

    const jaContatados: string[] = []
    const eligible = []
    for (const phone of phones) {
      if (alreadySentSet.has(phone)) {
        jaContatados.push(phone)
        continue
      }
      const p = prospectMap.get(phone)
      if (p) eligible.push(p)
    }

    if (eligible.length === 0) {
      return extJson({
        ok: true,
        enviados: 0,
        falhas: 0,
        enfileirados: 0,
        ja_contatados: jaContatados,
        results: jaContatados.map((t) => ({ telefone: t, status: 'ja_contatado' })),
      })
    }

    let wahaBase = ''
    let wahaKey = ''
    let sessionName = ''
    if (autoSendNow) {
      wahaBase = (Deno.env.get('WAHA_BASE_URL') || '').trim().replace(/\/+$/, '')
      wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()
      if (!wahaBase || !wahaKey) {
        return extJson({ error: 'Servidor WhatsApp não configurado no backend.' }, 503)
      }
      const { data: sess } = await auth.admin
        .from('whatsapp_sessions')
        .select('waha_session_name, session_name, status')
        .eq('tenant_id', auth.tenantId)
        .eq('status', 'connected')
        .limit(1)
        .maybeSingle()

      sessionName = sess?.waha_session_name || sess?.session_name || ''
      if (!sessionName) {
        return extJson(
          { error: 'Conecte seu WhatsApp no CRM (Conexões) para iniciar o contato automático.' },
          409
        )
      }
    }

    const { data: campaign, error: cErr } = await auth.admin
      .from('outreach_campaigns')
      .insert({
        tenant_id: auth.tenantId,
        created_by: auth.userId,
        nome: String(body.nome || `Prospecção Maps (${new Date().toLocaleDateString('pt-BR')})`).slice(0, 120),
        mensagem_template: template,
        status: 'ativa',
        total_destinatarios: eligible.length,
      })
      .select('id, nome, status, total_destinatarios')
      .single()

    if (cErr || !campaign) {
      return extJson({ error: 'Erro ao criar campanha.' }, 500)
    }

    const queueRows = []
    const contactByPhone = new Map<string, string | null>()
    const renderedByPhone = new Map<string, string>()

    for (const p of eligible) {
      const digits = p.telefone.replace(/\D/g, '')
      const chatId = `${digits}@c.us`
      const { data: existing } = await auth.admin
        .from('contacts')
        .select('id, tags')
        .eq('tenant_id', auth.tenantId)
        .eq('chat_id', chatId)
        .maybeSingle()

      let contactId = existing?.id || null
      if (!contactId) {
        const { data: created } = await auth.admin
          .from('contacts')
          .insert({
            tenant_id: auth.tenantId,
            chat_id: chatId,
            telefone: digits,
            nome: p.nome || digits,
            canal: 'WhatsApp',
            stage_id: firstStage?.id ?? null,
            tags: ['maps'],
          })
          .select('id')
          .single()
        contactId = created?.id || null
      } else {
        const nextTags = Array.from(new Set([...(existing?.tags || []), 'maps']))
        await auth.admin
          .from('contacts')
          .update({ tags: nextTags })
          .eq('id', contactId)
          .eq('tenant_id', auth.tenantId)
      }

      const rendered = renderTemplate(template, p)
      contactByPhone.set(p.telefone, contactId)
      renderedByPhone.set(p.telefone, rendered)

      queueRows.push({
        campaign_id: campaign.id,
        tenant_id: auth.tenantId,
        prospect_id: p.id,
        contact_id: contactId,
        telefone: p.telefone,
        mensagem_renderizada: rendered,
        status: 'pendente',
      })
    }

    const { data: insertedQueue, error: qErr } = await auth.admin
      .from('outreach_queue')
      .insert(queueRows)
      .select('id, telefone, prospect_id, contact_id, mensagem_renderizada')

    if (qErr) return extJson({ error: 'Erro ao registrar envios.' }, 500)

    if (!autoSendNow) {
      for (const p of eligible) {
        if (p.id) {
          await auth.admin
            .from('prospects')
            .update({ status: 'enfileirado' })
            .eq('id', p.id)
            .eq('tenant_id', auth.tenantId)
        }
      }
      return extJson({
        ok: true,
        campaign,
        enviados: 0,
        falhas: 0,
        ja_contatados: jaContatados,
        enfileirados: queueRows.length,
        results: queueRows.map((r) => ({ telefone: r.telefone, status: 'enfileirado' })),
      })
    }

    // Immediate dispatch mode (micro-batch up to 15 per call, 900ms spacing)
    const toSend = (insertedQueue || []).slice(0, 15)
    let enviados = 0
    let falhas = 0
    const results: Array<{ telefone: string; status: string; error?: string }> = jaContatados.map((t) => ({
      telefone: t,
      status: 'ja_contatado',
    }))

    for (let idx = 0; idx < toSend.length; idx++) {
      const item = toSend[idx]
      const digits = item.telefone.replace(/\D/g, '')
      const chatId = `${digits}@c.us`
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
        if (!res.ok) errText = `HTTP ${res.status}`
      } catch (err) {
        errText = err instanceof Error ? err.message.slice(0, 120) : 'erro_rede'
      }

      if (sentOk) {
        enviados++
        await auth.admin
          .from('outreach_queue')
          .update({ status: 'enviado', sent_at: new Date().toISOString(), last_error: null })
          .eq('id', item.id)

        if (item.prospect_id) {
          await auth.admin
            .from('prospects')
            .update({ status: 'contatado' })
            .eq('id', item.prospect_id)
            .eq('tenant_id', auth.tenantId)
        }

        const cId = item.contact_id || contactByPhone.get(item.telefone) || null
        if (cId) {
          await auth.admin.from('messages').insert({
            tenant_id: auth.tenantId,
            contact_id: cId,
            direcao: 'out',
            remetente: 'ia',
            tipo: 'texto',
            conteudo: item.mensagem_renderizada,
          })
        }

        results.push({ telefone: item.telefone, status: 'enviado' })
      } else {
        falhas++
        await auth.admin
          .from('outreach_queue')
          .update({ status: 'falhou', last_error: errText })
          .eq('id', item.id)

        results.push({ telefone: item.telefone, status: 'falhou', error: errText })
      }

      if (idx < toSend.length - 1) {
        await sleep(900)
      }
    }

    const remainingQueued = Math.max(0, (insertedQueue || []).length - toSend.length)
    await auth.admin
      .from('outreach_campaigns')
      .update({
        enviados,
        falhas,
        status: remainingQueued === 0 ? 'concluida' : 'ativa',
        updated_at: new Date().toISOString(),
      })
      .eq('id', campaign.id)

    return extJson({
      ok: true,
      campaign,
      enviados,
      falhas,
      ja_contatados: jaContatados,
      enfileirados: remainingQueued,
      results,
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
