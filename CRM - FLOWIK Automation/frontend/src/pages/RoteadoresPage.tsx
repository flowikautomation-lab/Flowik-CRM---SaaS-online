import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Json, Tables, TablesInsert } from '@/types/database'
import {
  AgentEmpresaSection,
  AgentFaqSection,
  AgentIntegracoesSection,
  AgentObjecoesSection,
  AgentProdutosSection,
  parseEmpresaInfo,
  parseFaqList,
  parseIntegracoesConfig,
  parseObjecoesList,
  parsePlanilhas,
  type FaqEntry,
  type ObjecaoEntry,
} from '@/components/agents/AgentSubsections'
import { PixAndProposalSettingsCard } from '@/components/agents/PixAndProposalSettingsCard'
import {
  InheritedComercialBanner,
  PosVendasNpsTab,
  PosVendasOnboardingTab,
  PosVendasRetencaoTab,
  SuporteSlaTab,
  parsePosVendasConfig,
  parseSuporteConfig,
  patchEmpresaNested,
} from '@/components/agents/SpecializedAgentTabs'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bot,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react'
import { toast } from 'sonner'

type AgentRow = Tables<'ai_agents'>
type KnowledgeRow = Tables<'agent_knowledge'>
type SkillRow = Tables<'agent_skills'>
type RuleRow = Tables<'routing_rules'>
type AgentType = 'suporte' | 'atendimento'

interface Horario {
  dia: string
  ativo: boolean
  inicio: string
  fim: string
}

interface Agent extends AgentRow {
  conhecimentos: KnowledgeRow[]
  skills: SkillRow[]
  identificar_como_ia?: boolean
  atendimento_24h?: boolean
  horario_empresa?: Horario[] | Json
  gerenciar_lembretes?: boolean
  especialidade?: string | null
  palavras_chave_roteamento?: string[] | null
  aceita_relotacao?: boolean
  pilar?: string | null
}

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function defaultHorarios(): Horario[] {
  return DIAS.map((dia, i) => ({
    dia,
    ativo: i < 5,
    inicio: '08:00',
    fim: '18:00',
  }))
}

function normalizeHorarios(raw: unknown): Horario[] {
  if (!Array.isArray(raw)) {
    return defaultHorarios()
  }
  const normalized = raw
    .filter(
      (h): h is Partial<Horario> & { dia: string } =>
        Boolean(h) && typeof h === 'object' && typeof (h as Horario).dia === 'string'
    )
    .map((h) => ({
      dia: h.dia,
      ativo: Boolean(h.ativo),
      inicio: typeof h.inicio === 'string' && h.inicio ? h.inicio : '08:00',
      fim: typeof h.fim === 'string' && h.fim ? h.fim : '18:00',
    }))
  return normalized.length > 0 ? normalized : defaultHorarios()
}

function buildDefaultAgent(tipo: AgentType, tenantId: string): TablesInsert<'ai_agents'> {
  return {
    tenant_id: tenantId,
    tipo,
    nome: tipo === 'suporte' ? 'Suporte Técnico' : 'Atendimento Comercial',
    ativo: true,
    personalidade:
      tipo === 'suporte'
        ? 'Profissional, direto e técnico. Foco em resolver problemas rapidamente.'
        : 'Amigável, empático e prestativo. Prioriza a qualificação e satisfação do cliente.',
    prompt:
      tipo === 'suporte'
        ? 'Você é um especialista em suporte técnico. Sempre peça detalhes do ambiente antes de sugerir soluções.'
        : 'Você é um atendente virtual. Sempre cumprimente o cliente pelo nome e confirme o interesse antes de agir.',
    horarios: defaultHorarios() as unknown as NonNullable<import('@/types/database').Json>,
    transferir_apos_minutos: 10,
    mensagens_picadas: true,
  }
}

function AgentesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando agentes">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <FintechCard className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-11 w-11 rounded-xl" />
          <div className="space-y-1.5">
            <SkeletonBlock className="h-4 w-48" />
            <SkeletonBlock className="h-3.5 w-64" />
          </div>
        </div>
        <SkeletonBlock className="h-9 w-40 rounded-lg" />
      </FintechCard>

      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <FintechCard key={i} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <SkeletonBlock className="h-11 w-11 rounded-full" />
              <div className="space-y-2">
                <SkeletonBlock className="h-4 w-44" />
                <SkeletonBlock className="h-3.5 w-64" />
                <SkeletonBlock className="h-5 w-16 rounded-full" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-8 w-8 rounded-lg" />
              <SkeletonBlock className="h-8 w-8 rounded-lg" />
              <SkeletonBlock className="h-8 w-8 rounded-lg" />
            </div>
          </FintechCard>
        ))}
      </div>
    </div>
  )
}

type AgentModalTab =
  | 'identidade'
  | 'empresa'
  | 'horarios'
  | 'rag'
  | 'faq'
  | 'objecoes'
  | 'skills'
  | 'produtos'
  | 'integracoes'
  | 'formulario'
  | 'sla'
  | 'onboarding'
  | 'nps'
  | 'retencao'

type AgentRoleKind = 'atendimento' | 'suporte' | 'pos_vendas'

function resolveAgentRole(agent: Pick<Agent, 'tipo' | 'pilar' | 'nome'>): AgentRoleKind {
  const pilar = String(agent.pilar || '').toLowerCase()
  const nome = String(agent.nome || '').toLowerCase()
  if (pilar === 'suporte' || agent.tipo === 'suporte') return 'suporte'
  if (pilar === 'pos_vendas' || pilar === 'pos_venda' || nome.includes('pós-venda') || nome.includes('pos-venda')) {
    return 'pos_vendas'
  }
  return 'atendimento'
}

function getAgentMascots(role: AgentRoleKind): { card: string; modal: string } {
  if (role === 'suporte') {
    return {
      card: '/images/flowy/agent-suporte-2.png',
      modal: '/images/flowy/agent-suporte-3.png',
    }
  }
  if (role === 'pos_vendas') {
    return {
      card: '/images/flowy/agent-posvenda-2.png',
      modal: '/images/flowy/agent-posvenda-3.png',
    }
  }
  return {
    card: '/images/flowy/agent-atendimento-2.png',
    modal: '/images/flowy/agent-atendimento-3.png',
  }
}

