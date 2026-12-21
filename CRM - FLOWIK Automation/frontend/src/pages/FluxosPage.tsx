import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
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
import { Eye, Plus, Trash2, Workflow, X, Zap } from 'lucide-react'

type FlowRow = Tables<'automation_flows'>

const TRIGGER_LABELS: Record<string, string> = {
  mensagem_recebida: 'Mensagem recebida no WhatsApp',
  lead_criado: 'Novo lead criado',
  etapa_alterada: 'Mudança de etapa no pipeline',
  fora_do_horario: 'Contato fora do expediente',
  inatividade_24h: 'Follow-up sem resposta (24h)',
}

const STARTER_TEMPLATES = [
  {
    nome: 'Qualificação automática de lead',
    gatilho: 'mensagem_recebida',
    descricao: 'Faz perguntas essenciais, classifica temperatura (quente/morno/frio) e move o lead no funil.',
  },
  {
    nome: 'Atendimento fora do horário',
    gatilho: 'fora_do_horario',
    descricao: 'Acolhe o contato fora do expediente comercial e agenda retorno automático com a equipe.',
  },
  {
    nome: 'Follow-up sem resposta',
    gatilho: 'inatividade_24h',
    descricao: 'Envia uma mensagem amigável após 24 horas sem resposta para recuperar a conversa.',
  },
]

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
          <SkeletonBlock key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

export function FluxosPage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [flows, setFlows] = useState<FlowRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [nome, setNome] = useState('')
  const [gatilho, setGatilho] = useState('mensagem_recebida')
  const [descricao, setDescricao] = useState('')
  const [saving, setSaving] = useState(false)

  const loadFlows = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: qErr } = await supabase
        .from('automation_flows')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('criado_em', { ascending: false })
      if (qErr) throw qErr
      setFlows(data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar fluxos.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadFlows()
  }, [loadFlows])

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
      toast.error('Erro ao atualizar status do fluxo.')
      return
    }
    toast.success(next ? 'Fluxo ativado.' : 'Fluxo pausado.')
  }

  const handleCreate = async (payload: { nome: string; gatilho: string; descricao?: string }) => {
    if (!currentTenant || !canManageWorkspace) return
    setSaving(true)
    try {
      const { error: insErr } = await supabase.from('automation_flows').insert({
        tenant_id: currentTenant.id,
        nome: payload.nome.trim(),
        gatilho: payload.gatilho,
        descricao: payload.descricao?.trim() || null,
        ativo: false,
      })
      if (insErr) throw insErr
      toast.success('Fluxo criado com sucesso.')
      setNome('')
      setDescricao('')
      setGatilho('mensagem_recebida')
      setModalOpen(false)
      await loadFlows()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar fluxo.')
    } finally {
      setSaving(false)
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
      toast.error('Erro ao remover fluxo.')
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
            <FintechButton variant="contrast" onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Novo fluxo</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização — somente Owner e Admin podem criar, ativar ou remover fluxos.</span>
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
                <FintechButton variant="contrast" onClick={() => setModalOpen(true)}>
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
                    onClick={() => void handleCreate(tpl)}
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
          {flows.map((flow) => (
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
                </div>

                <ToggleSwitch
                  checked={flow.ativo}
                  disabled={!canManageWorkspace}
                  onChange={(v) => void handleToggle(flow, v)}
                  label={`Alternar fluxo ${flow.nome}`}
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--crm-border)] text-[12px] text-[var(--crm-text-subtle)]">
                <span className="tabular-nums">
                  {flow.execucoes_total} execuções · Criado em{' '}
                  {format(new Date(flow.criado_em), "dd 'de' MMM", { locale: ptBR })}
                </span>
                {canManageWorkspace && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(flow.id)}
                    aria-label={`Remover fluxo ${flow.nome}`}
                    className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </FintechCard>
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handleCreate({ nome, gatilho, descricao })
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">Novo fluxo</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Descrição</label>
                <textarea
                  rows={3}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Descreva o que este fluxo faz..."
                  className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Criar fluxo
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default FluxosPage
