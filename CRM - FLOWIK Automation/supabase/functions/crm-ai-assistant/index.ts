import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders, jsonResponse } from '../_shared/cors.ts'
import { decryptSecret } from '../_shared/crypto.ts'

type AIProvider = 'openai' | 'gemini' | 'anthropic' | 'openai_compatible'

interface IntegrationProposal {
  id: string
  name: string
  description: string
  reason: string
  connected: boolean
  category: 'canais' | 'produtividade' | 'automacao'
  authType: 'google_oauth' | 'modal'
}

interface PendingActionRecord {
  id: string
  tool: string
  title: string
  summary: string
  changes: string[]
  args: Record<string, unknown>
  route?: string
  status: 'pending' | 'approved' | 'rejected'
  executed_detail?: string
  resolved_at?: string
}

interface ActionRecord {
  tool: string
  label: string
  detail: string
  route?: string
  integration_proposals?: IntegrationProposal[]
  pending_action?: PendingActionRecord
}

const WRITE_TOOLS = new Set([
  'atualizar_lead',
  'criar_lead',
  'criar_agendamento',
  'editar_agente_ia',
  'gerenciar_fluxo',
  'atualizar_configuracoes_crm',
  'gerenciar_followup',
  'gerenciar_trafego_funil',
  'gerenciar_google_meu_negocio',
  'gerenciar_email_ia',
])

