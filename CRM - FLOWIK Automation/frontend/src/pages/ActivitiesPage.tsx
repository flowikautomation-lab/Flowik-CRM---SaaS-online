import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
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
} from '@/components/ui/fintech'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  HelpCircle,
  MessageSquare,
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
type FilterTab = 'pendentes' | 'ajuda' | 'nao_soube' | 'resolvidos'

function ActivitiesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando transbordos">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-40" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <SkeletonBlock className="h-10 w-40 rounded-lg" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBlock key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <SkeletonBlock className="h-16 rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBlock key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

function getHandoffKind(item: ActivityRow): 'ajuda' | 'nao_soube_responder' | 'manual' {
  if (
    item.transbordo_tipo === 'nao_soube_responder' ||
    item.activity_type === 'transbordo_duvida'
  ) {
    return 'nao_soube_responder'
  }
  if (item.transbordo_tipo === 'ajuda' || item.activity_type === 'transbordo_ajuda') {
    return 'ajuda'
  }
  return 'manual'
}

export function ActivitiesPage() {
  const { user } = useAuth()
  const { currentTenant, canManageWorkspace } = useTenant()
  const navigate = useNavigate()

  const [items, setItems] = useState<ActivityRow[]>([])
  const [contacts, setContacts] = useState<ContactLite[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [tab, setTab] = useState<FilterTab>('pendentes')
  const [search, setSearch] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [handoffType, setHandoffType] = useState<'ajuda' | 'nao_soube_responder'>('ajuda')
  const [contactId, setContactId] = useState('')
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
      setError(err instanceof Error ? err.message : 'Erro ao carregar transbordos.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Realtime updates when AI triggers a new handoff card
  useEffect(() => {
    if (!currentTenant) return
    const channel = supabase
      .channel(`activities-handoff-${currentTenant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'activities',
          filter: `tenant_id=eq.${currentTenant.id}`,
        },
        (payload) => {
          void loadData()
          if (payload.eventType === 'INSERT') {
            const row = payload.new as ActivityRow
            const kind = getHandoffKind(row)
            if (kind === 'nao_soube_responder') {
              toast.warning(row.title || 'A IA não soube responder uma dúvida.')
            } else if (kind === 'ajuda') {
              toast.info(row.title || 'A IA solicitou ajuda humana.')
            }
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.id, loadData])

  const counts = useMemo(() => {
    const pending = items.filter((i) => !i.completed)
    return {
      pendentes: pending.length,
      ajuda: pending.filter((i) => getHandoffKind(i) === 'ajuda').length,
      naoSoube: pending.filter((i) => getHandoffKind(i) === 'nao_soube_responder').length,
      resolvidos: items.filter((i) => i.completed).length,
    }
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      const kind = getHandoffKind(item)
      if (tab === 'pendentes' && item.completed) return false
      if (tab === 'ajuda' && (item.completed || kind !== 'ajuda')) return false
      if (tab === 'nao_soube' && (item.completed || kind !== 'nao_soube_responder')) return false
      if (tab === 'resolvidos' && !item.completed) return false
      if (!q) return true
      return (
        (item.title || '').toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.pergunta_lead || '').toLowerCase().includes(q) ||
        (item.contact?.nome || '').toLowerCase().includes(q)
      )
    })
  }, [items, tab, search])

  const handleResolve = async (item: ActivityRow, resumeAi: boolean) => {
    if (!currentTenant) return
    const nowIso = new Date().toISOString()
    const { error: uErr } = await supabase
      .from('activities')
      .update({ completed: true, completed_at: nowIso, resolvido_em: nowIso })
      .eq('id', item.id)
      .eq('tenant_id', currentTenant.id)

    if (uErr) {
      toast.error('Erro ao marcar transbordo como resolvido.')
      return
    }

    if (resumeAi && item.contact_id) {
      await supabase
        .from('contacts')
        .update({ ia_pausada: false })
        .eq('id', item.contact_id)
        .eq('tenant_id', currentTenant.id)
    }

    setItems((prev) =>
      prev.map((a) =>
        a.id === item.id
          ? { ...a, completed: true, completed_at: nowIso, resolvido_em: nowIso }
          : a
      )
    )
    toast.success(
      resumeAi
        ? 'Transbordo resolvido e IA retomada para este contato.'
        : 'Transbordo marcado como resolvido.'
    )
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
      const activityType =
        handoffType === 'nao_soube_responder' ? 'transbordo_duvida' : 'transbordo_ajuda'
      const { error: insErr } = await supabase.from('activities').insert({
        tenant_id: currentTenant.id,
        organization_id: currentTenant.organization_id,
        user_id: user?.id ?? null,
        contact_id: contactId || null,
        activity_type: activityType,
        transbordo_tipo: handoffType,
        title:
          title.trim() ||
          (handoffType === 'nao_soube_responder'
            ? 'IA não soube responder'
            : 'IA precisa de ajuda humana'),
        description: description.trim(),
        pergunta_lead: handoffType === 'nao_soube_responder' ? description.trim() : null,
        completed: false,
      })
      if (insErr) throw insErr
      toast.success('Card de transbordo criado.')
      setTitle('')
      setDescription('')
      setHandoffType('ajuda')
      setContactId('')
      setModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar card.')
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
      toast.error('Erro ao excluir card.')
      return
    }
    setItems((prev) => prev.filter((a) => a.id !== id))
    toast.success('Card removido.')
  }

  if (loading) return <ActivitiesSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Activities"
        subtitle="Central de transbordo humano — leads em que a IA precisa de ajuda ou não soube responder"
        actions={
          <FintechButton variant="contrast" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>Novo transbordo</span>
          </FintechButton>
        }
      />

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadData()} />
      ) : (
        <>
          {/* KPIs + legenda de cores */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <FintechCard className="space-y-1">
              <p className="text-[12px] text-[var(--crm-text-muted)]">Aguardando humano</p>
              <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                {counts.pendentes}
              </p>
            </FintechCard>

            <div className="rounded-2xl border border-[rgba(217,130,24,0.45)] bg-[rgba(217,130,24,0.08)] p-5 space-y-1">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#F59E0B]">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>IA precisa de ajuda</span>
              </div>
              <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                {counts.ajuda}
              </p>
            </div>

            <div className="rounded-2xl border border-[rgba(168,85,247,0.45)] bg-[rgba(168,85,247,0.08)] p-5 space-y-1">
              <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#C084FC]">
                <HelpCircle className="w-3.5 h-3.5" />
                <span>IA não soube responder</span>
              </div>
              <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                {counts.naoSoube}
              </p>
            </div>

            <FintechCard className="space-y-1">
              <p className="text-[12px] text-[var(--crm-text-muted)]">Resolvidos</p>
              <p className="text-[28px] font-semibold text-[#40C4AA] tabular-nums">
                {counts.resolvidos}
              </p>
            </FintechCard>
          </div>

          <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por lead, dúvida ou motivo..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>

            <SegmentedControl
              options={[
                { value: 'pendentes' as const, label: `Pendentes (${counts.pendentes})` },
                { value: 'ajuda' as const, label: `Ajuda (${counts.ajuda})` },
                { value: 'nao_soube' as const, label: `Dúvidas (${counts.naoSoube})` },
                { value: 'resolvidos' as const, label: `Resolvidos (${counts.resolvidos})` },
              ]}
              value={tab}
              onChange={setTab}
            />
          </FintechCard>

          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={CheckCircle2}
              title="Nenhum transbordo nesta fila"
              description="Quando o agente de IA precisar de apoio humano ou não souber responder uma pergunta de um lead, o card aparecerá automaticamente aqui colorido por tipo."
              action={
                <FintechButton variant="secondary" onClick={() => setModalOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Registrar transbordo manual</span>
                </FintechButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filtered.map((item) => {
                const kind = getHandoffKind(item)
                const cardStyle =
                  kind === 'nao_soube_responder'
                    ? 'border-[rgba(168,85,247,0.45)] border-l-4 border-l-[#A855F7] bg-[rgba(168,85,247,0.08)]'
                    : kind === 'ajuda'
                      ? 'border-[rgba(217,130,24,0.45)] border-l-4 border-l-[#F59E0B] bg-[rgba(217,130,24,0.08)]'
                      : 'border-[var(--crm-border)] bg-[var(--crm-surface)]'

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${cardStyle}`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {kind === 'nao_soube_responder' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[rgba(168,85,247,0.2)] text-[#E9D5FF] border border-[rgba(168,85,247,0.4)]">
                                <HelpCircle className="w-3 h-3" />
                                IA não soube responder
                              </span>
                            ) : kind === 'ajuda' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[rgba(217,130,24,0.2)] text-[#FDE68A] border border-[rgba(217,130,24,0.4)]">
                                <AlertTriangle className="w-3 h-3" />
                                IA precisa de ajuda
                              </span>
                            ) : (
                              <StatusBadge tone="neutral">Atividade</StatusBadge>
                            )}
                            {item.completed && <StatusBadge tone="success">Resolvido</StatusBadge>}
                          </div>
                          <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                            {item.title || 'Atendimento pendente'}
                          </h3>
                        </div>

                        {canManageWorkspace && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            aria-label="Excluir card"
                            className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {item.contact && (
                        <div className="flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                          <User className="w-3.5 h-3.5" />
                          <span className="font-medium text-[var(--crm-text)]">
                            {item.contact.nome || item.contact.telefone || 'Contato'}
                          </span>
                          {item.contact.telefone && (
                            <span className="tabular-nums">· {item.contact.telefone}</span>
                          )}
                        </div>
                      )}

                      {item.pergunta_lead && (
                        <div className="rounded-xl bg-black/20 border border-[var(--crm-border)] p-3 space-y-1">
                          <p className="text-[11px] font-medium text-[var(--crm-text-subtle)]">
                            Pergunta do lead:
                          </p>
                          <p className="text-[13px] text-[var(--crm-text)] whitespace-pre-wrap">
                            {item.pergunta_lead}
                          </p>
                        </div>
                      )}

                      <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                        {item.motivo_ia || item.description}
                      </p>

                      <p className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums">
                        {format(new Date(item.created_at), "dd 'de' MMM 'às' HH:mm", { locale: ptBR })}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--crm-border)]">
                      {item.contact_id && (
                        <FintechButton
                          variant="contrast"
                          size="sm"
                          onClick={() => navigate(`/inbox?contato=${item.contact_id}`)}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Assumir no Inbox</span>
                        </FintechButton>
                      )}
                      {!item.completed && (
                        <>
                          {item.contact_id && (
                            <FintechButton
                              variant="secondary"
                              size="sm"
                              onClick={() => void handleResolve(item, true)}
                            >
                              <Bot className="w-3.5 h-3.5" />
                              <span>Resolver e retomar IA</span>
                            </FintechButton>
                          )}
                          <FintechButton
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleResolve(item, false)}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Marcar resolvido</span>
                          </FintechButton>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreate(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
                Novo card de transbordo
              </h2>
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
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Tipo de transbordo
                </label>
                <select
                  value={handoffType}
                  onChange={(e) =>
                    setHandoffType(e.target.value as 'ajuda' | 'nao_soube_responder')
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="ajuda">IA precisa de ajuda (âmbar)</option>
                  <option value="nao_soube_responder">IA não soube responder (roxo)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Lead vinculado (opcional)
                </label>
                <select
                  value={contactId}
                  onChange={(e) => setContactId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="">Sem vínculo</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome || c.telefone || c.id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Título</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Cliente pediu desconto especial"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Descrição / pergunta do lead
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descreva o motivo do transbordo..."
                  className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Criar card
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default ActivitiesPage