function AgentConfigModal({
  agent,
  organizationId,
  initialTab = 'identidade',
  onChange,
  onClose,
  onSave,
  saving,
}: {
  agent: Agent
  organizationId: string | null | undefined
  initialTab?: AgentModalTab
  onChange: (a: Agent) => void
  onClose: () => void
  onSave: (agentToSave: Agent) => void
  saving: boolean
}) {
  const [tab, setTab] = useState<AgentModalTab>(initialTab)
  const tabsScrollRef = useRef<HTMLDivElement>(null)
  const [newKnow, setNewKnow] = useState({ titulo: '', conteudo: '' })
  const [newSkill, setNewSkill] = useState({ nome: '', descricao: '', webhook_url: '' })
  const [newFaq, setNewFaq] = useState({ pergunta: '', resposta: '' })
  const [newObjecao, setNewObjecao] = useState({ objecao: '', resposta: '' })

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab, agent.id])

  useEffect(() => {
    const container = tabsScrollRef.current
    if (!container) return
    const activeBtn = container.querySelector('[role="tab"][aria-selected="true"]') as HTMLElement | null
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'end' })
    }
  }, [tab])

  const update = (patch: Partial<Agent>) => onChange({ ...agent, ...patch })
  const horarios = useMemo(() => normalizeHorarios(agent.horarios), [agent.horarios])
  const empresaInfo = useMemo(() => parseEmpresaInfo(agent.empresa_info), [agent.empresa_info])
  const faqList = useMemo(() => parseFaqList(agent.faq), [agent.faq])
  const objecoesList = useMemo(() => parseObjecoesList(agent.objecoes), [agent.objecoes])
  const planilhasList = useMemo(
    () => parsePlanilhas(agent.planilhas_conhecimento),
    [agent.planilhas_conhecimento]
  )
  const integracoesCfg = useMemo(
    () => parseIntegracoesConfig(agent.integracoes_config),
    [agent.integracoes_config]
  )

  const addFaq = () => {
    const pergunta = newFaq.pergunta.trim()
    const resposta = newFaq.resposta.trim()
    if (!pergunta && !resposta) return
    const entry: FaqEntry = { id: crypto.randomUUID(), pergunta, resposta }
    update({ faq: [...faqList, entry] as unknown as NonNullable<Json> })
    setNewFaq({ pergunta: '', resposta: '' })
  }

  const removeFaq = (id: string) =>
    update({ faq: faqList.filter((f) => f.id !== id) as unknown as NonNullable<Json> })

  const addObjecao = () => {
    const objecao = newObjecao.objecao.trim()
    const resposta = newObjecao.resposta.trim()
    if (!objecao && !resposta) return
    const entry: ObjecaoEntry = { id: crypto.randomUUID(), objecao, resposta }
    update({ objecoes: [...objecoesList, entry] as unknown as NonNullable<Json> })
    setNewObjecao({ objecao: '', resposta: '' })
  }

  const removeObjecao = (id: string) =>
    update({ objecoes: objecoesList.filter((o) => o.id !== id) as unknown as NonNullable<Json> })

  const addKnow = () => {
    const titulo = newKnow.titulo.trim() || newKnow.conteudo.trim().slice(0, 50)
    if (!titulo) return
    const entry: KnowledgeRow = {
      id: crypto.randomUUID(),
      agent_id: agent.id,
      tenant_id: agent.tenant_id,
      titulo,
      conteudo: newKnow.conteudo.trim(),
      criado_em: new Date().toISOString(),
    }
    update({ conhecimentos: [...agent.conhecimentos, entry] })
    setNewKnow({ titulo: '', conteudo: '' })
  }

  const removeKnow = (id: string) =>
    update({ conhecimentos: agent.conhecimentos.filter((k) => k.id !== id) })

  const addSkill = () => {
    const nome = newSkill.nome.trim() || newSkill.descricao.trim().slice(0, 40)
    if (!nome) return
    const entry: SkillRow = {
      id: crypto.randomUUID(),
      agent_id: agent.id,
      tenant_id: agent.tenant_id,
      nome,
      descricao: newSkill.descricao.trim(),
      webhook_url: newSkill.webhook_url.trim() || null,
      criado_em: new Date().toISOString(),
    }
    update({ skills: [...agent.skills, entry] })
    setNewSkill({ nome: '', descricao: '', webhook_url: '' })
  }

  const removeSkill = (id: string) =>
    update({ skills: agent.skills.filter((s) => s.id !== id) })

  const handleConfirmSave = () => {
    let flushedKnow = agent.conhecimentos
    if (newKnow.titulo.trim() || newKnow.conteudo.trim()) {
      const titulo = newKnow.titulo.trim() || newKnow.conteudo.trim().slice(0, 50)
      flushedKnow = [
        ...flushedKnow,
        {
          id: crypto.randomUUID(),
          agent_id: agent.id,
          tenant_id: agent.tenant_id,
          titulo,
          conteudo: newKnow.conteudo.trim(),
          criado_em: new Date().toISOString(),
        },
      ]
      setNewKnow({ titulo: '', conteudo: '' })
    }

    let flushedSkills = agent.skills
    if (newSkill.nome.trim() || newSkill.descricao.trim()) {
      const nome = newSkill.nome.trim() || newSkill.descricao.trim().slice(0, 40)
      flushedSkills = [
        ...flushedSkills,
        {
          id: crypto.randomUUID(),
          agent_id: agent.id,
          tenant_id: agent.tenant_id,
          nome,
          descricao: newSkill.descricao.trim(),
          webhook_url: newSkill.webhook_url.trim() || null,
          criado_em: new Date().toISOString(),
        },
      ]
      setNewSkill({ nome: '', descricao: '', webhook_url: '' })
    }

    let flushedFaq = faqList
    if (newFaq.pergunta.trim() || newFaq.resposta.trim()) {
      flushedFaq = [
        ...flushedFaq,
        {
          id: crypto.randomUUID(),
          pergunta: newFaq.pergunta.trim(),
          resposta: newFaq.resposta.trim(),
        },
      ]
      setNewFaq({ pergunta: '', resposta: '' })
    }

    let flushedObjecoes = objecoesList
    if (newObjecao.objecao.trim() || newObjecao.resposta.trim()) {
      flushedObjecoes = [
        ...flushedObjecoes,
        {
          id: crypto.randomUUID(),
          objecao: newObjecao.objecao.trim(),
          resposta: newObjecao.resposta.trim(),
        },
      ]
      setNewObjecao({ objecao: '', resposta: '' })
    }

    const rawEmpInfo =
      agent.empresa_info && typeof agent.empresa_info === 'object'
        ? (agent.empresa_info as Record<string, unknown>)
        : {}
    const existingFormCfg =
      rawEmpInfo.site_form_config && typeof rawEmpInfo.site_form_config === 'object'
        ? (rawEmpInfo.site_form_config as { splitMessages?: boolean; messages?: string[] })
        : null
    const flushedEmpresaInfo =
      !existingFormCfg && (agent.tipo === 'atendimento' || tab === 'formulario')
        ? ({
            ...rawEmpInfo,
            site_form_config: {
              splitMessages: true,
              messages: [
                'Olá, {nome}! Recebi seu contato pelo nosso site.',
                'Me conta rapidinho como posso te ajudar hoje?',
              ],
            },
          } as unknown as NonNullable<Json>)
        : agent.empresa_info

    const flushedAgent: Agent = {
      ...agent,
      conhecimentos: flushedKnow,
      skills: flushedSkills,
      faq: flushedFaq as unknown as NonNullable<Json>,
      objecoes: flushedObjecoes as unknown as NonNullable<Json>,
      empresa_info: flushedEmpresaInfo,
    }
    onChange(flushedAgent)
    onSave(flushedAgent)
  }

  const toggleHorario = (idx: number) => {
    const h = [...horarios]
    h[idx] = { ...h[idx], ativo: !h[idx].ativo }
    update({ horarios: h as unknown as NonNullable<import('@/types/database').Json> })
  }

  const setHorarioTime = (idx: number, field: 'inicio' | 'fim', val: string) => {
    const h = [...horarios]
    h[idx] = { ...h[idx], [field]: val }
    update({ horarios: h as unknown as NonNullable<import('@/types/database').Json> })
  }

  const agentRole = resolveAgentRole(agent)
  const isSuporte = agentRole === 'suporte'
  const isPosVendas = agentRole === 'pos_vendas'
  const suporteCfg = useMemo(() => parseSuporteConfig(agent.empresa_info), [agent.empresa_info])
  const posVendasCfg = useMemo(() => parsePosVendasConfig(agent.empresa_info), [agent.empresa_info])

  const modalTabs = useMemo(() => {
    if (isSuporte) {
      return [
        { id: 'identidade' as const, label: 'Identidade Técnica' },
        { id: 'rag' as const, label: 'Soluções', count: agent.conhecimentos.length },
        { id: 'faq' as const, label: 'Erros e Diagnósticos', count: faqList.length },
        { id: 'sla' as const, label: 'SLA e Chamados' },
        { id: 'skills' as const, label: 'Skills e API', count: agent.skills.length },
        { id: 'integracoes' as const, label: 'Integrações' },
      ]
    }
    if (isPosVendas) {
      return [
        { id: 'identidade' as const, label: 'Identidade Pós-venda' },
        { id: 'onboarding' as const, label: 'Onboarding' },
        { id: 'nps' as const, label: 'NPS e Satisfação' },
        { id: 'retencao' as const, label: 'Retenção e Upsell' },
        { id: 'integracoes' as const, label: 'Integrações' },
      ]
    }
    return [
      { id: 'identidade' as const, label: 'Identidade' },
      { id: 'empresa' as const, label: 'Empresa' },
      { id: 'horarios' as const, label: 'Horários' },
      { id: 'rag' as const, label: 'Conhecimento', count: agent.conhecimentos.length },
      { id: 'faq' as const, label: 'FAQ', count: faqList.length },
      { id: 'objecoes' as const, label: 'Objeções', count: objecoesList.length },
      { id: 'skills' as const, label: 'Skills', count: agent.skills.length },
      { id: 'produtos' as const, label: 'Produtos' },
      { id: 'integracoes' as const, label: 'Integrações' },
      { id: 'formulario' as const, label: 'Formulário do Site' },
    ]
  }, [agent.conhecimentos.length, agent.skills.length, faqList.length, isPosVendas, isSuporte, objecoesList.length])

  useEffect(() => {
    if (!modalTabs.some((t) => t.id === tab)) {
      setTab(modalTabs[0].id)
    }
  }, [modalTabs, tab])

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Configurar ${agent.nome}`}
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--crm-border)] shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={getAgentMascots(agentRole).modal}
              alt={agent.nome}
              className="w-16 h-16 sm:w-[72px] sm:h-[72px] object-contain shrink-0 drop-shadow-sm"
            />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)] truncate">
                {agent.nome}
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                {isSuporte
                  ? 'Agente especialista em suporte técnico'
                  : isPosVendas
                    ? 'Agente especialista em pós-vendas e retenção'
                    : 'Agente de atendimento comercial'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={tabsScrollRef} className="px-6 pt-3 shrink-0 overflow-x-auto">
          <UnderlineTabs
            tabs={modalTabs}
            activeId={tab}
            onChange={setTab}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {tab === 'identidade' && (
            <>
              {(isSuporte || isPosVendas) && (
                <InheritedComercialBanner role={isSuporte ? 'suporte' : 'pos_vendas'} />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Nome do agente
                  </label>
                  <input
                    type="text"
                    value={agent.nome}
                    onChange={(e) => update({ nome: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Espera para responder (seg)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={agent.delay_resposta_segundos ?? 4}
                    onChange={(e) =>
                      update({
                        delay_resposta_segundos: Math.max(
                          0,
                          Math.min(120, parseInt(e.target.value, 10) || 0)
                        ),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Escalar para humano após (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={agent.transferir_apos_minutos}
                    onChange={(e) =>
                      update({ transferir_apos_minutos: parseInt(e.target.value, 10) || 10 })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                    Mensagens picadas
                  </p>
                  <p className="text-[12px] leading-[18px] text-[var(--crm-text-muted)]">
                    Quando ativado (Sim), o agente aguarda alguns segundos caso o lead envie mensagens seguidas (ex.: &ldquo;Bom dia&rdquo; + dúvida) e responde em balões curtos separados. Em Não, envia uma única resposta completa.
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-subtle)]">
                    {agent.mensagens_picadas !== false
                      ? 'Aguarda ~5s por mensagens seguidas e envia em balões curtos'
                      : 'Responde imediatamente em uma única mensagem'}
                  </p>
                </div>
                <SegmentedControl
                  value={agent.mensagens_picadas !== false ? 'sim' : 'nao'}
                  onChange={(value) => update({ mensagens_picadas: value === 'sim' })}
                  options={[
                    { value: 'sim', label: 'Sim' },
                    { value: 'nao', label: 'Não' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 flex items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      Identificar-se como Agente de IA
                    </p>
                    <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                      Define se o agente avisa ao cliente que é uma inteligência artificial.
                    </p>
                  </div>
                  <SegmentedControl
                    value={agent.identificar_como_ia !== false ? 'sim' : 'nao'}
                    onChange={(value) => update({ identificar_como_ia: value === 'sim' })}
                    options={[
                      { value: 'sim', label: 'Sim' },
                      { value: 'nao', label: 'Não' },
                    ]}
                  />
                </div>

                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 flex items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      Gerenciar lembretes e remarcações
                    </p>
                    <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                      Envia lembretes, checa conflitos no Calendar e remarca reuniões canceladas.
                    </p>
                  </div>
                  <SegmentedControl
                    value={agent.gerenciar_lembretes !== false ? 'sim' : 'nao'}
                    onChange={(value) => update({ gerenciar_lembretes: value === 'sim' })}
                    options={[
                      { value: 'sim', label: 'Sim' },
                      { value: 'nao', label: 'Não' },
                    ]}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      Roteamento inteligente entre agentes
                    </p>
                    <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                      Permite que o cérebro multi-tenant transfira leads automaticamente para este agente (ex.: SDR vs Suporte).
                    </p>
                  </div>
                  <SegmentedControl
                    value={agent.aceita_relotacao !== false ? 'sim' : 'nao'}
                    onChange={(value) => update({ aceita_relotacao: value === 'sim' })}
                    options={[
                      { value: 'sim', label: 'Sim' },
                      { value: 'nao', label: 'Não' },
                    ]}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={agent.especialidade || ''}
                    onChange={(e) => update({ especialidade: e.target.value })}
                    placeholder="Especialidade (ex.: Vendas, Pós-venda, Suporte)"
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    value={(Array.isArray(agent.palavras_chave_roteamento) ? agent.palavras_chave_roteamento : []).join(', ')}
                    onChange={(e) =>
                      update({
                        palavras_chave_roteamento: e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Palavras-chave separadas por vírgula"
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Personalidade
                </label>
                <input
                  type="text"
                  value={agent.personalidade || ''}
                  onChange={(e) => update({ personalidade: e.target.value })}
                  placeholder="Ex: Amigável, empático e objetivo..."
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Prompt de introdução e identidade do agente
                  </label>
                  <span className="text-[12px] text-[var(--crm-text-subtle)] tabular-nums">
                    {(agent.prompt || '').length} caracteres
                  </span>
                </div>
                <textarea
                  rows={6}
                  value={agent.prompt || ''}
                  onChange={(e) => update({ prompt: e.target.value })}
                  placeholder="Ex: Você é o consultor comercial da Minha Empresa. Explique nossos produtos, tire dúvidas e conduza para agendamento..."
                  className="w-full px-3 py-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                />
                <p className="text-[12px] text-[var(--crm-text-subtle)]">
                  Este prompt define quem o agente é, qual empresa ele representa e como deve responder no WhatsApp.
                </p>
              </div>
            </>
          )}

          {tab === 'horarios' && (() => {
            const empresaHorarios: Horario[] = Array.isArray(agent.horario_empresa) && agent.horario_empresa.length > 0
              ? (agent.horario_empresa as Horario[])
              : defaultHorarios()
            const updateEmpresa = (idx: number, patch: Partial<Horario>) => {
              const next = [...empresaHorarios]
              next[idx] = { ...next[idx], ...patch }
              update({ horario_empresa: next as unknown as NonNullable<Json> })
            }
            const is24h = agent.atendimento_24h !== false
            return (
              <div className="space-y-6">
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                      Atendimento da IA 24 horas
                    </p>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Em Sim, o agente responde o WhatsApp 24/7. Em Não, ele responde apenas nos horários configurados abaixo.
                    </p>
                  </div>
                  <SegmentedControl
                    value={is24h ? 'sim' : 'nao'}
                    onChange={(value) => update({ atendimento_24h: value === 'sim' })}
                    options={[
                      { value: 'sim', label: 'Sim (24h)' },
                      { value: 'nao', label: 'Personalizado' },
                    ]}
                  />
                </div>

                {!is24h && (
                  <div className="space-y-2">
                    <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      Horário de atendimento do Agente de IA
                    </h3>
                    <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)] px-4">
                      {horarios.map((h, idx) => (
                        <div key={h.dia} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleHorario(idx)}
                            className={`w-14 h-9 rounded-lg text-[13px] font-semibold cursor-pointer transition-colors ${
                              h.ativo
                                ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                                : 'bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text-muted)]'
                            }`}
                          >
                            {h.dia}
                          </button>
                          {h.ativo ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="time"
                                value={h.inicio}
                                onChange={(e) => setHorarioTime(idx, 'inicio', e.target.value)}
                                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                              />
                              <span className="text-[13px] text-[var(--crm-text-subtle)]">até</span>
                              <input
                                type="time"
                                value={h.fim}
                                onChange={(e) => setHorarioTime(idx, 'fim', e.target.value)}
                                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                              />
                            </div>
                          ) : (
                            <span className="text-[13px] text-[var(--crm-text-subtle)]">
                              Sem atendimento neste dia
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-[var(--crm-border)]">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                      Horário de abertura e fechamento da empresa
                    </h3>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Usado exclusivamente para o agente saber em quais dias e horários pode agendar ou remarcar reuniões no CRM e Google Calendar.
                    </p>
                  </div>
                  <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)] px-4">
                    {empresaHorarios.map((h, idx) => (
                      <div key={h.dia} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => updateEmpresa(idx, { ativo: !h.ativo })}
                          className={`w-14 h-9 rounded-lg text-[13px] font-semibold cursor-pointer transition-colors ${
                            h.ativo
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text-muted)]'
                          }`}
                        >
                          {h.dia}
                        </button>
                        {h.ativo ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              value={h.inicio}
                              onChange={(e) => updateEmpresa(idx, { inicio: e.target.value })}
                              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                            />
                            <span className="text-[13px] text-[var(--crm-text-subtle)]">até</span>
                            <input
                              type="time"
                              value={h.fim}
                              onChange={(e) => updateEmpresa(idx, { fim: e.target.value })}
                              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                            />
                          </div>
                        ) : (
                          <span className="text-[13px] text-[var(--crm-text-subtle)]">
                            Empresa fechada neste dia
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )
          })()}

          {tab === 'rag' && (
            <div className="space-y-5">
              {agent.conhecimentos.length === 0 ? (
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Nenhum documento adicionado. Inclua FAQs, políticas ou procedimentos abaixo.
                </p>
              ) : (
                <div className="divide-y divide-[var(--crm-border)] border-b border-[var(--crm-border)]">
                  {agent.conhecimentos.map((k) => (
                    <div key={k.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                          {k.titulo}
                        </p>
                        {k.conteudo && (
                          <p className="text-[13px] text-[var(--crm-text-muted)] mt-0.5 line-clamp-2">
                            {k.conteudo}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeKnow(k.id)}
                        aria-label="Remover documento"
                        className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 pt-1">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
                  Adicionar documento
                </h3>
                <input
                  type="text"
                  placeholder="Título (ex: Política de devolução)"
                  value={newKnow.titulo}
                  onChange={(e) => setNewKnow((n) => ({ ...n, titulo: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
                <textarea
                  rows={3}
                  placeholder="Conteúdo do conhecimento..."
                  value={newKnow.conteudo}
                  onChange={(e) => setNewKnow((n) => ({ ...n, conteudo: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                />
                <FintechButton
                  variant="secondary"
                  type="button"
                  onClick={addKnow}
                  disabled={!newKnow.titulo.trim() && !newKnow.conteudo.trim()}
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar conhecimento</span>
                </FintechButton>
              </div>
            </div>
          )}

          {tab === 'skills' && (
            <div className="space-y-5">
              {agent.skills.length === 0 ? (
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Nenhuma skill configurada. Adicione ações que o agente pode executar.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {agent.skills.map((s) => (
                    <div
                      key={s.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px]"
                    >
                      <Zap className="w-3.5 h-3.5 text-[var(--crm-warning)] shrink-0" />
                      <span className="font-medium text-[var(--crm-text)]">{s.nome}</span>
                      {s.descricao && (
                        <span className="text-[var(--crm-text-muted)]">· {s.descricao}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeSkill(s.id)}
                        aria-label={`Remover skill ${s.nome}`}
                        className="text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-3 pt-1">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
                  Adicionar nova skill
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Nome (ex: Consultar pedido)"
                    value={newSkill.nome}
                    onChange={(e) => setNewSkill((n) => ({ ...n, nome: e.target.value }))}
                    className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    placeholder="Descrição da ação"
                    value={newSkill.descricao}
                    onChange={(e) => setNewSkill((n) => ({ ...n, descricao: e.target.value }))}
                    className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
                <input
                  type="url"
                  placeholder="URL de webhook opcional (ex: https://...)"
                  value={newSkill.webhook_url}
                  onChange={(e) => setNewSkill((n) => ({ ...n, webhook_url: e.target.value }))}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
                <FintechButton
                  variant="secondary"
                  type="button"
                  onClick={addSkill}
                  disabled={!newSkill.nome.trim() && !newSkill.descricao.trim()}
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar skill</span>
                </FintechButton>
              </div>
            </div>
          )}

          {tab === 'empresa' && (
            <AgentEmpresaSection
              value={empresaInfo}
              onChange={(next) => {
                const prevRaw =
                  agent.empresa_info && typeof agent.empresa_info === 'object'
                    ? (agent.empresa_info as Record<string, unknown>)
                    : {}
                update({
                  empresa_info: {
                    ...prevRaw,
                    ...(next as Record<string, unknown>),
                  } as unknown as NonNullable<Json>,
                })
              }}
            />
          )}

          {tab === 'faq' && (
            <AgentFaqSection
              items={faqList}
              draft={newFaq}
              onDraftChange={setNewFaq}
              onAdd={addFaq}
              onRemove={removeFaq}
            />
          )}

          {tab === 'objecoes' && (
            <AgentObjecoesSection
              items={objecoesList}
              draft={newObjecao}
              onDraftChange={setNewObjecao}
              onAdd={addObjecao}
              onRemove={removeObjecao}
            />
          )}

          {tab === 'produtos' && <AgentProdutosSection tenantId={agent.tenant_id} />}

          {tab === 'integracoes' && (
            <AgentIntegracoesSection
              organizationId={organizationId}
              integracoesConfig={integracoesCfg}
              planilhas={planilhasList}
              onChangeConfig={(next) => update({ integracoes_config: next as unknown as NonNullable<Json> })}
              onChangePlanilhas={(next) =>
                update({ planilhas_conhecimento: next as unknown as NonNullable<Json> })
              }
            />
          )}

          {tab === 'sla' && (
            <SuporteSlaTab
              config={suporteCfg}
              onChange={(next) =>
                update({ empresa_info: patchEmpresaNested(agent.empresa_info, 'suporte', next) as unknown as NonNullable<Json> })
              }
            />
          )}

          {tab === 'onboarding' && (
            <PosVendasOnboardingTab
              config={posVendasCfg}
              onChange={(next) =>
                update({ empresa_info: patchEmpresaNested(agent.empresa_info, 'pos_vendas', next) as unknown as NonNullable<Json> })
              }
            />
          )}

          {tab === 'nps' && (
            <PosVendasNpsTab
              config={posVendasCfg}
              onChange={(next) =>
                update({ empresa_info: patchEmpresaNested(agent.empresa_info, 'pos_vendas', next) as unknown as NonNullable<Json> })
              }
            />
          )}

          {tab === 'retencao' && (
            <PosVendasRetencaoTab
              config={posVendasCfg}
              onChange={(next) =>
                update({ empresa_info: patchEmpresaNested(agent.empresa_info, 'pos_vendas', next) as unknown as NonNullable<Json> })
              }
            />
          )}

          {tab === 'formulario' && (() => {
            const rawInfo = (agent.empresa_info && typeof agent.empresa_info === 'object'
              ? (agent.empresa_info as Record<string, unknown>)
              : {})
            const formCfg = (rawInfo.site_form_config && typeof rawInfo.site_form_config === 'object'
              ? (rawInfo.site_form_config as {
                  splitMessages?: boolean
                  messages?: string[]
                })
              : {})
            const splitMessages = formCfg.splitMessages !== false
            const messagesList =
              Array.isArray(formCfg.messages) && formCfg.messages.length > 0
                ? formCfg.messages
                : [
                    'Olá, {nome}! Recebi seu contato pelo nosso site.',
                    'Me conta rapidinho como posso te ajudar hoje?',
                  ]

            const patchFormCfg = (patch: {
              splitMessages?: boolean
              messages?: string[]
            }) => {
              update({
                empresa_info: {
                  ...rawInfo,
                  site_form_config: {
                    splitMessages,
                    messages: messagesList,
                    ...patch,
                  },
                } as unknown as NonNullable<Json>,
              })
            }

            return (
              <div className="space-y-4">
                <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 cursor-pointer">
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                      Enviar mensagens picadas
                    </p>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Divide o primeiro contato em balões separados no WhatsApp (1ª mensagem, 2ª mensagem...).
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={splitMessages}
                    onChange={(e) => patchFormCfg({ splitMessages: e.target.checked })}
                    className="w-4 h-4 accent-[var(--crm-accent)]"
                  />
                </label>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                      Sequência inicial ({messagesList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        patchFormCfg({ messages: [...messagesList, ''] })
                      }
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--crm-accent)] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar mensagem
                    </button>
                  </div>
                  <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                    Dica: use <code className="font-mono">{'{nome}'}</code> para o primeiro nome do lead e <code className="font-mono">{'{oferta}'}</code> para o nome da oferta/formulário.
                  </p>
                  {messagesList.map((msg, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-3"
                    >
                      <span className="w-6 h-6 mt-1 rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[11px] font-semibold text-[var(--crm-text-muted)] inline-flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <textarea
                        rows={2}
                        value={msg}
                        onChange={(e) => {
                          const next = [...messagesList]
                          next[i] = e.target.value
                          patchFormCfg({ messages: next })
                        }}
                        placeholder={`${i + 1}ª mensagem enviada ao lead...`}
                        className="flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[13px] text-[var(--crm-text)] resize-none"
                      />
                      {messagesList.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            patchFormCfg({ messages: messagesList.filter((_, idx) => idx !== i) })
                          }
                          className="p-1.5 mt-1 text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] cursor-pointer"
                          title="Remover mensagem"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <p className="text-[12px] text-[var(--crm-text-muted)] rounded-xl border border-dashed border-[var(--crm-border)] bg-[var(--crm-surface-2)]/30 px-3.5 py-2.5">
                  Após o envio das mensagens iniciais acima, o agente segue a conversa naturalmente usando o prompt de identidade configurado na aba <strong>Identidade</strong>.
                </p>
              </div>
            )
          })()}
        </div>

        <div className="px-6 py-4 border-t border-[var(--crm-border)] flex justify-end gap-2 shrink-0">
          <FintechButton variant="secondary" type="button" onClick={onClose}>
            Cancelar
          </FintechButton>
          <FintechButton variant="contrast" type="button" onClick={handleConfirmSave} loading={saving}>
            <Save className="w-4 h-4" />
            <span>Salvar agente</span>
          </FintechButton>
        </div>
      </div>
    </div>
  )
}

export function RoteadoresPage() {
  const { currentTenant } = useTenant()
  const [searchParams, setSearchParams] = useSearchParams()
  const autoOpenedRef = useRef(false)

  const [agents, setAgents] = useState<Agent[]>([])
  const [rules, setRules] = useState<RuleRow[]>([])
  const [humanTakeoverMsg, setHumanTakeoverMsg] = useState(
    'Estou transferindo você para um atendente humano. Aguarde um momento.'
  )
  const [humanTakeoverEnabled, setHumanTakeoverEnabled] = useState(true)
  const [savingTakeover, setSavingTakeover] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savingAgent, setSavingAgent] = useState(false)
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null)
  const [editingTab, setEditingTab] = useState<AgentModalTab>('identidade')
  const [deletingAgent, setDeletingAgent] = useState<Agent | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)

  const [statusFilter, setStatusFilter] = useState<'all' | 'ativo' | 'pausa'>('all')
  const [typeFilter, setTypeFilter] = useState<'all' | AgentType>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const [agRes, knRes, skRes, ruRes, htRes] = await Promise.all([
        supabase.from('ai_agents').select('*').eq('tenant_id', currentTenant.id).order('criado_em'),
        supabase.from('agent_knowledge').select('*').eq('tenant_id', currentTenant.id),
        supabase.from('agent_skills').select('*').eq('tenant_id', currentTenant.id),
        supabase.from('routing_rules').select('*').eq('tenant_id', currentTenant.id).order('ordem'),
        supabase
          .from('human_takeover_config')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .maybeSingle(),
      ])

      if (agRes.error) throw agRes.error
      const agentRows: AgentRow[] = agRes.data || []
      const knowledge: KnowledgeRow[] = knRes.data || []
      const skills: SkillRow[] = skRes.data || []

      setAgents(
        agentRows.map((a) => ({
          ...a,
          horarios: normalizeHorarios(a.horarios) as unknown as NonNullable<Json>,
          conhecimentos: knowledge.filter((k) => k.agent_id === a.id),
          skills: skills.filter((s) => s.agent_id === a.id),
        }))
      )
      setRules(ruRes.data || [])
      if (htRes.data?.mensagem) setHumanTakeoverMsg(htRes.data.mensagem)
      const htAtivo = (htRes.data as { ativo?: boolean | null } | null)?.ativo
      if (typeof htAtivo === 'boolean') setHumanTakeoverEnabled(htAtivo)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar agentes.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant?.id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  useEffect(() => {
    if (autoOpenedRef.current || loading || agents.length === 0) return
    const tabParam = searchParams.get('tab')
    const openParam = (searchParams.get('open') || '').toLowerCase()
    const allowedTabs: AgentModalTab[] = [
      'identidade',
      'empresa',
      'horarios',
      'rag',
      'faq',
      'objecoes',
      'skills',
      'produtos',
      'integracoes',
      'formulario',
    ]
    if (tabParam && allowedTabs.includes(tabParam as AgentModalTab)) {
      autoOpenedRef.current = true
      const targetAgent =
        openParam === 'atendimento'
          ? agents.find((a) => a.nome.toLowerCase().includes('atendimento comercial')) ||
            agents.find((a) => a.tipo === 'atendimento') ||
            agents[0]
          : agents[0]
      setEditingTab(tabParam as AgentModalTab)
      setEditingAgent({ ...targetAgent })
      const next = new URLSearchParams(searchParams)
      next.delete('tab')
      next.delete('open')
      setSearchParams(next, { replace: true })
    }
  }, [agents, loading, searchParams, setSearchParams])

  useEffect(() => {
    if (!filterOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [filterOpen])

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      if (statusFilter === 'ativo' && !a.ativo) return false
      if (statusFilter === 'pausa' && a.ativo) return false
      if (typeFilter !== 'all' && a.tipo !== typeFilter) return false
      return true
    })
  }, [agents, statusFilter, typeFilter])

  const activeFilterCount = (statusFilter !== 'all' ? 1 : 0) + (typeFilter !== 'all' ? 1 : 0)

  const addAgent = async (
    tipo: AgentType,
    pilar: 'vendas' | 'pos_vendas' | 'atendimento' | 'suporte' = tipo
  ) => {
    if (!currentTenant) return
    const base = buildDefaultAgent(tipo, currentTenant.id)
    const pilarDefaults: Record<typeof pilar, { nome: string; personalidade: string; prompt: string }> = {
      vendas: {
        nome: 'Agente de Vendas 24h',
        personalidade: 'Consultivo, ágil e orientado à conversão com foco em entender a dor do lead.',
        prompt: 'Você é o especialista de Vendas 24h. Qualifique o cliente, tire dúvidas sobre valores e conduza para o agendamento ou fechamento.',
      },
      pos_vendas: {
        nome: 'Agente de Pós-vendas 24h',
        personalidade: 'Acolhedor, proativo e atento à satisfação e retenção de clientes.',
        prompt: 'Você é o especialista de Pós-vendas 24h. Acompanhe a experiência após a compra, colete feedback e ofereça suporte ou recompra.',
      },
      atendimento: {
        nome: 'Agente de Atendimento 24h',
        personalidade: 'Amigável, empático e prestativo. Prioriza a melhor experiência do cliente.',
        prompt: 'Você é o atendente virtual 24h. Cumprimente o cliente pelo nome, identifique rapidamente o objetivo e direcione para o setor ideal.',
      },
      suporte: {
        nome: 'Suporte Técnico 24h',
        personalidade: 'Profissional, direto e técnico. Foco em resolver problemas rapidamente.',
        prompt: 'Você é um especialista em suporte técnico 24h. Peça os detalhes necessários antes de orientar a solução.',
      },
    }
    const preset = pilarDefaults[pilar]
    const payload = {
      ...base,
      nome: preset.nome,
      personalidade: preset.personalidade,
      prompt: preset.prompt,
      atendimento_24h: true,
      pilar,
    }
    let { data, error } = await supabase.from('ai_agents').insert(payload as unknown as TablesInsert<'ai_agents'>).select().single()
    if (error && /column .* does not exist/i.test(error.message || '')) {
      const retry = await supabase.from('ai_agents').insert({ ...base, nome: preset.nome, personalidade: preset.personalidade, prompt: preset.prompt }).select().single()
      data = retry.data
      error = retry.error
    }
    if (error || !data) {
      toast.error(error?.message ? `Erro ao criar agente: ${error.message}` : 'Erro ao criar agente.')
      return
    }
    const newAgent: Agent = { ...data, conhecimentos: [], skills: [] }
    setAgents((prev) => [...prev, newAgent])
    setEditingTab('identidade')
    setEditingAgent(newAgent)
    toast.success(`${preset.nome} criado.`)
  }

  const toggleActive = async (agent: Agent) => {
    const nextAtivo = !agent.ativo
    setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, ativo: nextAtivo } : a)))
    const { error } = await supabase
      .from('ai_agents')
      .update({ ativo: nextAtivo })
      .eq('id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    if (error) {
      toast.error('Erro ao atualizar status.')
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, ativo: agent.ativo } : a)))
    }
  }

  const removeAgent = async (agent: Agent) => {
    if (agents.length <= 1) {
      toast.error('É necessário ao menos 1 agente ativo.')
      return
    }
    setAgents((prev) => prev.filter((a) => a.id !== agent.id))
    await supabase
      .from('agent_knowledge')
      .delete()
      .eq('agent_id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    await supabase
      .from('agent_skills')
      .delete()
      .eq('agent_id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    const { error } = await supabase
      .from('ai_agents')
      .delete()
      .eq('id', agent.id)
      .eq('tenant_id', agent.tenant_id)
    if (error) {
      toast.error('Erro ao remover agente.')
      await loadData()
    } else {
      toast.success('Agente removido.')
    }
  }

  const saveAgent = async (agentToSave: Agent) => {
    if (!currentTenant) return
    setSavingAgent(true)

    try {
      const basePayload = {
        nome: agentToSave.nome,
        ativo: agentToSave.ativo,
        personalidade: agentToSave.personalidade,
        prompt: agentToSave.prompt,
        horarios: normalizeHorarios(agentToSave.horarios) as unknown as NonNullable<Json>,
        transferir_apos_minutos: agentToSave.transferir_apos_minutos,
        delay_resposta_segundos: agentToSave.delay_resposta_segundos ?? 4,
        mensagens_picadas: agentToSave.mensagens_picadas !== false,
        empresa_info: agentToSave.empresa_info ?? {},
        faq: agentToSave.faq ?? [],
        objecoes: agentToSave.objecoes ?? [],
        integracoes_config: agentToSave.integracoes_config ?? {},
        planilhas_conhecimento: agentToSave.planilhas_conhecimento ?? [],
      }

      const extendedPayload = {
        ...basePayload,
        identificar_como_ia: agentToSave.identificar_como_ia !== false,
        atendimento_24h: agentToSave.atendimento_24h !== false,
        horario_empresa: (agentToSave.horario_empresa ?? defaultHorarios()) as unknown as Json,
        gerenciar_lembretes: agentToSave.gerenciar_lembretes !== false,
        especialidade: agentToSave.especialidade?.trim() || null,
        palavras_chave_roteamento: agentToSave.palavras_chave_roteamento ?? [],
        aceita_relotacao: agentToSave.aceita_relotacao !== false,
      }

      let { error: agErr } = await supabase
        .from('ai_agents')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update(extendedPayload as any)
        .eq('id', agentToSave.id)
        .eq('tenant_id', currentTenant.id)

      // Graceful fallback if new columns migration hasn't been executed yet
      if (agErr && /column .* does not exist/i.test(agErr.message || '')) {
        const retry = await supabase
          .from('ai_agents')
          .update(basePayload)
          .eq('id', agentToSave.id)
          .eq('tenant_id', currentTenant.id)
        agErr = retry.error
      }

      if (agErr) throw agErr

      const { error: delKnowErr } = await supabase
        .from('agent_knowledge')
        .delete()
        .eq('agent_id', agentToSave.id)
        .eq('tenant_id', currentTenant.id)
      if (delKnowErr) throw delKnowErr

      if (agentToSave.conhecimentos.length > 0) {
        const { error: insKnowErr } = await supabase.from('agent_knowledge').insert(
          agentToSave.conhecimentos.map((k) => ({
            agent_id: agentToSave.id,
            tenant_id: currentTenant.id,
            titulo: k.titulo,
            conteudo: k.conteudo,
          }))
        )
        if (insKnowErr) throw insKnowErr
      }

      const { error: delSkillErr } = await supabase
        .from('agent_skills')
        .delete()
        .eq('agent_id', agentToSave.id)
        .eq('tenant_id', currentTenant.id)
      if (delSkillErr) throw delSkillErr

      if (agentToSave.skills.length > 0) {
        const { error: insSkillErr } = await supabase.from('agent_skills').insert(
          agentToSave.skills.map((s) => ({
            agent_id: agentToSave.id,
            tenant_id: currentTenant.id,
            nome: s.nome,
            descricao: s.descricao,
            webhook_url: s.webhook_url,
          }))
        )
        if (insSkillErr) throw insSkillErr
      }

      await loadData()
      setEditingAgent(null)
      toast.success('Agente, horários, conhecimento e skills salvos com sucesso.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar agente.'
      toast.error(`Erro ao salvar: ${msg}`)
    } finally {
      setSavingAgent(false)
    }
  }

  const resolveRuleDestino = (
    rule: Pick<RuleRow, 'destino' | 'agente_id'>
  ): 'suporte' | 'atendimento' | 'humano' => {
    if (rule.destino === 'humano') return 'humano'
    const targetAgent =
      agents.find((a) => a.id === rule.agente_id) ||
      agents.find((a) => a.tipo === rule.destino) ||
      agents[0]
    return targetAgent?.tipo === 'suporte' ? 'suporte' : 'atendimento'
  }

  const handleSave = async () => {
    if (!currentTenant) return
    setSaving(true)

    try {
      const { error: delErr } = await supabase
        .from('routing_rules')
        .delete()
        .eq('tenant_id', currentTenant.id)
      if (delErr) throw delErr

      if (rules.length > 0) {
        const sanitizedRules = rules.map((r, i) => {
          const destino = resolveRuleDestino(r)
          const validAgentId =
            destino === 'humano'
              ? null
              : agents.some((a) => a.id === r.agente_id)
              ? r.agente_id
              : agents.find((a) => a.tipo === destino)?.id || agents[0]?.id || null
          return {
            tenant_id: currentTenant.id,
            condicao: r.condicao,
            valor: r.condicao === 'palavra_chave' ? (r.valor || '').trim() : '',
            destino,
            agente_id: validAgentId,
            ordem: i + 1,
          }
        })
        const { error: insErr } = await supabase.from('routing_rules').insert(sanitizedRules)
        if (insErr) throw insErr
      }

      const { error: htErr } = await supabase
        .from('human_takeover_config')
        .upsert(
          {
            tenant_id: currentTenant.id,
            mensagem: humanTakeoverMsg,
            ativo: humanTakeoverEnabled,
          } as unknown as TablesInsert<'human_takeover_config'>,
          { onConflict: 'tenant_id' }
        )
      if (htErr) throw htErr

      toast.success('Regras salvas com sucesso.')
      await loadData()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido'
      toast.error(`Erro ao salvar regras: ${msg}`)
    } finally {
      setSaving(false)
    }
  }

  const addRuleWithCondition = (condicao: RuleRow['condicao'] = 'palavra_chave') => {
    if (!currentTenant) return
    const defaultAgent =
      agents.find((a) => a.nome.toLowerCase().includes('atendimento comercial')) || agents[0]
    setRules((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        tenant_id: currentTenant.id,
        condicao,
        valor: '',
        destino: defaultAgent?.tipo === 'suporte' ? 'suporte' : 'atendimento',
        agente_id: defaultAgent?.id || null,
        ordem: prev.length + 1,
        criado_em: new Date().toISOString(),
      },
    ])
  }

  const moveRule = (idx: number, dir: -1 | 1) => {
    setRules((prev) => {
      const target = idx + dir
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [moved] = copy.splice(idx, 1)
      copy.splice(target, 0, moved)
      return copy.map((r, i) => ({ ...r, ordem: i + 1 }))
    })
  }

  const updateRule = (id: string, patch: Partial<RuleRow>) =>
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const removeRule = (id: string) => setRules((prev) => prev.filter((r) => r.id !== id))

  const condLabels: Record<RuleRow['condicao'], string> = {
    palavra_chave: 'Palavras-chave na mensagem',
    primeiro_contato: 'Primeiro contato do cliente',
    horario: 'Fora do horário de atendimento',
    sempre: 'Sempre (fallback padrão)',
  }

  const condHints: Record<RuleRow['condicao'], string> = {
    palavra_chave: 'Separe palavras por vírgula. Ex.: suporte, erro, boleto',
    primeiro_contato: 'Dispara automaticamente para novos contatos sem histórico',
    horario: 'Dispara quando a mensagem chegar fora do expediente do agente',
    sempre: 'Captura qualquer mensagem que não bateu nas regras acima',
  }

  if (loading) {
    return <AgentesSkeleton />
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Agentes de IA"
        subtitle="Configure agentes de atendimento, regras de roteamento e transferência humana"
        actions={
          <FintechButton variant="contrast" onClick={() => void addAgent('atendimento')}>
            <Plus className="w-4 h-4" />
            <span>Novo agente</span>
          </FintechButton>
        }
      />

      {loadError ? (
        <ErrorStateCard description={loadError} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* Bloco superior estilo "Your Accounts" do frame Recipients */}
          <section data-tour-focus="agentes-studio" className="space-y-3">
            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">Criar agente</h2>
            <FintechCard className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-12 h-12 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center shrink-0 text-[var(--crm-text)]">
                  <Bot className="w-6 h-6" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[var(--crm-text)]">
                    Adicione um agente especializado
                  </p>
                  <p className="text-[13px] text-[var(--crm-text-muted)]">
                    Defina personalidade, horários, base de conhecimento e transferência humana
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <FintechButton variant="contrast" onClick={() => void addAgent('atendimento', 'atendimento')}>
                  <Plus className="w-4 h-4" />
                  <span>Atendimento Comercial</span>
                </FintechButton>
                <FintechButton variant="secondary" onClick={() => void addAgent('atendimento', 'pos_vendas')}>
                  <Plus className="w-4 h-4" />
                  <span>Pós-vendas</span>
                </FintechButton>
                <FintechButton variant="secondary" onClick={() => void addAgent('suporte', 'suporte')}>
                  <Plus className="w-4 h-4" />
                  <span>Suporte</span>
                </FintechButton>
              </div>
            </FintechCard>
          </section>

          {/* Lista vertical estilo "Your Recipients" */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Seus agentes ({filteredAgents.length})
              </h2>

              <div className="relative" ref={filterRef}>
                <FintechButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setFilterOpen((v) => !v)}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filtrar</span>
                  {activeFilterCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-md bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] text-[11px] font-semibold tabular-nums">
                      {activeFilterCount}
                    </span>
                  )}
                </FintechButton>

                {filterOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 space-y-3 shadow-xl z-30">
                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Status
                      </label>
                      <select
                        value={statusFilter}
                        onChange={(e) =>
                          setStatusFilter(e.target.value as 'all' | 'ativo' | 'pausa')
                        }
                        className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                      >
                        <option value="all">Todos</option>
                        <option value="ativo">Ativo</option>
                        <option value="pausa">Em pausa</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Tipo
                      </label>
                      <select
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value as 'all' | AgentType)}
                        className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                      >
                        <option value="all">Todos</option>
                        <option value="atendimento">Atendimento</option>
                        <option value="suporte">Suporte</option>
                      </select>
                    </div>

                    <div className="flex justify-end gap-2">
                      <FintechButton
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setStatusFilter('all')
                          setTypeFilter('all')
                          setFilterOpen(false)
                        }}
                      >
                        Limpar
                      </FintechButton>
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        onClick={() => setFilterOpen(false)}
                      >
                        Aplicar
                      </FintechButton>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {filteredAgents.length === 0 ? (
              <EmptyStateCard
                icon={Bot}
                title="Nenhum agente encontrado"
                description="Crie um novo agente de atendimento ou suporte para automatizar as conversas no WhatsApp."
                action={
                  <FintechButton variant="contrast" onClick={() => void addAgent('atendimento')}>
                    <Plus className="w-4 h-4" />
                    <span>Novo agente</span>
                  </FintechButton>
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredAgents.map((agent) => {
                  const role = resolveAgentRole(agent)
                  const isSuporte = role === 'suporte'
                  const isPosVendas = role === 'pos_vendas'
                  const horarios = normalizeHorarios(agent.horarios)
                  const activeDays = horarios.filter((h) => h.ativo)
                  const scheduleSummary =
                    isSuporte || isPosVendas
                      ? 'Herda horários do Comercial'
                      : activeDays.length > 0
                        ? `${activeDays[0].dia}–${activeDays[activeDays.length - 1].dia} ${activeDays[0].inicio}–${activeDays[0].fim}`
                        : 'Sem horário definido'

                  return (
                    <FintechCard
                      key={agent.id}
                      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 hover:border-[var(--crm-border-strong)] transition-colors"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <img
                          src={getAgentMascots(role).card}
                          alt={agent.nome}
                          className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] object-contain shrink-0 drop-shadow-sm"
                        />
                        <div className="min-w-0 space-y-1">
                          <p className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                            {agent.nome}
                          </p>
                          <p className="text-[13px] text-[var(--crm-text-muted)] truncate tabular-nums">
                            {isSuporte ? 'Suporte Técnico' : isPosVendas ? 'Pós-vendas' : 'Atendimento Comercial'} · {scheduleSummary} ·{' '}
                            {agent.conhecimentos.length}{' '}
                            {agent.conhecimentos.length === 1 ? 'doc' : 'docs'} ·{' '}
                            {agent.skills.length} {agent.skills.length === 1 ? 'skill' : 'skills'} ·{' '}
                            {agent.mensagens_picadas !== false ? 'Mensagens picadas' : 'Mensagem única'}
                          </p>
                          <div>
                            <button
                              type="button"
                              onClick={() => void toggleActive(agent)}
                              className="cursor-pointer focus:outline-none"
                              title="Alternar status do agente"
                            >
                              <StatusBadge tone={agent.ativo ? 'success' : 'neutral'} dot>
                                {agent.ativo ? 'Ativo' : 'Em pausa'}
                              </StatusBadge>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ml-auto">
                        {isSuporte ? (
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingTab('sla')
                              setEditingAgent({ ...agent })
                            }}
                            title="Configurar SLA e chamados técnicos"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>SLA</span>
                          </FintechButton>
                        ) : isPosVendas ? (
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingTab('nps')
                              setEditingAgent({ ...agent })
                            }}
                            title="Configurar NPS e satisfação"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>NPS</span>
                          </FintechButton>
                        ) : (
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setEditingTab('horarios')
                              setEditingAgent({ ...agent })
                            }}
                            title="Configurar horários deste agente"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Horários</span>
                          </FintechButton>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTab('identidade')
                            setEditingAgent({ ...agent })
                          }}
                          aria-label={`Editar ${agent.nome}`}
                          title="Editar agente"
                          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {agents.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeletingAgent(agent)}
                            aria-label={`Excluir ${agent.nome}`}
                            title="Excluir agente"
                            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTab('identidade')
                            setEditingAgent({ ...agent })
                          }}
                          aria-label={`Abrir ${agent.nome}`}
                          title="Configurar agente"
                          className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </FintechCard>
                  )
                })}
              </div>
            )}
          </section>

          {/* Regras de roteamento */}
          <section className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Regras de roteamento
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
                  As regras são avaliadas de cima para baixo (a regra 1 tem prioridade máxima). Deixe &quot;Sempre (fallback padrão)&quot; por último.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <FintechButton variant="secondary" size="sm" onClick={() => addRuleWithCondition('palavra_chave')}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Palavra-chave</span>
                </FintechButton>
                <FintechButton variant="secondary" size="sm" onClick={() => addRuleWithCondition('primeiro_contato')}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>1º contato</span>
                </FintechButton>
                <FintechButton variant="secondary" size="sm" onClick={() => addRuleWithCondition('horario')}>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Fora do horário</span>
                </FintechButton>
                <FintechButton variant="contrast" size="sm" onClick={() => void handleSave()} loading={saving}>
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar regras</span>
                </FintechButton>
              </div>
            </div>

            {rules.length === 0 ? (
              <FintechCard className="py-8 text-center space-y-2">
                <p className="text-[13px] font-medium text-[var(--crm-text)]">
                  Nenhuma regra configurada
                </p>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Sem regras, todas as mensagens vão automaticamente para o primeiro agente ativo. Use os botões acima para direcionar conversas específicas.
                </p>
              </FintechCard>
            ) : (
              <FintechCard padding="p-0 overflow-hidden">
                <div className="divide-y divide-[var(--crm-border)]">
                  {rules.map((rule, idx) => (
                    <div key={rule.id} className="p-4 flex flex-col lg:flex-row lg:items-end gap-3">
                      <div className="flex items-center gap-2 shrink-0 lg:mb-1">
                        <span
                          className="w-7 h-7 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] font-semibold text-[var(--crm-text)] inline-flex items-center justify-center shrink-0 tabular-nums"
                          title={`Prioridade ${idx + 1}`}
                        >
                          {idx + 1}
                        </span>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveRule(idx, -1)}
                            className="p-0.5 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] disabled:opacity-30 cursor-pointer"
                            title="Subir prioridade"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === rules.length - 1}
                            onClick={() => moveRule(idx, 1)}
                            className="p-0.5 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] disabled:opacity-30 cursor-pointer"
                            title="Descer prioridade"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 min-w-[200px] space-y-1">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                          Quando
                        </span>
                        <select
                          aria-label={`Condição da regra ${idx + 1}`}
                          value={rule.condicao}
                          onChange={(e) =>
                            updateRule(rule.id, { condicao: e.target.value as RuleRow['condicao'] })
                          }
                          className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                        >
                          {Object.entries(condLabels).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex-1 min-w-[200px] space-y-1">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                          {rule.condicao === 'palavra_chave' ? 'Contiver estas palavras' : 'Critério'}
                        </span>
                        {rule.condicao === 'palavra_chave' ? (
                          <input
                            type="text"
                            value={rule.valor || ''}
                            onChange={(e) => updateRule(rule.id, { valor: e.target.value })}
                            placeholder="Ex.: suporte, erro, garantia, boleto"
                            className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                          />
                        ) : (
                          <div className="h-9 px-3 rounded-lg border border-dashed border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 text-[12px] text-[var(--crm-text-muted)] flex items-center">
                            {condHints[rule.condicao]}
                          </div>
                        )}
                      </div>

                      <ArrowRight className="w-4 h-4 text-[var(--crm-text-subtle)] hidden lg:block lg:mb-2.5 shrink-0" />

                      <div className="min-w-[210px] space-y-1">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                          Encaminhar para
                        </span>
                        <select
                          aria-label={`Destino da regra ${idx + 1}`}
                          value={rule.destino === 'humano' ? 'humano' : rule.agente_id || ''}
                          onChange={(e) => {
                            if (e.target.value === 'humano') {
                              updateRule(rule.id, { destino: 'humano', agente_id: null })
                            } else {
                              const target = agents.find((a) => a.id === e.target.value)
                              updateRule(rule.id, {
                                destino: target?.tipo === 'suporte' ? 'suporte' : 'atendimento',
                                agente_id: e.target.value,
                              })
                            }
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                        >
                          {agents.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.nome}
                            </option>
                          ))}
                          <option value="humano">Atendente humano</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeRule(rule.id)}
                        aria-label="Remover regra"
                        className="w-9 h-9 lg:mb-0 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </FintechCard>
            )}
          </section>

          {/* Pix e Proposta Comercial Customizada */}
          <PixAndProposalSettingsCard tenantId={currentTenant?.id} />

          {/* Transferência para humano */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Transferência para humano
              </h2>
              <div className="flex items-center gap-3">
                <span className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  {humanTakeoverEnabled ? 'Ativado' : 'Desativado'}
                </span>
                <ToggleSwitch
                  checked={humanTakeoverEnabled}
                  label="Ativar mensagem automática de transferência para humano"
                  onChange={async (next) => {
                    setHumanTakeoverEnabled(next)
                    if (!currentTenant) return
                    const { error } = await supabase
                      .from('human_takeover_config')
                      .upsert(
                        {
                          tenant_id: currentTenant.id,
                          mensagem: humanTakeoverMsg,
                          ativo: next,
                        } as unknown as TablesInsert<'human_takeover_config'>,
                        { onConflict: 'tenant_id' }
                      )
                    if (error) {
                      toast.error('Erro ao atualizar status da transferência.')
                      setHumanTakeoverEnabled(!next)
                    } else {
                      toast.success(
                        next
                          ? 'Mensagem automática de transferência ativada!'
                          : 'Mensagem automática de transferência desativada.'
                      )
                    }
                  }}
                />
              </div>
            </div>
            <FintechCard className="space-y-3">
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                {humanTakeoverEnabled
                  ? 'Enviada automaticamente no WhatsApp quando o lead é encaminhado para Activities / atendente humano.'
                  : 'Desativado: o lead continua sendo enviado para Activities, mas sem disparo automático desta mensagem.'}
              </p>
              <textarea
                aria-label="Mensagem de transferência para humano"
                rows={3}
                disabled={!humanTakeoverEnabled}
                value={humanTakeoverMsg}
                onChange={(e) => setHumanTakeoverMsg(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none disabled:opacity-50"
              />
              <div className="flex justify-end">
                <FintechButton
                  variant="contrast"
                  size="sm"
                  loading={savingTakeover}
                  onClick={async () => {
                    if (!currentTenant) return
                    setSavingTakeover(true)
                    try {
                      const { error } = await supabase
                        .from('human_takeover_config')
                        .upsert(
                          {
                            tenant_id: currentTenant.id,
                            mensagem: humanTakeoverMsg,
                            ativo: humanTakeoverEnabled,
                          } as unknown as TablesInsert<'human_takeover_config'>,
                          { onConflict: 'tenant_id' }
                        )
                      if (error) throw error
                      toast.success('Configuração de transferência salva!')
                    } catch {
                      toast.error('Erro ao salvar mensagem de transferência.')
                    } finally {
                      setSavingTakeover(false)
                    }
                  }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar transferência</span>
                </FintechButton>
              </div>
            </FintechCard>
          </section>
        </>
      )}

      {deletingAgent && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingBusy) setDeletingAgent(null)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão do agente"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[var(--crm-danger-text)]">
                <Trash2 className="w-5 h-5 shrink-0" />
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Excluir agente de IA?
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingAgent(null)}
                className="p-1 rounded hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
              Você tem certeza que deseja excluir o agente <strong className="text-[var(--crm-text)]">{deletingAgent.nome}</strong>? Os documentos e skills vinculados a ele também serão removidos e esta ação não poderá ser desfeita.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <FintechButton
                variant="secondary"
                size="sm"
                disabled={deletingBusy}
                onClick={() => setDeletingAgent(null)}
              >
                Cancelar
              </FintechButton>
              <FintechButton
                variant="dangerOutline"
                size="sm"
                loading={deletingBusy}
                onClick={async () => {
                  const target = deletingAgent
                  setDeletingBusy(true)
                  try {
                    await removeAgent(target)
                    setDeletingAgent(null)
                  } finally {
                    setDeletingBusy(false)
                  }
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Sim, excluir</span>
              </FintechButton>
            </div>
          </div>
        </div>
      )}

      {editingAgent && (
        <AgentConfigModal
          agent={editingAgent}
          organizationId={currentTenant?.organization_id}
          initialTab={editingTab}
          onChange={setEditingAgent}
          onClose={() => setEditingAgent(null)}
          onSave={(flushed) => void saveAgent(flushed)}
          saving={savingAgent}
        />
      )}
    </div>
  )
}
