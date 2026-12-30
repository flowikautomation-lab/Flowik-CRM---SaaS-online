import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Json, Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
} from '@/components/ui/fintech'
import { Eye, Pencil, Play, Plus, Trash2, Workflow, X, Zap } from 'lucide-react'

type FlowRow = Tables<'automation_flows'>
type StageRow = Pick<Tables<'pipeline_stages'>, 'id' | 'nome' | 'ordem'>

interface FlowDefinition {
  version?: number
  condicao?: {
    palavra_chave?: string
    delay_horas?: number
  }
  acoes?: {
    mensagem?: string
    adicionar_tag?: string
    mover_stage_id?: string | null
    pausar_ia?: boolean
  }
}

const TRIGGER_LABELS: Record<string, string> = {
  mensagem_recebida: 'Mensagem recebida no WhatsApp',
  lead_criado: 'Novo lead criado',
  etapa_alterada: 'Mudança de etapa no pipeline',
  fora_do_horario: 'Contato fora do expediente',
  inatividade_24h: 'Follow-up sem resposta (24h)',
}

const STARTER_TEMPLATES: {
  nome: string
  gatilho: string
  descricao: string
  definicao: FlowDefinition
}[] = [
  {
    nome: 'Qualificação automática de lead',
    gatilho: 'mensagem_recebida',
    descricao: 'Classifica o interesse inicial do lead, aplica tag e orienta a IA na qualificação.',
    definicao: {
      version: 2,
      condicao: { palavra_chave: 'orçamento, preço, valor, cotação' },
      acoes: {
        mensagem:
          'Priorize entender exatamente o produto/serviço desejado, quantidade e prazo para montar o orçamento.',
        adicionar_tag: 'interesse-orcamento',
        mover_stage_id: null,
        pausar_ia: false,
      },
    },
  },
  {
    nome: 'Atendimento fora do horário',
    gatilho: 'fora_do_horario',
    descricao: 'Acolhe o contato fora do expediente e informa quando a equipe retorna.',
    definicao: {
      version: 2,
      condicao: {},
      acoes: {
        mensagem:
          'Avise cordialmente que estamos fora do horário comercial, mas que você já está registrando a solicitação para prioridade no próximo expediente.',
        adicionar_tag: 'fora-do-horario',
        mover_stage_id: null,
        pausar_ia: false,
      },
    },
  },
  {
    nome: 'Follow-up sem resposta',
    gatilho: 'inatividade_24h',
    descricao: 'Envia uma mensagem amigável após 24 horas sem resposta para recuperar a conversa.',
    definicao: {
      version: 2,
      condicao: { delay_horas: 24 },
      acoes: {
        mensagem:
          'Oi {{nome}}, tudo bem? Passando para saber se ficou alguma dúvida sobre o que conversamos. Estou por aqui se precisar!',
        adicionar_tag: 'follow-up-24h',
        mover_stage_id: null,
        pausar_ia: false,
      },
    },
  },
]

function parseDefinition(raw: Json | null | undefined): FlowDefinition {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw as unknown as FlowDefinition
}

function FluxosSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando fluxos">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <SkeletonBlock className="h-9 w-36 rounded-lg" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBlock key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

