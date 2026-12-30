import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from 'date-fns'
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
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  type BadgeTone,
} from '@/components/ui/fintech'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Link2,
  MessageSquare,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react'

const BookingLinksModal = lazy(() =>
  import('@/components/agenda/BookingLinksModal').then((m) => ({ default: m.BookingLinksModal }))
)

type Appointment = Tables<'appointments'> & {
  meeting_url?: string | null
  appointment_type?: string | null
}
type Contact = Tables<'contacts'>

const STATUS_META: Record<Appointment['status'], { label: string; tone: BadgeTone; pill: string }> = {
  agendado: {
    label: 'Agendado',
    tone: 'info',
    pill: 'bg-[var(--crm-sky-soft)] text-[var(--crm-sky-text)] border-[rgba(16,106,151,0.28)]',
  },
  confirmado: {
    label: 'Confirmado',
    tone: 'success',
    pill: 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] border-[rgba(40,127,110,0.28)]',
  },
  cancelado: {
    label: 'Cancelado',
    tone: 'danger',
    pill: 'bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] border-[rgba(223,28,65,0.3)] line-through',
  },
  concluido: {
    label: 'Concluído',
    tone: 'neutral',
    pill: 'bg-[var(--crm-surface-3)] text-[var(--crm-text-muted)] border-[var(--crm-border)]',
  },
  faltou: {
    label: 'Faltou',
    tone: 'warning',
    pill: 'bg-[var(--crm-warning-soft)] text-[var(--crm-warning-text)] border-[rgba(217,130,24,0.28)]',
  },
}

function AgendaSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando agenda">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-32" />
          <SkeletonBlock className="h-[20px] w-72" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
        </div>
      </div>

      <FintechCard padding="p-4" className="flex items-center justify-between gap-4">
        <SkeletonBlock className="h-9 w-52 rounded-lg" />
        <SkeletonBlock className="h-9 w-56 rounded-lg" />
        <SkeletonBlock className="h-9 w-24 rounded-lg" />
      </FintechCard>

      <FintechCard padding="p-0 overflow-hidden">
        <div className="h-10 border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)]" />
        <div className="grid grid-cols-7 divide-x divide-y divide-[var(--crm-border)]">
          {Array.from({ length: 35 }).map((_, i) => (
            <div key={i} className="p-3 h-[104px] space-y-2">
              <SkeletonBlock className="h-4 w-6 rounded" />
              {i % 5 === 0 && <SkeletonBlock className="h-5 w-full rounded-md" />}
            </div>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}

export function AgendaPage() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [view, setView] = useState<'mes' | 'semana' | 'lista'>('mes')
  const [refDate, setRefDate] = useState(new Date())
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [bookingModalOpen, setBookingModalOpen] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [origemFilter, setOrigemFilter] = useState<'all' | 'ia' | 'humano'>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const [editing, setEditing] = useState<Partial<Appointment> | null>(null)
  const [saving, setSaving] = useState(false)
  const [googleCalConnected, setGoogleCalConnected] = useState<boolean | null>(null)
  const [googleCalEmail, setGoogleCalEmail] = useState<string | null>(null)
  const [syncingGoogle, setSyncingGoogle] = useState(false)

  const loadGoogleCalendarStatus = async () => {
    if (!currentTenant?.organization_id) return
    try {
      const res = await fetch('/api/integrations/channels', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'x-organization-id': currentTenant.organization_id },
      })
      if (!res.ok) return
      const data = (await res.json()) as {
        channels?: Array<{
          channel?: string
          status?: string
          publicConfig?: { connectedEmail?: string | null }
        }>
      }
      const gcal = (data.channels || []).find((c) => c.channel === 'google_calendar')
      setGoogleCalConnected(gcal?.status === 'connected')
      setGoogleCalEmail(
        typeof gcal?.publicConfig?.connectedEmail === 'string'
          ? gcal.publicConfig.connectedEmail
          : null
      )
    } catch {
      // ignore non-critical banner status errors
    }
  }

  const loadData = async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const [aRes, cRes] = await Promise.all([
        (supabase.from('appointments') as unknown as {
          select: (cols: string) => {
            eq: (c: string, v: string) => {
              order: (c2: string, opts: { ascending: boolean }) => Promise<{ data: Appointment[] | null; error: unknown }>
            }
          }
        })
          .select('id, tenant_id, contact_id, titulo, descricao, inicio, fim, status, origem, google_event_id, meeting_url, appointment_type, criado_em, atualizado_em')
          .eq('tenant_id', currentTenant.id)
          .order('inicio', { ascending: true }),
        supabase
          .from('contacts')
          .select('id, nome, telefone')
          .eq('tenant_id', currentTenant.id)
          .order('nome', { ascending: true }),
      ])
      if (aRes.error) throw aRes.error
      if (cRes.error) throw cRes.error
      setAppointments((aRes.data || []) as Appointment[])
      setContacts((cRes.data || []) as Contact[])
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar agenda.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
    void loadGoogleCalendarStatus()
  }, [currentTenant?.id, currentTenant?.organization_id])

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

  useEffect(() => {
    if (!currentTenant) return
    const channel = supabase
      .channel(`agenda-${currentTenant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `tenant_id=eq.${currentTenant.id}`,
        },
        (payload) => {
          void loadData()
          if (payload.eventType === 'INSERT') {
            const apt = payload.new as Appointment
            if (apt.origem === 'ia') {
              toast.info(`A IA agendou: ${apt.titulo}`)
            }
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.id])

  const filtered = useMemo(() => {
    return appointments.filter((a) => {
      if (origemFilter !== 'all' && a.origem !== origemFilter) return false
      if (statusFilter !== 'all' && a.status !== statusFilter) return false
      return true
    })
  }, [appointments, origemFilter, statusFilter])

  const days = useMemo(() => {
    if (view === 'semana') {
      return eachDayOfInterval({
        start: startOfWeek(refDate, { weekStartsOn: 0 }),
        end: endOfWeek(refDate, { weekStartsOn: 0 }),
      })
    }
    const start = startOfWeek(startOfMonth(refDate), { weekStartsOn: 0 })
    const end = endOfWeek(endOfMonth(refDate), { weekStartsOn: 0 })
    return eachDayOfInterval({ start, end })
  }, [refDate, view])

  const unsyncedCount = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000
    return appointments.filter(
      (a) =>
        !a.google_event_id &&
        (a.status === 'agendado' || a.status === 'confirmado') &&
        new Date(a.fim).getTime() >= cutoff
    ).length
  }, [appointments])

  const handleSyncGoogle = async () => {
    if (!currentTenant) return
    setSyncingGoogle(true)
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (currentTenant.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      const res = await fetch('/api/agenda/appointments/sync', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ tenant_id: currentTenant.id }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        connected?: boolean
        synced?: number
        failed?: number
        totalPending?: number
        lastError?: string | null
      }
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao sincronizar com o Google Calendar.')
      }
      if (data.connected === false) {
        setGoogleCalConnected(false)
        toast.warning(data.lastError || 'Google Calendar não está conectado. Reconecte em Integrações.')
        return
      }
      if ((data.synced || 0) > 0 && (data.failed || 0) === 0) {
        toast.success(
          `${data.synced} agendamento${data.synced === 1 ? '' : 's'} sincronizado${data.synced === 1 ? '' : 's'} com o Google Calendar.`
        )
      } else if ((data.failed || 0) > 0) {
        toast.warning(
          data.lastError ||
            `${data.synced || 0} sincronizado(s) e ${data.failed} com erro no Google Calendar.`
        )
      } else {
        toast.info('Todos os agendamentos ativos já estão sincronizados com o Google Calendar.')
      }
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao sincronizar com o Google Calendar.')
    } finally {
      setSyncingGoogle(false)
    }
  }

  const activeFilterCount = (origemFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !editing?.titulo || !editing.inicio || !editing.fim) return
    setSaving(true)
    try {
      const payload = {
        tenant_id: currentTenant.id,
        titulo: editing.titulo,
        descricao: editing.descricao || null,
        contact_id: editing.contact_id || null,
        inicio: new Date(editing.inicio).toISOString(),
        fim: new Date(editing.fim).toISOString(),
        status: editing.status || 'agendado',
        origem: editing.origem || 'humano',
      }
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (currentTenant.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      if (editing.id) {
        const res = await fetch('/api/agenda/appointments', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ ...payload, id: editing.id }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          googleSynced?: boolean
          googleError?: string | null
        }
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao atualizar agendamento.')
        }
        if (data.googleError) {
          toast.warning(`Agendamento atualizado no CRM, mas o Google Calendar avisou: ${data.googleError}`)
        } else {
          toast.success(
            data.googleSynced
              ? 'Agendamento atualizado e sincronizado com o Google Calendar.'
              : 'Agendamento atualizado.'
          )
        }
      } else {
        const res = await fetch('/api/agenda/appointments', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify(payload),
        })
        const data = (await res.json().catch(() => ({}))) as {
          error?: string
          googleSynced?: boolean
          syncedToGoogle?: boolean
          googleError?: string | null
        }
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao criar agendamento.')
        }
        if (data.googleError) {
          toast.warning(`Agendamento salvo no CRM, mas o Google Calendar avisou: ${data.googleError}`)
        } else {
          toast.success(
            data.googleSynced || data.syncedToGoogle
              ? 'Agendamento criado e sincronizado com o Google Calendar.'
              : 'Agendamento criado na agenda do CRM.'
          )
        }
      }
      setEditing(null)
      await loadData()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar agendamento.')
    } finally {
      setSaving(false)
    }
  }

  const openNewModal = (baseDate = new Date()) => {
    const start = new Date(baseDate)
    start.setHours(9, 0, 0, 0)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    setEditing({
      titulo: '',
      inicio: format(start, "yyyy-MM-dd'T'HH:mm"),
      fim: format(end, "yyyy-MM-dd'T'HH:mm"),
      status: 'agendado',
      origem: 'humano',
    })
  }

  if (loading) {
    return <AgendaSkeleton />
  }

  const timezone = currentTenant?.timezone || 'America/Sao_Paulo'

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Agenda"
        subtitle={`Compromissos e agendamentos do workspace · ${timezone}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {googleCalConnected === true ? (
              <>
                <StatusBadge tone="success" dot>
                  Google Calendar{googleCalEmail ? ` · ${googleCalEmail}` : ' conectado'}
                </StatusBadge>
                <FintechButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleSyncGoogle()}
                  disabled={syncingGoogle}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingGoogle ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingGoogle
                      ? 'Sincronizando...'
                      : unsyncedCount > 0
                        ? `Sincronizar Google (${unsyncedCount})`
                        : 'Sincronizar Google'}
                  </span>
                </FintechButton>
              </>
            ) : googleCalConnected === false ? (
              <FintechButton variant="secondary" size="sm" onClick={() => navigate('/integracoes')}>
                Conectar Google Calendar
              </FintechButton>
            ) : null}
            <FintechButton variant="secondary" size="sm" onClick={() => setBookingModalOpen(true)}>
              <Link2 className="w-3.5 h-3.5" />
              <span>Link público (/a/)</span>
            </FintechButton>
            <FintechButton variant="contrast" onClick={() => openNewModal()}>
              <Plus className="w-4 h-4" />
              <span>Novo agendamento</span>
            </FintechButton>
          </div>
        }
      />

      {loadError ? (
        <ErrorStateCard description={loadError} onRetry={() => void loadData()} />
      ) : (
        <>
          <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              options={[
                { value: 'mes' as const, label: 'Mês' },
                { value: 'semana' as const, label: 'Semana' },
                { value: 'lista' as const, label: 'Lista' },
              ]}
              value={view}
              onChange={setView}
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Período anterior"
                onClick={() =>
                  setRefDate(view === 'semana' ? subWeeks(refDate, 1) : subMonths(refDate, 1))
                }
                className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[14px] font-semibold text-[var(--crm-text)] min-w-[156px] text-center capitalize">
                {format(refDate, 'MMMM yyyy', { locale: ptBR })}
              </span>
              <button
                type="button"
                aria-label="Próximo período"
                onClick={() =>
                  setRefDate(view === 'semana' ? addWeeks(refDate, 1) : addMonths(refDate, 1))
                }
                className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <FintechButton variant="ghost" size="sm" onClick={() => setRefDate(new Date())}>
                Hoje
              </FintechButton>
            </div>

            <div className="relative" ref={filterRef}>
              <FintechButton
                variant="secondary"
                className="h-9"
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
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 space-y-3 shadow-xl z-30">
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Origem
                    </label>
                    <select
                      value={origemFilter}
                      onChange={(e) => setOrigemFilter(e.target.value as 'all' | 'ia' | 'humano')}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="all">Todas as origens</option>
                      <option value="ia">Criado por IA</option>
                      <option value="humano">Criado por humano</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Status
                    </label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="all">Todos os status</option>
                      <option value="agendado">Agendado</option>
                      <option value="confirmado">Confirmado</option>
                      <option value="concluido">Concluído</option>
                      <option value="cancelado">Cancelado</option>
                      <option value="faltou">Faltou</option>
                    </select>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <FintechButton
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setOrigemFilter('all')
                        setStatusFilter('all')
                        setFilterOpen(false)
                      }}
                    >
                      Limpar
                    </FintechButton>
                    <FintechButton variant="contrast" size="sm" onClick={() => setFilterOpen(false)}>
                      Aplicar
                    </FintechButton>
                  </div>
                </div>
              )}
            </div>
          </FintechCard>

          {view === 'lista' ? (
            filtered.length === 0 ? (
              <EmptyStateCard
                icon={CalendarIcon}
                title="Nenhum agendamento encontrado"
                description="Crie um novo compromisso ou ajuste os filtros para visualizar sua agenda."
                action={
                  <FintechButton variant="contrast" onClick={() => openNewModal()}>
                    <Plus className="w-4 h-4" />
                    <span>Novo agendamento</span>
                  </FintechButton>
                }
              />
            ) : (
              <FintechCard padding="p-0 overflow-hidden">
                <div className="divide-y divide-[var(--crm-border)]">
                  {filtered.map((apt) => {
                    const contact = contacts.find((c) => c.id === apt.contact_id)
                    const meta = STATUS_META[apt.status]
                    return (
                      <div
                        key={apt.id}
                        onClick={() =>
                          setEditing({
                            ...apt,
                            inicio: format(new Date(apt.inicio), "yyyy-MM-dd'T'HH:mm"),
                            fim: format(new Date(apt.fim), "yyyy-MM-dd'T'HH:mm"),
                          })
                        }
                        className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[var(--crm-surface-2)]/60 cursor-pointer transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                              {apt.titulo}
                            </span>
                            <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                            <StatusBadge tone={apt.origem === 'ia' ? 'info' : 'neutral'}>
                              {apt.origem === 'ia' ? 'IA' : 'Humano'}
                            </StatusBadge>
                            {apt.google_event_id ? (
                              <StatusBadge tone="success">Sincronizado no Google Calendar</StatusBadge>
                            ) : (
                              <StatusBadge tone="neutral">Apenas no CRM</StatusBadge>
                            )}
                          </div>
                          <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                            {format(new Date(apt.inicio), "dd/MM/yyyy 'às' HH:mm", {
                              locale: ptBR,
                            })}{' '}
                            – {format(new Date(apt.fim), 'HH:mm')}
                            {contact && ` · ${contact.nome || contact.telefone}`}
                          </p>
                        </div>

                        {contact && (
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              navigate(`/inbox?contato=${contact.id}`)
                            }}
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Ver conversa</span>
                          </FintechButton>
                        )}
                      </div>
                    )
                  })}
                </div>
              </FintechCard>
            )
          ) : (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className="grid grid-cols-7 border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-center py-2.5 text-[12px] font-medium text-[var(--crm-text-muted)]">
                    {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[var(--crm-border)]">
                    {days.map((day) => {
                      const dayApts = filtered.filter((a) => isSameDay(new Date(a.inicio), day))
                      const inMonth = isSameMonth(day, refDate)
                      const today = isToday(day)
                      return (
                        <div
                          key={day.toISOString()}
                          onDoubleClick={() => openNewModal(day)}
                          className={`p-2.5 min-h-[116px] space-y-1.5 transition-colors ${
                            !inMonth && view === 'mes'
                              ? 'bg-[var(--crm-bg)]/70'
                              : 'hover:bg-[var(--crm-surface-2)]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`text-[12px] font-medium tabular-nums inline-flex items-center justify-center ${
                                today
                                  ? 'w-6 h-6 rounded-full bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-semibold'
                                  : !inMonth && view === 'mes'
                                  ? 'text-[var(--crm-text-subtle)]'
                                  : 'text-[var(--crm-text-muted)]'
                              }`}
                            >
                              {format(day, 'd')}
                            </span>
                          </div>
                          <div className="space-y-1">
                            {dayApts.map((apt) => (
                              <button
                                key={apt.id}
                                type="button"
                                onClick={() =>
                                  setEditing({
                                    ...apt,
                                    inicio: format(new Date(apt.inicio), "yyyy-MM-dd'T'HH:mm"),
                                    fim: format(new Date(apt.fim), "yyyy-MM-dd'T'HH:mm"),
                                  })
                                }
                                className={`w-full text-left px-2 py-1 rounded-md border text-[11px] font-medium truncate cursor-pointer tabular-nums ${
                                  STATUS_META[apt.status].pill
                                }`}
                              >
                                {format(new Date(apt.inicio), 'HH:mm')} {apt.titulo}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            </FintechCard>
          )}
        </>
      )}

      {/* Modal Criar / Editar Agendamento */}
      {editing && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4 backdrop-blur-md">
          <form
            role="dialog"
            aria-modal="true"
            aria-label={editing.id ? 'Detalhes do agendamento' : 'Novo agendamento'}
            onSubmit={handleSave}
            className="w-full max-w-md bg-[var(--crm-surface)] rounded-2xl border border-[var(--crm-border)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  {editing.id ? 'Detalhes do agendamento' : 'Novo agendamento'}
                </h2>
                {editing.id && (
                  <StatusBadge tone={editing.google_event_id ? 'success' : 'neutral'}>
                    {editing.google_event_id ? 'Sincronizado no Google Calendar' : 'Apenas no CRM'}
                  </StatusBadge>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Fechar modal"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Título
                </label>
                <input
                  type="text"
                  required
                  value={editing.titulo || ''}
                  onChange={(e) => setEditing({ ...editing, titulo: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Contato vinculado
                </label>
                <div className="flex gap-2">
                  <select
                    value={editing.contact_id || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, contact_id: e.target.value || null })
                    }
                    className="flex-1 h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    <option value="">Sem contato</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome || c.telefone}
                      </option>
                    ))}
                  </select>
                  {editing.contact_id && (
                    <FintechButton
                      variant="secondary"
                      type="button"
                      onClick={() => navigate(`/inbox?contato=${editing.contact_id}`)}
                    >
                      Inbox
                    </FintechButton>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Início
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editing.inicio || ''}
                    onChange={(e) => setEditing({ ...editing, inicio: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Fim
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editing.fim || ''}
                    onChange={(e) => setEditing({ ...editing, fim: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Status
                </label>
                <select
                  value={editing.status || 'agendado'}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      status: e.target.value as Appointment['status'],
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="agendado">Agendado</option>
                  <option value="confirmado">Confirmado</option>
                  <option value="concluido">Concluído</option>
                  <option value="cancelado">Cancelado</option>
                  <option value="faltou">Faltou</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Descrição
                </label>
                <textarea
                  rows={2}
                  value={editing.descricao || ''}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                />
              </div>

              {(editing.meeting_url || editing.appointment_type === 'reuniao') && (
                <div className="rounded-xl border border-[var(--crm-accent)]/30 bg-[var(--crm-accent-soft)] p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--crm-accent)]">
                    <Video className="w-4 h-4 shrink-0" />
                    <span>Link da reunião</span>
                  </div>
                  {editing.meeting_url ? (
                    <div className="flex items-center gap-2">
                      <a
                        href={editing.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 truncate text-[12.5px] font-medium text-[var(--crm-text)] underline underline-offset-2"
                      >
                        {editing.meeting_url}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(editing.meeting_url || '')
                          toast.success('Link da reunião copiado!')
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12px] font-medium text-[var(--crm-text)] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </button>
                      <a
                        href={editing.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-2.5 rounded-lg bg-[var(--crm-accent)] text-white text-[12px] font-medium inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Entrar</span>
                      </a>
                    </div>
                  ) : (
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Nenhum link de vídeo salvo neste evento ainda.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--crm-border)]">
              <FintechButton variant="secondary" type="button" onClick={() => setEditing(null)}>
                Fechar
              </FintechButton>
              <FintechButton variant="contrast" type="submit" loading={saving}>
                Salvar
              </FintechButton>
            </div>
          </form>
        </div>
      )}
      {bookingModalOpen && (
        <Suspense fallback={null}>
          <BookingLinksModal
            orgId={currentTenant?.organization_id}
            onClose={() => setBookingModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  )
}
