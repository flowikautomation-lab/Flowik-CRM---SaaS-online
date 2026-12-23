import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import { FintechButton, FintechCard, PageHeader } from '@/components/ui/fintech'

// New table added in migration 202612230001 not yet in generated database.ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

export type ReminderColor = 'amarelo' | 'azul' | 'verde' | 'rosa' | 'roxo' | 'laranja'
export type ReminderTipo = 'reuniao' | 'remarcacao' | 'cancelamento' | 'followup' | 'geral'
export type ReminderOrigem = 'manual' | 'ia' | 'sistema'

export interface ReminderRow {
  id: string
  tenant_id: string
  contact_id: string | null
  appointment_id: string | null
  titulo: string
  conteudo: string | null
  cor: ReminderColor
  lembrar_em: string | null
  origem: ReminderOrigem
  tipo: ReminderTipo
  concluido: boolean
  criado_em: string
}

const COLOR_STYLES: Record<
  ReminderColor,
  { label: string; swatch: string; lightBg: string; lightBorder: string; darkBg: string; darkBorder: string; accent: string }
> = {
  amarelo: {
    label: 'Amarelo',
    swatch: '#FACC15',
    lightBg: '#FEF9C3',
    lightBorder: '#FDE047',
    darkBg: 'rgba(250, 204, 21, 0.14)',
    darkBorder: 'rgba(250, 204, 21, 0.35)',
    accent: '#CA8A04',
  },
  azul: {
    label: 'Azul',
    swatch: '#3B82F6',
    lightBg: '#DBEAFE',
    lightBorder: '#93C5FD',
    darkBg: 'rgba(59, 130, 246, 0.15)',
    darkBorder: 'rgba(59, 130, 246, 0.38)',
    accent: '#2563EB',
  },
  verde: {
    label: 'Verde',
    swatch: '#10B981',
    lightBg: '#D1FAE5',
    lightBorder: '#6EE7B7',
    darkBg: 'rgba(16, 185, 129, 0.14)',
    darkBorder: 'rgba(16, 185, 129, 0.35)',
    accent: '#059669',
  },
  rosa: {
    label: 'Rosa',
    swatch: '#F43F5E',
    lightBg: '#FFE4E6',
    lightBorder: '#FDA4AF',
    darkBg: 'rgba(244, 63, 94, 0.15)',
    darkBorder: 'rgba(244, 63, 94, 0.38)',
    accent: '#E11D48',
  },
  roxo: {
    label: 'Roxo',
    swatch: '#8B5CF6',
    lightBg: '#EDE9FE',
    lightBorder: '#C4B5FD',
    darkBg: 'rgba(139, 92, 246, 0.15)',
    darkBorder: 'rgba(139, 92, 246, 0.38)',
    accent: '#7C3AED',
  },
  laranja: {
    label: 'Laranja',
    swatch: '#F97316',
    lightBg: '#FFEDD5',
    lightBorder: '#FDBA74',
    darkBg: 'rgba(249, 115, 22, 0.15)',
    darkBorder: 'rgba(249, 115, 22, 0.38)',
    accent: '#EA580C',
  },
}

const TIPO_LABELS: Record<ReminderTipo, string> = {
  reuniao: 'Reunião',
  remarcacao: 'Remarcação',
  cancelamento: 'Cancelamento',
  followup: 'FollowUp',
  geral: 'Nota',
}

type FilterKey = 'todos' | 'pendentes' | 'concluidos' | 'reuniao' | 'automaticos'

