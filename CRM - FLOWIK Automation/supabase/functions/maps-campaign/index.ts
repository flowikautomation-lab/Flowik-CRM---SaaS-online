import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

const OPTOUT_FOOTER = '\n\nResponda SAIR para não receber mais.'

function renderTemplate(
  template: string,
  lead: { nome?: string | null; endereco?: string | null; categoria?: string | null },
  companyName: string
): string {
  const cidadeMatch = (lead.endereco || '').match(/([A-Za-zÀ-ÿ\s]+)\s*[-–/]\s*[A-Z]{2}/)
  const cidade = cidadeMatch ? cidadeMatch[1].trim() : ''
  let text = template
    .replaceAll('{nome}', (lead.nome || 'tudo bem').trim())
    .replaceAll('{cidade}', cidade || 'sua região')
    .replaceAll('{categoria}', (lead.categoria || 'seu segmento').trim())
    .trim()

  if (companyName && !text.toLowerCase().includes(companyName.toLowerCase())) {
    text = `Olá! Aqui é da ${companyName}.\n\n${text}`
  }
  if (!/responda\s+sair/i.test(text)) {
    text = `${text}${OPTOUT_FOOTER}`
  }
  return text
}

/**
 * POST /functions/v1/maps-campaign
 * Creates an outreach_campaign, upserts selected leads into public.contacts (tag: 'maps'),
 * and enqueues personalized messages (with company ID + "Responda SAIR...") into outreach_queue.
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
    }

    const template = String(body.mensagem_template || '').trim()
    const phones = Array.isArray(body.telefones)
      ? Array.from(new Set(body.telefones.filter((t) => /^\+[1-9][0-9]{9,14}$/.test(t)))).slice(0, 500)
      : []

    if (!template || template.length < 10) {
      return extJson({ error: 'Escreva uma mensagem com pelo menos 10 caracteres.' }, 400)
    }
    if (phones.length === 0) {
      return extJson({ error: 'Selecione pelo menos 1 lead com WhatsApp válido.' }, 400)
    }

    const [{ data: tenant }, { data: optOuts }, { data: prospects }, { data: firstStage }] =
      await Promise.all([
        auth.admin.from('tenants').select('nome').eq('id', auth.tenantId).maybeSingle(),
        auth.admin
          .from('opt_outs')
          .select('telefone')
          .eq('tenant_id', auth.tenantId)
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

    const blockedSet = new Set((optOuts || []).map((o) => o.telefone))
    const validProspects = (prospects || []).filter((p) => !blockedSet.has(p.telefone))
    if (validProspects.length === 0) {
      return extJson({ error: 'Nenhum prospect elegível encontrado (verifique descadastros).' }, 400)
    }

    const companyName = tenant?.nome || 'nossa empresa'
    const { data: campaign, error: cErr } = await auth.admin
      .from('outreach_campaigns')
      .insert({
        tenant_id: auth.tenantId,
        created_by: auth.userId,
        nome: String(body.nome || `Captação Maps (${new Date().toLocaleDateString('pt-BR')})`).slice(0, 120),
        mensagem_template: template,
        status: 'ativa',
        total_destinatarios: validProspects.length,
      })
      .select('id, nome, status, total_destinatarios')
      .single()

    if (cErr || !campaign) {
      return extJson({ error: 'Erro ao criar campanha.' }, 500)
    }

    const queueRows = []
    for (const p of validProspects) {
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

      queueRows.push({
        campaign_id: campaign.id,
        tenant_id: auth.tenantId,
        prospect_id: p.id,
        contact_id: contactId,
        telefone: p.telefone,
        mensagem_renderizada: renderTemplate(template, p, companyName),
        status: 'pendente',
      })

      await auth.admin
        .from('prospects')
        .update({ status: 'enfileirado' })
        .eq('id', p.id)
        .eq('tenant_id', auth.tenantId)
    }

    const { error: qErr } = await auth.admin.from('outreach_queue').insert(queueRows)
    if (qErr) return extJson({ error: 'Erro ao enfileirar envios.' }, 500)

    return extJson({
      ok: true,
      campaign,
      enfileirados: queueRows.length,
    })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
