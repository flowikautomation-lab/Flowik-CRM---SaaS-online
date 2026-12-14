import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Bot,
  UserCheck,
  MessageSquare,
  X,
  Clock,
} from 'lucide-react'

type Appointment = Tables<'appointments'>
type Contact = Tables<'contacts'>

const STATUS_COLORS: Record<Appointment['status'], string> = {
  agendado: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-200',
  confirmado: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-200',
  cancelado: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-200 line-through',
  concluido: 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300',
  faltou: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-200',
}

export function AgendaPage() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [view, setView] = useState<'mes' | 'semana' | 'lista'>('mes')
  const [refDate, setRefDate] = useState(new Date())
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [origemFilter, setOrigemFilter] = useState<'all' | 'ia' | 'humano'>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const [editing, setEditing] = useState<Partial<Appointment> | null>(null)
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    if (!currentTenant) return
    const [aRes, cRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('inicio', { ascending: true }),
      supabase
        .from('contacts')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('nome', { ascending: true }),
    ])
    if (aRes.data) setAppointments(aRes.data)
    if (cRes.data) setContacts(cRes.data)
  }

  useEffect(() => {
    loadData()
  }, [currentTenant?.id])

  // Realtime em appointments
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
          loadData()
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
      supabase.removeChannel(channel)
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
      if (editing.id) {
        const { error } = await supabase
          .from('appointments')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', currentTenant.id)
        if (error) throw error
        toast.success('Agendamento atualizado!')
      } else {
        const { error } = await supabase.from('appointments').insert(payload)
        if (error) throw error
        toast.success('Agendamento criado!')
      }
      setEditing(null)
      loadData()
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

  return (
    <div className="h-full flex flex-col overflow-hidden p-5 space-y-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight">
            Agenda
          </h1>
          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Fuso horário do workspace:{' '}
            <strong>{currentTenant?.timezone || 'America/Sao_Paulo'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] divide-x divide-[#D8E0EB] dark:divide-[#343C4A] overflow-hidden">
            {(['mes', 'semana', 'lista'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer transition-colors ${
                  view === v
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
                }`}
              >
                {v === 'mes' ? 'Mês' : v}
              </button>
            ))}
          </div>

          <button
            onClick={() => openNewModal()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Novo Agendamento
          </button>
        </div>
      </div>

      {/* Controles de navegação e filtros */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              setRefDate(view === 'semana' ? subWeeks(refDate, 1) : subMonths(refDate, 1))
            }
            className="p-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold min-w-[160px] text-center capitalize">
            {format(refDate, 'MMMM yyyy', { locale: ptBR })}
          </span>
          <button
            onClick={() =>
              setRefDate(view === 'semana' ? addWeeks(refDate, 1) : addMonths(refDate, 1))
            }
            className="p-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={origemFilter}
            onChange={(e) => setOrigemFilter(e.target.value as 'all' | 'ia' | 'humano')}
            className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
          >
            <option value="all">Origem: Todas</option>
            <option value="ia">Somente IA</option>
            <option value="humano">Somente Humano</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
          >
            <option value="all">Status: Todos</option>
            <option value="agendado">Agendado</option>
            <option value="confirmado">Confirmado</option>
            <option value="concluido">Concluído</option>
            <option value="cancelado">Cancelado</option>
            <option value="faltou">Faltou</option>
          </select>
        </div>
      </div>

      {/* Visualização */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] overflow-auto">
        {view === 'lista' ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                <CalendarIcon className="w-10 h-10 mx-auto mb-2 opacity-40" />
                Nenhum agendamento encontrado.
              </div>
            ) : (
              filtered.map((apt) => {
                const contact = contacts.find((c) => c.id === apt.contact_id)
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
                    className="p-4 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{apt.titulo}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                            STATUS_COLORS[apt.status]
                          }`}
                        >
                          {apt.status}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">
                          {apt.origem === 'ia' ? (
                            <Bot className="w-3 h-3" />
                          ) : (
                            <UserCheck className="w-3 h-3" />
                          )}
                          {apt.origem.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {format(new Date(apt.inicio), "dd/MM/yyyy 'às' HH:mm", {
                          locale: ptBR,
                        })}{' '}
                        - {format(new Date(apt.fim), 'HH:mm')}
                        {contact && ` • ${contact.nome || contact.telefone}`}
                      </p>
                    </div>
                    {contact && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          navigate(`/inbox?contato=${contact.id}`)
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Ver conversa
                      </button>
                    )}
                  </div>
                )
              })
            )}
          </div>
        ) : (
          <div className="h-full flex flex-col min-w-[700px]">
            <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-center py-2 text-xs font-bold text-slate-500">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
            <div className="flex-1 grid grid-cols-7 auto-rows-fr divide-x divide-y divide-slate-100 dark:divide-slate-800">
              {days.map((day) => {
                const dayApts = filtered.filter((a) =>
                  isSameDay(new Date(a.inicio), day)
                )
                const inMonth = isSameMonth(day, refDate)
                return (
                  <div
                    key={day.toISOString()}
                    onDoubleClick={() => openNewModal(day)}
                    className={`p-2 min-h-[100px] space-y-1 ${
                      !inMonth && view === 'mes' ? 'bg-slate-50/60 dark:bg-slate-950/40 opacity-60' : ''
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      {format(day, 'd')}
                    </div>
                    <div className="space-y-1">
                      {dayApts.map((apt) => (
                        <button
                          key={apt.id}
                          onClick={() =>
                            setEditing({
                              ...apt,
                              inicio: format(new Date(apt.inicio), "yyyy-MM-dd'T'HH:mm"),
                              fim: format(new Date(apt.fim), "yyyy-MM-dd'T'HH:mm"),
                            })
                          }
                          className={`w-full text-left px-2 py-1 rounded-md border text-[10px] font-semibold truncate cursor-pointer ${
                            STATUS_COLORS[apt.status]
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
        )}
      </div>

      {/* Modal Criar/Editar Agendamento */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">
                {editing.id ? 'Detalhes do Agendamento' : 'Novo Agendamento'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Título *</label>
                <input
                  type="text"
                  required
                  value={editing.titulo || ''}
                  onChange={(e) => setEditing({ ...editing, titulo: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Contato vinculado</label>
                <div className="flex gap-2">
                  <select
                    value={editing.contact_id || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, contact_id: e.target.value || null })
                    }
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">Sem contato</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome || c.telefone}
                      </option>
                    ))}
                  </select>
                  {editing.contact_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/inbox?contato=${editing.contact_id}`)}
                      className="px-3 py-2 rounded-xl bg-blue-50 text-blue-800 text-xs font-semibold cursor-pointer"
                    >
                      Inbox
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Início *</label>
                  <input
                    type="datetime-local"
                    required
                    value={editing.inicio || ''}
                    onChange={(e) => setEditing({ ...editing, inicio: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Fim *</label>
                  <input
                    type="datetime-local"
                    required
                    value={editing.fim || ''}
                    onChange={(e) => setEditing({ ...editing, fim: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Status</label>
                <select
                  value={editing.status || 'agendado'}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      status: e.target.value as Appointment['status'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="agendado">Agendado</option>
                  <option value="confirmado">Confirmado</option>
                  <option value="concluido">Concluído</option>
                  <option value="cancelado">Cancelado</option>
                  <option value="faltou">Faltou</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Descrição</label>
                <textarea
                  rows={2}
                  value={editing.descricao || ''}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
