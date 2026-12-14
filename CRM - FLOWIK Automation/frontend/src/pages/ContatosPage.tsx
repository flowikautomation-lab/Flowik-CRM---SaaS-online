import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  type DragEndEvent,
} from '@dnd-kit/core'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { exportToExcel } from '@/lib/exportExcel'
import { toast } from 'sonner'
import {
  LayoutGrid,
  List,
  Plus,
  Search,
  MessageSquare,
  Edit2,
  X,
  Bot,
  PauseCircle,
  Download,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>

function KanbanCard({
  contact,
  stageColor,
  onEdit,
  onOpenChat,
}: {
  contact: Contact
  stageColor: string
  onEdit: (c: Contact) => void
  onOpenChat: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: contact.id,
  })

  const style = transform
    ? {
      transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      zIndex: 50,
    }
    : undefined

  return (
    <div
      ref={setNodeRef}
      style={{ ...style, borderLeftColor: stageColor }}
      {...listeners}
      {...attributes}
      className={`p-3 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] border-l-[3px] space-y-2 cursor-grab active:cursor-grabbing hover:border-[#94A3B8] dark:hover:border-slate-500 transition-colors ${isDragging ? 'opacity-70 ring-2 ring-[#1D4ED8]' : ''
        }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#1E232B] dark:text-white truncate">
            {contact.nome || contact.telefone || contact.chat_id}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {contact.empresa ? `${contact.empresa} · ${contact.telefone || ''}` : contact.telefone}
          </p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
          <button
            onClick={() => onOpenChat(contact.id)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#323A47] text-[#1D4ED8] dark:text-blue-400 cursor-pointer"
            title="Abrir conversa"
          >
            <MessageSquare className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onEdit(contact)}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#323A47] text-slate-500 dark:text-slate-400 cursor-pointer"
            title="Editar registro"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {(contact.valor_estimado != null || contact.custo != null || contact.canal) && (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1.5 border-t border-slate-100 dark:border-[#343C4A] text-[11px]">
          {contact.valor_estimado != null && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Valor</span>
              <span className="font-semibold text-[#1D4ED8] dark:text-blue-400 tabular-nums">
                R$ {Number(contact.valor_estimado).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}
          {contact.custo != null && (
            <div>
              <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Custo</span>
              <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                R$ {Number(contact.custo).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}
          {contact.canal && (
            <div className="col-span-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1.5">Canal:</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{contact.canal}</span>
            </div>
          )}
        </div>
      )}

      {contact.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {contact.tags.slice(0, 3).map((t) => (
            <span
              key={t}
              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E232B] border border-slate-200 dark:border-[#343C4A] text-slate-600 dark:text-slate-300"
            >
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function KanbanColumn({
  stage,
  items,
  onEdit,
  onOpenChat,
}: {
  stage: Stage
  items: Contact[]
  onEdit: (c: Contact) => void
  onOpenChat: (id: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id })
  const totalValor = items.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)

  return (
    <div
      ref={setNodeRef}
      className={`w-72 shrink-0 h-full flex flex-col rounded-md border transition-colors ${isOver
          ? 'bg-blue-50/60 dark:bg-blue-950/20 border-[#1D4ED8]'
          : 'bg-[#F8FAFC] dark:bg-[#222832] border-[#D8E0EB] dark:border-[#343C4A]'
        }`}
    >
      <div className="p-3 bg-white dark:bg-[#272D37] border-b border-[#D8E0EB] dark:border-[#343C4A] rounded-t-md shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: stage.cor }}
            />
            <span className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-slate-100 truncate">
              {stage.nome}
            </span>
          </div>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1E232B] border border-slate-200 dark:border-[#343C4A] text-slate-700 dark:text-slate-300 tabular-nums">
            {items.length}
          </span>
        </div>
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
          R$ {totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-0">
        {items.map((c) => (
          <KanbanCard
            key={c.id}
            contact={c}
            stageColor={stage.cor}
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
  const [tab, setTab] = useState<'kanban' | 'lista'>('kanban')
  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [iaFilter, setIaFilter] = useState<'all' | 'ativa' | 'pausada'>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 15

  // Sheet criar/editar contato
  const [editingContact, setEditingContact] = useState<Partial<Contact> | null>(null)
  const [saving, setSaving] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  )

  const loadData = async () => {
    if (!currentTenant) return
    setLoading(true)
    const [cRes, sRes] = await Promise.all([
      supabase
        .from('contacts')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('criado_em', { ascending: false }),
      supabase
        .from('pipeline_stages')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true }),
    ])
    if (cRes.data) setContacts(cRes.data)
    if (sRes.data) setStages(sRes.data)
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [currentTenant?.id])

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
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
  }, [contacts, stageFilter, iaFilter, search])

  const paginatedContacts = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredContacts.slice(start, start + pageSize)
  }, [filteredContacts, page])

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || !currentTenant) return
    const contactId = String(active.id)
    const newStageId = String(over.id)

    const contact = contacts.find((c) => c.id === contactId)
    if (!contact || contact.stage_id === newStageId) return

    // Update otimista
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
      const payload = {
        tenant_id: currentTenant.id,
        nome: editingContact.nome || null,
        telefone: editingContact.telefone || null,
        chat_id:
          editingContact.chat_id ||
          `${(editingContact.telefone || '').replace(/\D/g, '')}@c.us`,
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
        tags: (editingContact.tags || []).map((t) => t.trim()).filter(Boolean),
      }

      if (editingContact.id) {
        const { error } = await supabase
          .from('contacts')
          .update(payload)
          .eq('id', editingContact.id)
          .eq('tenant_id', currentTenant.id)
        if (error) throw error
        toast.success('Contato atualizado!')
      } else {
        const { error } = await supabase.from('contacts').insert(payload)
        if (error) throw error
        toast.success('Contato criado!')
      }
      setEditingContact(null)
      loadData()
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
      toast.error('Erro na ação em massa.')
    } else {
      toast.success(`${selectedIds.length} contato(s) movido(s).`)
      setSelectedIds([])
      loadData()
    }
  }

  return (
    <div className="h-full flex flex-col overflow-hidden p-5 space-y-4">
      {/* Header Corporativo */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight">
            Contatos & Pipeline
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gestão de leads, contas empresariais, canais de aquisição e oportunidades
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] divide-x divide-[#D8E0EB] dark:divide-[#343C4A] overflow-hidden">
            <button
              onClick={() => setTab('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${tab === 'kanban'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
                }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              onClick={() => setTab('lista')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${tab === 'lista'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
                }`}
            >
              <List className="w-3.5 h-3.5" /> Lista
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const stageMap = new Map(stages.map((s) => [s.id, s.nome]))
              const rows = filteredContacts.map((c) => [
                c.nome || 'Sem nome',
                c.telefone || c.chat_id,
                c.stage_id ? stageMap.get(c.stage_id) || 'Sem estágio' : 'Sem estágio',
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
                  'Numero / Telefone',
                  'Estagio',
                  'Valor Estimado (R$)',
                  'Canal',
                  'Custo (R$)',
                  'Empresa',
                  'Tags',
                  'IA',
                  'Notas',
                  'Criado em',
                ],
                rows
              )
              toast.success(`${filteredContacts.length} contato(s) exportado(s) para Excel!`)
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] hover:bg-slate-50 dark:hover:bg-[#2F3643] text-[#1E232B] dark:text-slate-100 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" /> Exportar Excel
          </button>

          <button
            onClick={() =>
              setEditingContact({
                nome: '',
                telefone: '',
                tags: [],
                stage_id: stages.find((s) => s.is_inicial)?.id || stages[0]?.id,
              })
            }
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Novo Contato
          </button>
        </div>
      </div>

      {/* Filtros Corporativos */}
      <div className="shrink-0 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Buscar nome, empresa, telefone, canal ou tag..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
        >
          <option value="all">Todos os estágios</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>

        <select
          value={iaFilter}
          onChange={(e) => setIaFilter(e.target.value as 'all' | 'ativa' | 'pausada')}
          className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
        >
          <option value="all">IA: Todos</option>
          <option value="ativa">IA Ativa</option>
          <option value="pausada">IA Pausada</option>
        </select>

        {tab === 'lista' && selectedIds.length > 0 && (
          <div className="flex items-center gap-2 ml-auto bg-blue-50 dark:bg-blue-950/30 px-3 py-1 rounded-md border border-blue-200 dark:border-blue-800">
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
              {selectedIds.length} selecionado(s)
            </span>
            <select
              defaultValue=""
              onChange={(e) => handleBulkStage(e.target.value)}
              className="text-xs bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] rounded px-2 py-1"
            >
              <option value="" disabled>
                Mover estágio...
              </option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Conteúdo */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Carregando contatos...
          </div>
        ) : tab === 'kanban' ? (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className="h-full flex gap-3 overflow-x-auto pb-2">
              {stages.map((stage) => (
                <KanbanColumn
                  key={stage.id}
                  stage={stage}
                  items={filteredContacts.filter((c) => c.stage_id === stage.id)}
                  onEdit={(c) => setEditingContact(c)}
                  onOpenChat={(id) => navigate(`/inbox?contato=${id}`)}
                />
              ))}
            </div>
          </DndContext>
        ) : (
          <div className="h-full flex flex-col bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] text-[11px] uppercase tracking-wider text-slate-500 font-semibold sticky top-0 z-10">
                  <tr>
                    <th className="p-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          paginatedContacts.length > 0 &&
                          paginatedContacts.every((c) => selectedIds.includes(c.id))
                        }
                        onChange={(e) =>
                          setSelectedIds(
                            e.target.checked ? paginatedContacts.map((c) => c.id) : []
                          )
                        }
                      />
                    </th>
                    <th className="p-3">Contato / Empresa</th>
                    <th className="p-3">Canal</th>
                    <th className="p-3">Estágio</th>
                    <th className="p-3">Valor</th>
                    <th className="p-3">Custo</th>
                    <th className="p-3">IA</th>
                    <th className="p-3">Tags</th>
                    <th className="p-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#343C4A]">
                  {paginatedContacts.map((c) => {
                    const st = stages.find((s) => s.id === c.stage_id)
                    return (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-[#2F3643]">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(c.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, c.id]
                                  : prev.filter((id) => id !== c.id)
                              )
                            }
                          />
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => setEditingContact(c)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-semibold text-[#1D4ED8] dark:text-blue-400 group-hover:underline">
                              {c.nome || 'Sem nome'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {c.empresa ? `${c.empresa} · ` : ''}
                              {c.telefone || c.chat_id}
                            </p>
                          </button>
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-300">
                          {c.canal || '-'}
                        </td>
                        <td className="p-3">
                          {st ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 dark:bg-[#1E232B] border border-slate-200 dark:border-[#343C4A]">
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: st.cor }}
                              />
                              {st.nome}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="p-3 font-semibold tabular-nums">
                          {c.valor_estimado != null
                            ? `R$ ${Number(c.valor_estimado).toLocaleString('pt-BR', {
                              minimumFractionDigits: 2,
                            })}`
                            : '-'}
                        </td>
                        <td className="p-3 text-amber-700 dark:text-amber-300 font-medium tabular-nums">
                          {c.custo != null
                            ? `R$ ${Number(c.custo).toLocaleString('pt-BR', {
                              minimumFractionDigits: 2,
                            })}`
                            : '-'}
                        </td>
                        <td className="p-3">
                          {c.ia_pausada ? (
                            <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                              <PauseCircle className="w-3.5 h-3.5" /> Pausada
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#1D4ED8] dark:text-blue-400 font-semibold">
                              <Bot className="w-3.5 h-3.5" /> Ativa
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1">
                            {c.tags.map((t) => (
                              <span
                                key={t}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E232B] border border-slate-200 dark:border-[#343C4A] text-[10px]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="p-3 text-right space-x-1">
                          <button
                            onClick={() => navigate(`/inbox?contato=${c.id}`)}
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#343C4A] text-[#1D4ED8] dark:text-blue-400 cursor-pointer"
                            title="Abrir Inbox"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingContact(c)}
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-[#343C4A] text-slate-500 cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="shrink-0 px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-t border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">
                Mostrando {paginatedContacts.length} de {filteredContacts.length} registros
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-2.5 py-1 rounded border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <span className="tabular-nums">Página {page}</span>
                <button
                  disabled={page * pageSize >= filteredContacts.length}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sheet Lateral Criar/Editar (SugarCRM Focus Drawer) */}
      {editingContact && (
        <div className="fixed inset-0 bg-black/45 z-50 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#272D37] h-full border-l border-[#D8E0EB] dark:border-[#343C4A] shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
                  {editingContact.id ? 'Ficha do Contato' : 'Novo Contato'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Dados cadastrais, origem e oportunidade comercial
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingContact(null)}
                className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-[#343C4A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveContact} className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Bloco 1: Identificação */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-[#343C4A] pb-1">
                  Identificação
                </p>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Nome Completo</label>
                  <input
                    type="text"
                    required
                    value={editingContact.nome || ''}
                    onChange={(e) =>
                      setEditingContact({ ...editingContact, nome: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Telefone (DDI/DDD)</label>
                    <input
                      type="text"
                      required
                      value={editingContact.telefone || ''}
                      onChange={(e) =>
                        setEditingContact({ ...editingContact, telefone: e.target.value })
                      }
                      placeholder="5511999998888"
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Empresa</label>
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
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco 2: Funil & Financeiro */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-[#343C4A] pb-1">
                  Pipeline & Financeiro
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Estágio</label>
                    <select
                      value={editingContact.stage_id || ''}
                      onChange={(e) =>
                        setEditingContact({ ...editingContact, stage_id: e.target.value })
                      }
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {stages.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nome}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Canal de Origem</label>
                    <select
                      value={editingContact.canal || ''}
                      onChange={(e) =>
                        setEditingContact({
                          ...editingContact,
                          canal: e.target.value || null,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    >
                      <option value="">Selecionar canal...</option>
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
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Valor Estimado (R$)</label>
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
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold">Custo do Lead (R$)</label>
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
                      className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
              </div>

              {/* Bloco 3: Segmentação e Notas */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-[#343C4A] pb-1">
                  Segmentação & Anotações
                </p>
                <div className="space-y-1">
                  <label className="text-xs font-semibold">Tags (separadas por vírgula)</label>
                  <input
                    type="text"
                    placeholder="ex: vip, urgente, retorno"
                    value={(editingContact.tags || []).join(', ')}
                    onChange={(e) =>
                      setEditingContact({
                        ...editingContact,
                        tags: e.target.value.split(',').map((s) => s.trim()),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Notas</label>
                  <textarea
                    rows={3}
                    value={editingContact.notas || ''}
                    onChange={(e) =>
                      setEditingContact({ ...editingContact, notas: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#D8E0EB] dark:border-[#343C4A]">
                <button
                  type="button"
                  onClick={() => setEditingContact(null)}
                  className="px-4 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
