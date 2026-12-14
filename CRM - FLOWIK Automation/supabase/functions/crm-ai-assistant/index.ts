import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { decryptSecret } from '../_shared/crypto.ts'

type AIProvider = 'openai' | 'gemini' | 'anthropic' | 'openai_compatible'

interface ActionRecord {
  tool: string
  label: string
  detail: string
  route?: string
}

interface ToolDef {
  name: string
  description: string
  parameters: Record<string, unknown>
}

const CRM_TOOLS: ToolDef[] = [
  {
    name: 'buscar_leads',
    description:
      'Busca e filtra contatos/leads do workspace atual por texto (nome, telefone, empresa, notas), estágio do funil ou canal.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Termo de busca em nome, telefone, empresa ou notas' },
        stage_nome: { type: 'string', description: 'Nome do estágio do funil (ex: Qualificado, Novo lead)' },
        canal: { type: 'string', description: 'Canal de origem (ex: WhatsApp, Instagram, Google)' },
        limit: { type: 'integer', description: 'Máximo de resultados (1 a 15)' },
      },
    },
  },
  {
    name: 'resumo_pipeline',
    description:
      'Calcula métricas resumidas do funil de vendas por estágio e canal (quantidade, valor estimado, custo e ROI).',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'consultar_produtos',
    description:
      'Consulta o catálogo de produtos e serviços ativos do workspace por termo ou categoria.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Nome, SKU ou palavra-chave do produto/serviço' },
        categoria: { type: 'string', description: 'Categoria do produto' },
        limit: { type: 'integer', description: 'Máximo de resultados (1 a 20)' },
      },
    },
  },
  {
    name: 'atualizar_lead',
    description:
      'Atualiza dados de um lead/contato existente no workspace (mover estágio, valor estimado, canal, custo, empresa, tags ou adicionar nota).',
    parameters: {
      type: 'object',
      properties: {
        contact_id: { type: 'string', description: 'UUID do contato (preferencial se conhecido)' },
        lead_busca: { type: 'string', description: 'Nome ou telefone do lead caso contact_id não seja conhecido' },
        stage_nome: { type: 'string', description: 'Novo estágio do funil para mover o lead' },
        valor_estimado: { type: 'number', description: 'Novo valor estimado em reais (R$)' },
        canal: { type: 'string', description: 'Canal de origem do lead' },
        custo: { type: 'number', description: 'Custo de aquisição do lead em reais' },
        empresa: { type: 'string', description: 'Nome da empresa do lead' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Lista completa de tags do lead',
        },
        adicionar_nota: { type: 'string', description: 'Texto de anotação para acrescentar às notas do lead' },
      },
    },
  },
  {
    name: 'criar_lead',
    description: 'Cadastra um novo lead/contato no pipeline do workspace atual.',
    parameters: {
      type: 'object',
      properties: {
        nome: { type: 'string', description: 'Nome completo do lead' },
        telefone: { type: 'string', description: 'Telefone com DDD (ex: 11999998888)' },
        empresa: { type: 'string', description: 'Empresa do lead' },
        canal: { type: 'string', description: 'Canal de origem (ex: Indicação, Instagram, WhatsApp)' },
        valor_estimado: { type: 'number', description: 'Valor potencial da oportunidade em R$' },
        custo: { type: 'number', description: 'Custo de aquisição em R$' },
        stage_nome: { type: 'string', description: 'Estágio inicial opcional' },
        notas: { type: 'string', description: 'Observações comerciais iniciais' },
      },
      required: ['nome', 'telefone'],
    },
  },
  {
    name: 'criar_agendamento',
    description:
      'Agenda uma reunião, call ou atendimento na Agenda do workspace, opcionalmente vinculado a um lead.',
    parameters: {
      type: 'object',
      properties: {
        titulo: { type: 'string', description: 'Título do compromisso' },
        inicio_iso: { type: 'string', description: 'Data e hora de início em ISO-8601 com fuso (ex: 2026-12-15T14:00:00-03:00)' },
        fim_iso: { type: 'string', description: 'Data e hora de término em ISO-8601 (opcional; padrão +1h)' },
        descricao: { type: 'string', description: 'Pauta ou detalhes do agendamento' },
        contact_id: { type: 'string', description: 'UUID do contato vinculado (opcional)' },
        lead_nome: { type: 'string', description: 'Nome do lead para vincular caso contact_id não esteja disponível' },
      },
      required: ['titulo', 'inicio_iso'],
    },
  },
]

