import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { format, isPast } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  type BadgeTone,
} from '@/components/ui/fintech'
import {
  Activity,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react'

type ActivityRow = Tables<'activities'> & {
  contact?: { id: string; nome: string | null; telefone: string | null } | null
}
type ContactLite = { id: string; nome: string | null; telefone: string | null }
type StatusTab = 'todas' | 'pendentes' | 'concluidas'

const TYPE_META: Record<string, { label: string; tone: BadgeTone }> = {
  tarefa: { label: 'Tarefa', tone: 'info' },
  follow_up: { label: 'Follow-up', tone: 'warning' },
  whatsapp: { label: 'WhatsApp', tone: 'success' },
  reuniao: { label: 'Reunião', tone: 'info' },
  ligacao: { label: 'Contato', tone: 'neutral' },
  nota: { label: 'Nota', tone: 'neutral' },
}

function ActivitiesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando atividades">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-lg" />
      </div>
      <SkeletonBlock className="h-16 rounded-2xl" />
      <SkeletonBlock className="h-72 rounded-2xl" />
    </div>
  )
}

export function ActivitiesPage() {
  const { user } = useAuth()
  const { currentTenant, canManageWorkspace } = useTenant()

  const [items, setItems] = useState<ActivityRow[]>([])
  const [contacts, setContacts] = useState<ContactLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [tab, setTab] = useState<StatusTab>('todas')
  const [typeFilter, setTypeFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [activityType, setActivityType] = useState('tarefa')
  const [contactId, setContactId] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [saving, setSaving] = useState(false)

  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [aRes, cRes] = await Promise.all([
        supabase
          .from('activities')
          .select('*, contact:contacts(id, nome, telefone)')
          .eq('tenant_id', currentTenant.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('contacts')
          .select('id, nome, telefone')
          .eq('tenant_id', currentTenant.id)
          .order('nome', { ascending: true })
          .limit(200),
      ])
      if (aRes.error) throw aRes.error
      if (cRes.error) throw cRes.error
      setItems((aRes.data || []) as unknown as ActivityRow[])
      setContacts(cRes.data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar atividades.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (tab === 'pendentes' && item.completed) return false
      if (tab === 'concluidas' && !item.completed) return false
      if (typeFilter !== 'all' && item.activity_type !== typeFilter) return false
      if (!q) return true
      return (
        (item.title || '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.contact?.nome || '').toLowerCase().includes(q)
      )
    })
  }, [items, tab, typeFilter, search])

  const handleToggleComplete = async (item: ActivityRow) => {
    if (!currentTenant) return
    const next = !item.completed
    setItems((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, completed: next } : a))
    )
    const { error: uErr } = await supabase
      .from('activities')
      .update({ completed: next, completed_at: next ? new Date().toISOString() : null })
      .eq('id', item.id)
      .eq('tenant_id', currentTenant.id)
    if (uErr) {
      setItems((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, completed: !next } : a))
      )
      toast.error('Erro ao atualizar atividade.')
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !description.trim()) return
    if (!currentTenant.organization_id) {
      toast.error('Workspace sem organização vinculada.')
      return
    }
    setSaving(true)
    try {
      const { error: insErr } = await supabase.from('activities').insert({
        tenant_id: currentTenant.id,
        organization_id: currentTenant.organization_id,
        user_id: user?.id ?? null,
        contact_id: contactId || null,
        activity_type: activityType,
        title: title.trim() || null,
        description: description.trim(),
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      })
      if (insErr) throw insErr
      toast.success('Atividade registrada.')
      setTitle('')
      setDescription('')
      setActivityType('tarefa')
      setContactId('')
      setDueAt('')
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar atividade.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!currentTenant || !canManageWorkspace) return
    const { error: dErr } = await supabase
      .from('activities')
      .delete()
      .eq('id', id)
      .eq('tenant_id', currentTenant.id)
    if (dErr) {
      toast.error('Erro ao excluir atividade.')
      return
    }
    setItems((prev) => prev.filter((a) => a.id !== id))
    toast.success('Atividade removida.')
  }

  if (loading) return <ActivitiesSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Activities"
        subtitle="Linha do tempo de tarefas, follow-ups e interações com seus leads"
        actions={
          <FintechButton variant="contrast" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>Nova atividade</span>
          </FintechButton>
        }
      />

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadData()} />
      ) : (
        <>
          <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar atividade ou lead..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              >
                <option value="all">Todos os tipos</option>
                {Object.entries(TYPE_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <SegmentedControl
              options={[
                { value: 'todas' as const, label: 'Todas' },
                { value: 'pendentes' as const, label: 'Pendentes' },
                { value: 'concluidas' as const, label: 'Concluídas' },
              ]}
              value={tab}
              onChange={setTab}
            />
          </FintechCard>

          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={Activity}
              title="Nenhuma atividade encontrada"
              description="Crie uma tarefa ou registre um follow-up vinculado a um lead para não perder nenhuma oportunidade."
              action={
                <FintechButton variant="contrast" onClick={() => setModalOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Registrar atividade</span>
                </FintechButton>
              }
            />
          ) : (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="divide-y divide-[var(--crm-border)]">
                {filtered.map((item) => {
                  const meta = TYPE_META[item.activity_type] || {
                    label: item.activity_type,
                    tone: 'neutral' as BadgeTone,
                  }
                  const overdue = Boolean(item.due_at && !item.completed && isPast(new Date(item.due_at)))

                  return (
                    <div
                      key={item.id}
                      className="px-5 py-4 flex items-start justify-between gap-4 hover:bg-[var(--crm-surface-2)]/50 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleComplete(item)}
                          aria-label={item.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
                          className="mt-0.5 text-[var(--crm-text-subtle)] hover:text-[#40C4AA] cursor-pointer transition-colors"
                        >
                          {item.completed ? (
                            <CheckCircle2 className="w-5 h-5 text-[#40C4AA]" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p
                              className={`text-[14px] font-semibold ${
                                item.completed
                                  ? 'line-through text-[var(--crm-text-subtle)]'
                                  : 'text-[var(--crm-text)]'
                              }`}
                            >
                              {item.title || meta.label}
                            </p>
                            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                            {overdue && <StatusBadge tone="danger">Atrasada</StatusBadge>}
                          </div>
                          <p className="text-[13px] text-[var(--crm-text-muted)]">
                            {item.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--crm-text-subtle)]">
                            {item.contact && (
                              <span className="inline-flex items-center gap-1">
                                <User className="w-3.5 h-3.5" />
                                {item.contact.nome || item.contact.telefone || 'Lead'}
                              </span>
                            )}
                            {item.due_at && (
                              <span className={`inline-flex items-center gap-1 tabular-nums ${overdue ? 'text-[var(--crm-danger-text)]' : ''}`}>
                                <Clock className="w-3.5 h-3.5" />
                                Prazo: {format(new Date(item.due_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                              </span>
                            )}
                            <span className="tabular-nums">
                              Criada em {format(new Date(item.created_at), "dd 'de' MMM, HH:mm", { locale: ptBR })}
                            </span>
                          </div>
                        </div>
                      </div>

                      {canManageWorkspace && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          aria-label="Excluir atividade"
                          className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </FintechCard>
          )}
        </>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">Nova atividade</h2>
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
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Tipo</label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    {Object.entries(TYPE_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Prazo</label>
                  <input
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Título</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Retornar proposta comercial"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Lead vinculado</label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="">Nenhum</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome || c.telefone || c.id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Descrição</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalhes da tarefa ou interação..."
                  className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Salvar
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default ActivitiesPage
