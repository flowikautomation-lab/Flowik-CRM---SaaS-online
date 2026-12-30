import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GrowthAutomationsPanel } from '@/components/automations/GrowthAutomationsPanel'
import { toast } from 'sonner'
import {
  Bot,
  CheckCircle2,
  Clock,
  Edit3,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Send,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { FintechButton, FintechCard, PageHeader } from '@/components/ui/fintech'

// New tables added in migration 202612230001 not yet in generated database.ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type FollowUpTrigger = 'sem_resposta' | 'esfriou' | 'reuniao_desmarcada' | 'pos_atendimento'
type TempTarget = 'todos' | 'frio' | 'morno' | 'quente'
type QueueStatus = 'pendente' | 'enviado' | 'cancelado' | 'falha'

interface FollowUpRule {
  id: string
  tenant_id: string
  nome: string
  ativo: boolean
  gatilho: FollowUpTrigger
  atraso_horas: number
  temperatura_alvo: TempTarget
  mensagem_template: string
  instrucao_ia: string | null
  usar_ia: boolean
  horario_inicio: string
  horario_fim: string
  dias_semana: number[]
  criado_em: string
}

interface FollowUpQueueItem {
  id: string
  tenant_id: string
  rule_id: string | null
  contact_id: string | null
  status: QueueStatus
  mensagem_final: string | null
  agendado_para: string
  enviado_em: string | null
  tentativas: number
  erro: string | null
  contacts?: { nome: string | null; telefone: string | null } | null
  follow_up_rules?: { nome: string } | null
}

const TRIGGER_LABELS: Record<FollowUpTrigger, string> = {
  sem_resposta: 'Sem resposta',
  esfriou: 'Lead esfriou',
  reuniao_desmarcada: 'Reunião desmarcada',
  pos_atendimento: 'Pós-atendimento',
}

const TEMP_LABELS: Record<TempTarget, string> = {
  todos: 'Todas as temperaturas',
  frio: 'Frio',
  morno: 'Morno',
  quente: 'Quente',
}

const DAYS = [
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
]

const EMPTY_RULE = {
  nome: '',
  gatilho: 'sem_resposta' as FollowUpTrigger,
  atraso_horas: 24,
  temperatura_alvo: 'todos' as TempTarget,
  mensagem_template: 'Oi {nome}! Passando para saber se ficou alguma dúvida sobre nossa conversa.',
  instrucao_ia: 'Mantenha o tom consultivo, curto e convide para um próximo passo simples.',
  usar_ia: true,
  horario_inicio: '09:00',
  horario_fim: '18:00',
  dias_semana: [1, 2, 3, 4, 5],
  ativo: true,
}

export function FollowUpPage() {
  const { currentTenant } = useTenant()
  const queryClient = useQueryClient()
  const tenantId = currentTenant?.id

  const [tab, setTab] = useState<'regras' | 'fila'>('regras')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<FollowUpRule | null>(null)
  const [form, setForm] = useState(EMPTY_RULE)

  const rulesQuery = useQuery<FollowUpRule[]>({
    queryKey: ['follow_up_rules', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('follow_up_rules')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('criado_em', { ascending: false })
      if (error) throw error
      return (data || []) as FollowUpRule[]
    },
  })

  const queueQuery = useQuery<FollowUpQueueItem[]>({
    queryKey: ['follow_up_queue', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('follow_up_queue')
        .select('*, contacts(nome, telefone), follow_up_rules(nome)')
        .eq('tenant_id', tenantId)
        .order('agendado_para', { ascending: false })
        .limit(80)
      if (error) throw error
      return (data || []) as FollowUpQueueItem[]
    },
  })

  useEffect(() => {
    if (!tenantId) return
    const ch = supabase
      .channel(`followup-queue-${tenantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follow_up_queue', filter: `tenant_id=eq.${tenantId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['follow_up_queue', tenantId] })
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [tenantId, queryClient])

  const saveRuleMutation = useMutation({
    mutationFn: async () => {
      if (!tenantId) throw new Error('Workspace não encontrado.')
      if (!form.nome.trim()) throw new Error('Informe um nome para a regra.')
      if (!form.mensagem_template.trim()) throw new Error('Informe a mensagem base.')
      const payload = {
        nome: form.nome.trim(),
        gatilho: form.gatilho,
        atraso_horas: Math.max(1, Math.min(720, Number(form.atraso_horas) || 24)),
        temperatura_alvo: form.temperatura_alvo,
        mensagem_template: form.mensagem_template.trim(),
        instrucao_ia: form.instrucao_ia.trim() || null,
        usar_ia: form.usar_ia,
        horario_inicio: form.horario_inicio || '09:00',
        horario_fim: form.horario_fim || '18:00',
        dias_semana: form.dias_semana.length > 0 ? form.dias_semana : [1, 2, 3, 4, 5],
        ativo: form.ativo,
      }
      if (editing) {
        const { error } = await db
          .from('follow_up_rules')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
      } else {
        const { error } = await db.from('follow_up_rules').insert({
          ...payload,
          tenant_id: tenantId,
        })
        if (error) throw error
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Regra atualizada!' : 'Regra de FollowUp criada!')
      setModalOpen(false)
      setEditing(null)
      setForm(EMPTY_RULE)
      void queryClient.invalidateQueries({ queryKey: ['follow_up_rules', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao salvar regra.'),
  })

  const toggleRuleMutation = useMutation({
    mutationFn: async (rule: FollowUpRule) => {
      if (!tenantId) return
      const { error } = await db
        .from('follow_up_rules')
        .update({ ativo: !rule.ativo })
        .eq('id', rule.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['follow_up_rules', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao alterar status.'),
  })

  const deleteRuleMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!tenantId) return
      const { error } = await db
        .from('follow_up_rules')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Regra excluída.')
      void queryClient.invalidateQueries({ queryKey: ['follow_up_rules', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao excluir regra.'),
  })

  const updateQueueMutation = useMutation({
    mutationFn: async (params: { id: string; status: QueueStatus }) => {
      if (!tenantId) return null
      if (params.status === 'pendente') {
        const res = await fetch('/api/followup/run', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(currentTenant?.organization_id
              ? { 'x-organization-id': currentTenant.organization_id }
              : {}),
          },
          body: JSON.stringify({ queue_id: params.id, force_now: true }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          sent?: number
          failed?: number
          lastError?: string | null
          error?: string
        }
        if (!res.ok) {
          throw new Error(json.error || json.lastError || `Erro HTTP ${res.status}`)
        }
        if ((json.failed || 0) > 0 && !(json.sent || 0)) {
          throw new Error(json.lastError || 'Falha ao enviar follow-up.')
        }
        return 'sent' as const
      }
      const { error } = await db
        .from('follow_up_queue')
        .update({ status: params.status })
        .eq('id', params.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
      return 'updated' as const
    },
    onSuccess: (mode) => {
      void queryClient.invalidateQueries({ queryKey: ['follow_up_queue', tenantId] })
      toast.success(
        mode === 'sent' ? 'Follow-up enviado pelo WhatsApp!' : 'Fila atualizada!'
      )
    },
    onError: (err: Error) => {
      void queryClient.invalidateQueries({ queryKey: ['follow_up_queue', tenantId] })
      toast.error(err.message || 'Erro ao atualizar fila.')
    },
  })

  const runPendingQueueMutation = useMutation({
    mutationFn: async () => {
      if (!currentTenant?.organization_id) throw new Error('Workspace não encontrado.')
      const res = await fetch('/api/followup/run', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ force_now: true }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        sent?: number
        failed?: number
        checked?: number
        lastError?: string | null
        error?: string
      }
      if (!res.ok) throw new Error(json.error || `Erro HTTP ${res.status}`)
      return json
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['follow_up_queue', tenantId] })
      if ((res.checked || 0) === 0) {
        toast.info('Nenhum follow-up pendente na fila no momento.')
      } else if ((res.sent || 0) > 0) {
        toast.success(`${res.sent} follow-up(s) enviado(s) com sucesso!`)
      } else {
        toast.error(res.lastError || `${res.failed || 0} envio(s) falharam.`)
      }
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao processar fila.'),
  })

  const rules = rulesQuery.data || []
  const queue = queueQuery.data || []

  const stats = useMemo(() => {
    return {
      regrasAtivas: rules.filter((r) => r.ativo).length,
      pendentes: queue.filter((q) => q.status === 'pendente').length,
      enviados: queue.filter((q) => q.status === 'enviado').length,
      falhas: queue.filter((q) => q.status === 'falha').length,
    }
  }, [rules, queue])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_RULE)
    setModalOpen(true)
  }

  const openEdit = (rule: FollowUpRule) => {
    setEditing(rule)
    setForm({
      nome: rule.nome,
      gatilho: rule.gatilho,
      atraso_horas: rule.atraso_horas,
      temperatura_alvo: rule.temperatura_alvo,
      mensagem_template: rule.mensagem_template,
      instrucao_ia: rule.instrucao_ia || '',
      usar_ia: rule.usar_ia,
      horario_inicio: rule.horario_inicio,
      horario_fim: rule.horario_fim,
      dias_semana: rule.dias_semana || [1, 2, 3, 4, 5],
      ativo: rule.ativo,
    })
    setModalOpen(true)
  }

  const toggleDay = (dayId: number) => {
    setForm((prev) => {
      const exists = prev.dias_semana.includes(dayId)
      const next = exists
        ? prev.dias_semana.filter((d) => d !== dayId)
        : [...prev.dias_semana, dayId]
      return { ...prev, dias_semana: next.length > 0 ? next : [dayId] }
    })
  }

  return (
    <div className="p-5 sm:p-8 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="FollowUp com IA"
        subtitle="Configure cadências automáticas para recuperar leads sem resposta, frios ou com reuniões desmarcadas"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {stats.pendentes > 0 && (
              <FintechButton
                variant="secondary"
                onClick={() => runPendingQueueMutation.mutate()}
                disabled={runPendingQueueMutation.isPending}
              >
                <Send className="w-4 h-4" />
                <span>
                  {runPendingQueueMutation.isPending ? 'Enviando...' : `Disparar fila (${stats.pendentes})`}
                </span>
              </FintechButton>
            )}
            <FintechButton variant="contrast" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Nova regra</span>
            </FintechButton>
          </div>
        }
      />

      {/* KPI cards */}
      <div data-tour-focus="followup-board" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Regras ativas', value: stats.regrasAtivas, icon: Repeat, tone: 'text-[var(--crm-accent)]' },
          { label: 'Na fila (pendentes)', value: stats.pendentes, icon: Clock, tone: 'text-[var(--crm-warning)]' },
          { label: 'Enviados', value: stats.enviados, icon: CheckCircle2, tone: 'text-[var(--crm-success)]' },
          { label: 'Falhas', value: stats.falhas, icon: AlertCircle, tone: 'text-[var(--crm-danger)]' },
        ].map((kpi) => {
          const Icon = kpi.icon
          return (
            <FintechCard key={kpi.label} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[12px] text-[var(--crm-text-muted)]">{kpi.label}</p>
                <p className="text-[22px] font-semibold tabular-nums text-[var(--crm-text)] mt-0.5">
                  {kpi.value}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center shrink-0">
                <Icon className={`w-4.5 h-4.5 ${kpi.tone}`} />
              </div>
            </FintechCard>
          )
        })}
      </div>

      {/* Cadência automática 24h e 48h */}
      <FintechCard className="p-4 flex flex-wrap items-center justify-between gap-3 bg-[var(--crm-accent-soft)] border-[var(--crm-accent)]/25">
        <div className="space-y-0.5">
          <p className="text-[13.5px] font-semibold text-[var(--crm-text)]">
            Cadência automática 24h e 48h ativa
          </p>
          <p className="text-[12px] text-[var(--crm-text-muted)]">
            O agente de IA monitora leads sem resposta e dispara automaticamente o 1º follow-up em 24h e o 2º em 48h dentro da sua janela comercial.
          </p>
        </div>
        {(!rules.some((r) => r.atraso_horas === 24) || !rules.some((r) => r.atraso_horas === 48)) && (
          <FintechButton
            variant="secondary"
            size="sm"
            onClick={async () => {
              if (!tenantId) return
              const missing = []
              if (!rules.some((r) => r.atraso_horas === 24)) {
                missing.push({
                  tenant_id: tenantId,
                  nome: 'Follow-up automático 24h',
                  ativo: true,
                  gatilho: 'sem_resposta',
                  atraso_horas: 24,
                  temperatura_alvo: 'todos',
                  mensagem_template:
                    'Oi {nome}! Passando para saber se ficou alguma dúvida sobre nossa conversa de ontem.',
                  instrucao_ia: 'Envie um follow-up curto e consultivo após 24h sem resposta.',
                  usar_ia: true,
                  horario_inicio: '09:00',
                  horario_fim: '18:00',
                  dias_semana: [1, 2, 3, 4, 5],
                })
              }
              if (!rules.some((r) => r.atraso_horas === 48)) {
                missing.push({
                  tenant_id: tenantId,
                  nome: 'Follow-up automático 48h',
                  ativo: true,
                  gatilho: 'sem_resposta',
                  atraso_horas: 48,
                  temperatura_alvo: 'todos',
                  mensagem_template:
                    'Olá {nome}! Queria checar se ainda faz sentido avançarmos com o seu atendimento.',
                  instrucao_ia: 'Envie um segundo follow-up cordial após 48h sem resposta.',
                  usar_ia: true,
                  horario_inicio: '09:00',
                  horario_fim: '18:00',
                  dias_semana: [1, 2, 3, 4, 5],
                })
              }
              const { error } = await db.from('follow_up_rules').insert(missing)
              if (error) toast.error('Erro ao restaurar regras padrão.')
              else {
                toast.success('Regras automáticas de 24h e 48h restauradas!')
                void queryClient.invalidateQueries({ queryKey: ['follow_up_rules', tenantId] })
              }
            }}
          >
            Restaurar 24h e 48h
          </FintechButton>
        )}
      </FintechCard>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-3">
        <button
          type="button"
          onClick={() => setTab('regras')}
          className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
            tab === 'regras'
              ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
              : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border border-[var(--crm-border)] hover:text-[var(--crm-text)]'
          }`}
        >
          Regras automáticas ({rules.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('fila')}
          className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors cursor-pointer ${
            tab === 'fila'
              ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
              : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border border-[var(--crm-border)] hover:text-[var(--crm-text)]'
          }`}
        >
          Fila e histórico ({queue.length})
        </button>
      </div>

      {(rulesQuery.isError || queueQuery.isError) && (
        <FintechCard className="p-4 border-[var(--crm-warning-border)] bg-[var(--crm-warning-soft)] text-[13px] text-[var(--crm-warning-text)]">
          Não foi possível carregar os dados de FollowUp. Confirme se a migration mais recente foi aplicada no Supabase.
        </FintechCard>
      )}

      {tab === 'regras' ? (
        rules.length === 0 ? (
          <FintechCard className="py-14 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center mx-auto text-[var(--crm-text-muted)]">
              <Bot className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Nenhuma regra de FollowUp configurada
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)] max-w-md mx-auto">
                Crie sua primeira regra para que a IA reative automaticamente leads que esfriaram ou desmarcaram reuniões.
              </p>
            </div>
            <FintechButton variant="contrast" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Criar regra de FollowUp</span>
            </FintechButton>
          </FintechCard>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {rules.map((rule) => (
              <FintechCard key={rule.id} className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                        {rule.nome}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          rule.ativo
                            ? 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)]'
                            : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
                        }`}
                      >
                        {rule.ativo ? 'Ativa' : 'Pausada'}
                      </span>
                      {rule.usar_ia && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] px-2 py-0.5 text-[10.5px] font-semibold">
                          <Bot className="w-3 h-3" />
                          IA
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Gatilho: <strong className="text-[var(--crm-text)]">{TRIGGER_LABELS[rule.gatilho]}</strong> · Aguarda{' '}
                      <strong className="text-[var(--crm-text)]">{rule.atraso_horas}h</strong> ·{' '}
                      {TEMP_LABELS[rule.temperatura_alvo]}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleRuleMutation.mutate(rule)}
                      title={rule.ativo ? 'Pausar' : 'Ativar'}
                      className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] cursor-pointer"
                    >
                      {rule.ativo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      title="Editar"
                      className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRuleMutation.mutate(rule.id)}
                      title="Excluir"
                      className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-danger)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] p-3 text-[12.5px] text-[var(--crm-text)] whitespace-pre-line">
                  {rule.mensagem_template}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--crm-text-muted)]">
                  <span>
                    Janela de envio: {rule.horario_inicio} às {rule.horario_fim}
                  </span>
                  <span>
                    Dias:{' '}
                    {DAYS.filter((d) => (rule.dias_semana || []).includes(d.id))
                      .map((d) => d.label)
                      .join(', ')}
                  </span>
                </div>
              </FintechCard>
            ))}
          </div>
        )
      ) : (
        <FintechCard className="overflow-hidden">
          {queue.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <Send className="w-6 h-6 text-[var(--crm-text-subtle)] mx-auto" />
              <p className="text-[13.5px] font-medium text-[var(--crm-text)]">
                Nenhum envio na fila ainda
              </p>
              <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                Quando os gatilhos forem acionados pelo workflow de FollowUp do n8n, cada disparo aparecerá aqui.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]">
                    <th className="py-3 px-4 font-medium">Lead</th>
                    <th className="py-3 px-4 font-medium">Regra</th>
                    <th className="py-3 px-4 font-medium">Agendado</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--crm-border)]">
                  {queue.map((item) => (
                    <tr key={item.id} className="hover:bg-[var(--crm-surface-2)]/60">
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--crm-text)]">
                          {item.contacts?.nome || 'Lead'}
                        </p>
                        <p className="text-[11px] text-[var(--crm-text-muted)]">
                          {item.contacts?.telefone || ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[var(--crm-text-muted)]">
                        {item.follow_up_rules?.nome || 'Avulso'}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[var(--crm-text-muted)]">
                        {new Date(item.agendado_para).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            item.status === 'enviado'
                              ? 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)]'
                              : item.status === 'pendente'
                              ? 'bg-[var(--crm-warning-soft)] text-[var(--crm-warning-text)]'
                              : item.status === 'falha'
                              ? 'bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)]'
                              : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
                          }`}
                        >
                          {item.status}
                        </span>
                        {item.erro && (
                          <p className="text-[10.5px] text-[var(--crm-danger)] mt-0.5 max-w-[200px] truncate">
                            {item.erro}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {item.status === 'pendente' && (
                          <button
                            type="button"
                            onClick={() => updateQueueMutation.mutate({ id: item.id, status: 'cancelado' })}
                            className="px-2.5 py-1 rounded-lg border border-[var(--crm-border)] text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        )}
                        {(item.status === 'falha' || item.status === 'cancelado') && (
                          <button
                            type="button"
                            onClick={() => updateQueueMutation.mutate({ id: item.id, status: 'pendente' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--crm-border)] text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-accent-soft)] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reenviar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </FintechCard>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] shadow-2xl">
            <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between sticky top-0 bg-[var(--crm-surface)] z-10">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                {editing ? 'Editar regra de FollowUp' : 'Nova regra de FollowUp'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Nome da regra</label>
                <input
                  type="text"
                  value={form.nome}
                  onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                  placeholder="Ex.: Retomar lead frio em 24h"
                  className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Gatilho</label>
                  <select
                    value={form.gatilho}
                    onChange={(e) => setForm((f) => ({ ...f, gatilho: e.target.value as FollowUpTrigger }))}
                    className="w-full h-10 px-2.5 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12.5px] text-[var(--crm-text)] focus:outline-none"
                  >
                    <option value="sem_resposta">Sem resposta</option>
                    <option value="esfriou">Lead esfriou</option>
                    <option value="reuniao_desmarcada">Reunião desmarcada</option>
                    <option value="pos_atendimento">Pós-atendimento</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Atraso (horas)</label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={form.atraso_horas}
                    onChange={(e) => setForm((f) => ({ ...f, atraso_horas: Number(e.target.value) || 1 }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Temperatura</label>
                  <select
                    value={form.temperatura_alvo}
                    onChange={(e) => setForm((f) => ({ ...f, temperatura_alvo: e.target.value as TempTarget }))}
                    className="w-full h-10 px-2.5 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12.5px] text-[var(--crm-text)] focus:outline-none"
                  >
                    <option value="todos">Todas</option>
                    <option value="frio">Frio</option>
                    <option value="morno">Morno</option>
                    <option value="quente">Quente</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">
                  Mensagem base (use {'{nome}'} para o primeiro nome)
                </label>
                <textarea
                  rows={3}
                  value={form.mensagem_template}
                  onChange={(e) => setForm((f) => ({ ...f, mensagem_template: e.target.value }))}
                  className="w-full p-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-2.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                      Personalizar mensagem com IA
                    </p>
                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                      A IA adapta o texto ao histórico real do lead antes do envio
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={form.usar_ia}
                    onChange={(e) => setForm((f) => ({ ...f, usar_ia: e.target.checked }))}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                </label>

                {form.usar_ia && (
                  <textarea
                    rows={2}
                    value={form.instrucao_ia}
                    onChange={(e) => setForm((f) => ({ ...f, instrucao_ia: e.target.value }))}
                    placeholder="Instrução extra para a IA (tom, oferta, limite)..."
                    className="w-full p-2.5 rounded-lg bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[12px] text-[var(--crm-text)] focus:outline-none"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Início da janela</label>
                  <input
                    type="time"
                    value={form.horario_inicio}
                    onChange={(e) => setForm((f) => ({ ...f, horario_inicio: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Fim da janela</label>
                  <input
                    type="time"
                    value={form.horario_fim}
                    onChange={(e) => setForm((f) => ({ ...f, horario_fim: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Dias permitidos</label>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((day) => {
                    const active = form.dias_semana.includes(day.id)
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleDay(day.id)}
                        className={`px-3 py-1 rounded-full text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                        }`}
                      >
                        {day.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-[var(--crm-border)] flex items-center justify-end gap-2 sticky bottom-0 bg-[var(--crm-surface)]">
              <FintechButton variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton
                variant="contrast"
                onClick={() => saveRuleMutation.mutate()}
                disabled={saveRuleMutation.isPending}
              >
                {saveRuleMutation.isPending ? 'Salvando...' : editing ? 'Salvar regra' : 'Criar regra'}
              </FintechButton>
            </div>
          </div>
        </div>
      )}

      <div className="pt-6 border-t border-[var(--crm-border)]">
        <GrowthAutomationsPanel tenantId={currentTenant?.id} />
      </div>
    </div>
  )
}