function formatPendingActionSummary(
  toolName: string,
  args: Record<string, unknown>,
  stages: StageRow[],
  canManageWorkspace: boolean
): { error: string } | PendingActionRecord {
  const id = crypto.randomUUID()

  const restricted =
    toolName === 'editar_agente_ia' ||
    toolName === 'gerenciar_fluxo' ||
    toolName === 'atualizar_configuracoes_crm' ||
    toolName === 'gerenciar_followup' ||
    toolName === 'gerenciar_trafego_funil' ||
    toolName === 'gerenciar_google_meu_negocio' ||
    toolName === 'gerenciar_email_ia'
  if (restricted && !canManageWorkspace) {
    return { error: 'Somente Owner, Admin ou Gestor do workspace podem realizar esta alteração.' }
  }

  const findStageName = (raw?: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return null
    const target = raw.trim().toLowerCase()
    return (
      stages.find((s) => s.nome.toLowerCase() === target)?.nome ||
      stages.find((s) => s.nome.toLowerCase().includes(target))?.nome ||
      raw.trim()
    )
  }

  if (toolName === 'atualizar_lead') {
    const changes: string[] = []
    if (typeof args.stage_nome === 'string' && args.stage_nome.trim()) {
      changes.push(`Mover estágio para: ${findStageName(args.stage_nome)}`)
    }
    if (typeof args.valor_estimado === 'number' && Number.isFinite(args.valor_estimado)) {
      changes.push(`Definir valor estimado: R$ ${args.valor_estimado}`)
    }
    if (typeof args.custo === 'number' && Number.isFinite(args.custo)) {
      changes.push(`Definir custo de aquisição: R$ ${args.custo}`)
    }
    if (typeof args.canal === 'string') changes.push(`Alterar canal para: ${args.canal.trim() || 'vazio'}`)
    if (typeof args.empresa === 'string') changes.push(`Alterar empresa para: ${args.empresa.trim() || 'vazio'}`)
    if (Array.isArray(args.tags)) changes.push(`Atualizar tags: ${args.tags.map(String).join(', ') || 'nenhuma'}`)
    if (typeof args.adicionar_nota === 'string' && args.adicionar_nota.trim()) {
      changes.push(`Adicionar nota: "${args.adicionar_nota.trim().slice(0, 120)}"`)
    }
    if (changes.length === 0) {
      return { error: 'Nenhum campo válido informado para atualização do lead.' }
    }
    const target = typeof args.lead_busca === 'string' && args.lead_busca.trim()
      ? args.lead_busca.trim()
      : typeof args.contact_id === 'string' && args.contact_id.trim()
        ? 'lead selecionado'
        : 'lead'
    return {
      id,
      tool: toolName,
      title: `Atualizar lead (${target})`,
      summary: `Proposta de alteração nos dados do lead ${target}.`,
      changes,
      args,
      route: '/leads',
      status: 'pending',
    }
  }

  if (toolName === 'criar_lead') {
    const nome = typeof args.nome === 'string' ? args.nome.trim() : ''
    const telefone = typeof args.telefone === 'string' ? args.telefone.trim() : ''
    if (!nome || !telefone) {
      return { error: 'Nome e telefone são obrigatórios para criar um lead.' }
    }
    const changes = [`Nome: ${nome}`, `Telefone: ${telefone}`]
    if (typeof args.empresa === 'string' && args.empresa.trim()) changes.push(`Empresa: ${args.empresa.trim()}`)
    if (typeof args.canal === 'string' && args.canal.trim()) changes.push(`Canal: ${args.canal.trim()}`)
    if (typeof args.valor_estimado === 'number') changes.push(`Valor estimado: R$ ${args.valor_estimado}`)
    if (typeof args.stage_nome === 'string' && args.stage_nome.trim()) {
      changes.push(`Estágio inicial: ${findStageName(args.stage_nome)}`)
    }
    return {
      id,
      tool: toolName,
      title: `Criar novo lead: ${nome}`,
      summary: `Cadastrar ${nome} (${telefone}) no pipeline do workspace.`,
      changes,
      args,
      route: '/leads',
      status: 'pending',
    }
  }

  if (toolName === 'criar_agendamento') {
    const titulo = typeof args.titulo === 'string' ? args.titulo.trim() : ''
    const inicioRaw = typeof args.inicio_iso === 'string' ? args.inicio_iso.trim() : ''
    if (!titulo || !inicioRaw) {
      return { error: 'Título e data/hora de início são obrigatórios para agendar.' }
    }
    const d = new Date(inicioRaw)
    if (Number.isNaN(d.getTime())) {
      return { error: 'Formato de data/hora inválido. Use ISO-8601 válido.' }
    }
    const changes = [
      `Título: ${titulo}`,
      `Início: ${d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
    ]
    if (typeof args.lead_nome === 'string' && args.lead_nome.trim()) {
      changes.push(`Contato vinculado: ${args.lead_nome.trim()}`)
    }
    if (typeof args.descricao === 'string' && args.descricao.trim()) {
      changes.push(`Pauta: ${args.descricao.trim().slice(0, 120)}`)
    }
    return {
      id,
      tool: toolName,
      title: `Criar agendamento: ${titulo}`,
      summary: 'Adicionar compromisso na Agenda do CRM (e sincronizar com Google Calendar se conectado).',
      changes,
      args,
      route: '/agenda',
      status: 'pending',
    }
  }

  if (toolName === 'editar_agente_ia') {
    const changes: string[] = []
    if (typeof args.nome === 'string' && args.nome.trim()) changes.push(`Nome: ${args.nome.trim()}`)
    if (typeof args.ativo === 'boolean') changes.push(`Status: ${args.ativo ? 'Ativo' : 'Pausado'}`)
    if (typeof args.personalidade === 'string' && args.personalidade.trim()) {
      changes.push(`Personalidade: ${args.personalidade.trim()}`)
    }
    if (typeof args.prompt === 'string' && args.prompt.trim()) {
      const preview = args.prompt.trim().replace(/\s+/g, ' ').slice(0, 140)
      changes.push(`Prompt atualizado: "${preview}${args.prompt.trim().length > 140 ? '...' : ''}"`)
    }
    if (typeof args.delay_resposta_segundos === 'number' && Number.isFinite(args.delay_resposta_segundos)) {
      changes.push(`Tempo de espera: ${Math.max(0, Math.min(120, Math.round(args.delay_resposta_segundos)))}s`)
    }
    if (typeof args.mensagens_picadas === 'boolean') {
      changes.push(`Mensagens picadas: ${args.mensagens_picadas ? 'Ativadas' : 'Desativadas'}`)
    }
    if (typeof args.transferir_apos_minutos === 'number') {
      changes.push(`Transbordo automático: ${Math.round(args.transferir_apos_minutos)} min`)
    }
    if (args.empresa_info && typeof args.empresa_info === 'object') {
      changes.push('Atualizar informações da empresa')
    }
    if (Array.isArray(args.faq)) changes.push(`Atualizar FAQ (${args.faq.length} item(ns))`)
    if (Array.isArray(args.objecoes)) changes.push(`Atualizar objeções (${args.objecoes.length} item(ns))`)
    if (Array.isArray(args.horarios)) changes.push('Atualizar grade de horários')
    if (args.adicionar_conhecimento && typeof args.adicionar_conhecimento === 'object') {
      const k = args.adicionar_conhecimento as Record<string, unknown>
      if (typeof k.titulo === 'string' && k.titulo.trim()) {
        changes.push(`Adicionar conhecimento: "${k.titulo.trim()}"`)
      }
    }
    if (args.adicionar_skill && typeof args.adicionar_skill === 'object') {
      const s = args.adicionar_skill as Record<string, unknown>
      if (typeof s.nome === 'string' && s.nome.trim()) {
        changes.push(`Adicionar skill: "${s.nome.trim()}"`)
      }
    }
    if (changes.length === 0) {
      return { error: 'Nenhuma alteração válida foi informada para o agente de IA.' }
    }
    const targetName = typeof args.agent_nome === 'string' && args.agent_nome.trim()
      ? args.agent_nome.trim()
      : 'Agente de IA'
    return {
      id,
      tool: toolName,
      title: `Editar agente: ${targetName}`,
      summary: 'Revisar e atualizar configurações do Agente de IA no workspace.',
      changes,
      args,
      route: '/agentes',
      status: 'pending',
    }
  }

  if (toolName === 'gerenciar_fluxo') {
    const acao = String(args.acao || '').trim()
    const nome = typeof args.nome === 'string' && args.nome.trim() ? args.nome.trim() : 'fluxo'
    const labels: Record<string, string> = {
      criar: `Criar fluxo: ${nome}`,
      editar: `Editar fluxo: ${nome}`,
      alternar_status: `${args.ativo === false ? 'Pausar' : 'Alterar status do'} fluxo: ${nome}`,
      excluir: `Excluir fluxo: ${nome}`,
    }
    const changes: string[] = [`Ação: ${acao}`]
    if (typeof args.gatilho === 'string' && args.gatilho.trim()) changes.push(`Gatilho: ${args.gatilho.trim()}`)
    if (typeof args.palavra_chave === 'string' && args.palavra_chave.trim()) {
      changes.push(`Palavra-chave: "${args.palavra_chave.trim()}"`)
    }
    if (typeof args.mensagem === 'string' && args.mensagem.trim()) {
      changes.push(`Mensagem: "${args.mensagem.trim().slice(0, 120)}"`)
    }
    if (typeof args.adicionar_tag === 'string' && args.adicionar_tag.trim()) {
      changes.push(`Aplicar tag: ${args.adicionar_tag.trim()}`)
    }
    if (typeof args.mover_stage_nome === 'string' && args.mover_stage_nome.trim()) {
      changes.push(`Mover para estágio: ${findStageName(args.mover_stage_nome)}`)
    }
    if (typeof args.pausar_ia === 'boolean') {
      changes.push(`Pausar IA: ${args.pausar_ia ? 'Sim' : 'Não'}`)
    }
    return {
      id,
      tool: toolName,
      title: labels[acao] || `Alterar fluxo: ${nome}`,
      summary: 'Aplicar alteração na página de Fluxos de automação.',
      changes,
      args,
      route: '/fluxos',
      status: 'pending',
    }
  }

  if (toolName === 'gerenciar_followup') {
    const acao = String(args.acao || 'criar').trim()
    const nome = typeof args.nome === 'string' && args.nome.trim() ? args.nome.trim() : 'Regra FollowUp'
    const changes: string[] = [`Ação: ${acao}`, `Regra: ${nome}`]
    if (typeof args.atraso_horas === 'number') changes.push(`Atraso: ${Math.round(args.atraso_horas)}h`)
    if (typeof args.ativo === 'boolean') changes.push(`Status: ${args.ativo ? 'Ativa' : 'Pausada'}`)
    if (typeof args.mensagem_template === 'string' && args.mensagem_template.trim()) {
      changes.push(`Mensagem: "${args.mensagem_template.trim().slice(0, 120)}"`)
    }
    return {
      id,
      tool: toolName,
      title: `FollowUp: ${nome}`,
      summary: 'Alterar cadência automática de FollowUp com IA.',
      changes,
      args,
      route: '/followup',
      status: 'pending',
    }
  }

  if (toolName === 'gerenciar_trafego_funil') {
    const changes: string[] = []
    if (typeof args.ad_id === 'string') changes.push(`Anúncio ID: ${args.ad_id}`)
    if (typeof args.status === 'string') changes.push(`Status anúncio: ${args.status}`)
    if (typeof args.offer_nome === 'string') changes.push(`Oferta: ${args.offer_nome}`)
    if (typeof args.auto_ai_outreach_enabled === 'boolean') {
      changes.push(`Contato automático WhatsApp IA: ${args.auto_ai_outreach_enabled ? 'Ativo' : 'Pausado'}`)
    }
    if (changes.length === 0) return { error: 'Informe uma ação de Tráfego & Funil.' }
    return {
      id,
      tool: toolName,
      title: 'Atualizar Tráfego & Funil / Meta Ads',
      summary: 'Aplicar alteração nas ofertas ou nos anúncios vinculados ao funil.',
      changes,
      args,
      route: '/ofertas',
      status: 'pending',
    }
  }

  if (toolName === 'gerenciar_google_meu_negocio') {
    const changes: string[] = []
    if (typeof args.business_title === 'string') changes.push(`Nome: ${args.business_title}`)
    if (typeof args.primary_category === 'string') changes.push(`Categoria: ${args.primary_category}`)
    if (typeof args.description === 'string') changes.push(`Descrição atualizada (${args.description.length} chars)`)
    if (typeof args.auto_reply_enabled === 'boolean') {
      changes.push(`Piloto automático de avaliações: ${args.auto_reply_enabled ? 'Ativo' : 'Desligado'}`)
    }
    if (typeof args.reply_tone === 'string') changes.push(`Tom: ${args.reply_tone}`)
    if (changes.length === 0) return { error: 'Nenhum campo informado para Google Meu Negócio.' }
    return {
      id,
      tool: toolName,
      title: 'Atualizar Google Meu Negócio',
      summary: 'Atualizar ficha comercial e configurações de resposta com IA.',
      changes,
      args,
      route: '/google-meu-negocio',
      status: 'pending',
    }
  }

  if (toolName === 'gerenciar_email_ia') {
    const changes: string[] = []
    if (typeof args.ai_mode === 'string') changes.push(`Modo IA: ${args.ai_mode}`)
    if (typeof args.ai_tone === 'string') changes.push(`Tom: ${args.ai_tone}`)
    if (typeof args.auto_welcome_form_enabled === 'boolean') {
      changes.push(`Boas-vindas formulário: ${args.auto_welcome_form_enabled ? 'Ativo' : 'Desligado'}`)
    }
    if (typeof args.auto_welcome_whatsapp_enabled === 'boolean') {
      changes.push(`Captura e-mail WhatsApp: ${args.auto_welcome_whatsapp_enabled ? 'Ativo' : 'Desligado'}`)
    }
    if (typeof args.daily_digest_enabled === 'boolean') {
      changes.push(`Resumo diário IA: ${args.daily_digest_enabled ? 'Ativo' : 'Desligado'}`)
    }
    if (changes.length === 0) return { error: 'Nenhuma alteração de E-mail IA informada.' }
    return {
      id,
      tool: toolName,
      title: 'Atualizar Agente de E-mail IA',
      summary: 'Atualizar automações e tom de voz do módulo de E-mails.',
      changes,
      args,
      route: '/emails',
      status: 'pending',
    }
  }

  // atualizar_configuracoes_crm
  const changes: string[] = []
  if (typeof args.ia_ativa === 'boolean') changes.push(`IA global: ${args.ia_ativa ? 'Ativada' : 'Pausada'}`)
  if (typeof args.timezone === 'string' && args.timezone.trim()) changes.push(`Fuso horário: ${args.timezone.trim()}`)
  if (typeof args.business_segment === 'string' && args.business_segment.trim()) {
    changes.push(`Segmento: ${args.business_segment.trim()}`)
  }
  if (typeof args.human_takeover_mensagem === 'string' && args.human_takeover_mensagem.trim()) {
    changes.push(`Mensagem de transbordo: "${args.human_takeover_mensagem.trim().slice(0, 120)}"`)
  }
  if (typeof args.stage_nome === 'string' && args.stage_nome.trim()) {
    changes.push(`Atualizar estágio "${findStageName(args.stage_nome)}"`)
    if (typeof args.nova_descricao === 'string' && args.nova_descricao.trim()) {
      changes.push(`Objetivo: "${args.nova_descricao.trim().slice(0, 100)}"`)
    }
    if (typeof args.regras_ia === 'string' && args.regras_ia.trim()) {
      changes.push(`Regras da IA: "${args.regras_ia.trim().slice(0, 100)}"`)
    }
    if (typeof args.dias_esfriar === 'number') changes.push(`Dias para esfriar: ${Math.round(args.dias_esfriar)}`)
  }
  if (changes.length === 0) {
    return { error: 'Nenhuma configuração válida foi informada.' }
  }
  return {
    id,
    tool: toolName,
    title: typeof args.stage_nome === 'string' ? `Atualizar estágio do funil` : 'Atualizar configurações do CRM',
    summary: 'Alteração nas configurações do workspace atual.',
    changes,
    args,
    route: typeof args.stage_nome === 'string' ? '/funil' : '/configuracoes',
    status: 'pending',
  }
}

interface ToolDef {
  name: string
  description: string
  parameters: Record<string, unknown>
}

interface StageRow {
  id: string
  nome: string
  ordem: number
  tipo: string
  objetivo: string | null
  regras_ia: string | null
  criterio_avanco: string | null
  dias_esfriar: number | null
  temperatura_padrao: string | null
}

interface LlmConfig {
  provider: AIProvider
  model: string
  baseUrl: string | null
  apiKey: string
  maxOutputTokens: number
}

const INTEGRATION_CATALOG: Record<
  string,
  {
    id: string
    name: string
    description: string
    category: 'canais' | 'produtividade' | 'automacao'
    authType: 'google_oauth' | 'modal'
    channelKey: string
  }
> = {
  google_calendar: {
    id: 'google_calendar',
    name: 'Google Calendar',
    description: 'Sincronize agendamentos comerciais e reuniões criadas pelo CRM e pelo agente de IA.',
    category: 'produtividade',
    authType: 'google_oauth',
    channelKey: 'google_calendar',
  },
  google_sheets: {
    id: 'google_sheets',
    name: 'Google Sheets',
    description: 'Envie leads qualificados e atualizações de funil automaticamente para suas planilhas.',
    category: 'produtividade',
    authType: 'google_oauth',
    channelKey: 'google_sheets',
  },
  whatsapp: {
    id: 'whatsapp',
    name: 'WhatsApp',
    description: 'Conecte seu número por QR code para atendimento e qualificação automática no CRM.',
    category: 'canais',
    authType: 'modal',
    channelKey: 'whatsapp_waha',
  },
  notion: {
    id: 'notion',
    name: 'Notion',
    description: 'Sincronize bases de leads, notas de atendimento e playbooks comerciais com seu Notion.',
    category: 'produtividade',
    authType: 'modal',
    channelKey: 'notion',
  },
  webhooks: {
    id: 'webhooks',
    name: 'Webhooks',
    description: 'Envie e receba eventos automaticamente em endpoints HTTPS próprios assinados via HMAC.',
    category: 'automacao',
    authType: 'modal',
    channelKey: 'webhooks',
  },
  telegram: {
    id: 'telegram',
    name: 'Telegram',
    description: 'Receba mensagens de leads pelo seu Bot do Telegram direto na caixa de entrada.',
    category: 'canais',
    authType: 'modal',
    channelKey: 'telegram',
  },
  instagram_direct: {
    id: 'instagram_direct',
    name: 'Instagram Direct',
    description: 'Atenda mensagens diretas do seu Instagram Business dentro do inbox unificado.',
    category: 'canais',
    authType: 'modal',
    channelKey: 'instagram_direct',
  },
  facebook_messenger: {
    id: 'facebook_messenger',
    name: 'Facebook Messenger',
    description: 'Centralize conversas da sua página do Facebook e responda com auxílio da IA.',
    category: 'canais',
    authType: 'modal',
    channelKey: 'facebook_messenger',
  },
}

const VALID_FLOW_TRIGGERS = new Set([
  'nova_mensagem',
  'palavra_chave',
  'novo_lead',
  'estagio_alterado',
  'agendamento_criado',
])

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
    parameters: { type: 'object', properties: {} },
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
      'Agenda uma reunião, call ou atendimento na Agenda do workspace (e sincroniza no Google Calendar quando conectado).',
    parameters: {
      type: 'object',
      properties: {
        titulo: { type: 'string', description: 'Título do compromisso' },
        inicio_iso: {
          type: 'string',
          description: 'Data e hora de início em ISO-8601 com fuso (ex: 2026-12-23T14:00:00-03:00)',
        },
        fim_iso: {
          type: 'string',
          description: 'Data e hora de término em ISO-8601 (opcional; padrão +1h)',
        },
        descricao: { type: 'string', description: 'Pauta ou detalhes do agendamento' },
        contact_id: { type: 'string', description: 'UUID do contato vinculado (opcional)' },
        lead_nome: { type: 'string', description: 'Nome do lead para vincular caso contact_id não esteja disponível' },
      },
      required: ['titulo', 'inicio_iso'],
    },
  },
  {
    name: 'listar_agentes_ia',
    description:
      'Lista todos os Agentes de IA do workspace com prompt, personalidade, delay de resposta, mensagens picadas, informações da empresa, FAQ, objeções, horários, base de conhecimento e skills.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'editar_agente_ia',
    description:
      'Edita configurações e informações de um Agente de IA do workspace (nome, ativo, personalidade, prompt de introdução, delay em segundos, mensagens picadas, transferir_apos_minutos, empresa_info, faq, objecoes, horarios) e pode adicionar um documento de conhecimento ou skill.',
    parameters: {
      type: 'object',
      properties: {
        agent_id: { type: 'string', description: 'UUID do agente de IA (opcional se houver apenas 1 ou informar agent_nome)' },
        agent_nome: { type: 'string', description: 'Nome do agente caso agent_id não seja informado' },
        nome: { type: 'string', description: 'Novo nome do agente' },
        ativo: { type: 'boolean', description: 'Ativar ou pausar o agente' },
        personalidade: { type: 'string', description: 'Tom de voz/personalidade (ex: consultivo, direto, acolhedor)' },
        prompt: { type: 'string', description: 'Prompt de introdução e identidade completo do agente' },
        delay_resposta_segundos: { type: 'integer', description: 'Tempo de espera antes de responder (0 a 120 segundos)' },
        mensagens_picadas: { type: 'boolean', description: 'Se true, envia respostas divididas em balões no WhatsApp' },
        transferir_apos_minutos: { type: 'integer', description: 'Minutos até transferir para humano (opcional)' },
        empresa_info: {
          type: 'object',
          description: 'Objeto com localizacao, historia, missao, diferenciais, formas_pagamento',
        },
        faq: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pergunta: { type: 'string' },
              resposta: { type: 'string' },
            },
          },
          description: 'Lista completa de perguntas frequentes (pergunta/resposta)',
        },
        objecoes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              objecao: { type: 'string' },
              resposta: { type: 'string' },
            },
          },
          description: 'Lista completa de objeções comuns e respostas de contorno',
        },
        horarios: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              dia: { type: 'string' },
              ativo: { type: 'boolean' },
              inicio: { type: 'string' },
              fim: { type: 'string' },
            },
          },
          description: 'Grade de horários de atendimento do agente',
        },
        adicionar_conhecimento: {
          type: 'object',
          properties: {
            titulo: { type: 'string' },
            conteudo: { type: 'string' },
          },
          description: 'Adiciona um novo item à base de conhecimento do agente',
        },
        adicionar_skill: {
          type: 'object',
          properties: {
            nome: { type: 'string' },
            descricao: { type: 'string' },
            webhook_url: { type: 'string' },
          },
          description: 'Adiciona uma nova skill/habilidade ao agente',
        },
      },
    },
  },
  {
    name: 'listar_fluxos',
    description: 'Lista todos os fluxos de automação configurados na página Fluxos do workspace.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'gerenciar_fluxo',
    description:
      'Cria, edita, ativa/desativa ou exclui um fluxo de automação na página Fluxos (/fluxos) do workspace.',
    parameters: {
      type: 'object',
      properties: {
        acao: {
          type: 'string',
          enum: ['criar', 'editar', 'alternar_status', 'excluir'],
          description: 'Operação a executar no fluxo',
        },
        flow_id: { type: 'string', description: 'UUID do fluxo (opcional se informar nome)' },
        nome: { type: 'string', description: 'Nome do fluxo' },
        descricao: { type: 'string', description: 'Descrição do fluxo' },
        gatilho: {
          type: 'string',
          enum: ['nova_mensagem', 'palavra_chave', 'novo_lead', 'estagio_alterado', 'agendamento_criado'],
          description: 'Evento disparador do fluxo',
        },
        ativo: { type: 'boolean', description: 'Se o fluxo está ativo' },
        palavra_chave: { type: 'string', description: 'Palavra-chave de disparo (quando gatilho=palavra_chave)' },
        mensagem: { type: 'string', description: 'Mensagem automática a enviar quando o fluxo disparar' },
        adicionar_tag: { type: 'string', description: 'Tag a aplicar ao contato' },
        mover_stage_nome: { type: 'string', description: 'Nome do estágio para mover o contato' },
        pausar_ia: { type: 'boolean', description: 'Se true, pausa a IA ao acionar o fluxo' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'atualizar_configuracoes_crm',
    description:
      'Atualiza configurações gerais do CRM do workspace (ia_ativa, timezone, business_segment, mensagem de transbordo) ou regras de um estágio do funil (/funil).',
    parameters: {
      type: 'object',
      properties: {
        ia_ativa: { type: 'boolean', description: 'Ativar ou desativar a IA globalmente no workspace' },
        timezone: { type: 'string', description: 'Fuso horário IANA (ex: America/Sao_Paulo)' },
        business_segment: { type: 'string', description: 'Segmento de negócio da empresa' },
        human_takeover_mensagem: {
          type: 'string',
          description: 'Mensagem padrão exibida ao transferir atendimento para humano',
        },
        stage_nome: { type: 'string', description: 'Nome do estágio do funil a editar (opcional)' },
        nova_descricao: { type: 'string', description: 'Objetivo/descrição atualizado do estágio do funil' },
        regras_ia: { type: 'string', description: 'Instruções específicas de como a IA deve agir nesse estágio' },
        criterio_avanco: { type: 'string', description: 'Critério para avançar o lead para o próximo estágio' },
        dias_esfriar: { type: 'integer', description: 'Dias sem interação para esfriar o lead neste estágio' },
      },
    },
  },
  {
    name: 'propor_integracao',
    description:
      'Exibe um ou mais cards interativos de integração dentro do chat para o usuário conectar provedores (Google Calendar, Google Sheets, WhatsApp, Notion, Webhooks, Telegram, Instagram Direct, Facebook Messenger). Use sempre que uma integração melhorar o pedido do usuário ou quando ele perguntar como conectar um app.',
    parameters: {
      type: 'object',
      properties: {
        provedores: {
          type: 'array',
          items: {
            type: 'string',
            enum: [
              'google_calendar',
              'google_sheets',
              'whatsapp',
              'notion',
              'webhooks',
              'telegram',
              'instagram_direct',
              'facebook_messenger',
            ],
          },
          description: 'Lista de IDs de integrações recomendadas',
        },
        motivo: {
          type: 'string',
          description: 'Motivo curto e prático explicando por que conectar esta integração agora',
        },
      },
      required: ['provedores', 'motivo'],
    },
  },
  {
    name: 'listar_followups',
    description: 'Lista as regras automáticas de FollowUp e os últimos envios/falhas da fila.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'gerenciar_followup',
    description: 'Cria, edita, pausa/ativa uma regra de FollowUp ou reenvia um item com falha (exige aprovação do usuário).',
    parameters: {
      type: 'object',
      properties: {
        acao: { type: 'string', enum: ['criar', 'alternar_status', 'excluir', 'reenviar_falhas'] },
        rule_id: { type: 'string' },
        nome: { type: 'string' },
        atraso_horas: { type: 'number' },
        mensagem_template: { type: 'string' },
        ativo: { type: 'boolean' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'listar_ofertas_anuncios',
    description: 'Lista as ofertas/funis em Tráfego & Funil e os anúncios sincronizados do Meta Ads.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'gerenciar_trafego_funil',
    description: 'Atualiza status de anúncio Meta Ads, vincula anúncio a uma oferta/funil ou ativa contato automático por IA na oferta (exige aprovação do usuário).',
    parameters: {
      type: 'object',
      properties: {
        ad_id: { type: 'string' },
        status: { type: 'string', enum: ['ACTIVE', 'PAUSED'] },
        offer_id: { type: 'string' },
        offer_nome: { type: 'string' },
        auto_ai_outreach_enabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'consultar_google_meu_negocio',
    description: 'Consulta a ficha do Google Meu Negócio, quantidade de fotos/produtos, avaliações recentes e último diagnóstico IA.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'gerenciar_google_meu_negocio',
    description: 'Atualiza nome, categoria, descrição, tom ou piloto automático de avaliações do Google Meu Negócio (exige aprovação do usuário).',
    parameters: {
      type: 'object',
      properties: {
        business_title: { type: 'string' },
        primary_category: { type: 'string' },
        description: { type: 'string' },
        auto_reply_enabled: { type: 'boolean' },
        reply_tone: { type: 'string' },
      },
    },
  },
  {
    name: 'gerenciar_email_ia',
    description: 'Atualiza o modo da IA, tom, boas-vindas automáticas e resumo diário do módulo de E-mails (exige aprovação do usuário).',
    parameters: {
      type: 'object',
      properties: {
        ai_mode: { type: 'string', enum: ['off', 'draft', 'autopilot'] },
        ai_tone: { type: 'string' },
        ai_prompt: { type: 'string' },
        auto_welcome_form_enabled: { type: 'boolean' },
        auto_welcome_whatsapp_enabled: { type: 'boolean' },
        daily_digest_enabled: { type: 'boolean' },
      },
    },
  },
]

function normalizeBaseUrl(url: string | null | undefined, fallback: string): string {
  const clean = (url || '').trim().replace(/\/+$/, '')
  return clean || fallback
}

function getAppBaseUrl(): string {
  return (
    Deno.env.get('FLOWIK_APP_URL') ||
    Deno.env.get('NEXT_PUBLIC_APP_URL') ||
    'https://flowik.online'
  )
    .trim()
    .replace(/\/+$/, '')
}

async function resolveLlmConfig(admin: SupabaseClient): Promise<LlmConfig | null> {
  const { data: settings } = await admin
    .from('platform_ai_settings')
    .select('provider, model, base_url, api_key_encrypted, ativo, max_output_tokens')
    .eq('id', true)
    .maybeSingle()

  if (settings && settings.ativo && settings.api_key_encrypted) {
    const apiKey = await decryptSecret(settings.api_key_encrypted)
    if (apiKey) {
      return {
        provider: settings.provider as AIProvider,
        model: String(settings.model || '').replace(/^models\//, ''),
        baseUrl: settings.base_url || null,
        apiKey,
        maxOutputTokens: Number(settings.max_output_tokens || 1200),
      }
    }
  }

  // Fallback to Supabase Edge Function secrets if platform_ai_settings is not populated yet
  const geminiKey = (
    Deno.env.get('GEMINI_API_KEY') ||
    Deno.env.get('GOOGLE_AI_API_KEY') ||
    ''
  ).trim()
  if (geminiKey) {
    return {
      provider: 'gemini',
      model: (Deno.env.get('ASSISTENTE_GEMINI_MODEL') || 'gemini-flash-lite-latest')
        .trim()
        .replace(/^models\//, ''),
      baseUrl: null,
      apiKey: geminiKey,
      maxOutputTokens: 1200,
    }
  }

  const openaiKey = (Deno.env.get('OPENAI_API_KEY') || '').trim()
  if (openaiKey) {
    return {
      provider: 'openai',
      model: (Deno.env.get('ASSISTENTE_OPENAI_MODEL') || 'gpt-4o-mini').trim(),
      baseUrl: null,
      apiKey: openaiKey,
      maxOutputTokens: 1200,
    }
  }

  const anthropicKey = (Deno.env.get('ANTHROPIC_API_KEY') || '').trim()
  if (anthropicKey) {
    return {
      provider: 'anthropic',
      model: (Deno.env.get('ASSISTENTE_ANTHROPIC_MODEL') || 'claude-3-5-sonnet-latest').trim(),
      baseUrl: null,
      apiKey: anthropicKey,
      maxOutputTokens: 1200,
    }
  }

  return null
}

async function mirrorAppointmentToGoogleCalendar(params: {
  organizationId: string | null
  tenantId: string
  appointmentId: string
  contactId: string | null
  title: string
  startIso: string
  durationMinutes: number
  notes: string | null
  timeZone: string
}): Promise<string | null> {
  if (!params.organizationId) return null
  const secret = (
    Deno.env.get('N8N_BRIDGE_SECRET') ||
    Deno.env.get('FLOWIK_INTERNAL_DISPATCH_SECRET') ||
    Deno.env.get('N8N_WEBHOOK_SECRET') ||
    ''
  ).trim()
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim()
  if (!secret && !serviceRoleKey) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (secret) headers['x-flowik-bridge-secret'] = secret
    if (serviceRoleKey) headers['Authorization'] = `Bearer ${serviceRoleKey}`

    const res = await fetch(`${getAppBaseUrl()}/api/integrations/agent-context`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'sync_outbound',
        organizationId: params.organizationId,
        tenantId: params.tenantId,
        contactId: params.contactId || undefined,
        appointmentId: params.appointmentId,
        timeZone: params.timeZone,
        enabledChannels: ['google_calendar'],
        appointment: {
          shouldBook: true,
          title: params.title,
          startIso: params.startIso,
          durationMinutes: params.durationMinutes,
          notes: params.notes || undefined,
        },
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = (await res.json().catch(() => ({}))) as { googleEventId?: string | null }
    return typeof data.googleEventId === 'string' ? data.googleEventId : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function executeCrmTool(params: {
  toolName: string
  args: Record<string, unknown>
  userClient: SupabaseClient
  tenantId: string
  organizationId: string | null
  timeZone: string
  canManageWorkspace: boolean
  stages: StageRow[]
  integrationStatusMap: Map<string, { status: string; syncEnabled: boolean }>
  actionsTaken: ActionRecord[]
  mode?: 'propose' | 'execute'
}): Promise<unknown> {
  const {
    toolName,
    args,
    userClient,
    tenantId,
    organizationId,
    timeZone,
    canManageWorkspace,
    stages,
    integrationStatusMap,
    actionsTaken,
    mode = 'execute',
  } = params

  // Require explicit user approval ("Permitir" / "Não quero") before any CRM mutation
  if (mode === 'propose' && WRITE_TOOLS.has(toolName)) {
    const proposal = formatPendingActionSummary(toolName, args, stages, canManageWorkspace)
    if ('error' in proposal) {
      return proposal
    }
    actionsTaken.push({
      tool: toolName,
      label: proposal.title,
      detail: proposal.summary,
      route: proposal.route,
      pending_action: proposal,
    })
    return {
      status: 'pending_approval',
      title: proposal.title,
      summary: proposal.summary,
      changes: proposal.changes,
      instruction:
        'A alteração NÃO foi aplicada ainda. Explique claramente ao usuário o que será alterado e peça para clicar no botão "Permitir" para confirmar ou "Não quero" para cancelar.',
    }
  }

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
      route: '/leads',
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
      route: '/pipeline',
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
      route: '/agentes',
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
    if (typeof args.custo === 'number' && Number.isFinite(args.custo)) patch.custo = args.custo
    if (typeof args.canal === 'string') patch.canal = args.canal.trim() || null
    if (typeof args.empresa === 'string') patch.empresa = args.empresa.trim() || null
    if (Array.isArray(args.tags)) {
      patch.tags = args.tags.map((t) => String(t).trim()).filter(Boolean)
    }
    if (typeof args.adicionar_nota === 'string' && args.adicionar_nota.trim()) {
      const existingNotes = (targetContact.notas || '').trim()
      const stamp = new Date().toLocaleDateString('pt-BR')
      const newLine = `[Assistente Flowik ${stamp}] ${args.adicionar_nota.trim()}`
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
      route: '/leads',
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
      route: '/leads',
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

    const descricao = typeof args.descricao === 'string' ? args.descricao.trim() || null : null
    const { data: appt, error: apptErr } = await userClient
      .from('appointments')
      .insert({
        tenant_id: tenantId,
        contact_id: resolvedContactId,
        titulo,
        descricao,
        inicio: startDate.toISOString(),
        fim: endDate.toISOString(),
        status: 'agendado',
        origem: 'ia',
      })
      .select('id, titulo, inicio, fim, status, contact_id')
      .single()

    if (apptErr) return { error: apptErr.message }

    const gcalStatus = integrationStatusMap.get('google_calendar')?.status
    let googleEventId: string | null = null
    if (gcalStatus === 'connected') {
      const durationMinutes = Math.max(15, Math.round((endDate.getTime() - startDate.getTime()) / 60000))
      googleEventId = await mirrorAppointmentToGoogleCalendar({
        organizationId,
        tenantId,
        appointmentId: appt.id,
        contactId: resolvedContactId,
        title: titulo,
        startIso: startDate.toISOString(),
        durationMinutes,
        notes: descricao,
        timeZone,
      })
    }

    actionsTaken.push({
      tool: 'criar_agendamento',
      label: googleEventId ? 'Agendado no CRM e Google' : 'Agendamento criado',
      detail: `${appt.titulo} (${startDate.toLocaleString('pt-BR', { timeZone })})`,
      route: '/agenda',
    })

    return {
      ok: true,
      agendamento: appt,
      sincronizado_google_calendar: Boolean(googleEventId),
    }
  }

  if (toolName === 'listar_agentes_ia') {
    const [agentsRes, knowledgeRes, skillsRes] = await Promise.all([
      userClient
        .from('ai_agents')
        .select(
          'id, nome, tipo, ativo, personalidade, prompt, delay_resposta_segundos, mensagens_picadas, transferir_apos_minutos, empresa_info, faq, objecoes, horarios'
        )
        .eq('tenant_id', tenantId)
        .order('criado_em', { ascending: true }),
      userClient
        .from('agent_knowledge')
        .select('id, agent_id, titulo, conteudo')
        .eq('tenant_id', tenantId)
        .limit(50),
      userClient
        .from('agent_skills')
        .select('id, agent_id, nome, descricao, webhook_url')
        .eq('tenant_id', tenantId)
        .limit(50),
    ])

    if (agentsRes.error) return { error: agentsRes.error.message }

    const knowledgeByAgent = new Map<string, Array<{ id: string; titulo: string; conteudo: string }>>()
    for (const k of knowledgeRes.data || []) {
      const list = knowledgeByAgent.get(k.agent_id) || []
      list.push({ id: k.id, titulo: k.titulo, conteudo: k.conteudo })
      knowledgeByAgent.set(k.agent_id, list)
    }

    const skillsByAgent = new Map<string, Array<{ id: string; nome: string; descricao: string | null; webhook_url: string | null }>>()
    for (const s of skillsRes.data || []) {
      const list = skillsByAgent.get(s.agent_id) || []
      list.push({ id: s.id, nome: s.nome, descricao: s.descricao, webhook_url: s.webhook_url })
      skillsByAgent.set(s.agent_id, list)
    }

    const agents = (agentsRes.data || []).map((a) => ({
      ...a,
      conhecimentos: knowledgeByAgent.get(a.id) || [],
      skills: skillsByAgent.get(a.id) || [],
    }))

    actionsTaken.push({
      tool: 'listar_agentes_ia',
      label: 'Agentes consultados',
      detail: `${agents.length} agente(s) no workspace`,
      route: '/agentes',
    })

    return { total: agents.length, agentes: agents }
  }

  if (toolName === 'editar_agente_ia') {
    if (!canManageWorkspace) {
      return {
        error: 'Somente Owner, Admin ou Gestor do workspace podem editar agentes de IA.',
      }
    }

    const { data: allAgents, error: listErr } = await userClient
      .from('ai_agents')
      .select('id, nome, empresa_info')
      .eq('tenant_id', tenantId)
      .order('criado_em', { ascending: true })

    if (listErr) return { error: listErr.message }
    if (!allAgents || allAgents.length === 0) {
      return { error: 'Nenhum agente de IA encontrado neste workspace. Crie um agente em /agentes primeiro.' }
    }

    const reqId = typeof args.agent_id === 'string' ? args.agent_id.trim() : ''
    const reqNome = typeof args.agent_nome === 'string' ? args.agent_nome.trim().toLowerCase() : ''
    let targetAgent =
      (reqId ? allAgents.find((a) => a.id === reqId) : undefined) ||
      (reqNome
        ? allAgents.find((a) => (a.nome || '').toLowerCase().includes(reqNome))
        : undefined) ||
      (allAgents.length === 1 ? allAgents[0] : undefined)

    if (!targetAgent) {
      return {
        error: `Especifique qual agente editar. Agentes disponíveis: ${allAgents.map((a) => `${a.nome} (${a.id})`).join(', ')}`,
      }
    }

    const patch: Record<string, unknown> = {}
    const changes: string[] = []

    if (typeof args.nome === 'string' && args.nome.trim()) {
      patch.nome = args.nome.trim().slice(0, 120)
      changes.push('nome')
    }
    if (typeof args.ativo === 'boolean') {
      patch.ativo = args.ativo
      changes.push(args.ativo ? 'ativado' : 'pausado')
    }
    if (typeof args.personalidade === 'string' && args.personalidade.trim()) {
      patch.personalidade = args.personalidade.trim().slice(0, 120)
      changes.push('personalidade')
    }
    if (typeof args.prompt === 'string' && args.prompt.trim()) {
      patch.prompt = args.prompt.trim().slice(0, 8000)
      changes.push('prompt')
    }
    if (typeof args.delay_resposta_segundos === 'number' && Number.isFinite(args.delay_resposta_segundos)) {
      patch.delay_resposta_segundos = Math.max(0, Math.min(120, Math.round(args.delay_resposta_segundos)))
      changes.push(`delay ${patch.delay_resposta_segundos}s`)
    }
    if (typeof args.mensagens_picadas === 'boolean') {
      patch.mensagens_picadas = args.mensagens_picadas
      changes.push(args.mensagens_picadas ? 'mensagens picadas: sim' : 'mensagens picadas: não')
    }
    if (typeof args.transferir_apos_minutos === 'number' && Number.isFinite(args.transferir_apos_minutos)) {
      patch.transferir_apos_minutos = Math.max(0, Math.min(1440, Math.round(args.transferir_apos_minutos)))
      changes.push('tempo de transbordo')
    }
    if (args.empresa_info && typeof args.empresa_info === 'object' && !Array.isArray(args.empresa_info)) {
      const currentInfo =
        targetAgent.empresa_info && typeof targetAgent.empresa_info === 'object'
          ? (targetAgent.empresa_info as Record<string, unknown>)
          : {}
      patch.empresa_info = {
        ...currentInfo,
        ...(args.empresa_info as Record<string, unknown>),
      }
      changes.push('dados da empresa')
    }
    if (Array.isArray(args.faq)) {
      patch.faq = args.faq
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f) => ({
          pergunta: String(f.pergunta || '').trim(),
          resposta: String(f.resposta || '').trim(),
        }))
        .filter((f) => f.pergunta && f.resposta)
      changes.push('FAQ')
    }
    if (Array.isArray(args.objecoes)) {
      patch.objecoes = args.objecoes
        .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
        .map((o) => ({
          objecao: String(o.objecao || '').trim(),
          resposta: String(o.resposta || '').trim(),
        }))
        .filter((o) => o.objecao && o.resposta)
      changes.push('objeções')
    }
    if (Array.isArray(args.horarios)) {
      patch.horarios = args.horarios
      changes.push('horários')
    }

    if (Object.keys(patch).length > 0) {
      patch.atualizado_em = new Date().toISOString()
      const { error: updErr } = await userClient
        .from('ai_agents')
        .update(patch)
        .eq('id', targetAgent.id)
        .eq('tenant_id', tenantId)
      if (updErr) return { error: updErr.message }
    }

    if (args.adicionar_conhecimento && typeof args.adicionar_conhecimento === 'object') {
      const k = args.adicionar_conhecimento as Record<string, unknown>
      const titulo = typeof k.titulo === 'string' ? k.titulo.trim() : ''
      const conteudo = typeof k.conteudo === 'string' ? k.conteudo.trim() : ''
      if (titulo && conteudo) {
        const { error: kErr } = await userClient.from('agent_knowledge').insert({
          tenant_id: tenantId,
          agent_id: targetAgent.id,
          titulo: titulo.slice(0, 160),
          conteudo: conteudo.slice(0, 8000),
        })
        if (kErr) return { error: kErr.message }
        changes.push(`conhecimento "${titulo}"`)
      }
    }

    if (args.adicionar_skill && typeof args.adicionar_skill === 'object') {
      const s = args.adicionar_skill as Record<string, unknown>
      const nome = typeof s.nome === 'string' ? s.nome.trim() : ''
      const descricao = typeof s.descricao === 'string' ? s.descricao.trim() : null
      const webhookUrl = typeof s.webhook_url === 'string' ? s.webhook_url.trim() || null : null
      if (nome) {
        const { error: sErr } = await userClient.from('agent_skills').insert({
          tenant_id: tenantId,
          agent_id: targetAgent.id,
          nome: nome.slice(0, 120),
          descricao: descricao ? descricao.slice(0, 2000) : null,
          webhook_url: webhookUrl,
        })
        if (sErr) return { error: sErr.message }
        changes.push(`skill "${nome}"`)
      }
    }

    if (changes.length === 0) {
      return { error: 'Nenhuma alteração válida foi informada para o agente.' }
    }

    const finalNome = typeof patch.nome === 'string' ? patch.nome : targetAgent.nome
    actionsTaken.push({
      tool: 'editar_agente_ia',
      label: 'Agente de IA atualizado',
      detail: `${finalNome}: ${changes.join(', ')}`,
      route: '/agentes',
    })

    return { ok: true, agent_id: targetAgent.id, nome: finalNome, alteracoes: changes }
  }

  if (toolName === 'listar_fluxos') {
    const { data, error } = await userClient
      .from('automation_flows')
      .select('id, nome, descricao, gatilho, ativo, definicao, execucoes_total, ultima_execucao_em')
      .eq('tenant_id', tenantId)
      .order('criado_em', { ascending: false })

    if (error) return { error: error.message }

    actionsTaken.push({
      tool: 'listar_fluxos',
      label: 'Fluxos consultados',
      detail: `${(data || []).length} fluxo(s) encontrado(s)`,
      route: '/fluxos',
    })

    return { total: (data || []).length, fluxos: data || [] }
  }

  if (toolName === 'gerenciar_fluxo') {
    if (!canManageWorkspace) {
      return { error: 'Somente Owner, Admin ou Gestor do workspace podem alterar fluxos de automação.' }
    }

    const acao = String(args.acao || '').trim()
    const flowId = typeof args.flow_id === 'string' ? args.flow_id.trim() : ''
    const nome = typeof args.nome === 'string' ? args.nome.trim() : ''

    const resolveExistingFlow = async () => {
      const { data: flows } = await userClient
        .from('automation_flows')
        .select('id, nome, descricao, gatilho, ativo, definicao')
        .eq('tenant_id', tenantId)
      if (!flows || flows.length === 0) return null
      if (flowId) return flows.find((f) => f.id === flowId) || null
      if (nome) {
        const lower = nome.toLowerCase()
        return (
          flows.find((f) => f.nome.toLowerCase() === lower) ||
          flows.find((f) => f.nome.toLowerCase().includes(lower)) ||
          null
        )
      }
      return null
    }

    if (acao === 'criar') {
      if (!nome) return { error: 'Informe um nome para criar o fluxo.' }
      const rawTrigger = typeof args.gatilho === 'string' ? args.gatilho.trim() : 'palavra_chave'
      const gatilho = VALID_FLOW_TRIGGERS.has(rawTrigger) ? rawTrigger : 'palavra_chave'
      const matchedStage =
        typeof args.mover_stage_nome === 'string' ? findStage(args.mover_stage_nome) : null

      const definicao = {
        version: 1,
        condicao: {
          palavra_chave: typeof args.palavra_chave === 'string' ? args.palavra_chave.trim() : '',
        },
        acoes: {
          mensagem: typeof args.mensagem === 'string' ? args.mensagem.trim() : '',
          adicionar_tag: typeof args.adicionar_tag === 'string' ? args.adicionar_tag.trim() : '',
          mover_stage_id: matchedStage?.id || null,
          pausar_ia: Boolean(args.pausar_ia),
        },
      }

      const { data: created, error: insErr } = await userClient
        .from('automation_flows')
        .insert({
          tenant_id: tenantId,
          nome: nome.slice(0, 120),
          descricao: typeof args.descricao === 'string' ? args.descricao.trim() || null : null,
          gatilho,
          ativo: typeof args.ativo === 'boolean' ? args.ativo : true,
          definicao,
        })
        .select('id, nome, gatilho, ativo')
        .single()

      if (insErr) return { error: insErr.message }

      actionsTaken.push({
        tool: 'gerenciar_fluxo',
        label: 'Fluxo criado',
        detail: `${created.nome} (${created.gatilho})`,
        route: '/fluxos',
      })

      return { ok: true, fluxo: created }
    }

    const existing = await resolveExistingFlow()
    if (!existing) {
      return { error: 'Fluxo não encontrado neste workspace. Liste os fluxos primeiro para conferir o ID ou nome.' }
    }

    if (acao === 'excluir') {
      const { error: delErr } = await userClient
        .from('automation_flows')
        .delete()
        .eq('id', existing.id)
        .eq('tenant_id', tenantId)
      if (delErr) return { error: delErr.message }

      actionsTaken.push({
        tool: 'gerenciar_fluxo',
        label: 'Fluxo excluído',
        detail: existing.nome,
        route: '/fluxos',
      })
      return { ok: true, excluido: existing.nome }
    }

    if (acao === 'alternar_status') {
      const nextAtivo = typeof args.ativo === 'boolean' ? args.ativo : !existing.ativo
      const { error: upErr } = await userClient
        .from('automation_flows')
        .update({ ativo: nextAtivo, atualizado_em: new Date().toISOString() })
        .eq('id', existing.id)
        .eq('tenant_id', tenantId)
      if (upErr) return { error: upErr.message }

      actionsTaken.push({
        tool: 'gerenciar_fluxo',
        label: nextAtivo ? 'Fluxo ativado' : 'Fluxo pausado',
        detail: existing.nome,
        route: '/fluxos',
      })
      return { ok: true, id: existing.id, nome: existing.nome, ativo: nextAtivo }
    }

    if (acao === 'editar') {
      const currentDef =
        existing.definicao && typeof existing.definicao === 'object'
          ? (existing.definicao as {
              version?: number
              condicao?: Record<string, unknown>
              acoes?: Record<string, unknown>
            })
          : { version: 1, condicao: {}, acoes: {} }

      const nextCondicao = { ...(currentDef.condicao || {}) }
      const nextAcoes = { ...(currentDef.acoes || {}) }
      if (typeof args.palavra_chave === 'string') nextCondicao.palavra_chave = args.palavra_chave.trim()
      if (typeof args.mensagem === 'string') nextAcoes.mensagem = args.mensagem.trim()
      if (typeof args.adicionar_tag === 'string') nextAcoes.adicionar_tag = args.adicionar_tag.trim()
      if (typeof args.pausar_ia === 'boolean') nextAcoes.pausar_ia = args.pausar_ia
      if (typeof args.mover_stage_nome === 'string') {
        const st = findStage(args.mover_stage_nome)
        if (st) nextAcoes.mover_stage_id = st.id
      }

      const patch: Record<string, unknown> = {
        definicao: { version: 1, condicao: nextCondicao, acoes: nextAcoes },
        atualizado_em: new Date().toISOString(),
      }
      if (nome) patch.nome = nome.slice(0, 120)
      if (typeof args.descricao === 'string') patch.descricao = args.descricao.trim() || null
      if (typeof args.gatilho === 'string' && VALID_FLOW_TRIGGERS.has(args.gatilho.trim())) {
        patch.gatilho = args.gatilho.trim()
      }
      if (typeof args.ativo === 'boolean') patch.ativo = args.ativo

      const { error: upErr } = await userClient
        .from('automation_flows')
        .update(patch)
        .eq('id', existing.id)
        .eq('tenant_id', tenantId)
      if (upErr) return { error: upErr.message }

      actionsTaken.push({
        tool: 'gerenciar_fluxo',
        label: 'Fluxo atualizado',
        detail: String(patch.nome || existing.nome),
        route: '/fluxos',
      })
      return { ok: true, id: existing.id, nome: String(patch.nome || existing.nome) }
    }

    return { error: `Ação inválida para fluxo: ${acao}` }
  }

  if (toolName === 'atualizar_configuracoes_crm') {
    if (!canManageWorkspace) {
      return {
        error: 'Somente Owner, Admin ou Gestor do workspace podem alterar configurações do CRM.',
      }
    }

    const updatedParts: string[] = []
    const tenantPatch: Record<string, unknown> = {}

    if (typeof args.ia_ativa === 'boolean') {
      tenantPatch.ia_ativa = args.ia_ativa
      updatedParts.push(args.ia_ativa ? 'IA global ativada' : 'IA global pausada')
    }
    if (typeof args.timezone === 'string' && args.timezone.trim()) {
      tenantPatch.timezone = args.timezone.trim().slice(0, 80)
      updatedParts.push(`fuso ${tenantPatch.timezone}`)
    }
    if (typeof args.business_segment === 'string' && args.business_segment.trim()) {
      tenantPatch.business_segment = args.business_segment.trim().slice(0, 120)
      updatedParts.push('segmento')
    }
    if (typeof args.human_takeover_mensagem === 'string' && args.human_takeover_mensagem.trim()) {
      const { data: currTenant } = await userClient
        .from('tenants')
        .select('crm_preferences')
        .eq('id', tenantId)
        .maybeSingle()
      const currPrefs =
        currTenant?.crm_preferences && typeof currTenant.crm_preferences === 'object'
          ? (currTenant.crm_preferences as Record<string, unknown>)
          : {}
      const currHandoff =
        currPrefs.human_takeover_config && typeof currPrefs.human_takeover_config === 'object'
          ? (currPrefs.human_takeover_config as Record<string, unknown>)
          : {}
      tenantPatch.crm_preferences = {
        ...currPrefs,
        human_takeover_config: {
          ...currHandoff,
          mensagem: args.human_takeover_mensagem.trim().slice(0, 600),
        },
      }
      updatedParts.push('mensagem de transbordo')
    }

    if (Object.keys(tenantPatch).length > 0) {
      tenantPatch.atualizado_em = new Date().toISOString()
      const { error: tErr } = await userClient
        .from('tenants')
        .update(tenantPatch)
        .eq('id', tenantId)
      if (tErr) return { error: tErr.message }
    }

    if (typeof args.stage_nome === 'string' && args.stage_nome.trim()) {
      const stage = findStage(args.stage_nome)
      if (!stage) {
        return {
          error: `Estágio "${args.stage_nome}" não encontrado. Válidos: ${stages.map((s) => s.nome).join(', ')}`,
        }
      }
      const stagePatch: Record<string, unknown> = {}
      if (typeof args.nova_descricao === 'string') stagePatch.objetivo = args.nova_descricao.trim()
      if (typeof args.regras_ia === 'string') stagePatch.regras_ia = args.regras_ia.trim()
      if (typeof args.criterio_avanco === 'string') stagePatch.criterio_avanco = args.criterio_avanco.trim()
      if (typeof args.dias_esfriar === 'number' && Number.isFinite(args.dias_esfriar)) {
        stagePatch.dias_esfriar = Math.max(0, Math.min(365, Math.round(args.dias_esfriar)))
      }
      if (Object.keys(stagePatch).length > 0) {
        const { error: stErr } = await userClient
          .from('pipeline_stages')
          .update(stagePatch)
          .eq('id', stage.id)
          .eq('tenant_id', tenantId)
        if (stErr) return { error: stErr.message }
        updatedParts.push(`estágio "${stage.nome}"`)
      }
    }

    if (updatedParts.length === 0) {
      return { error: 'Nenhuma configuração válida foi informada.' }
    }

    actionsTaken.push({
      tool: 'atualizar_configuracoes_crm',
      label: 'Configurações atualizadas',
      detail: updatedParts.join(', '),
      route: typeof args.stage_nome === 'string' ? '/funil' : '/configuracoes',
    })

    return { ok: true, alteracoes: updatedParts }
  }

  if (toolName === 'propor_integracao') {
    const rawList = Array.isArray(args.provedores) ? args.provedores : []
    const reason =
      typeof args.motivo === 'string' && args.motivo.trim()
        ? args.motivo.trim().slice(0, 220)
        : 'Recomendada para automatizar este processo diretamente no CRM.'

    const proposals: IntegrationProposal[] = []
    const seen = new Set<string>()
    for (const rawId of rawList) {
      const id = String(rawId || '').trim().toLowerCase()
      if (!id || seen.has(id)) continue
      const meta = INTEGRATION_CATALOG[id]
      if (!meta) continue
      seen.add(id)
      const statusInfo = integrationStatusMap.get(meta.channelKey)
      proposals.push({
        id: meta.id,
        name: meta.name,
        description: meta.description,
        reason,
        connected: statusInfo?.status === 'connected',
        category: meta.category,
        authType: meta.authType,
      })
    }

    if (proposals.length === 0) {
      return { error: 'Nenhum provedor válido foi informado para propor.' }
    }

    actionsTaken.push({
      tool: 'propor_integracao',
      label: 'Integração recomendada',
      detail: proposals.map((p) => p.name).join(', '),
      route: '/integracoes',
      integration_proposals: proposals,
    })

    return { ok: true, propostas: proposals }
  }

  if (toolName === 'listar_followups') {
    const [{ data: rules }, { data: queue }] = await Promise.all([
      userClient
        .from('follow_up_rules')
        .select('id, nome, ativo, gatilho, atraso_horas, temperatura_alvo, mensagem_template')
        .eq('tenant_id', tenantId)
        .order('criado_em', { ascending: false })
        .limit(20),
      userClient
        .from('follow_up_queue')
        .select('id, status, erro, agendado_para, enviado_em')
        .eq('tenant_id', tenantId)
        .order('agendado_para', { ascending: false })
        .limit(15),
    ])
    return { regras: rules || [], fila_recente: queue || [] }
  }

  if (toolName === 'gerenciar_followup') {
    const acao = String(args.acao || 'criar')
    if (acao === 'criar') {
      const nome = String(args.nome || 'FollowUp automático').trim()
      const msg = String(args.mensagem_template || 'Oi {nome}! Ficou alguma dúvida sobre nossa conversa?').trim()
      const { error } = await userClient.from('follow_up_rules').insert({
        tenant_id: tenantId,
        nome,
        gatilho: 'sem_resposta',
        atraso_horas: Math.max(1, Math.min(720, Number(args.atraso_horas) || 24)),
        temperatura_alvo: 'todos',
        mensagem_template: msg,
        usar_ia: true,
        ativo: true,
        horario_inicio: '09:00',
        horario_fim: '18:00',
        dias_semana: [1, 2, 3, 4, 5],
      })
      if (error) return { error: error.message }
      actionsTaken.push({ tool: 'gerenciar_followup', label: 'Regra de FollowUp criada', detail: nome, route: '/followup' })
      return { ok: true, acao, nome }
    }
    if (acao === 'alternar_status' && typeof args.rule_id === 'string') {
      const { error } = await userClient
        .from('follow_up_rules')
        .update({ ativo: Boolean(args.ativo) })
        .eq('id', args.rule_id)
        .eq('tenant_id', tenantId)
      if (error) return { error: error.message }
      actionsTaken.push({ tool: 'gerenciar_followup', label: 'FollowUp atualizado', detail: args.ativo ? 'Regra ativada' : 'Regra pausada', route: '/followup' })
      return { ok: true }
    }
    if (acao === 'excluir' && typeof args.rule_id === 'string') {
      const { error } = await userClient
        .from('follow_up_rules')
        .delete()
        .eq('id', args.rule_id)
        .eq('tenant_id', tenantId)
      if (error) return { error: error.message }
      actionsTaken.push({ tool: 'gerenciar_followup', label: 'FollowUp excluído', detail: 'Regra removida', route: '/followup' })
      return { ok: true }
    }
    if (acao === 'reenviar_falhas') {
      const { error } = await userClient
        .from('follow_up_queue')
        .update({ status: 'pendente', agendado_para: new Date().toISOString(), erro: null })
        .eq('tenant_id', tenantId)
        .eq('status', 'falha')
      if (error) return { error: error.message }
      actionsTaken.push({ tool: 'gerenciar_followup', label: 'Fila reativada', detail: 'Itens com falha marcados como pendentes', route: '/followup' })
      return { ok: true }
    }
    return { error: 'Ação de FollowUp inválida ou ID ausente.' }
  }

  if (toolName === 'listar_ofertas_anuncios') {
    const [{ data: offers }, { data: ads }] = await Promise.all([
      userClient
        .from('offers')
        .select('id, nome, dominio, ativo, auto_ai_outreach_enabled')
        .eq('tenant_id', tenantId)
        .limit(20),
      userClient
        .from('meta_ads_catalog')
        .select('ad_id, ad_name, ad_status, campaign_name, offer_id, insights')
        .eq('tenant_id', tenantId)
        .limit(30),
    ])
    return { ofertas: offers || [], anuncios_meta: ads || [] }
  }

  if (toolName === 'gerenciar_trafego_funil') {
    const details: string[] = []
    if (typeof args.ad_id === 'string' && args.ad_id.trim()) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (args.status === 'ACTIVE' || args.status === 'PAUSED') patch.ad_status = args.status
      if (typeof args.offer_id === 'string') patch.offer_id = args.offer_id
      const { error } = await userClient
        .from('meta_ads_catalog')
        .update(patch)
        .eq('tenant_id', tenantId)
        .eq('ad_id', args.ad_id.trim())
      if (error) return { error: error.message }
      details.push(`Anúncio ${args.ad_id} atualizado`)
    }
    if (typeof args.offer_id === 'string' && typeof args.auto_ai_outreach_enabled === 'boolean') {
      const { error } = await userClient
        .from('offers')
        .update({ auto_ai_outreach_enabled: args.auto_ai_outreach_enabled })
        .eq('tenant_id', tenantId)
        .eq('id', args.offer_id)
      if (error) return { error: error.message }
      details.push(`Contato automático IA ${args.auto_ai_outreach_enabled ? 'ativado' : 'pausado'}`)
    }
    if (details.length === 0) return { error: 'Nenhuma alteração de Tráfego & Funil aplicada.' }
    actionsTaken.push({ tool: 'gerenciar_trafego_funil', label: 'Tráfego & Funil atualizado', detail: details.join(', '), route: '/ofertas' })
    return { ok: true, details }
  }

  if (toolName === 'consultar_google_meu_negocio') {
    const [{ data: profile }, { data: reviews }] = await Promise.all([
      userClient
        .from('google_business_profiles')
        .select('business_title, primary_category, address_text, description, auto_reply_enabled, reply_tone, photos, products, ai_diagnostic')
        .eq('tenant_id', tenantId)
        .maybeSingle(),
      userClient
        .from('google_business_reviews')
        .select('reviewer_name, star_rating, comment, reply_status')
        .eq('tenant_id', tenantId)
        .order('review_created_at', { ascending: false })
        .limit(10),
    ])
    return { ficha: profile || null, avaliacoes_recentes: reviews || [] }
  }

  if (toolName === 'gerenciar_google_meu_negocio') {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (typeof args.business_title === 'string') patch.business_title = args.business_title.trim()
    if (typeof args.primary_category === 'string') patch.primary_category = args.primary_category.trim()
    if (typeof args.description === 'string') patch.description = args.description.trim()
    if (typeof args.auto_reply_enabled === 'boolean') patch.auto_reply_enabled = args.auto_reply_enabled
    if (typeof args.reply_tone === 'string') patch.reply_tone = args.reply_tone.trim()
    const { error } = await userClient
      .from('google_business_profiles')
      .upsert({ tenant_id: tenantId, organization_id: organizationId, ...patch }, { onConflict: 'tenant_id' })
    if (error) return { error: error.message }
    actionsTaken.push({ tool: 'gerenciar_google_meu_negocio', label: 'Google Meu Negócio atualizado', detail: 'Configurações da ficha salvas', route: '/google-meu-negocio' })
    return { ok: true }
  }

  if (toolName === 'gerenciar_email_ia') {
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() }
    if (args.ai_mode === 'off' || args.ai_mode === 'draft' || args.ai_mode === 'autopilot') patch.ai_mode = args.ai_mode
    if (typeof args.ai_tone === 'string') patch.ai_tone = args.ai_tone.trim()
    if (typeof args.ai_prompt === 'string') patch.ai_prompt = args.ai_prompt.trim()
    if (typeof args.auto_welcome_form_enabled === 'boolean') patch.auto_welcome_form_enabled = args.auto_welcome_form_enabled
    if (typeof args.auto_welcome_whatsapp_enabled === 'boolean') patch.auto_welcome_whatsapp_enabled = args.auto_welcome_whatsapp_enabled
    if (typeof args.daily_digest_enabled === 'boolean') patch.daily_digest_enabled = args.daily_digest_enabled
    const { error } = await userClient
      .from('email_domains')
      .update(patch)
      .eq('tenant_id', tenantId)
    if (error) return { error: error.message }
    actionsTaken.push({ tool: 'gerenciar_email_ia', label: 'Agente de E-mail atualizado', detail: 'Configurações salvas', route: '/emails' })
    return { ok: true }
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
  const timer = setTimeout(() => controller.abort(), 28000)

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

      for (let round = 0; round < 4; round++) {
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
            tool_choice: round < 3 ? 'auto' : 'none',
            max_tokens: maxOutputTokens,
            temperature: 0.35,
          }),
        })

        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error?.message || `Provedor retornou HTTP ${res.status}`)
        }

        const choice = data?.choices?.[0]?.message
        if (!choice) throw new Error('Resposta vazia do provedor de IA')

        const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : []
        if (toolCalls.length === 0 || round === 3) {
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
      let activeModel = model.replace(/^models\//, '')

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

      for (let round = 0; round < 4; round++) {
        const payload: Record<string, unknown> = {
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens, temperature: 0.35 },
        }
        if (round < 3) payload.tools = geminiTools

        let res = await fetch(`${base}/models/${encodeURIComponent(activeModel)}:generateContent`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        })

        if (res.status === 404 && activeModel !== 'gemini-flash-lite-latest') {
          activeModel = 'gemini-flash-lite-latest'
          res = await fetch(`${base}/models/${encodeURIComponent(activeModel)}:generateContent`, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify(payload),
          })
        }

        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data?.error?.message || `Gemini retornou HTTP ${res.status}`)
        }

        const candidateContent = data?.candidates?.[0]?.content
        const parts = Array.isArray(candidateContent?.parts) ? candidateContent.parts : []
        const fnCalls = parts.filter((p: Record<string, unknown>) => p.functionCall)

        if (fnCalls.length === 0 || round === 3) {
          return parts
            .map((p: Record<string, unknown>) => (typeof p.text === 'string' ? p.text : ''))
            .join('\n')
            .trim()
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

      for (let round = 0; round < 4; round++) {
        const payload: Record<string, unknown> = {
          model,
          max_tokens: maxOutputTokens,
          system: systemPrompt,
          messages,
        }
        if (round < 3) payload.tools = anthropicTools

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

        if (toolUses.length === 0 || round === 3) {
          return blocks
            .filter((b: Record<string, unknown>) => b.type === 'text')
            .map((b: Record<string, unknown>) => String(b.text || ''))
            .join('\n')
            .trim()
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

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] || '' : base64
  const binary = atob(clean)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function guessAudioExtFromMime(mimeType: string): string {
  const m = mimeType.toLowerCase()
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a'
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3'
  if (m.includes('wav')) return 'wav'
  if (m.includes('ogg') || m.includes('opus')) return 'ogg'
  return 'webm'
}

async function transcribeAudioWithProvider(params: {
  llmConfig: LlmConfig | null
  audioBase64: string
  mimeType: string
}): Promise<{ text: string; provider: string } | null> {
  const { llmConfig, audioBase64, mimeType } = params
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm'
  const cleanBase64 = audioBase64.includes(',') ? (audioBase64.split(',')[1] || '').trim() : audioBase64.trim()
  const ext = guessAudioExtFromMime(cleanMime)
  const prompt =
    'Transcreva fielmente em português do Brasil o que foi falado neste áudio. Retorne APENAS o texto transcrito, sem aspas, sem introduções e sem explicações.'

  // 1. Groq Whisper (fast path when configured in Supabase secrets)
  const groqKey = (Deno.env.get('GROQ_API_KEY') || Deno.env.get('LLM_GROQ_API_KEY') || '').trim()
  if (groqKey) {
    try {
      const bytes = base64ToUint8Array(cleanBase64)
      const form = new FormData()
      form.append('file', new Blob([bytes], { type: cleanMime }), `audio.${ext}`)
      form.append('model', 'whisper-large-v3-turbo')
      form.append('language', 'pt')
      form.append('response_format', 'json')
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: form,
        signal: AbortSignal.timeout(20000),
      })
      if (res.ok) {
        const json = await res.json() as { text?: string }
        const text = String(json.text || '').trim()
        if (text) return { text, provider: 'groq_whisper' }
      }
    } catch {
      // fallback below
    }
  }

  // 2. OpenAI Whisper
  const openaiKey = (
    (llmConfig?.provider === 'openai' ? llmConfig.apiKey : '') ||
    Deno.env.get('OPENAI_API_KEY') ||
    Deno.env.get('LLM_OPENAI_API_KEY_PRIMARY') ||
    ''
  ).trim()
  if (openaiKey) {
    try {
      const bytes = base64ToUint8Array(cleanBase64)
      const form = new FormData()
      form.append('file', new Blob([bytes], { type: cleanMime }), `audio.${ext}`)
      form.append('model', 'whisper-1')
      form.append('language', 'pt')
      const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: form,
        signal: AbortSignal.timeout(25000),
      })
      if (res.ok) {
        const json = await res.json() as { text?: string }
        const text = String(json.text || '').trim()
        if (text) return { text, provider: 'openai_whisper' }
      }
    } catch {
      // fallback below
    }
  }

  // 3. Gemini native audio transcription
  const geminiKey = (
    (llmConfig?.provider === 'gemini' ? llmConfig.apiKey : '') ||
    Deno.env.get('GEMINI_API_KEY') ||
    Deno.env.get('GOOGLE_AI_API_KEY') ||
    Deno.env.get('LLM_GOOGLE_API_KEY_PRIMARY') ||
    ''
  ).trim()
  if (geminiKey) {
    const models = Array.from(
      new Set(
        [
          llmConfig?.provider === 'gemini' ? llmConfig.model : '',
          'gemini-2.5-flash',
          'gemini-flash-lite-latest',
          'gemini-2.0-flash',
        ]
          .map((m) => String(m || '').replace(/^models\//, '').trim())
          .filter(Boolean)
      )
    )
    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: cleanMime, data: cleanBase64 } },
                  ],
                },
              ],
              generationConfig: { temperature: 0, maxOutputTokens: 1024 },
            }),
            signal: AbortSignal.timeout(25000),
          }
        )
        if (!res.ok) continue
        const json = await res.json() as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
        }
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ''
        if (text) return { text, provider: 'gemini' }
      } catch {
        continue
      }
    }
  }

  return null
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
    const actionType = typeof body.action === 'string' ? body.action.trim() : ''
    const tenantId = String(body.tenant_id || '').trim()

    if (!tenantId) return jsonResponse({ error: 'tenant_id é obrigatório' }, 400)

    const { data: isMember } = await userClient.rpc('is_member', { t: tenantId })
    if (!isMember) {
      return jsonResponse({ error: 'Você não tem permissão neste workspace' }, 403)
    }

    const admin = createClient(supabaseUrl, serviceKey)

    // Voice transcription billed against the user's monthly Flowy AI quota
    if (actionType === 'transcribe_audio') {
      const audioBase64 = typeof body.audio_base64 === 'string' ? body.audio_base64.trim() : ''
      const mimeType = typeof body.mime_type === 'string' && body.mime_type.trim()
        ? body.mime_type.trim()
        : 'audio/webm'
      const durationRaw = Number(body.duration_seconds ?? 0)
      const durationSeconds = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : null

      if (!audioBase64) {
        return jsonResponse({ error: 'Arquivo de áudio ausente.' }, 400)
      }
      if (audioBase64.length > 16_500_000) {
        return jsonResponse({ error: 'O áudio excede o limite máximo de 12 MB.' }, 413)
      }

      const { data: currentUsage } = await userClient.rpc('get_ai_monthly_usage', {
        p_tenant_id: tenantId,
      })
      const charsLimit = Number(currentUsage?.chars_limit ?? 0)
      const charsRemaining = Number(currentUsage?.chars_remaining ?? 0)
      const maxMsgChars = Number(currentUsage?.max_message_chars ?? charsLimit)

      if (charsLimit <= 0 || charsRemaining <= 0) {
        return jsonResponse(
          {
            code: 'QUOTA_EXCEEDED',
            usage: currentUsage,
            error:
              'Limite mensal do Assistente Flowik atingido. Atualize seu plano ou aguarde a renovação para transcrever áudios.',
          },
          429
        )
      }

      const llmConfig = await resolveLlmConfig(admin)
      const result = await transcribeAudioWithProvider({
        llmConfig,
        audioBase64,
        mimeType,
      })

      if (!result?.text) {
        return jsonResponse(
          {
            error:
              'Não foi possível transcrever o áudio no momento. Tente novamente em instantes.',
          },
          503
        )
      }

      const rawChars = Math.max(20, [...result.text].length)
      const charsToBill = Math.max(1, Math.min(rawChars, charsRemaining, Math.max(1, maxMsgChars)))

      const { data: quotaData } = await admin.rpc('consume_ai_monthly_quota', {
        p_user_id: userId,
        p_chars: charsToBill,
        p_tenant_id: tenantId,
      })
      const updatedUsage = quotaData?.allowed ? quotaData : currentUsage

      await admin.from('assistant_audio_logs').insert({
        tenant_id: tenantId,
        user_id: userId,
        provider: result.provider,
        duration_seconds: durationSeconds,
        transcript_chars: [...result.text].length,
      })

      return jsonResponse({
        ok: true,
        text: result.text,
        provider: result.provider,
        billed_chars: charsToBill,
        usage: updatedUsage,
      })
    }

    // Handle explicit user approval or rejection of a pending CRM change
    if (actionType === 'approve_action' || actionType === 'reject_action') {
      const messageId = String(body.message_id || '').trim()
      const pendingActionId = String(body.pending_action_id || '').trim()
      if (!messageId || !pendingActionId) {
        return jsonResponse({ error: 'message_id e pending_action_id são obrigatórios' }, 400)
      }

      const { data: msgRow, error: msgFetchErr } = await userClient
        .from('ai_chat_messages')
        .select('id, thread_id, tenant_id, user_id, role, actions_taken')
        .eq('id', messageId)
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .eq('role', 'assistant')
        .maybeSingle()

      if (msgFetchErr || !msgRow) {
        return jsonResponse({ error: 'Mensagem não encontrada neste workspace' }, 404)
      }

      const currentActions = Array.isArray(msgRow.actions_taken)
        ? ([...(msgRow.actions_taken as ActionRecord[])])
        : []
      const targetIdx = currentActions.findIndex(
        (a) => a.pending_action && a.pending_action.id === pendingActionId
      )
      if (targetIdx === -1 || !currentActions[targetIdx].pending_action) {
        return jsonResponse({ error: 'Ação pendente não encontrada' }, 404)
      }

      const pending = currentActions[targetIdx].pending_action!
      if (pending.status !== 'pending') {
        return jsonResponse({
          ok: true,
          status: pending.status,
          actions_taken: currentActions,
        })
      }

      const nowIso = new Date().toISOString()

      if (actionType === 'reject_action') {
        currentActions[targetIdx] = {
          ...currentActions[targetIdx],
          pending_action: {
            ...pending,
            status: 'rejected',
            resolved_at: nowIso,
          },
        }
        await admin
          .from('ai_chat_messages')
          .update({ actions_taken: currentActions })
          .eq('id', messageId)
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)

        return jsonResponse({
          ok: true,
          status: 'rejected',
          actions_taken: currentActions,
        })
      }

      // approve_action: load fresh workspace context and execute via userClient (RLS enforced)
      const [profileRes, memberRes, tenantRes, stagesRes] = await Promise.all([
        userClient.from('profiles').select('is_super_admin').eq('id', userId).maybeSingle(),
        userClient
          .from('tenant_members')
          .select('role')
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)
          .maybeSingle(),
        userClient
          .from('tenants')
          .select('organization_id, timezone')
          .eq('id', tenantId)
          .single(),
        userClient
          .from('pipeline_stages')
          .select('id, nome, ordem, tipo, objetivo, regras_ia, criterio_avanco, dias_esfriar, temperatura_padrao')
          .eq('tenant_id', tenantId)
          .order('ordem', { ascending: true }),
      ])

      const organizationId = (tenantRes.data?.organization_id as string | null) ?? null
      const timeZone = String(tenantRes.data?.timezone || 'America/Sao_Paulo')
      const memberRole = String(memberRes.data?.role || 'agente')
      const canManageWorkspace =
        Boolean(profileRes.data?.is_super_admin) ||
        ['owner', 'admin', 'gestor'].includes(memberRole)

      const integrationStatusMap = new Map<string, { status: string; syncEnabled: boolean }>()
      if (organizationId) {
        const { data: intRows } = await admin
          .from('channel_integrations')
          .select('channel, status, sync_enabled')
          .eq('organization_id', organizationId)
        for (const r of intRows || []) {
          integrationStatusMap.set(String(r.channel), {
            status: String(r.status || 'disconnected'),
            syncEnabled: Boolean(r.sync_enabled),
          })
        }
      }

      const execActions: ActionRecord[] = []
      const execResult = (await executeCrmTool({
        toolName: pending.tool,
        args: pending.args || {},
        userClient,
        tenantId,
        organizationId,
        timeZone,
        canManageWorkspace,
        stages: (stagesRes.data || []) as StageRow[],
        integrationStatusMap,
        actionsTaken: execActions,
        mode: 'execute',
      })) as { error?: string }

      if (execResult && typeof execResult === 'object' && execResult.error) {
        return jsonResponse({ error: execResult.error }, 400)
      }

      const executedDetail = execActions[0]?.detail || 'Alteração aplicada com sucesso.'
      const executedLabel = execActions[0]?.label || currentActions[targetIdx].label
      const executedRoute = execActions[0]?.route || currentActions[targetIdx].route

      currentActions[targetIdx] = {
        ...currentActions[targetIdx],
        label: executedLabel,
        detail: executedDetail,
        route: executedRoute,
        pending_action: {
          ...pending,
          status: 'approved',
          executed_detail: executedDetail,
          resolved_at: nowIso,
        },
      }

      await admin
        .from('ai_chat_messages')
        .update({ actions_taken: currentActions })
        .eq('id', messageId)
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)

      return jsonResponse({
        ok: true,
        status: 'approved',
        detail: executedDetail,
        actions_taken: currentActions,
      })
    }

    const incomingThreadId = typeof body.thread_id === 'string' ? body.thread_id.trim() : ''
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : ''
    const charCount = [...rawMessage].length

    if (charCount === 0) return jsonResponse({ error: 'Digite uma mensagem antes de enviar' }, 400)
    if (charCount > 4000) {
      return jsonResponse(
        { error: `Mensagem excede o limite técnico de 4.000 caracteres (${charCount} enviados).` },
        400
      )
    }

    const llmConfig = await resolveLlmConfig(admin)

    if (!llmConfig) {
      return jsonResponse(
        {
          code: 'AI_DISABLED',
          error:
            'O Assistente Flowik ainda não possui uma chave de API de LLM configurada. Configure em Administração (/admin) ou nos segredos do Supabase (GEMINI_API_KEY / OPENAI_API_KEY).',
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
      let threadId = incomingThreadId
      let threadTitle = rawMessage.slice(0, 56)

      if (!threadId) {
        const { count: activeThreadCount, error: countErr } = await userClient
          .from('ai_chat_threads')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', tenantId)
          .eq('user_id', userId)
          .eq('arquivada', false)

        if (!countErr && Number(activeThreadCount || 0) >= 7) {
          return jsonResponse(
            {
              code: 'THREAD_LIMIT_REACHED',
              error: 'Você atingiu o limite de 7 conversas ativas no Flowy AI. Arquive ou exclua uma conversa para iniciar outra.',
            },
            409
          )
        }
      }

      const { data: quotaRes, error: quotaErr } = await admin.rpc('consume_ai_monthly_quota', {
        p_user_id: userId,
        p_chars: charCount,
        p_tenant_id: tenantId,
      })
      if (quotaErr) throw quotaErr

      if (!quotaRes?.allowed) {
        const remaining = Number(quotaRes?.chars_remaining ?? 0)
        const limit = Number(quotaRes?.chars_limit ?? 0)
        const maxMsg = Number(quotaRes?.max_message_chars ?? limit)
        const planName = String(quotaRes?.plan_name || 'atual')
        let errMsg = `Limite mensal do plano ${planName} atingido (${limit.toLocaleString('pt-BR')} caracteres).`
        if (limit <= 0) {
          errMsg = 'Seu plano atual está inativo. Ative ou atualize o plano em Configurações > Plano para usar o Assistente Flowik.'
        } else if (charCount > maxMsg) {
          errMsg = `Sua mensagem tem ${charCount} caracteres, mas o plano ${planName} permite até ${maxMsg.toLocaleString('pt-BR')} por envio.`
        } else if (remaining > 0) {
          errMsg = `Sua mensagem tem ${charCount} caracteres, mas restam apenas ${remaining.toLocaleString('pt-BR')} na cota mensal do plano ${planName}.`
        }
        return jsonResponse(
          {
            code: 'QUOTA_EXCEEDED',
            usage: quotaRes,
            error: errMsg,
          },
          429
        )
      }
      quotaConsumed = true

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
        flowsRes,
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
          .select('organization_id, nome, plano, timezone, ia_ativa, business_segment, commercial_info')
          .eq('id', tenantId)
          .single(),
        userClient
          .from('pipeline_stages')
          .select('id, nome, ordem, tipo, objetivo, regras_ia, criterio_avanco, dias_esfriar, temperatura_padrao')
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
          .select('id, titulo, inicio, fim, status, contact_id, google_event_id')
          .eq('tenant_id', tenantId)
          .order('inicio', { ascending: false })
          .limit(10),
        userClient
          .from('whatsapp_sessions')
          .select('status, phone_last4, connected_at')
          .eq('tenant_id', tenantId)
          .limit(5),
        userClient
          .from('ai_agents')
          .select(
            'id, nome, tipo, ativo, personalidade, delay_resposta_segundos, mensagens_picadas, transferir_apos_minutos, prompt, empresa_info, faq, objecoes'
          )
          .eq('tenant_id', tenantId)
          .order('criado_em', { ascending: true })
          .limit(10),
        userClient
          .from('automation_flows')
          .select('id, nome, gatilho, ativo, descricao')
          .eq('tenant_id', tenantId)
          .order('criado_em', { ascending: false })
          .limit(20),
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

      const organizationId = (tenantRes.data?.organization_id as string | null) ?? null
      const timeZone = String(tenantRes.data?.timezone || 'America/Sao_Paulo')
      const memberRole = String(memberRes.data?.role || 'agente')
      const isSuperAdmin = Boolean(profileRes.data?.is_super_admin)
      const canManageWorkspace =
        isSuperAdmin || ['owner', 'admin', 'gestor'].includes(memberRole)

      const integrationStatusMap = new Map<string, { status: string; syncEnabled: boolean }>()
      if (organizationId) {
        const { data: intRows } = await admin
          .from('channel_integrations')
          .select('channel, status, sync_enabled')
          .eq('organization_id', organizationId)
        for (const r of intRows || []) {
          integrationStatusMap.set(String(r.channel), {
            status: String(r.status || 'disconnected'),
            syncEnabled: Boolean(r.sync_enabled),
          })
        }
      }

      const stages = (stagesRes.data || []) as StageRow[]
      const stageMap = new Map(stages.map((s) => [s.id, s.nome]))

      const integrationsSummary = Object.values(INTEGRATION_CATALOG).map((item) => ({
        id: item.id,
        nome: item.name,
        conectado: integrationStatusMap.get(item.channelKey)?.status === 'connected',
      }))

      const compactContext = {
        usuario: {
          nome: profileRes.data?.nome || userData.user.email || 'Operador',
          papel_no_workspace: memberRole,
          pode_gerenciar_configuracoes: canManageWorkspace,
        },
        workspace: {
          id: tenantId,
          nome: tenantRes.data?.nome,
          plano: tenantRes.data?.plano,
          timezone: timeZone,
          ia_ativa: tenantRes.data?.ia_ativa,
          segmento: tenantRes.data?.business_segment,
        },
        estagios_funil: stages.map((s) => ({
          nome: s.nome,
          tipo: s.tipo,
          objetivo: s.objetivo,
          regras_ia: s.regras_ia,
        })),
        agentes_ia: (agentsRes.data || []).map((a) => ({
          id: a.id,
          nome: a.nome,
          ativo: a.ativo,
          personalidade: a.personalidade,
          delay_resposta_segundos: a.delay_resposta_segundos,
          mensagens_picadas: a.mensagens_picadas,
          prompt_resumo: String(a.prompt || '').slice(0, 600),
          tem_empresa_info: Boolean(a.empresa_info && Object.keys(a.empresa_info as object).length > 0),
          qtd_faq: Array.isArray(a.faq) ? a.faq.length : 0,
          qtd_objecoes: Array.isArray(a.objecoes) ? a.objecoes.length : 0,
        })),
        fluxos_automacao: flowsRes.data || [],
        integracoes: integrationsSummary,
        leads_recentes: (leadsRes.data || []).map((c) => ({
          id: c.id,
          nome: c.nome,
          telefone: c.telefone,
          empresa: c.empresa,
          canal: c.canal,
          valor_estimado: c.valor_estimado,
          estagio: c.stage_id ? stageMap.get(c.stage_id) || 'Sem estágio' : 'Sem estágio',
          tags: c.tags,
          ia_pausada: c.ia_pausada,
          ultima_msg_preview: c.ultima_msg_preview,
        })),
        produtos_ativos: productsRes.data || [],
        agendamentos_recentes: apptsRes.data || [],
        canais_whatsapp: sessionsRes.data || [],
        data_hora_atual: new Date().toLocaleString('pt-BR', { timeZone }),
      }

      const systemPrompt = `Você é o **Assistente Flowik**, o copiloto executivo multi-tenant integrado ao CRM Flowik.
Você atende exclusivamente o usuário autenticado dentro do workspace atual. NUNCA invente dados de contatos, preços, datas, IDs ou configurações que não estejam no contexto ou retornados pelas ferramentas.

O que você pode fazer com ferramentas reais:
1. Consultar e analisar leads, funil, ROI por canal e produtos (\`buscar_leads\`, \`resumo_pipeline\`, \`consultar_produtos\`).
2. Criar e atualizar leads e criar agendamentos (\`criar_lead\`, \`atualizar_lead\`, \`criar_agendamento\`).
3. Consultar e EDITAR Agentes de IA completos (\`listar_agentes_ia\`, \`editar_agente_ia\`): prompt de introdução, personalidade, delay de resposta em segundos, mensagens picadas (Sim/Não), dados da empresa, FAQ, objeções, horários, conhecimentos e skills.
4. Listar, criar, pausar/ativar e reenviar FollowUps (\`listar_followups\`, \`gerenciar_followup\`).
5. Consultar e gerenciar Tráfego & Funil / anúncios Meta Ads (\`listar_ofertas_anuncios\`, \`gerenciar_trafego_funil\`).
6. Consultar e otimizar a ficha do Google Meu Negócio e respostas automáticas (\`consultar_google_meu_negocio\`, \`gerenciar_google_meu_negocio\`).
7. Ajustar o Agente de IA de E-mails (\`gerenciar_email_ia\`) e configurações gerais do CRM (\`atualizar_configuracoes_crm\`).
8. Propor integrações exibindo cards clicáveis direto no chat (\`propor_integracao\`). Use quando o usuário pedir para conectar um provedor ou quando uma integração (ex.: Google Calendar para agenda, Google Sheets para planilhas, WhatsApp para atendimento, Notion, Webhooks, Telegram, Instagram Direct, Facebook Messenger) destravar o resultado desejado.

Rotas oficiais do CRM:
- Dashboard (/dashboard)
- Inbox (/inbox)
- E-mails (/emails)
- Leads (/leads)
- Pipeline (/pipeline)
- Funil (/funil)
- Agenda (/agenda)
- Lembretes (/lembretes)
- Agentes de IA (/roteadores)
- Activities (/activities)
- FollowUp (/followup)
- Redes Sociais (/automacoes-sociais)
- Tráfego & Funil (/ofertas)
- Google Meu Negócio (/google-meu-negocio)
- Integrações (/integracoes)
- Equipe (/equipe)
- Associados (/associados)
- Relatórios (/relatorios)
- Consumo (/consumo)
- Notificações (/notificacoes)
- Configurações (/configuracoes)

Regras de resposta e formatação:
- Responda sempre em Português do Brasil, de forma objetiva, prática e cordial.
- NÃO use travessões (— ou –) nem linhas divisórias (---). Use vírgulas, pontos ou parágrafos curtos.
- NÃO use emojis decorativos em títulos, listas ou frases (zero emojis como 📋, ⚠️, 🚀, ✨, 🔥, 💡, ✅, 👉).
- Use Markdown limpo e bem estruturado: negrito apenas com **texto**, listas simples com "- " (nunca "* *Texto:*" nem '*"..."*') e cabeçalhos curtos com "### " apenas quando necessário.
- Formate valores em R$ e datas em DD/MM/AAAA HH:mm.
- REGRA CRÍTICA DE APROVAÇÃO: Toda ferramenta que ALTERA dados do CRM (\`atualizar_lead\`, \`criar_lead\`, \`criar_agendamento\`, \`editar_agente_ia\`, \`gerenciar_fluxo\`, \`gerenciar_followup\`, \`gerenciar_trafego_funil\`, \`gerenciar_google_meu_negocio\`, \`gerenciar_email_ia\`, \`atualizar_configuracoes_crm\`) retorna \`status: "pending_approval"\` e NÃO executa a mudança sozinha. Quando isso acontecer, NUNCA diga "já alterei/criei/atualizei"! Diga exatamente o que foi preparado e peça ao usuário para clicar no botão **Permitir** para aplicar ou **Não quero** para cancelar.
- Nunca exponha chaves, tokens, URLs internas ou dados de outros workspaces.

Contexto atual do Workspace (somente este tenant):
${JSON.stringify(compactContext)}`

      const history = ((historyRes.data || []) as Array<{ role: string; conteudo: string }>)
        .reverse()
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.conteudo,
        }))

      const actionsTaken: ActionRecord[] = []
      let assistantReply = ''
      try {
        assistantReply = await runLlmWithTools({
          provider: llmConfig.provider,
          model: llmConfig.model,
          baseUrl: llmConfig.baseUrl,
          apiKey: llmConfig.apiKey,
          maxOutputTokens: llmConfig.maxOutputTokens,
          systemPrompt,
          history,
          userMessage: rawMessage,
          executeTool: (name, args) =>
            executeCrmTool({
              toolName: name,
              args,
              userClient,
              tenantId,
              organizationId,
              timeZone,
              canManageWorkspace,
              stages,
              integrationStatusMap,
              actionsTaken,
              mode: 'propose',
            }),
        })
      } catch (llmErr) {
        if (quotaConsumed) {
          await admin.rpc('refund_ai_monthly_quota', { p_user_id: userId, p_chars: charCount })
        }
        const isTimeout = llmErr instanceof DOMException && llmErr.name === 'AbortError'
        return jsonResponse(
          {
            error: isTimeout
              ? 'O Assistente Flowik demorou mais de 28s para responder. Seus caracteres não foram descontados.'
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

      assistantReply = assistantReply
        .replace(/\r\n/g, '\n')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
        .replace(/^\s*[-*_]{3,}\s*$/gm, '')
        .replace(/\s*[—–]\s*/g, ', ')
        .replace(/^\s*\*\s+\*([^*\n]+?):\*/gm, '**$1:**')
        .replace(/^\s*\*\s+\*([^*\n]+?)\*/gm, '- $1')
        .replace(/\*"([^"\n]+)"\*/g, '"$1"')
        .replace(/\n{3,}/g, '\n\n')
        .trim()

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

      const userRow = (insertedMsgs || []).find((m) => m.role === 'user') || {
        id: crypto.randomUUID(),
        role: 'user',
        conteudo: rawMessage,
        char_count: charCount,
        actions_taken: [],
        criado_em: new Date().toISOString(),
      }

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
        user_message: userRow,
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