function normalizeBaseUrl(url: string | null | undefined, fallback: string): string {
  const clean = (url || '').trim().replace(/\/+$/, '')
  return clean || fallback
}

async function executeCrmTool(
  toolName: string,
  args: Record<string, unknown>,
  userClient: SupabaseClient,
  tenantId: string,
  stages: Array<{ id: string; nome: string; tipo: string }>,
  actionsTaken: ActionRecord[]
): Promise<unknown> {
  const stageById = new Map(stages.map((s) => [s.id, s.nome]))

  const findStage = (stageName?: string) => {
    if (!stageName) return null
    const target = stageName.trim().toLowerCase()
    return (
      stages.find((s) => s.nome.toLowerCase() === target) ||
      stages.find((s) => s.nome.toLowerCase().includes(target)) ||
      null
    )
  }

  if (toolName === 'buscar_leads') {
    const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
    const stageNome = typeof args.stage_nome === 'string' ? args.stage_nome.trim().toLowerCase() : ''
    const canal = typeof args.canal === 'string' ? args.canal.trim().toLowerCase() : ''
    const limit = Math.min(15, Math.max(1, Number(args.limit || 10)))

    const { data, error } = await userClient
      .from('contacts')
      .select('id, nome, telefone, empresa, canal, custo, valor_estimado, stage_id, tags, notas, ia_pausada, ultima_msg_em, ultima_msg_preview')
      .eq('tenant_id', tenantId)
      .order('ultima_msg_em', { ascending: false, nullsFirst: false })
      .limit(100)

    if (error) return { error: error.message }

    const filtered = (data || [])
      .filter((c) => {
        const sName = (c.stage_id ? stageById.get(c.stage_id) || '' : '').toLowerCase()
        if (stageNome && !sName.includes(stageNome)) return false
        if (canal && !(c.canal || '').toLowerCase().includes(canal)) return false
        if (query) {
          const hay = `${c.nome || ''} ${c.telefone || ''} ${c.empresa || ''} ${c.notas || ''} ${c.ultima_msg_preview || ''}`.toLowerCase()
          if (!hay.includes(query)) return false
        }
        return true
      })
      .slice(0, limit)
      .map((c) => ({
        ...c,
        estagio: c.stage_id ? stageById.get(c.stage_id) || 'Sem estágio' : 'Sem estágio',
      }))

    actionsTaken.push({
      tool: 'buscar_leads',
      label: 'Leads consultados',
      detail: `${filtered.length} contato(s) encontrado(s)`,
      route: '/contatos',
    })

    return { total: filtered.length, leads: filtered }
  }

  if (toolName === 'resumo_pipeline') {
    const { data, error } = await userClient
      .from('contacts')
      .select('stage_id, valor_estimado, custo, canal')
      .eq('tenant_id', tenantId)
      .limit(500)

    if (error) return { error: error.message }

    const byStage: Record<string, { estagio: string; quantidade: number; valor_estimado: number }> = {}
    for (const st of stages) {
      byStage[st.id] = { estagio: st.nome, quantidade: 0, valor_estimado: 0 }
    }
    const byChannel: Record<string, { canal: string; leads: number; valor_estimado: number; custo: number }> = {}

    let totalValor = 0
    let totalCusto = 0

    for (const c of data || []) {
      const val = Number(c.valor_estimado || 0)
      const cst = Number(c.custo || 0)
      totalValor += val
      totalCusto += cst

      if (c.stage_id && byStage[c.stage_id]) {
        byStage[c.stage_id].quantidade += 1
        byStage[c.stage_id].valor_estimado += val
      }
      const ch = (c.canal || 'Não informado').trim() || 'Não informado'
      if (!byChannel[ch]) byChannel[ch] = { canal: ch, leads: 0, valor_estimado: 0, custo: 0 }
      byChannel[ch].leads += 1
      byChannel[ch].valor_estimado += val
      byChannel[ch].custo += cst
    }

    actionsTaken.push({
      tool: 'resumo_pipeline',
      label: 'Funil analisado',
      detail: `${(data || []).length} leads no pipeline`,
      route: '/dashboard',
    })

    return {
      total_leads: (data || []).length,
      valor_total_estimado: totalValor,
      custo_total_aquisicao: totalCusto,
      por_estagio: Object.values(byStage),
      por_canal: Object.values(byChannel),
    }
  }

  if (toolName === 'consultar_produtos') {
    const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : ''
    const categoria = typeof args.categoria === 'string' ? args.categoria.trim().toLowerCase() : ''
    const limit = Math.min(20, Math.max(1, Number(args.limit || 15)))

    const { data, error } = await userClient
      .from('products')
      .select('id, nome, sku, categoria, preco, estoque, descricao, ativo')
      .eq('tenant_id', tenantId)
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(100)

    if (error) return { error: error.message }

    const filtered = (data || [])
      .filter((p) => {
        if (categoria && !(p.categoria || '').toLowerCase().includes(categoria)) return false
        if (query) {
          const hay = `${p.nome} ${p.sku || ''} ${p.categoria || ''} ${p.descricao || ''}`.toLowerCase()
          if (!hay.includes(query)) return false
        }
        return true
      })
      .slice(0, limit)

    actionsTaken.push({
      tool: 'consultar_produtos',
      label: 'Produtos consultados',
      detail: `${filtered.length} item(ns) retornado(s)`,
      route: '/produtos',
    })

    return { total: filtered.length, produtos: filtered }
  }

  if (toolName === 'atualizar_lead') {
    const contactId = typeof args.contact_id === 'string' ? args.contact_id.trim() : ''
    const leadBusca = typeof args.lead_busca === 'string' ? args.lead_busca.trim().toLowerCase() : ''

    let targetContact: {
      id: string
      nome: string | null
      telefone: string | null
      notas: string | null
    } | null = null

    if (contactId) {
      const { data } = await userClient
        .from('contacts')
        .select('id, nome, telefone, notas')
        .eq('id', contactId)
        .eq('tenant_id', tenantId)
        .maybeSingle()
      targetContact = data
    } else if (leadBusca) {
      const { data } = await userClient
        .from('contacts')
        .select('id, nome, telefone, notas')
        .eq('tenant_id', tenantId)
        .limit(100)
      targetContact =
        (data || []).find((c) =>
          `${c.nome || ''} ${c.telefone || ''}`.toLowerCase().includes(leadBusca)
        ) || null
    }

    if (!targetContact) {
      return { error: 'Lead não encontrado neste workspace. Informe o nome exato ou contact_id.' }
    }

    const patch: Record<string, unknown> = {}
    const summaryParts: string[] = []

    if (typeof args.stage_nome === 'string' && args.stage_nome.trim()) {
      const matchedStage = findStage(args.stage_nome)
      if (!matchedStage) {
        return {
          error: `Estágio "${args.stage_nome}" não encontrado. Estágios válidos: ${stages.map((s) => s.nome).join(', ')}`,
        }
      }
      patch.stage_id = matchedStage.id
      summaryParts.push(`estágio → ${matchedStage.nome}`)
    }
    if (typeof args.valor_estimado === 'number' && Number.isFinite(args.valor_estimado)) {
      patch.valor_estimado = args.valor_estimado
      summaryParts.push(`valor R$ ${args.valor_estimado}`)
    }
    if (typeof args.custo === 'number' && Number.isFinite(args.custo)) {
      patch.custo = args.custo
    }
    if (typeof args.canal === 'string') {
      patch.canal = args.canal.trim() || null
    }
    if (typeof args.empresa === 'string') {
      patch.empresa = args.empresa.trim() || null
    }
    if (Array.isArray(args.tags)) {
      patch.tags = args.tags.map((t) => String(t).trim()).filter(Boolean)
    }
    if (typeof args.adicionar_nota === 'string' && args.adicionar_nota.trim()) {
      const existingNotes = (targetContact.notas || '').trim()
      const stamp = new Date().toLocaleDateString('pt-BR')
      const newLine = `[OS Intelligence ${stamp}] ${args.adicionar_nota.trim()}`
      patch.notas = existingNotes ? `${existingNotes}\n${newLine}` : newLine
      summaryParts.push('nota adicionada')
    }

    if (Object.keys(patch).length === 0) {
      return { error: 'Nenhum campo válido informado para atualização.' }
    }

    const { data: updated, error: updErr } = await userClient
      .from('contacts')
      .update(patch)
      .eq('id', targetContact.id)
      .eq('tenant_id', tenantId)
      .select('id, nome, telefone, empresa, valor_estimado, stage_id, canal, tags')
      .single()

    if (updErr) return { error: updErr.message }

    const leadLabel = updated.nome || updated.telefone || 'Contato'
    actionsTaken.push({
      tool: 'atualizar_lead',
      label: 'Lead atualizado',
      detail: `${leadLabel}${summaryParts.length ? ` (${summaryParts.join(', ')})` : ''}`,
      route: '/contatos',
    })

    return {
      ok: true,
      lead: {
        ...updated,
        estagio: updated.stage_id ? stageById.get(updated.stage_id) : null,
      },
    }
  }

  if (toolName === 'criar_lead') {
    const nome = typeof args.nome === 'string' ? args.nome.trim() : ''
    const telefone = typeof args.telefone === 'string' ? args.telefone.trim() : ''
    if (!nome || !telefone) {
      return { error: 'Nome e telefone são obrigatórios para criar um lead.' }
    }

    const digits = telefone.replace(/\D/g, '')
    const chatId = digits ? `${digits}@c.us` : `manual_${Date.now()}`
    const matchedStage = typeof args.stage_nome === 'string' ? findStage(args.stage_nome) : null

    const { data: created, error: insErr } = await userClient
      .from('contacts')
      .insert({
        tenant_id: tenantId,
        nome,
        telefone,
        chat_id: chatId,
        empresa: typeof args.empresa === 'string' ? args.empresa.trim() || null : null,
        canal: typeof args.canal === 'string' ? args.canal.trim() || null : null,
        valor_estimado: typeof args.valor_estimado === 'number' ? args.valor_estimado : null,
        custo: typeof args.custo === 'number' ? args.custo : null,
        stage_id: matchedStage?.id || null,
        notas: typeof args.notas === 'string' ? args.notas.trim() || null : null,
      })
      .select('id, nome, telefone, empresa, canal, valor_estimado, stage_id')
      .single()

    if (insErr) return { error: insErr.message }

    actionsTaken.push({
      tool: 'criar_lead',
      label: 'Lead criado',
      detail: `${created.nome} (${created.telefone})`,
      route: '/contatos',
    })

    return { ok: true, lead: created }
  }

  if (toolName === 'criar_agendamento') {
    const titulo = typeof args.titulo === 'string' ? args.titulo.trim() : ''
    const inicioRaw = typeof args.inicio_iso === 'string' ? args.inicio_iso.trim() : ''
    if (!titulo || !inicioRaw) {
      return { error: 'Título e data/hora de início (inicio_iso) são obrigatórios.' }
    }

    const startDate = new Date(inicioRaw)
    if (Number.isNaN(startDate.getTime())) {
      return { error: 'Formato de inicio_iso inválido. Use ISO-8601 válido.' }
    }

    let endDate = new Date(startDate.getTime() + 60 * 60 * 1000)
    if (typeof args.fim_iso === 'string' && args.fim_iso.trim()) {
      const parsedEnd = new Date(args.fim_iso.trim())
      if (!Number.isNaN(parsedEnd.getTime()) && parsedEnd > startDate) {
        endDate = parsedEnd
      }
    }

    let resolvedContactId: string | null =
      typeof args.contact_id === 'string' && args.contact_id.trim() ? args.contact_id.trim() : null

    if (!resolvedContactId && typeof args.lead_nome === 'string' && args.lead_nome.trim()) {
      const needle = args.lead_nome.trim().toLowerCase()
      const { data: candidates } = await userClient
        .from('contacts')
        .select('id, nome')
        .eq('tenant_id', tenantId)
        .limit(80)
      const hit = (candidates || []).find((c) => (c.nome || '').toLowerCase().includes(needle))
      if (hit) resolvedContactId = hit.id
    }

    const { data: appt, error: apptErr } = await userClient
      .from('appointments')
      .insert({
        tenant_id: tenantId,
        contact_id: resolvedContactId,
        titulo,
        descricao: typeof args.descricao === 'string' ? args.descricao.trim() || null : null,
        inicio: startDate.toISOString(),
        fim: endDate.toISOString(),
        status: 'agendado',
        origem: 'os_intelligence',
      })
      .select('id, titulo, inicio, fim, status, contact_id')
      .single()

    if (apptErr) return { error: apptErr.message }

    actionsTaken.push({
      tool: 'criar_agendamento',
      label: 'Agendamento criado',
      detail: `${appt.titulo} (${startDate.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })})`,
      route: '/agenda',
    })

    return { ok: true, agendamento: appt }
  }

  return { error: `Ferramenta desconhecida: ${toolName}` }
}

