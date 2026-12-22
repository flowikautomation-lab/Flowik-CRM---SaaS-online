import {
  authenticateExtensionRequest,
  extJson,
  extensionCorsHeaders,
} from '../_shared/extension-auth.ts'

/**
 * POST /functions/v1/meet-report
 * Supports actions:
 *   - "generate" (default): closes meeting, creates structured report + editable draft
 *     (contraproposta or briefing with [preencher] placeholders), saves on contact & activities.
 *   - "update_draft": updates rascunho_editavel.
 *   - "send_whatsapp": sends edited draft via WAHA ONLY on explicit user click.
 *   - "delete_meeting": deletes meeting & report (LGPD).
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: extensionCorsHeaders() })
  if (req.method !== 'POST') return extJson({ error: 'Method not allowed' }, 405)

  const auth = await authenticateExtensionRequest(req, 'meet_assistant')
  if (auth instanceof Response) return auth

  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'generate' | 'update_draft' | 'send_whatsapp' | 'delete_meeting'
      meeting_id: string
      contact_id?: string | null
      duracao_segundos?: number
      transcricao?: Array<{ speaker: string; text: string; ts?: string }>
      tipo_rascunho?: 'contraproposta' | 'briefing'
      rascunho_editavel?: string
    }

    const action = body.action || 'generate'
    const meetingId = String(body.meeting_id || '').trim()
    if (!meetingId) return extJson({ error: 'meeting_id obrigatório.' }, 400)

    if (action === 'delete_meeting') {
      await auth.admin
        .from('meetings')
        .delete()
        .eq('id', meetingId)
        .eq('tenant_id', auth.tenantId)
      return extJson({ ok: true, deleted: true })
    }

    if (action === 'update_draft') {
      await auth.admin
        .from('meeting_reports')
        .update({
          rascunho_editavel: String(body.rascunho_editavel || ''),
          updated_at: new Date().toISOString(),
        })
        .eq('meeting_id', meetingId)
        .eq('tenant_id', auth.tenantId)
      return extJson({ ok: true })
    }

    if (action === 'send_whatsapp') {
      const text = String(body.rascunho_editavel || '').trim()
      if (!text) return extJson({ error: 'Rascunho vazio.' }, 400)
      if (!body.contact_id) return extJson({ error: 'Selecione um contato com WhatsApp.' }, 400)

      const [{ data: contact }, { data: sess }] = await Promise.all([
        auth.admin
          .from('contacts')
          .select('id, chat_id, telefone')
          .eq('id', body.contact_id)
          .eq('tenant_id', auth.tenantId)
          .maybeSingle(),
        auth.admin
          .from('whatsapp_sessions')
          .select('waha_session_name, session_name, status')
          .eq('tenant_id', auth.tenantId)
          .eq('status', 'connected')
          .limit(1)
          .maybeSingle(),
      ])

      const sessionName = sess?.waha_session_name || sess?.session_name
      const wahaBase = (Deno.env.get('WAHA_BASE_URL') || '').trim().replace(/\/+$/, '')
      const wahaKey = (Deno.env.get('WAHA_API_KEY') || '').trim()
      if (!contact || !sessionName || !wahaBase || !wahaKey) {
        return extJson({ error: 'WhatsApp não conectado para envio.' }, 409)
      }

      const chatId = contact.chat_id || `${String(contact.telefone || '').replace(/\D/g, '')}@c.us`
      const res = await fetch(`${wahaBase}/api/sendText`, {
        method: 'POST',
        redirect: 'manual',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': wahaKey },
        body: JSON.stringify({ session: sessionName, chatId, text }),
      })
      if (!res.ok) return extJson({ error: 'Falha ao enviar mensagem pelo WhatsApp.' }, 502)

      await auth.admin.from('messages').insert({
        tenant_id: auth.tenantId,
        contact_id: contact.id,
        direcao: 'out',
        remetente: 'humano',
        tipo: 'texto',
        conteudo: text,
      })
      return extJson({ ok: true, sent: true })
    }

    // Generate structured report
    const lines = Array.isArray(body.transcricao) ? body.transcricao : []
    const fullText = lines.map((l) => `${l.speaker}: ${l.text}`).join('\n')
    const tipoRascunho = body.tipo_rascunho === 'contraproposta' ? 'contraproposta' : 'briefing'
    const duracaoSeg = Math.max(0, Number(body.duracao_segundos || 0))

    // Detect topics & objections deterministically (zero hallucination)
    const objecoes: Array<{ tema: string; observacao: string }> = []
    if (/\b(caro|preço|preco|valor|desconto)\b/i.test(fullText)) {
      objecoes.push({ tema: 'Preço', observacao: 'Mencionado durante a reunião — revisar condição oficial.' })
    }
    if (/\b(prazo|tempo|entrega|urgente)\b/i.test(fullText)) {
      objecoes.push({ tema: 'Prazo', observacao: 'Validar cronograma real com a equipe antes de confirmar.' })
    }
    if (/\b(concorrente|outra empresa|cotação)\b/i.test(fullText)) {
      objecoes.push({ tema: 'Concorrente', observacao: 'Lead comparando alternativas no mercado.' })
    }
    if (/\b(vou pensar|sócio|diretoria|depois)\b/i.test(fullText)) {
      objecoes.push({ tema: 'Decisão pendente', observacao: 'Necessário alinhamento interno do lead.' })
    }

    const topicos = lines
      .filter((l) => l.text && l.text.length > 20)
      .slice(0, 6)
      .map((l) => `${l.speaker}: ${l.text.slice(0, 110)}`)

    let temperatura: 'quente' | 'morno' | 'frio' = 'morno'
    let justificativa = 'Conversa exploratória com pontos a validar.'
    if (/\b(fechar|contratar|aprovado|pagar|proposta|próximo passo|vamos começar)\b/i.test(fullText)) {
      temperatura = 'quente'
      justificativa = 'Lead demonstrou intenção clara de avanço ou contratação.'
    } else if (/\b(sem interesse|não tenho|cancelar|não agora)\b/i.test(fullText)) {
      temperatura = 'frio'
      justificativa = 'Lead indicou falta de interesse ou prioridade no momento.'
    }

    const resumo =
      lines.length > 0
        ? `Reunião registrada com ${lines.length} falas (${Math.ceil(duracaoSeg / 60)} min). Principais pontos registrados na transcrição abaixo.`
        : 'Reunião encerrada sem falas transcritas registradas.'

    const proximosPassos = [
      { acao: 'Revisar relatório e confirmar informações com [preencher]', responsavel: 'Você', prazo: '[preencher data]' },
      { acao: 'Enviar acompanhamento oficial ao lead', responsavel: 'Você', prazo: '[preencher data]' },
    ]

    const { data: contact } = body.contact_id
      ? await auth.admin
          .from('contacts')
          .select('id, nome, empresa')
          .eq('id', body.contact_id)
          .eq('tenant_id', auth.tenantId)
          .maybeSingle()
      : { data: null }

    const leadLabel = contact?.nome || '[preencher nome do cliente]'
    const rascunho =
      tipoRascunho === 'contraproposta'
        ? [
            `Olá, ${leadLabel}! Obrigado pela reunião de hoje.`,
            '',
            'Conforme conversamos, segue o rascunho da nossa proposta (revisar antes de enviar):',
            '• Escopo: [preencher escopo oficial]',
            '• Investimento: [preencher valor oficial da tabela]',
            '• Prazo de entrega: [preencher prazo real]',
            '• Validade / garantia: [preencher condição oficial]',
            '',
            'Fico à disposição para ajustarmos qualquer detalhe!',
          ].join('\n')
        : [
            `Briefing da reunião — ${leadLabel}`,
            `Empresa: ${contact?.empresa || '[preencher empresa]'}`,
            `Temperatura: ${temperatura} (${justificativa})`,
            '',
            'Objetivo do cliente: [preencher objetivo]',
            'Escopo discutido: [preencher escopo]',
            `Objeções identificadas: ${objecoes.map((o) => o.tema).join(', ') || 'Nenhuma registrada'}`,
            'Próximo passo: [preencher data e responsável]',
          ].join('\n')

    await auth.admin
      .from('meetings')
      .update({
        status: 'encerrada',
        duracao_segundos: duracaoSeg,
        transcricao: lines.slice(-500),
        ended_at: new Date().toISOString(),
        contact_id: body.contact_id || null,
      })
      .eq('id', meetingId)
      .eq('tenant_id', auth.tenantId)

    const { data: report, error: rErr } = await auth.admin
      .from('meeting_reports')
      .upsert(
        {
          meeting_id: meetingId,
          tenant_id: auth.tenantId,
          contact_id: body.contact_id || null,
          resumo,
          topicos,
          objecoes,
          proximos_passos: proximosPassos,
          temperatura_lead: temperatura,
          justificativa_temperatura: justificativa,
          tipo_rascunho: tipoRascunho,
          rascunho_editavel: rascunho,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'meeting_id' }
      )
      .select()
      .single()

    if (rErr) return extJson({ error: 'Erro ao salvar relatório.' }, 500)

    // Save follow-up activity & update contact temperature
    const { data: tenant } = await auth.admin
      .from('tenants')
      .select('organization_id')
      .eq('id', auth.tenantId)
      .maybeSingle()

    if (tenant?.organization_id) {
      await auth.admin.from('activities').insert({
        organization_id: tenant.organization_id,
        tenant_id: auth.tenantId,
        contact_id: body.contact_id || null,
        activity_type: 'meeting_followup',
        title: `Follow-up reunião — ${leadLabel}`,
        description: resumo,
        completed: false,
      })
    }

    if (body.contact_id) {
      await auth.admin
        .from('contacts')
        .update({ lead_temperature: temperatura })
        .eq('id', body.contact_id)
        .eq('tenant_id', auth.tenantId)
    }

    return extJson({ ok: true, report })
  } catch (err) {
    return extJson({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
