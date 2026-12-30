import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { exportToExcel } from '@/lib/exportExcel'
import { classifyLeadQualification, formatBrl, type LeadTemperature } from '@/lib/dashboard-helpers'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  PaginationBar,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  type BadgeTone,
} from '@/components/ui/fintech'
import {
  Download,
  Edit2,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>
type QualTab = 'todos' | LeadTemperature

const TEMP_META: Record<LeadTemperature, { label: string; tone: BadgeTone }> = {
  quente: { label: 'Quente', tone: 'success' },
  morno: { label: 'Morno', tone: 'warning' },
  frio: { label: 'Frio', tone: 'neutral' },
}

function getInitials(name: string | null, fallback: string | null): string {
  const src = (name || fallback || 'C').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

function ContatosSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando contatos">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-40" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
          <SkeletonBlock className="h-9 w-32 rounded-lg" />
        </div>
      </div>

      <FintechCard padding="p-4" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-5 w-40" />
            <SkeletonBlock className="h-4 w-56" />
          </div>
          <SkeletonBlock className="h-9 w-44 rounded-lg" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <SkeletonBlock className="h-9 w-72 rounded-lg" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-9 w-64 rounded-lg" />
            <SkeletonBlock className="h-9 w-24 rounded-lg" />
          </div>
        </div>
      </FintechCard>

      <FintechCard padding="p-0 overflow-hidden">
        <div className="h-11 border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)]" />
        <div className="divide-y divide-[var(--crm-border)]">
          {[1, 2, 3, 4, 5, 6].map((row) => (
            <div key={row} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <SkeletonBlock className="h-4 w-4 rounded" />
                <SkeletonBlock className="h-9 w-9 rounded-full" />
                <div className="space-y-1.5">
                  <SkeletonBlock className="h-4 w-36" />
                  <SkeletonBlock className="h-3 w-28" />
                </div>
              </div>
              <SkeletonBlock className="h-4 w-24" />
              <SkeletonBlock className="h-6 w-20 rounded-full" />
              <SkeletonBlock className="h-4 w-20" />
              <SkeletonBlock className="h-8 w-24" />
            </div>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}

function KanbanCardContent({
  contact,
  stageColor,
  temperature,
  onEdit,
  onOpenChat,
  floating = false,
}: {
  contact: Contact
  stageColor: string
  temperature: LeadTemperature
  onEdit: (c: Contact) => void
  onOpenChat: (id: string) => void
  floating?: boolean
}) {
  return (
    <div
      className={`p-3.5 rounded-xl bg-[var(--crm-surface)] border border-[var(--crm-border)] space-y-2.5 transition-colors ${
        floating
          ? 'w-[272px] shadow-2xl ring-2 ring-[var(--crm-accent)] rotate-[1deg] cursor-grabbing pointer-events-none'
          : 'cursor-grab active:cursor-grabbing hover:border-[var(--crm-border-strong)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[11px] font-semibold text-[var(--crm-text)] flex items-center justify-center shrink-0">
            {getInitials(contact.nome, contact.telefone)}
          </div>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
              {contact.nome || contact.telefone || contact.chat_id}
            </p>
            <p className="text-[12px] text-[var(--crm-text-muted)] truncate tabular-nums">
              {contact.empresa ? `${contact.empresa} · ${contact.telefone || ''}` : contact.telefone || contact.canal || 'WhatsApp'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onOpenChat(contact.id)}
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
            title="Abrir conversa"
            aria-label="Abrir conversa"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(contact)}
            className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
            title="Editar contato"
            aria-label="Editar contato"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--crm-border)]">
        <span className="text-[13px] font-semibold text-[var(--crm-text)] tabular-nums">
          {contact.valor_estimado != null ? formatBrl(Number(contact.valor_estimado)) : '—'}
        </span>
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: stageColor }}
            aria-hidden="true"
          />
          <StatusBadge tone={TEMP_META[temperature].tone}>{TEMP_META[temperature].label}</StatusBadge>
        </div>
      </div>
    </div>
  )
}

function KanbanCard({
  contact,
  stageColor,
  temperature,
  onEdit,
  onOpenChat,
}: {
  contact: Contact
  stageColor: string
  temperature: LeadTemperature
  onEdit: (c: Contact) => void
  onOpenChat: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: contact.id,
  })

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={isDragging ? 'opacity-30 rounded-xl ring-1 ring-[var(--crm-accent)]/60' : ''}
    >
      <KanbanCardContent
        contact={contact}
        stageColor={stageColor}
        temperature={temperature}
        onEdit={onEdit}
        onOpenChat={onOpenChat}
      />
    </div>
  )
}

function KanbanColumn({
  stage,
  items,
  stageMap,
  onEdit,
  onOpenChat,
}: {
  stage: Stage
  items: Contact[]
  stageMap: Map<string, Stage>
  onEdit: (c: Contact) => void
  onOpenChat: (id: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id })
  const totalValor = items.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)

  return (
    <div
      ref={setNodeRef}
      className={`w-[292px] shrink-0 h-full flex flex-col rounded-2xl border transition-colors ${
        isOver
          ? 'bg-[var(--crm-surface-2)] border-[var(--crm-border-strong)]'
          : 'bg-[var(--crm-surface-2)]/60 border-[var(--crm-border)]'
      }`}
    >
      <div className="p-3.5 border-b border-[var(--crm-border)] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: stage.cor }}
            />
            <span className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
              {stage.nome}
            </span>
          </div>
          <span className="text-[12px] font-medium px-2 py-0.5 rounded-md bg-[var(--crm-surface-3)] text-[var(--crm-text-muted)] tabular-nums">
            {items.length}
          </span>
        </div>
        <p className="text-[12px] font-medium text-[var(--crm-text-muted)] mt-1 tabular-nums">
          {formatBrl(totalValor)}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 min-h-0">
        {items.map((c) => (
          <KanbanCard
            key={c.id}
            contact={c}
            stageColor={stage.cor}
            temperature={classifyLeadQualification(c, stageMap)}
            onEdit={onEdit}
            onOpenChat={onOpenChat}
          />
        ))}
      </div>
    </div>
  )
}

export function ContatosPage() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [view, setView] = useState<'lista' | 'kanban'>('lista')
  const [qualTab, setQualTab] = useState<QualTab>('todos')
  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [iaFilter, setIaFilter] = useState<'all' | 'ativa' | 'pausada'>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)

  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [editingContact, setEditingContact] = useState<Partial<Contact> | null>(null)
  const [saving, setSaving] = useState(false)
  const [activeDragId, setActiveDragId] = useState<string | null>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const loadData = async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const [cRes, sRes] = await Promise.all([
        supabase
          .from('contacts')
          .select('id, tenant_id, nome, telefone, empresa, canal, stage_id, valor_estimado, custo, lead_temperature, comprou, tags, notas, nao_lidas, ia_pausada, ultima_msg_em, ultima_msg_preview, avatar_url, data_nascimento, assigned_user_id, assigned_team_id, criado_em, atualizado_em')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: false }),
        supabase
          .from('pipeline_stages')
          .select('id, tenant_id, nome, cor, ordem, tipo, temperatura_padrao, is_inicial, dias_esfriar, objetivo, criterio_avanco, regras_ia')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
      ])
      if (cRes.error) throw cRes.error
      if (sRes.error) throw sRes.error
      setContacts((cRes.data || []) as unknown as Contact[])
      setStages((sRes.data || []) as Stage[])
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar contatos.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [currentTenant?.id])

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

  const stageMap = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages])

  const tempByContactId = useMemo(() => {
    const map = new Map<string, LeadTemperature>()
    for (const c of contacts) {
      map.set(c.id, classifyLeadQualification(c, stageMap))
    }
    return map
  }, [contacts, stageMap])

  const qualCounts = useMemo(() => {
    const counts = { todos: contacts.length, quente: 0, morno: 0, frio: 0 }
    for (const c of contacts) {
      const t = tempByContactId.get(c.id) || 'frio'
      counts[t]++
    }
    return counts
  }, [contacts, tempByContactId])

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (qualTab !== 'todos' && (tempByContactId.get(c.id) || 'frio') !== qualTab) return false
      if (stageFilter !== 'all' && c.stage_id !== stageFilter) return false
      if (iaFilter === 'ativa' && c.ia_pausada) return false
      if (iaFilter === 'pausada' && !c.ia_pausada) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          (c.nome || '').toLowerCase().includes(q) ||
          (c.telefone || '').toLowerCase().includes(q) ||
          (c.empresa || '').toLowerCase().includes(q) ||
          (c.canal || '').toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        if (!match) return false
      }
      return true
    })
  }, [contacts, qualTab, tempByContactId, stageFilter, iaFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / pageSize))
  const safePage = Math.min(page, totalPages)

  const paginatedContacts = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredContacts.slice(start, start + pageSize)
  }, [filteredContacts, safePage])

  const activeFilterCount = (stageFilter !== 'all' ? 1 : 0) + (iaFilter !== 'all' ? 1 : 0)

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null)
    const { active, over } = event
    if (!over || !currentTenant) return
    const contactId = String(active.id)
    const newStageId = String(over.id)

    const contact = contacts.find((c) => c.id === contactId)
    if (!contact || contact.stage_id === newStageId) return

    const prevContacts = contacts
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, stage_id: newStageId } : c))
    )

    const { error } = await supabase
      .from('contacts')
      .update({ stage_id: newStageId })
      .eq('id', contactId)
      .eq('tenant_id', currentTenant.id)

    if (error) {
      setContacts(prevContacts)
      toast.error('Erro ao mover contato.')
    }
  }

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !editingContact) return
    setSaving(true)
    try {
      const rawTags = (editingContact.tags || []).map((t) => t.trim()).filter(Boolean)
      const isPurchased = Boolean(editingContact.comprou)
      const effectiveTemp = isPurchased
        ? 'quente'
        : editingContact.lead_temperature || null
      const cleanedTags = effectiveTemp
        ? [
            ...rawTags.filter((t) => !/^temp:/i.test(t)),
            `temp:${effectiveTemp}`,
          ]
        : rawTags

      const payload = {
        tenant_id: currentTenant.id,
        nome: editingContact.nome || null,
        telefone: editingContact.telefone || null,
        chat_id:
          editingContact.chat_id || `${(editingContact.telefone || '').replace(/\D/g, '')}@c.us`,
        stage_id: editingContact.stage_id || null,
        valor_estimado: editingContact.valor_estimado
          ? Number(editingContact.valor_estimado)
          : null,
        canal: editingContact.canal || null,
        custo:
          editingContact.custo !== undefined && editingContact.custo !== null
            ? Number(editingContact.custo)
            : null,
        empresa: editingContact.empresa || null,
        notas: editingContact.notas || null,
        tags: cleanedTags,
        comprou: isPurchased,
        lead_temperature: effectiveTemp,
      }

      if (editingContact.id) {
        const { error } = await supabase
          .from('contacts')
          .update(payload)
          .eq('id', editingContact.id)
          .eq('tenant_id', currentTenant.id)
        if (error) throw error
        toast.success('Contato atualizado.')
      } else {
        const { error } = await supabase.from('contacts').insert(payload)
        if (error) throw error
        toast.success('Contato criado.')
      }
      setEditingContact(null)
      await loadData()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar contato.')
    } finally {
      setSaving(false)
    }
  }

  const handleBulkStage = async (newStageId: string) => {
    if (!currentTenant || selectedIds.length === 0 || !newStageId) return
    const { error } = await supabase
      .from('contacts')
      .update({ stage_id: newStageId })
      .in('id', selectedIds)
      .eq('tenant_id', currentTenant.id)

    if (error) {
      toast.error('Erro ao mover contatos selecionados.')
    } else {
      toast.success(`${selectedIds.length} contato(s) movido(s).`)
      setSelectedIds([])
      await loadData()
    }
  }

  const handleExport = () => {
    const rows = filteredContacts.map((c) => [
      c.nome || 'Sem nome',
      c.telefone || c.chat_id,
      c.stage_id ? stageMap.get(c.stage_id)?.nome || 'Sem estágio' : 'Sem estágio',
      Number(c.valor_estimado || 0).toFixed(2),
      c.canal || '-',
      c.custo != null ? Number(c.custo).toFixed(2) : '0.00',
      c.empresa || '-',
      c.tags.join(', '),
      c.ia_pausada ? 'Pausada' : 'Ativa',
      c.notas || '',
      new Date(c.criado_em).toLocaleString('pt-BR'),
    ])
    exportToExcel(
      `contatos-${currentTenant?.slug || 'leads'}`,
      'Leads',
      [
        'Nome',
        'Número / Telefone',
        'Estágio',
        'Valor Estimado (R$)',
        'Origem',
        'Custo (R$)',
        'Empresa',
        'Tags',
        'IA',
        'Notas',
        'Criado em',
      ],
      rows
    )
    toast.success(`${filteredContacts.length} contato(s) exportado(s).`)
  }

  if (loading) {
    return <ContatosSkeleton />
  }

  return (
    <div
      className={`p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5 ${
        view === 'kanban' ? 'h-full flex flex-col' : ''
      }`}
    >
      <PageHeader
        title="Contatos"
        subtitle="Gerencie leads, estágios do funil e oportunidades comerciais"
        className="shrink-0"
        actions={
          <>
            <FintechButton variant="secondary" onClick={handleExport}>
              <Download className="w-4 h-4" />
              <span>Exportar Excel</span>
            </FintechButton>
            <FintechButton
              variant="contrast"
              onClick={() =>
                setEditingContact({
                  nome: '',
                  telefone: '',
                  tags: [],
                  stage_id: stages.find((s) => s.is_inicial)?.id || stages[0]?.id,
                })
              }
            >
              <Plus className="w-4 h-4" />
              <span>Novo contato</span>
            </FintechButton>
          </>
        }
      />

      {loadError ? (
        <ErrorStateCard description={loadError} onRetry={() => void loadData()} />
      ) : (
        <>
          <FintechCard padding="p-4" className="shrink-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Todos os contatos
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                  {filteredContacts.length} registro(s) encontrado(s)
                </p>
              </div>
              <SegmentedControl
                options={[
                  { value: 'lista' as const, label: 'Tabela' },
                  { value: 'kanban' as const, label: 'Kanban' },
                ]}
                value={view}
                onChange={setView}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="inline-flex items-center gap-1 flex-wrap" role="tablist" aria-label="Qualificação dos leads">
                {(
                  [
                    { id: 'todos', label: 'Todos', count: qualCounts.todos },
                    { id: 'quente', label: 'Quentes', count: qualCounts.quente },
                    { id: 'morno', label: 'Mornos', count: qualCounts.morno },
                    { id: 'frio', label: 'Frios', count: qualCounts.frio },
                  ] as const
                ).map((item) => {
                  const active = qualTab === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setQualTab(item.id)
                        setPage(1)
                      }}
                      className={`h-9 px-3.5 rounded-lg text-[13px] transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-semibold'
                          : 'bg-transparent text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] font-medium'
                      }`}
                    >
                      <span>{item.label}</span>
                      <span
                        className={`text-[12px] tabular-nums ${
                          active ? 'opacity-70' : 'text-[var(--crm-text-subtle)]'
                        }`}
                      >
                        {item.count}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] sm:w-[260px]">
                  <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value)
                      setPage(1)
                    }}
                    placeholder="Buscar contato..."
                    className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                  />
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
                    <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 space-y-3 shadow-xl z-30">
                      <div className="space-y-1.5">
                        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                          Estágio do funil
                        </label>
                        <select
                          value={stageFilter}
                          onChange={(e) => {
                            setStageFilter(e.target.value)
                            setPage(1)
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                        >
                          <option value="all">Todos os estágios</option>
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nome}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                          Atendimento por IA
                        </label>
                        <select
                          value={iaFilter}
                          onChange={(e) => {
                            setIaFilter(e.target.value as 'all' | 'ativa' | 'pausada')
                            setPage(1)
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                        >
                          <option value="all">Todos</option>
                          <option value="ativa">IA ativa</option>
                          <option value="pausada">IA pausada</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <FintechButton
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setStageFilter('all')
                            setIaFilter('all')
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
              </div>
            </div>

            {view === 'lista' && selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)]">
                <span className="text-[13px] font-medium text-[var(--crm-text)] tabular-nums">
                  {selectedIds.length} contato(s) selecionado(s)
                </span>
                <div className="flex items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={(e) => void handleBulkStage(e.target.value)}
                    className="h-8 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
                  >
                    <option value="" disabled>
                      Mover para estágio...
                    </option>
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                  <FintechButton variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                    Limpar seleção
                  </FintechButton>
                </div>
              </div>
            )}
          </FintechCard>

          {filteredContacts.length === 0 ? (
            <EmptyStateCard
              icon={Users}
              title="Nenhum contato encontrado"
              description="Adicione um novo contato ou ajuste os filtros selecionados para visualizar seus leads."
              action={
                <FintechButton
                  variant="contrast"
                  onClick={() =>
                    setEditingContact({
                      nome: '',
                      telefone: '',
                      tags: [],
                      stage_id: stages.find((s) => s.is_inicial)?.id || stages[0]?.id,
                    })
                  }
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo contato</span>
                </FintechButton>
              }
            />
          ) : view === 'kanban' ? (
            <DndContext
              sensors={sensors}
              onDragStart={handleDragStart}
              onDragCancel={() => setActiveDragId(null)}
              onDragEnd={handleDragEnd}
            >
              <div className="flex-1 min-h-[420px] flex gap-4 overflow-x-auto pb-2">
                {stages.map((stage) => (
                  <KanbanColumn
                    key={stage.id}
                    stage={stage}
                    items={filteredContacts.filter((c) => c.stage_id === stage.id)}
                    stageMap={stageMap}
                    onEdit={(c) => setEditingContact(c)}
                    onOpenChat={(id) => navigate(`/inbox?contato=${id}`)}
                  />
                ))}
              </div>
              {typeof document !== 'undefined'
                ? createPortal(
                    <DragOverlay zIndex={1000} dropAnimation={null}>
                      {activeDragId
                        ? (() => {
                            const activeContact = contacts.find((c) => c.id === activeDragId)
                            if (!activeContact) return null
                            const activeStage = activeContact.stage_id
                              ? stageMap.get(activeContact.stage_id)
                              : stages[0]
                            return (
                              <KanbanCardContent
                                contact={activeContact}
                                stageColor={activeStage?.cor || '#246BFF'}
                                temperature={classifyLeadQualification(activeContact, stageMap)}
                                onEdit={() => undefined}
                                onOpenChat={() => undefined}
                                floating
                              />
                            )
                          })()
                        : null}
                    </DragOverlay>,
                    document.body
                  )
                : null}
            </DndContext>
          ) : (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                      <th className="py-3 pl-5 pr-2 w-10">
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos desta página"
                          checked={
                            paginatedContacts.length > 0 &&
                            paginatedContacts.every((c) => selectedIds.includes(c.id))
                          }
                          onChange={(e) =>
                            setSelectedIds(
                              e.target.checked ? paginatedContacts.map((c) => c.id) : []
                            )
                          }
                          className="w-4 h-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)] cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-4">Contato</th>
                      <th className="py-3 px-4">Valor</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Origem</th>
                      <th className="py-3 px-4">Data e hora</th>
                      <th className="py-3 pl-4 pr-5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--crm-border)]">
                    {paginatedContacts.map((c) => {
                      const st = c.stage_id ? stageMap.get(c.stage_id) : undefined
                      const temp = tempByContactId.get(c.id) || 'frio'
                      const createdDate = new Date(c.criado_em)
                      const validDate = !Number.isNaN(createdDate.getTime())
                      return (
                        <tr
                          key={c.id}
                          className="h-[64px] hover:bg-[var(--crm-surface-2)]/60 transition-colors"
                        >
                          <td className="py-3 pl-5 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Selecionar ${c.nome || c.telefone || 'contato'}`}
                              checked={selectedIds.includes(c.id)}
                              onChange={(e) =>
                                setSelectedIds((prev) =>
                                  e.target.checked
                                    ? [...prev, c.id]
                                    : prev.filter((id) => id !== c.id)
                                )
                              }
                              className="w-4 h-4 rounded border-[var(--crm-border-strong)] accent-[var(--crm-accent)] cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setEditingContact(c)}
                              className="flex items-center gap-3 text-left group cursor-pointer"
                            >
                              <div className="w-9 h-9 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[12px] font-semibold text-[var(--crm-text)] shrink-0">
                                {getInitials(c.nome, c.telefone)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[14px] font-semibold text-[var(--crm-text)] group-hover:underline truncate">
                                  {c.nome || 'Sem nome'}
                                </p>
                                <p className="text-[12px] text-[var(--crm-text-muted)] truncate tabular-nums">
                                  {c.empresa ? `${c.empresa} · ` : ''}
                                  {c.telefone || c.chat_id}
                                </p>
                              </div>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums whitespace-nowrap">
                            {c.valor_estimado != null ? formatBrl(Number(c.valor_estimado)) : '—'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <StatusBadge tone={TEMP_META[temp].tone}>
                                {TEMP_META[temp].label}
                              </StatusBadge>
                              {st && (
                                <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crm-text-muted)]">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: st.cor }}
                                  />
                                  {st.nome}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[13px] text-[var(--crm-text-muted)] whitespace-nowrap">
                            {c.canal || 'WhatsApp'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                            {validDate ? (
                              <>
                                <p className="text-[13px] font-medium text-[var(--crm-text)]">
                                  {format(createdDate, 'dd MMM yyyy', { locale: ptBR })}
                                </p>
                                <p className="text-[12px] text-[var(--crm-text-subtle)]">
                                  {format(createdDate, 'HH:mm')}
                                </p>
                              </>
                            ) : (
                              <span className="text-[13px] text-[var(--crm-text-subtle)]">—</span>
                            )}
                          </td>
                          <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => navigate(`/inbox?contato=${c.id}`)}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                                title="Abrir conversa"
                                aria-label="Abrir conversa"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingContact(c)}
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                                title="Editar contato"
                                aria-label="Editar contato"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                page={safePage}
                totalPages={totalPages}
                totalItems={filteredContacts.length}
                showingCount={paginatedContacts.length}
                onPageChange={setPage}
              />
            </FintechCard>
          )}
        </>
      )}

      {/* Drawer Criar / Editar Contato */}
      {editingContact && (
        <div className="fixed inset-0 bg-black/65 z-50 flex justify-end backdrop-blur-md">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingContact.id ? 'Ficha do contato' : 'Novo contato'}
            className="w-full max-w-md bg-[var(--crm-surface)] h-full border-l border-[var(--crm-border)] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[var(--crm-border)] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  {editingContact.id ? 'Ficha do contato' : 'Novo contato'}
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Dados cadastrais, origem e oportunidade comercial
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingContact(null)}
                aria-label="Fechar painel"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)] border-b border-[var(--crm-border)] pb-2">
                  Identificação
                </h3>
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Nome completo
                  </label>
                  <input
                    type="text"
                    required
                    value={editingContact.nome || ''}
                    onChange={(e) =>
                      setEditingContact({ ...editingContact, nome: e.target.value })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Telefone
                    </label>
                    <input
                      type="text"
                      required
                      value={editingContact.telefone || ''}
                      onChange={(e) =>
                        setEditingContact({ ...editingContact, telefone: e.target.value })
                      }
                      placeholder="5511999998888"
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums focus:outline-none focus:border-[var(--crm-border-strong)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Empresa
                    </label>
                    <input
                      type="text"
                      placeholder="Nome da empresa"
                      value={editingContact.empresa || ''}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          empresa: e.target.value || null,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)] border-b border-[var(--crm-border)] pb-2">
                  Pipeline e valores
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Estágio
                    </label>
                    <select
                      value={editingContact.stage_id || ''}
                      onChange={(e) =>
                        setEditingContact({ ...editingContact, stage_id: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                    >
                      {stages.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Origem
                    </label>
                    <select
                      value={editingContact.canal || ''}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          canal: e.target.value || null,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                    >
                      <option value="">Selecionar origem...</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Facebook">Facebook</option>
                      <option value="Google Ads">Google Ads</option>
                      <option value="Site">Site</option>
                      <option value="Indicação">Indicação</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Valor estimado (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingContact.valor_estimado ?? ''}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          valor_estimado: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Custo do lead (R$)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={editingContact.custo ?? ''}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          custo: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold text-[var(--crm-text)] border-b border-[var(--crm-border)] pb-2">
                  Segmentação e notas
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Temperatura do lead
                    </label>
                    <select
                      value={
                        editingContact.comprou
                          ? 'quente'
                          : editingContact.lead_temperature ||
                            (editingContact.id
                              ? tempByContactId.get(editingContact.id) || ''
                              : '')
                      }
                      disabled={Boolean(editingContact.comprou)}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          lead_temperature: e.target.value || null,
                        })
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] disabled:opacity-60"
                    >
                      <option value="">Automática</option>
                      <option value="quente">Quente</option>
                      <option value="morno">Morno</option>
                      <option value="frio">Frio</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2.5 h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(editingContact.comprou)}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          comprou: e.target.checked,
                          lead_temperature: e.target.checked
                            ? 'quente'
                            : editingContact.lead_temperature,
                        })
                      }
                      className="w-4 h-4 accent-[var(--crm-success)] cursor-pointer"
                    />
                    <span className="text-[13px] font-medium text-[var(--crm-text)]">
                      Comprou / Cliente fechado
                    </span>
                  </label>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Tags (separadas por vírgula)
                  </label>
                  <input
                    type="text"
                    placeholder="quente, retorno, prioridade"
                    value={(editingContact.tags || []).join(', ')}
                    onChange={(e) =>
                      setEditingContact({
                        ...editingContact,
                        tags: e.target.value.split(',').map((s) => s.trim()),
                      })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Notas
                  </label>
                  <textarea
                    rows={3}
                    value={editingContact.notas || ''}
                    onChange={(e) =>
                      setEditingContact({ ...editingContact, notas: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-[var(--crm-border)]">
                <FintechButton variant="secondary" type="button" onClick={() => setEditingContact(null)}>
                  Cancelar
                </FintechButton>
                <FintechButton variant="contrast" type="submit" loading={saving}>
                  Salvar registro
                </FintechButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