async function runLlmWithTools(params: {
  provider: AIProvider
  model: string
  baseUrl: string | null
  apiKey: string
  maxOutputTokens: number
  systemPrompt: string
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  userMessage: string
  executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>
}): Promise<string> {
  const {
    provider,
    model,
    baseUrl,
    apiKey,
    maxOutputTokens,
    systemPrompt,
    history,
    userMessage,
    executeTool,
  } = params

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25000)

  try {
    if (provider === 'openai' || provider === 'openai_compatible') {
      const base = normalizeBaseUrl(baseUrl, 'https://api.openai.com/v1')
      const messages: Array<Record<string, unknown>> = [
        { role: 'system', content: systemPrompt },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: userMessage },
      ]

      const openAiTools = CRM_TOOLS.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }))

      for (let round = 0; round < 3; round++) {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            tools: openAiTools,
            tool_choice: round < 2 ? 'auto' : 'none',
            max_tokens: maxOutputTokens,
            temperature: 0.4,
          }),
        })

        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error?.message || `Provedor retornou HTTP ${res.status}`)
        }

        const choice = data?.choices?.[0]?.message
        if (!choice) throw new Error('Resposta vazia do provedor de IA')

        const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : []
        if (toolCalls.length === 0 || round === 2) {
          return String(choice.content || '').trim()
        }

        messages.push({
          role: 'assistant',
          content: choice.content || null,
          tool_calls: toolCalls,
        })

        for (const tc of toolCalls) {
          const fnName = String(tc?.function?.name || '')
          let parsedArgs: Record<string, unknown> = {}
          try {
            parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {}
          } catch {
            parsedArgs = {}
          }
          const result = await executeTool(fnName, parsedArgs)
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          })
        }
      }
      return ''
    }

    if (provider === 'gemini') {
      const base = normalizeBaseUrl(baseUrl, 'https://generativelanguage.googleapis.com/v1beta')
      const url = `${base}/models/${encodeURIComponent(model)}:generateContent`

      const contents: Array<Record<string, unknown>> = [
        ...history.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        { role: 'user', parts: [{ text: userMessage }] },
      ]

      const geminiTools = [
        {
          functionDeclarations: CRM_TOOLS.map((t) => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters,
          })),
        },
      ]

      for (let round = 0; round < 3; round++) {
        const payload: Record<string, unknown> = {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens, temperature: 0.4 },
        }
        if (round < 2) {
          payload.tools = geminiTools
        }

        const res = await fetch(url, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        })

        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error?.message || `Gemini retornou HTTP ${res.status}`)
        }

        const candidateContent = data?.candidates?.[0]?.content
        const parts = Array.isArray(candidateContent?.parts) ? candidateContent.parts : []
        const fnCalls = parts.filter((p: Record<string, unknown>) => p.functionCall)

        if (fnCalls.length === 0 || round === 2) {
          const text = parts
            .map((p: Record<string, unknown>) => (typeof p.text === 'string' ? p.text : ''))
            .join('\n')
            .trim()
          return text
        }

        contents.push({ role: 'model', parts })
        const responseParts: Array<Record<string, unknown>> = []
        for (const callPart of fnCalls) {
          const call = callPart.functionCall as { name?: string; args?: Record<string, unknown> }
          const fnName = String(call?.name || '')
          const fnArgs = call?.args && typeof call.args === 'object' ? call.args : {}
          const result = await executeTool(fnName, fnArgs)
          responseParts.push({
            functionResponse: {
              name: fnName,
              response: { result },
            },
          })
        }
        contents.push({ role: 'user', parts: responseParts })
      }
      return ''
    }

    if (provider === 'anthropic') {
      const base = normalizeBaseUrl(baseUrl, 'https://api.anthropic.com/v1')
      const messages: Array<Record<string, unknown>> = [
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: userMessage },
      ]

      const anthropicTools = CRM_TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }))

      for (let round = 0; round < 3; round++) {
        const payload: Record<string, unknown> = {
          model,
          max_tokens: maxOutputTokens,
          system: systemPrompt,
          messages,
        }
        if (round < 2) {
          payload.tools = anthropicTools
        }

        const res = await fetch(`${base}/messages`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify(payload),
        })

        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error?.message || `Anthropic retornou HTTP ${res.status}`)
        }

        const blocks = Array.isArray(data?.content) ? data.content : []
        const toolUses = blocks.filter((b: Record<string, unknown>) => b.type === 'tool_use')

        if (toolUses.length === 0 || round === 2) {
          const text = blocks
            .filter((b: Record<string, unknown>) => b.type === 'text')
            .map((b: Record<string, unknown>) => String(b.text || ''))
            .join('\n')
            .trim()
          return text
        }

        messages.push({ role: 'assistant', content: blocks })
        const toolResults: Array<Record<string, unknown>> = []
        for (const tu of toolUses) {
          const fnName = String(tu.name || '')
          const fnArgs = tu.input && typeof tu.input === 'object' ? (tu.input as Record<string, unknown>) : {}
          const result = await executeTool(fnName, fnArgs)
          toolResults.push({
            type: 'tool_result',
            tool_use_id: tu.id,
            content: JSON.stringify(result),
          })
        }
        messages.push({ role: 'user', content: toolResults })
      }
      return ''
    }

    throw new Error('Provedor LLM não suportado')
  } finally {
    clearTimeout(timer)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return jsonResponse({ error: 'Não autenticado' }, 401)

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userErr } = await userClient.auth.getUser()
    if (userErr || !userData?.user) {
      return jsonResponse({ error: 'Sessão inválida ou expirada' }, 401)
    }
    const userId = userData.user.id

    const body = await req.json().catch(() => ({}))
    const tenantId = String(body.tenant_id || '').trim()
    const incomingThreadId = typeof body.thread_id === 'string' ? body.thread_id.trim() : ''
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : ''
    const charCount = [...rawMessage].length

    if (!tenantId) {
      return jsonResponse({ error: 'tenant_id é obrigatório' }, 400)
    }
    if (charCount === 0) {
      return jsonResponse({ error: 'Digite uma mensagem antes de enviar' }, 400)
    }
    if (charCount > 1000) {
      return jsonResponse(
        { error: `Mensagem excede o limite de 1.000 caracteres (${charCount} enviados).` },
        400
      )
    }

    const { data: isMember } = await userClient.rpc('is_member', { t: tenantId })
    if (!isMember) {
      return jsonResponse({ error: 'Você não tem permissão neste workspace' }, 403)
    }

    const admin = createClient(supabaseUrl, serviceKey)

    const { data: settings, error: settingsErr } = await admin
      .from('platform_ai_settings')
      .select('provider, model, base_url, api_key_encrypted, ativo, max_output_tokens')
      .eq('id', true)
      .maybeSingle()

    if (settingsErr) throw settingsErr

    if (!settings || !settings.ativo || !settings.api_key_encrypted) {
      return jsonResponse(
        {
          code: 'AI_DISABLED',
          error:
            'A OS Intelligence ainda não foi ativada ou configurada pelo Super Administrador.',
        },
        503
      )
    }

    const { data: rateRes, error: rateErr } = await admin.rpc('acquire_ai_rate_limit', {
      p_user_id: userId,
      p_tenant_id: tenantId,
    })
    if (rateErr) throw rateErr

    if (!rateRes?.allowed) {
      const reason = String(rateRes?.reason || 'rate_limit')
      const waitSec = Number(rateRes?.retry_after_seconds || 30)
      const reasonMessages: Record<string, string> = {
        concurrent: `Você já tem uma solicitação em andamento. Aguarde a resposta atual ou tente em ${waitSec}s.`,
        user_minute: `Limite de velocidade atingido (6 envios/minuto). Tente novamente em ${waitSec}s.`,
        user_hour: `Limite horário atingido (20 envios/hora). Tente novamente em alguns minutos.`,
        tenant_minute: `Este workspace atingiu o pico de solicitações por minuto. Tente em ${waitSec}s.`,
      }
      return jsonResponse(
        {
          code: 'RATE_LIMITED',
          reason,
          retry_after_seconds: waitSec,
          error: reasonMessages[reason] || 'Muitas solicitações em sequência. Aguarde alguns segundos.',
        },
        429
      )
    }

    let quotaConsumed = false
    try {
      const { data: quotaRes, error: quotaErr } = await admin.rpc('consume_ai_weekly_quota', {
        p_user_id: userId,
        p_chars: charCount,
      })
      if (quotaErr) throw quotaErr

      if (!quotaRes?.allowed) {
        const remaining = Number(quotaRes?.chars_remaining ?? 0)
        return jsonResponse(
          {
            code: 'QUOTA_EXCEEDED',
            usage: quotaRes,
            error:
              remaining === 0
                ? 'Você atingiu sua cota semanal de 1.000 caracteres na OS Intelligence.'
                : `Sua mensagem tem ${charCount} caracteres, mas restam apenas ${remaining} na sua cota semanal.`,
          },
          429
        )
      }
      quotaConsumed = true

      // Validar ou criar thread pertencente ao próprio usuário + tenant
      let threadId = incomingThreadId
      let threadTitle = rawMessage.slice(0, 56)

      if (threadId) {
        const { data: existingThread } = await userClient
          .from('ai_chat_threads')
          .select('id, titulo')
          .eq('id', threadId)
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)
          .maybeSingle()

        if (!existingThread) {
          return jsonResponse({ error: 'Conversa não encontrada neste workspace' }, 404)
        }
        threadTitle = existingThread.titulo
      }

      // Ler contexto estrito do workspace via userClient (RLS ativa)
      const [
        profileRes,
        memberRes,
        tenantRes,
        stagesRes,
        leadsRes,
        productsRes,
        apptsRes,
        sessionsRes,
        agentsRes,
        historyRes,
      ] = await Promise.all([
        userClient.from('profiles').select('nome, is_super_admin').eq('id', userId).maybeSingle(),
        userClient
          .from('tenant_members')
          .select('role')
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)
          .maybeSingle(),
        userClient
          .from('tenants')
          .select('nome, plano, timezone, ia_ativa, business_segment, commercial_info')
          .eq('id', tenantId)
          .single(),
        userClient
          .from('pipeline_stages')
          .select('id, nome, ordem, tipo')
          .eq('tenant_id', tenantId)
          .order('ordem', { ascending: true }),
        userClient
          .from('contacts')
          .select('id, nome, telefone, empresa, canal, custo, valor_estimado, stage_id, tags, ia_pausada, ultima_msg_em, ultima_msg_preview')
          .eq('tenant_id', tenantId)
          .order('ultima_msg_em', { ascending: false, nullsFirst: false })
          .limit(15),
        userClient
          .from('products')
          .select('id, nome, sku, categoria, preco, estoque')
          .eq('tenant_id', tenantId)
          .eq('ativo', true)
          .order('criado_em', { ascending: false })
          .limit(20),
        userClient
          .from('appointments')
          .select('id, titulo, inicio, fim, status, contact_id')
          .eq('tenant_id', tenantId)
          .order('inicio', { ascending: false })
          .limit(10),
        userClient
          .from('whatsapp_sessions')
          .select('session_name, nome_perfil, numero, status')
          .eq('tenant_id', tenantId)
          .limit(5),
        userClient
          .from('ai_agents')
          .select('nome, tipo, ativo')
          .eq('tenant_id', tenantId)
          .limit(10),
        threadId
          ? userClient
              .from('ai_chat_messages')
              .select('role, conteudo')
              .eq('thread_id', threadId)
              .eq('tenant_id', tenantId)
              .order('criado_em', { ascending: false })
              .limit(8)
          : Promise.resolve({ data: [] as Array<{ role: string; conteudo: string }> }),
      ])

      const stages = (stagesRes.data || []) as Array<{ id: string; nome: string; ordem: number; tipo: string }>
      const stageMap = new Map(stages.map((s) => [s.id, s.nome]))

      const compactContext = {
        usuario: {
          nome: profileRes.data?.nome || userData.user.email || 'Operador',
          email: userData.user.email,
          papel_no_workspace: memberRes.data?.role || 'agente',
        },
        workspace: tenantRes.data || { id: tenantId },
        estagios_funil: stages.map((s) => ({ nome: s.nome, tipo: s.tipo })),
        leads_recentes: (leadsRes.data || []).map((c) => ({
          id: c.id,
          nome: c.nome,
          telefone: c.telefone,
          empresa: c.empresa,
          canal: c.canal,
          valor_estimado: c.valor_estimado,
          custo: c.custo,
          estagio: c.stage_id ? stageMap.get(c.stage_id) || 'Sem estágio' : 'Sem estágio',
          tags: c.tags,
          ia_pausada: c.ia_pausada,
          ultima_msg_em: c.ultima_msg_em,
          ultima_msg_preview: c.ultima_msg_preview,
        })),
        produtos_ativos: productsRes.data || [],
        agendamentos_recentes: apptsRes.data || [],
        canais_whatsapp: sessionsRes.data || [],
        agentes_ia_atendimento: agentsRes.data || [],
        data_hora_atual_brasilia: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
      }

      const systemPrompt = `Você é a **OS Intelligence**, a assistente comercial executiva integrada ao CRM FLOWIK.
Você atende exclusivamente o usuário autenticado dentro do workspace atual. NUNCA invente dados de contatos, preços, datas ou resultados que não estejam no contexto abaixo ou retornados pelas ferramentas.

Suas responsabilidades:
1. Analisar o funil comercial, identificar leads quentes, oportunidades paradas, ROI por canal e sugerir próximos passos práticos.
2. Consultar produtos/serviços do workspace para montar propostas, scripts de abordagem no WhatsApp, follow-ups e quebra de objeções.
3. Executar ações reais no CRM via ferramentas (tools) quando o usuário solicitar: criar leads, atualizar estágio/valores/notas de leads, criar agendamentos e consultar métricas.
4. Orientar o usuário pelas páginas do CRM quando útil, citando o nome e caminho exato:
   - Dashboard (/dashboard)
   - Inbox Omnichannel (/inbox)
   - Contatos & Pipeline (/contatos)
   - Agenda (/agenda)
   - Ligações com IA (/chamadas)
   - Agentes & Roteadores IA (/roteadores)
   - Campanhas (/campanhas)
   - Conexões & Canais (/conexoes)
   - Produtos & Serviços (/produtos)
   - Relatórios (/relatorios)
   - Consumo & Faturamento (/consumo)
   - Configurações (/configuracoes)

Regras de resposta:
- Responda sempre em Português do Brasil, de forma objetiva, consultiva e orientada a vendas.
- Formate valores em R$ (Real Brasileiro) e datas no padrão DD/MM/AAAA HH:mm.
- Se executar uma ação via ferramenta, confirme exatamente o que foi alterado no banco.

Contexto atual do Workspace (somente este tenant):
${JSON.stringify(compactContext)}`

      const history = ((historyRes.data || []) as Array<{ role: string; conteudo: string }>)
        .reverse()
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.conteudo,
        }))

      const apiKey = await decryptSecret(settings.api_key_encrypted)
      const actionsTaken: ActionRecord[] = []

      let assistantReply = ''
      try {
        assistantReply = await runLlmWithTools({
          provider: settings.provider as AIProvider,
          model: settings.model,
          baseUrl: settings.base_url,
          apiKey,
          maxOutputTokens: settings.max_output_tokens,
          systemPrompt,
          history,
          userMessage: rawMessage,
          executeTool: (name, args) =>
            executeCrmTool(name, args, userClient, tenantId, stages, actionsTaken),
        })
      } catch (llmErr) {
        if (quotaConsumed) {
          await admin.rpc('refund_ai_weekly_quota', { p_user_id: userId, p_chars: charCount })
        }
        const isTimeout = llmErr instanceof DOMException && llmErr.name === 'AbortError'
        return jsonResponse(
          {
            error: isTimeout
              ? 'A OS Intelligence demorou mais de 25s para responder. Seus caracteres não foram descontados.'
              : llmErr instanceof Error
                ? `Erro no provedor de IA: ${llmErr.message}. Seus caracteres foram estornados.`
                : 'Falha ao consultar o provedor de IA.',
          },
          isTimeout ? 504 : 502
        )
      }

      if (!assistantReply) {
        assistantReply =
          actionsTaken.length > 0
            ? `Ações concluídas no CRM: ${actionsTaken.map((a) => `${a.label} (${a.detail})`).join('; ')}.`
            : 'Não consegui gerar uma resposta no momento. Tente reformular sua pergunta.'
      }

      if (!threadId) {
        const { data: createdThread, error: threadErr } = await userClient
          .from('ai_chat_threads')
          .insert({
            tenant_id: tenantId,
            user_id: userId,
            titulo: threadTitle || 'Nova conversa',
          })
          .select('id, titulo')
          .single()

        if (threadErr || !createdThread) throw threadErr || new Error('Erro ao criar conversa')
        threadId = createdThread.id
        threadTitle = createdThread.titulo
      } else {
        await userClient
          .from('ai_chat_threads')
          .update({ atualizado_em: new Date().toISOString() })
          .eq('id', threadId)
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)
      }

      const { data: insertedMsgs, error: msgInsertErr } = await userClient
        .from('ai_chat_messages')
        .insert([
          {
            thread_id: threadId,
            tenant_id: tenantId,
            user_id: userId,
            role: 'user',
            conteudo: rawMessage,
            char_count: charCount,
            actions_taken: [],
          },
          {
            thread_id: threadId,
            tenant_id: tenantId,
            user_id: userId,
            role: 'assistant',
            conteudo: assistantReply,
            char_count: 0,
            actions_taken: actionsTaken,
          },
        ])
        .select('id, role, conteudo, char_count, actions_taken, criado_em')

      if (msgInsertErr) throw msgInsertErr

      const assistantRow = (insertedMsgs || []).find((m) => m.role === 'assistant') || {
        id: crypto.randomUUID(),
        role: 'assistant',
        conteudo: assistantReply,
        char_count: 0,
        actions_taken: actionsTaken,
        criado_em: new Date().toISOString(),
      }

      return jsonResponse({
        thread_id: threadId,
        thread_title: threadTitle,
        assistant_message: assistantRow,
        actions_taken: actionsTaken,
        usage: quotaRes,
      })
    } finally {
      await admin.rpc('release_ai_in_flight', { p_user_id: userId })
    }
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Erro interno' }, 500)
  }
})