const EMPTY_FORM = {
  titulo: '',
  conteudo: '',
  cor: 'amarelo' as ReminderColor,
  tipo: 'geral' as ReminderTipo,
  lembrar_em: '',
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function LembretesPage() {
  const { currentTenant } = useTenant()
  const { user } = useAuth()
  const { theme } = useTheme()
  const queryClient = useQueryClient()
  const tenantId = currentTenant?.id

  const [filter, setFilter] = useState<FilterKey>('todos')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ReminderRow | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)

  const remindersQuery = useQuery<ReminderRow[]>({
    queryKey: ['reminders', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('reminders')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('concluido', { ascending: true })
        .order('lembrar_em', { ascending: true, nullsFirst: false })
        .order('criado_em', { ascending: false })
      if (error) throw error
      return (data || []) as ReminderRow[]
    },
  })

  // Realtime sync for automatic reminders from meetings or AI agents
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`reminders-${tenantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reminders', filter: `tenant_id=eq.${tenantId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId, queryClient])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!tenantId) throw new Error('Workspace não encontrado.')
      if (!form.titulo.trim()) throw new Error('Informe um título para o lembrete.')
      const payload = {
        titulo: form.titulo.trim(),
        conteudo: form.conteudo.trim() || null,
        cor: form.cor,
        tipo: form.tipo,
        lembrar_em: form.lembrar_em ? new Date(form.lembrar_em).toISOString() : null,
      }
      if (editing) {
        const { error } = await db
          .from('reminders')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
      } else {
        const { error } = await db.from('reminders').insert({
          ...payload,
          tenant_id: tenantId,
          origem: 'manual',
          criado_por: user?.id ?? null,
        })
        if (error) throw error
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Lembrete atualizado!' : 'Lembrete criado!')
      setModalOpen(false)
      setEditing(null)
      setForm(EMPTY_FORM)
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Não foi possível salvar o lembrete.')
    },
  })

  const toggleDoneMutation = useMutation({
    mutationFn: async (item: ReminderRow) => {
      if (!tenantId) return
      const { error } = await db
        .from('reminders')
        .update({ concluido: !item.concluido })
        .eq('id', item.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao atualizar lembrete.'),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!tenantId) return
      const { error } = await db
        .from('reminders')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Lembrete excluído.')
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao excluir lembrete.'),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (item: ReminderRow) => {
    setEditing(item)
    setForm({
      titulo: item.titulo,
      conteudo: item.conteudo || '',
      cor: item.cor || 'amarelo',
      tipo: item.tipo || 'geral',
      lembrar_em: toLocalDateTimeInput(item.lembrar_em),
    })
    setModalOpen(true)
  }

  const items = remindersQuery.data || []

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (filter === 'pendentes' && item.concluido) return false
      if (filter === 'concluidos' && !item.concluido) return false
      if (
        filter === 'reuniao' &&
        item.tipo !== 'reuniao' &&
        item.tipo !== 'remarcacao' &&
        item.tipo !== 'cancelamento'
      ) {
        return false
      }
      if (filter === 'automaticos' && item.origem === 'manual') return false
      if (q) {
        const hay = `${item.titulo} ${item.conteudo || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, filter, search])

  const counts = useMemo(() => {
    const pendentes = items.filter((i) => !i.concluido).length
    const concluidos = items.filter((i) => i.concluido).length
    const automaticos = items.filter((i) => i.origem !== 'manual').length
    return { total: items.length, pendentes, concluidos, automaticos }
  }, [items])

  const filterTabs: Array<{ key: FilterKey; label: string }> = [
    { key: 'todos', label: `Todos (${counts.total})` },
    { key: 'pendentes', label: `Pendentes (${counts.pendentes})` },
    { key: 'concluidos', label: `Concluídos (${counts.concluidos})` },
    { key: 'reuniao', label: 'Reuniões' },
    { key: 'automaticos', label: `IA / Automáticos (${counts.automaticos})` },
  ]

  return (
    <div className="p-5 sm:p-8 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Lembretes"
        subtitle="Post-its rápidos criados manualmente ou gerados automaticamente pela agenda e pelo agente de IA"
        actions={
          <FintechButton variant="contrast" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Novo lembrete</span>
          </FintechButton>
        }
      />

      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total de notas', value: counts.total, icon: StickyNote, tone: 'text-[var(--crm-accent)]' },
          { label: 'Pendentes', value: counts.pendentes, icon: Clock, tone: 'text-[var(--crm-warning)]' },
          { label: 'Concluídos', value: counts.concluidos, icon: CheckCircle2, tone: 'text-[var(--crm-success)]' },
          { label: 'Criados pela IA', value: counts.automaticos, icon: Bot, tone: 'text-[var(--crm-purple)]' },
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

      {/* Filters & search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = filter === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                    : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar lembretes..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
          />
        </div>
      </div>

      {/* Error banner */}
      {remindersQuery.isError && (
        <FintechCard className="p-4 border-[var(--crm-warning-border)] bg-[var(--crm-warning-soft)] text-[13px] text-[var(--crm-warning-text)]">
          Não foi possível carregar os lembretes agora. Verifique se a migration mais recente foi aplicada no Supabase.
        </FintechCard>
      )}

      {/* Post-it grid */}
      {remindersQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl crm-skeleton border border-[var(--crm-border)]" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <FintechCard className="py-14 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center mx-auto text-[var(--crm-text-muted)]">
            <StickyNote className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Nenhum lembrete por aqui
            </h3>
            <p className="text-[13px] text-[var(--crm-text-muted)] max-w-md mx-auto">
              Crie um post-it manual ou agende uma reunião na Agenda para que os cards automáticos apareçam aqui.
            </p>
          </div>
          <FintechButton variant="contrast" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Criar primeiro lembrete</span>
          </FintechButton>
        </FintechCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const style = COLOR_STYLES[item.cor] || COLOR_STYLES.amarelo
            const isDark = theme === 'dark'
            return (
              <div
                key={item.id}
                style={{
                  backgroundColor: isDark ? style.darkBg : style.lightBg,
                  borderColor: isDark ? style.darkBorder : style.lightBorder,
                }}
                className={`group relative rounded-2xl border p-4 flex flex-col justify-between gap-3 min-h-[172px] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                  item.concluido ? 'opacity-65' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{
                          backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(13,13,18,0.08)',
                          color: isDark ? '#F8F9FB' : '#0D0D12',
                        }}
                      >
                        {TIPO_LABELS[item.tipo] || 'Nota'}
                      </span>
                      {item.origem !== 'manual' && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                          style={{
                            backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)',
                            color: isDark ? '#E2E8F0' : '#334155',
                          }}
                        >
                          <Bot className="w-3 h-3" />
                          {item.origem === 'ia' ? 'IA' : 'Agenda'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Editar"
                        className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center text-[var(--crm-text)] cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(item.id)}
                        title="Excluir"
                        className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center text-[var(--crm-danger)] cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3
                    className={`text-[14.5px] font-semibold leading-snug text-[var(--crm-text)] ${
                      item.concluido ? 'line-through' : ''
                    }`}
                  >
                    {item.titulo}
                  </h3>

                  {item.conteudo && (
                    <p className="text-[12.5px] leading-relaxed whitespace-pre-line text-[var(--crm-text)]/80 line-clamp-5">
                      {item.conteudo}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text)]/75 tabular-nums">
                    <Calendar className="w-3 h-3" />
                    {item.lembrar_em
                      ? new Date(item.lembrar_em).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Sem data'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleDoneMutation.mutate(item)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      item.concluido
                        ? 'bg-emerald-600 text-white'
                        : 'bg-black/10 hover:bg-black/20 dark:bg-white/15 dark:hover:bg-white/25 text-[var(--crm-text)]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    {item.concluido ? 'Feito' : 'Concluir'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                {editing ? 'Editar lembrete' : 'Novo lembrete (Post-it)'}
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
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Título</label>
                <input
                  type="text"
                  value={form.titulo}
                  onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                  placeholder="Ex.: Retornar proposta para Maria"
                  className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Detalhes</label>
                <textarea
                  rows={4}
                  value={form.conteudo}
                  onChange={(e) => setForm((f) => ({ ...f, conteudo: e.target.value }))}
                  placeholder="Anote contexto, valor ou próximos passos..."
                  className="w-full p-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Tipo</label>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as ReminderTipo }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                  >
                    <option value="geral">Nota geral</option>
                    <option value="reuniao">Reunião</option>
                    <option value="remarcacao">Remarcação</option>
                    <option value="cancelamento">Cancelamento</option>
                    <option value="followup">FollowUp</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Lembrar em</label>
                  <input
                    type="datetime-local"
                    value={form.lembrar_em}
                    onChange={(e) => setForm((f) => ({ ...f, lembrar_em: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] text-[var(--crm-text)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Cor do post-it</label>
                <div className="flex items-center gap-2">
                  {(Object.keys(COLOR_STYLES) as ReminderColor[]).map((colorKey) => {
                    const meta = COLOR_STYLES[colorKey]
                    const selected = form.cor === colorKey
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, cor: colorKey }))}
                        title={meta.label}
                        className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                          selected ? 'scale-110 border-[var(--crm-text)]' : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: meta.swatch }}
                      />
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-[var(--crm-border)] flex items-center justify-end gap-2">
              <FintechButton variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton
                variant="contrast"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar lembrete'}
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