export function FluxosPage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [flows, setFlows] = useState<FlowRow[]>([])
  const [stages, setStages] = useState<StageRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingFlowId, setEditingFlowId] = useState<string | null>(null)

  const [nome, setNome] = useState('')
  const [gatilho, setGatilho] = useState('mensagem_recebida')
  const [descricao, setDescricao] = useState('')
  const [palavraChave, setPalavraChave] = useState('')
  const [delayHoras, setDelayHoras] = useState('24')
  const [acaoMensagem, setAcaoMensagem] = useState('')
  const [acaoTag, setAcaoTag] = useState('')
  const [acaoStageId, setAcaoStageId] = useState('')
  const [acaoPausarIa, setAcaoPausarIa] = useState(false)

  const [saving, setSaving] = useState(false)
  const [runningFlowId, setRunningFlowId] = useState<string | null>(null)

  const loadFlows = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [fRes, sRes] = await Promise.all([
        supabase
          .from('automation_flows')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: false }),
        supabase
          .from('pipeline_stages')
          .select('id, nome, ordem')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
      ])
      if (fRes.error) throw fRes.error
      setFlows(fRes.data || [])
      setStages(sRes.data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar fluxos.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadFlows()
  }, [loadFlows])

  const resetForm = () => {
    setEditingFlowId(null)
    setNome('')
    setGatilho('mensagem_recebida')
    setDescricao('')
    setPalavraChave('')
    setDelayHoras('24')
    setAcaoMensagem('')
    setAcaoTag('')
    setAcaoStageId('')
    setAcaoPausarIa(false)
  }

  const openCreateModal = () => {
    resetForm()
    setModalOpen(true)
  }

  const openEditModal = (flow: FlowRow) => {
    const def = parseDefinition(flow.definicao)
    setEditingFlowId(flow.id)
    setNome(flow.nome)
    setGatilho(flow.gatilho)
    setDescricao(flow.descricao || '')
    setPalavraChave(def.condicao?.palavra_chave || '')
    setDelayHoras(String(def.condicao?.delay_horas ?? 24))
    setAcaoMensagem(def.acoes?.mensagem || '')
    setAcaoTag(def.acoes?.adicionar_tag || '')
    setAcaoStageId(def.acoes?.mover_stage_id || '')
    setAcaoPausarIa(Boolean(def.acoes?.pausar_ia))
    setModalOpen(true)
  }

  const handleToggle = async (flow: FlowRow, next: boolean) => {
    if (!currentTenant || !canManageWorkspace) return
    setFlows((prev) => prev.map((f) => (f.id === flow.id ? { ...f, ativo: next } : f)))
    const { error: uErr } = await supabase
      .from('automation_flows')
      .update({ ativo: next })
      .eq('id', flow.id)
      .eq('tenant_id', currentTenant.id)
    if (uErr) {
      setFlows((prev) => prev.map((f) => (f.id === flow.id ? { ...f, ativo: !next } : f)))
      toast.error(`Erro ao atualizar status: ${uErr.message}`)
      return
    }
    toast.success(next ? 'Fluxo ativado.' : 'Fluxo pausado.')
  }

  const handleSave = async (payload: {
    id?: string | null
    nome: string
    gatilho: string
    descricao?: string
    definicao: FlowDefinition
  }) => {
    if (!currentTenant || !canManageWorkspace) return
    const cleanName = payload.nome.trim()
    if (!cleanName) {
      toast.error('Informe o nome do fluxo.')
      return
    }

    const acoes = payload.definicao.acoes || {}
    const hasAction = Boolean(
      acoes.mensagem?.trim() || acoes.adicionar_tag?.trim() || acoes.mover_stage_id || acoes.pausar_ia
    )
    if (!hasAction) {
      toast.error('Defina pelo menos uma ação (mensagem, tag, etapa ou pausar IA).')
      return
    }

    setSaving(true)
    try {
      const defJson = payload.definicao as unknown as NonNullable<Json>
      if (payload.id) {
        const { error: updErr } = await supabase
          .from('automation_flows')
          .update({
            nome: cleanName,
            gatilho: payload.gatilho,
            descricao: payload.descricao?.trim() || null,
            definicao: defJson,
          })
          .eq('id', payload.id)
          .eq('tenant_id', currentTenant.id)
        if (updErr) throw updErr
        toast.success('Fluxo atualizado com sucesso.')
      } else {
        const { error: insErr } = await supabase.from('automation_flows').insert({
          tenant_id: currentTenant.id,
          nome: cleanName,
          gatilho: payload.gatilho,
          descricao: payload.descricao?.trim() || null,
          definicao: defJson,
          ativo: false,
        })
        if (insErr) throw insErr
        toast.success('Fluxo criado com sucesso.')
      }
      resetForm()
      setModalOpen(false)
      await loadFlows()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar fluxo.')
    } finally {
      setSaving(false)
    }
  }

  const handleRunFlow = async (flow: FlowRow) => {
    if (!currentTenant || !canManageWorkspace) return
    setRunningFlowId(flow.id)
    try {
      const mode = flow.gatilho === 'inatividade_24h' ? 'run_inactivity' : 'test'
      const res = await fetch('/api/flows/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          tenant_id: currentTenant.id,
          flow_id: flow.id,
          mode,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        message?: string
        summary?: string
      }
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao executar fluxo.')
      }
      toast.success(data.message || data.summary || 'Fluxo executado com sucesso.')
      await loadFlows()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao executar fluxo.')
    } finally {
      setRunningFlowId(null)
    }
  }

  const handleDelete = async (flowId: string) => {
    if (!currentTenant || !canManageWorkspace) return
    const { error: dErr } = await supabase
      .from('automation_flows')
      .delete()
      .eq('id', flowId)
      .eq('tenant_id', currentTenant.id)
    if (dErr) {
      toast.error(`Erro ao remover fluxo: ${dErr.message}`)
      return
    }
    setFlows((prev) => prev.filter((f) => f.id !== flowId))
    toast.success('Fluxo removido.')
  }

  if (loading) return <FluxosSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Fluxos"
        subtitle="Automatize gatilhos, qualificações e follow-ups de atendimento do seu workspace"
        actions={
          canManageWorkspace ? (
            <FintechButton variant="contrast" onClick={openCreateModal}>
              <Plus className="w-4 h-4" />
              <span>Novo fluxo</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização: somente Owner e Admin podem criar, ativar ou remover fluxos.</span>
        </div>
      )}

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadFlows()} />
      ) : flows.length === 0 ? (
        <div className="space-y-5">
          <EmptyStateCard
            icon={Workflow}
            title="Nenhum fluxo configurado ainda"
            description="No editor de fluxos você define gatilhos, condições e ações executadas automaticamente quando um lead interage no WhatsApp. Comece por um modelo pronto ou crie um fluxo do zero."
            action={
              canManageWorkspace ? (
                <FintechButton variant="contrast" onClick={openCreateModal}>
                  <Plus className="w-4 h-4" />
                  <span>Criar fluxo do zero</span>
                </FintechButton>
              ) : undefined
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STARTER_TEMPLATES.map((tpl) => (
              <FintechCard key={tpl.nome} className="flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-[var(--crm-accent)]">
                    <Zap className="w-4 h-4" />
                    <span className="text-[12px] font-medium">Modelo pronto</span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">{tpl.nome}</h3>
                  <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                    {tpl.descricao}
                  </p>
                </div>
                {canManageWorkspace && (
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSave(tpl)}
                  >
                    Usar este modelo
                  </FintechButton>
                )}
              </FintechCard>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {flows.map((flow) => {
            const def = parseDefinition(flow.definicao)
            const hasActions = Boolean(
              def.acoes?.mensagem?.trim() ||
                def.acoes?.adicionar_tag?.trim() ||
                def.acoes?.mover_stage_id ||
                def.acoes?.pausar_ia
            )
            return (
              <FintechCard key={flow.id} className="flex flex-col justify-between gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                        {flow.nome}
                      </h3>
                      <StatusBadge tone={flow.ativo ? 'success' : 'neutral'}>
                        {flow.ativo ? 'Ativo' : 'Pausado'}
                      </StatusBadge>
                    </div>
                    <p className="text-[12px] text-[var(--crm-accent)] font-medium">
                      Gatilho: {TRIGGER_LABELS[flow.gatilho] || flow.gatilho}
                    </p>
                    {flow.descricao && (
                      <p className="text-[13px] text-[var(--crm-text-muted)] line-clamp-2">
                        {flow.descricao}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {def.condicao?.palavra_chave && (
                        <StatusBadge tone="neutral">
                          Palavra-chave: {def.condicao.palavra_chave}
                        </StatusBadge>
                      )}
                      {def.acoes?.adicionar_tag && (
                        <StatusBadge tone="neutral">Tag: {def.acoes.adicionar_tag}</StatusBadge>
                      )}
                      {def.acoes?.pausar_ia && <StatusBadge tone="warning">Pausa IA</StatusBadge>}
                      {!hasActions && (
                        <StatusBadge tone="warning">Sem ações configuradas</StatusBadge>
                      )}
                    </div>
                  </div>

                  <ToggleSwitch
                    checked={flow.ativo}
                    disabled={!canManageWorkspace}
                    onChange={(v) => void handleToggle(flow, v)}
                    label={`Alternar fluxo ${flow.nome}`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--crm-border)] text-[12px] text-[var(--crm-text-subtle)]">
                  <span className="tabular-nums">
                    {flow.execucoes_total} execuções · Criado em{' '}
                    {format(new Date(flow.criado_em), "dd 'de' MMM", { locale: ptBR })}
                  </span>
                  {canManageWorkspace && (
                    <div className="flex items-center gap-1.5">
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        loading={runningFlowId === flow.id}
                        onClick={() => void handleRunFlow(flow)}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {flow.gatilho === 'inatividade_24h' ? 'Executar agora' : 'Testar fluxo'}
                        </span>
                      </FintechButton>
                      <button
                        type="button"
                        onClick={() => openEditModal(flow)}
                        aria-label={`Editar fluxo ${flow.nome}`}
                        className="p-1.5 rounded-lg text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(flow.id)}
                        aria-label={`Remover fluxo ${flow.nome}`}
                        className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </FintechCard>
            )
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => {
            setModalOpen(false)
            resetForm()
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleSave({
                id: editingFlowId,
                nome,
                gatilho,
                descricao,
                definicao: {
                  version: 2,
                  condicao: {
                    ...(gatilho === 'mensagem_recebida' && palavraChave.trim()
                      ? { palavra_chave: palavraChave.trim() }
                      : {}),
                    ...(gatilho === 'inatividade_24h'
                      ? { delay_horas: Math.max(1, parseInt(delayHoras, 10) || 24) }
                      : {}),
                  },
                  acoes: {
                    mensagem: acaoMensagem.trim() || undefined,
                    adicionar_tag: acaoTag.trim().toLowerCase() || undefined,
                    mover_stage_id: acaoStageId || null,
                    pausar_ia: acaoPausarIa,
                  },
                },
              })
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[540px] max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
                {editingFlowId ? 'Editar fluxo' : 'Novo fluxo'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false)
                  resetForm()
                }}
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Nome do fluxo</label>
                <input
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Boas-vindas para novos leads"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Gatilho</label>
                  <select
                    value={gatilho}
                    onChange={(e) => setGatilho(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    {Object.entries(TRIGGER_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {gatilho === 'inatividade_24h' && (
                  <div className="space-y-1">
                    <label className="text-[13px] font-medium text-[var(--crm-text)]">
                      Inatividade (horas)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={delayHoras}
                      onChange={(e) => setDelayHoras(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                    />
                  </div>
                )}

                {gatilho === 'mensagem_recebida' && (
                  <div className="space-y-1">
                    <label className="text-[13px] font-medium text-[var(--crm-text)]">
                      Palavras-chave (opcional)
                    </label>
                    <input
                      value={palavraChave}
                      onChange={(e) => setPalavraChave(e.target.value)}
                      placeholder="Ex.: preço, orçamento, pix"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">
                  Descrição (opcional)
                </label>
                <input
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Resumo objetivo do que este fluxo faz"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="pt-2 border-t border-[var(--crm-border)] space-y-3">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
                  Ações automáticas
                </h3>

                <div className="space-y-1">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    {gatilho === 'inatividade_24h' || acaoPausarIa
                      ? 'Mensagem a enviar ao contato (use {{nome}} para personalizar)'
                      : 'Instrução extra para a IA quando o fluxo disparar'}
                  </label>
                  <textarea
                    rows={3}
                    value={acaoMensagem}
                    onChange={(e) => setAcaoMensagem(e.target.value)}
                    placeholder="Ex.: Oi {{nome}}, tudo bem? Posso te ajudar a finalizar seu orçamento?"
                    className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Adicionar tag (opcional)
                    </label>
                    <input
                      value={acaoTag}
                      onChange={(e) => setAcaoTag(e.target.value)}
                      placeholder="Ex.: follow-up-24h"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Mover para etapa (opcional)
                    </label>
                    <select
                      value={acaoStageId}
                      onChange={(e) => setAcaoStageId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                    >
                      <option value="">Manter etapa atual</option>
                      {stages.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="text-[13px] font-medium text-[var(--crm-text)]">
                      Pausar IA após acionar
                    </p>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Transfere a conversa para atendimento humano quando disparar.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={acaoPausarIa}
                    onChange={setAcaoPausarIa}
                    label="Pausar IA após acionar"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton
                type="button"
                variant="secondary"
                onClick={() => {
                  setModalOpen(false)
                  resetForm()
                }}
              >
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                {editingFlowId ? 'Salvar alterações' : 'Criar fluxo'}
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default FluxosPage
