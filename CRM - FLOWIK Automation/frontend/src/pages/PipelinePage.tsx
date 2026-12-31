import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { supabase } from '@/lib/supabase'
import { computeLeadScore } from '@/lib/leadScoring'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { classifyLeadQualification, formatBrl, type LeadTemperature } from '@/lib/dashboard-helpers'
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
import { Kanban, List, MessageSquare, Plus, Search, Sparkles, X } from 'lucide-react'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>
type TempFilter = 'todos' | LeadTemperature

const TEMP_META: Record<LeadTemperature, { label: string; tone: BadgeTone }> = {
  quente: { label: 'Quente', tone: 'success' },
  morno: { label: 'Morno', tone: 'warning' },
  frio: { label: 'Frio', tone: 'neutral' },
}

function PipelineCardContent({
  contact,
  stageColor,
  temperature,
  onOpenChat,
  onOpenDetail,
  floating = false,
}: {
  contact: Contact
  stageColor: string
  temperature: LeadTemperature
  onOpenChat: (id: string) => void
  onOpenDetail?: (contact: Contact) => void
  floating?: boolean
}) {
  const meta = TEMP_META[temperature]
  const scoreInfo = computeLeadScore({
    lead_temperature: contact.lead_temperature,
    comprou: contact.comprou,
    valor_estimado: contact.valor_estimado,
    ultima_msg_em: contact.ultima_msg_em,
    nao_lidas: contact.nao_lidas,
    empresa: contact.empresa,
    canal: contact.canal,
    tags: contact.tags,
  })
  return (
    <div
      onClick={!floating && onOpenDetail ? () => onOpenDetail(contact) : undefined}
      role={!floating && onOpenDetail ? 'button' : undefined}
      tabIndex={!floating && onOpenDetail ? 0 : undefined}
      onKeyDown={
        !floating && onOpenDetail
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpenDetail(contact)
              }
            }
          : undefined
      }
      className={`rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-2.5 transition-colors ${
        floating
          ? 'w-[272px] shadow-2xl ring-2 ring-[var(--crm-accent)] rotate-[1deg] cursor-grabbing pointer-events-none'
          : 'cursor-pointer active:cursor-grabbing hover:border-[var(--crm-border-strong)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
            {contact.nome || contact.telefone || 'Sem nome'}
          </p>
          <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
            {contact.empresa || contact.telefone || 'Sem telefone'}
          </p>
        </div>
        <span
          className="w-2 h-2 rounded-full shrink-0 mt-1.5"
          style={{ backgroundColor: stageColor }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
          <span
            title={scoreInfo.reasons.join(' · ') || 'Lead score automático'}
            className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${scoreInfo.badgeClass}`}
          >
            {scoreInfo.score}
          </span>
        </div>
        <span className="text-[12px] font-semibold text-[var(--crm-text)] tabular-nums">
          {formatBrl(Number(contact.valor_estimado) || 0)}
        </span>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[var(--crm-border)]">
        <span className="text-[11px] text-[var(--crm-text-subtle)] truncate">
          {contact.canal || 'WhatsApp'}
        </span>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onOpenChat(contact.id)
          }}
          className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Conversa</span>
        </button>
      </div>
    </div>
  )
}

function PipelineCard({
  contact,
  stageColor,
  temperature,
  onOpenChat,
  onOpenDetail,
}: {
  contact: Contact
  stageColor: string
  temperature: LeadTemperature
  onOpenChat: (id: string) => void
  onOpenDetail: (contact: Contact) => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: contact.id,
  })

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={isDragging ? 'opacity-30 rounded-xl border border-dashed border-[var(--crm-accent)]' : ''}
    >
      <PipelineCardContent
        contact={contact}
        stageColor={stageColor}
        temperature={temperature}
        onOpenChat={onOpenChat}
        onOpenDetail={onOpenDetail}
      />
    </div>
  )
}

function PipelineColumn({
  stage,
  items,
  stageMap,
  onOpenChat,
  onOpenDetail,
}: {
  stage: Stage
  items: Contact[]
  stageMap: Map<string, Stage>
  onOpenChat: (id: string) => void
  onOpenDetail: (contact: Contact) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id })
  const totalValor = items.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)

  return (
    <div
      ref={setNodeRef}
      className={`w-[292px] shrink-0 flex flex-col rounded-2xl border transition-colors min-h-[420px] max-h-[calc(100vh-250px)] ${
        isOver
          ? 'bg-[var(--crm-surface-2)] border-[var(--crm-accent)]'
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
        {items.length === 0 ? (
          <div className="h-24 rounded-xl border border-dashed border-[var(--crm-border)] flex items-center justify-center text-[12px] text-[var(--crm-text-subtle)] px-3 text-center">
            Arraste um lead para cá
          </div>
        ) : (
          items.map((c) => (
            <PipelineCard
              key={c.id}
              contact={c}
              stageColor={stage.cor}
              temperature={classifyLeadQualification(c, stageMap)}
              onOpenChat={onOpenChat}
              onOpenDetail={onOpenDetail}
            />
          ))
        )}
      </div>
    </div>
  )
}

function PipelineSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando pipeline">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <SkeletonBlock className="h-9 w-48 rounded-lg" />
      </div>
      <div className="flex gap-4 overflow-x-auto pb-2">
        {[1, 2, 3, 4].map((col) => (
          <div key={col} className="w-[292px] shrink-0 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-3">
            <SkeletonBlock className="h-5 w-32" />
            <SkeletonBlock className="h-24 w-full rounded-xl" />
            <SkeletonBlock className="h-24 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function PipelinePage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const navigate = useNavigate()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const [stages, setStages] = useState<Stage[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [tempFilter, setTempFilter] = useState<TempFilter>('todos')
  const [activeDragId, setActiveDragId] = useState<string | null>(null)

  const [leadModalOpen, setLeadModalOpen] = useState(false)
  const [newLeadName, setNewLeadName] = useState('')
  const [newLeadPhone, setNewLeadPhone] = useState('')
  const [newLeadValue, setNewLeadValue] = useState('')
  const [newLeadStageId, setNewLeadStageId] = useState('')

  const [stageModalOpen, setStageModalOpen] = useState(false)
  const [newStageName, setNewStageName] = useState('')
  const [newStageColor, setNewStageColor] = useState('#246BFF')
  const [saving, setSaving] = useState(false)

  const [editingLead, setEditingLead] = useState<Contact | null>(null)
  const [editLeadName, setEditLeadName] = useState('')
  const [editLeadPhone, setEditLeadPhone] = useState('')
  const [editLeadCompany, setEditLeadCompany] = useState('')
  const [editLeadValue, setEditLeadValue] = useState('')
  const [editLeadStageId, setEditLeadStageId] = useState('')
  const [editLeadTemp, setEditLeadTemp] = useState<LeadTemperature>('morno')
  const [editLeadNotes, setEditLeadNotes] = useState('')

  const openLeadDetail = (contact: Contact) => {
    setEditingLead(contact)
    setEditLeadName(contact.nome || '')
    setEditLeadPhone(contact.telefone || '')
    setEditLeadCompany(contact.empresa || '')
    setEditLeadValue(contact.valor_estimado != null ? String(contact.valor_estimado) : '')
    setEditLeadStageId(contact.stage_id || stages[0]?.id || '')
    setEditLeadTemp(classifyLeadQualification(contact, stageMap))
    setEditLeadNotes(contact.notas || '')
  }

  const handleSaveLeadEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !editingLead) return
    setSaving(true)
    try {
      const numericVal = editLeadValue.trim() ? Number(editLeadValue.replace(',', '.')) : null
      const payload = {
        nome: editLeadName.trim() || null,
        telefone: editLeadPhone.trim() || null,
        empresa: editLeadCompany.trim() || null,
        valor_estimado: numericVal !== null && Number.isFinite(numericVal) ? numericVal : null,
        stage_id: editLeadStageId || null,
        lead_temperature: editLeadTemp,
        notas: editLeadNotes.trim() || null,
      }
      const { error: updErr } = await supabase
        .from('contacts')
        .update(payload)
        .eq('id', editingLead.id)
        .eq('tenant_id', currentTenant.id)
      if (updErr) throw updErr
      setContacts((prev) =>
        prev.map((c) => (c.id === editingLead.id ? { ...c, ...payload } : c))
      )
      toast.success('Lead atualizado!')
      setEditingLead(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar lead.')
    } finally {
      setSaving(false)
    }
  }

  const loadData = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [sRes, cRes] = await Promise.all([
        supabase
          .from('pipeline_stages')
          .select('id, tenant_id, nome, cor, ordem, tipo, temperatura_padrao, is_inicial, dias_esfriar, objetivo, criterio_avanco, regras_ia')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('contacts')
          .select('id, tenant_id, nome, telefone, empresa, canal, stage_id, valor_estimado, lead_temperature, comprou, ultima_msg_em, ultima_msg_preview, nao_lidas, tags, criado_em, atualizado_em, intent_summary, notas, ia_pausada')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: false }),
      ])
      if (sRes.error) throw sRes.error
      if (cRes.error) throw cRes.error
      setStages((sRes.data || []) as Stage[])
      setContacts((cRes.data || []) as Contact[])
      if (sRes.data && sRes.data.length > 0 && !newLeadStageId) {
        setNewLeadStageId(sRes.data[0].id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar o pipeline.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant, newLeadStageId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const stageMap = useMemo(() => {
    const map = new Map<string, Stage>()
    for (const s of stages) map.set(s.id, s)
    return map
  }, [stages])

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return contacts.filter((c) => {
      if (tempFilter !== 'todos' && classifyLeadQualification(c, stageMap) !== tempFilter) {
        return false
      }
      if (!q) return true
      return (
        (c.nome || '').toLowerCase().includes(q) ||
        (c.telefone || '').toLowerCase().includes(q) ||
        (c.empresa || '').toLowerCase().includes(q)
      )
    })
  }, [contacts, search, tempFilter, stageMap])

  const totalPipelineValue = useMemo(
    () => filteredContacts.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0),
    [filteredContacts]
  )

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id))
  }

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null)
    const { active, over } = event
    if (!over || !currentTenant) return
    const contactId = String(active.id)
    const targetStageId = String(over.id)
    const current = contacts.find((c) => c.id === contactId)
    if (!current || current.stage_id === targetStageId) return

    const prevStageId = current.stage_id
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, stage_id: targetStageId } : c))
    )

    const { error: updErr } = await supabase
      .from('contacts')
      .update({ stage_id: targetStageId })
      .eq('id', contactId)
      .eq('tenant_id', currentTenant.id)

    if (updErr) {
      setContacts((prev) =>
        prev.map((c) => (c.id === contactId ? { ...c, stage_id: prevStageId } : c))
      )
      toast.error('Não foi possível mover o lead.')
      return
    }
    const targetStage = stageMap.get(targetStageId)
    toast.success(`Lead movido para ${targetStage?.nome || 'nova etapa'}.`)
  }

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !newLeadName.trim()) return
    setSaving(true)
    try {
      const cleanPhone = newLeadPhone.replace(/\D/g, '')
      const chatId = cleanPhone ? `${cleanPhone}@c.us` : `manual_${crypto.randomUUID()}`
      const { error: insErr } = await supabase.from('contacts').insert({
        tenant_id: currentTenant.id,
        nome: newLeadName.trim(),
        telefone: newLeadPhone.trim() || null,
        chat_id: chatId,
        stage_id: newLeadStageId || stages[0]?.id || null,
        valor_estimado: newLeadValue ? Number(newLeadValue.replace(',', '.')) : null,
        canal: 'WhatsApp',
      })
      if (insErr) throw insErr
      toast.success('Lead adicionado ao pipeline.')
      setNewLeadName('')
      setNewLeadPhone('')
      setNewLeadValue('')
      setLeadModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar lead.')
    } finally {
      setSaving(false)
    }
  }

  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !newStageName.trim()) return
    setSaving(true)
    try {
      const { error: insErr } = await supabase.from('pipeline_stages').insert({
        tenant_id: currentTenant.id,
        nome: newStageName.trim(),
        cor: newStageColor,
        ordem: stages.length,
        is_inicial: stages.length === 0,
      })
      if (insErr) throw insErr
      toast.success('Etapa criada com sucesso.')
      setNewStageName('')
      setStageModalOpen(false)
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar etapa.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <PipelineSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Pipeline"
        subtitle={`Arraste os leads entre as etapas do funil · Total filtrado: ${formatBrl(totalPipelineValue)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FintechButton variant="secondary" onClick={() => navigate('/leads')}>
              <List className="w-4 h-4" />
              <span>Ver em lista</span>
            </FintechButton>
            {canManageWorkspace && (
              <FintechButton variant="secondary" onClick={() => setStageModalOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>Nova etapa</span>
              </FintechButton>
            )}
            <FintechButton variant="contrast" onClick={() => setLeadModalOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Novo lead</span>
            </FintechButton>
          </div>
        }
      />

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadData()} />
      ) : (
        <>
          <div data-tour-focus="pipeline-board">
            <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar lead por nome, telefone ou empresa..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </div>

            <SegmentedControl
              options={[
                { value: 'todos' as const, label: 'Todos' },
                { value: 'quente' as const, label: 'Quentes' },
                { value: 'morno' as const, label: 'Mornos' },
                { value: 'frio' as const, label: 'Frios' },
              ]}
              value={tempFilter}
              onChange={setTempFilter}
            />
          </FintechCard>
          </div>

          {stages.length === 0 ? (
            <EmptyStateCard
              icon={Kanban}
              title="Nenhuma etapa configurada"
              description="Crie a primeira etapa do seu funil comercial para começar a organizar leads em Kanban."
              action={
                canManageWorkspace ? (
                  <FintechButton variant="contrast" onClick={() => setStageModalOpen(true)}>
                    <Plus className="w-4 h-4" />
                    <span>Criar primeira etapa</span>
                  </FintechButton>
                ) : undefined
              }
            />
          ) : filteredContacts.length === 0 && contacts.length === 0 ? (
            <EmptyStateCard
              icon={Kanban}
              title="Seu pipeline ainda está vazio"
              description="Adicione um lead manualmente ou conecte seu WhatsApp para receber oportunidades automaticamente."
              action={
                <FintechButton variant="contrast" onClick={() => setLeadModalOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Adicionar primeiro lead</span>
                </FintechButton>
              }
            />
          ) : (
            <DndContext
              sensors={sensors}
              onDragStart={handleDragStart}
              onDragCancel={() => setActiveDragId(null)}
              onDragEnd={handleDragEnd}
            >
              <div className="flex gap-4 overflow-x-auto pb-3 items-stretch">
                {stages.map((stage) => {
                  const stageContacts = filteredContacts.filter((c) => {
                    if (c.stage_id === stage.id) return true
                    if (!c.stage_id && stage.id === stages[0].id) return true
                    return false
                  })
                  return (
                    <PipelineColumn
                      key={stage.id}
                      stage={stage}
                      items={stageContacts}
                      stageMap={stageMap}
                      onOpenChat={(id) => navigate(`/inbox?contato=${id}`)}
                      onOpenDetail={openLeadDetail}
                    />
                  )
                })}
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
                              <PipelineCardContent
                                contact={activeContact}
                                stageColor={activeStage?.cor || '#246BFF'}
                                temperature={classifyLeadQualification(activeContact, stageMap)}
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
          )}
        </>
      )}

      {/* Drawer lateral direito: Detalhes / Edição do lead */}
      {editingLead && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end backdrop-blur-sm"
          onClick={() => setEditingLead(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Detalhes do lead"
            onSubmit={handleSaveLeadEdit}
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-[440px] border-l border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200"
          >
            <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-[var(--crm-border)] shrink-0">
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold text-[var(--crm-text)] truncate">
                  {editingLead.nome || editingLead.telefone || 'Detalhes do lead'}
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Canal: {editingLead.canal || 'WhatsApp'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {(() => {
                const scoreInfo = computeLeadScore({
                  lead_temperature: editingLead.lead_temperature,
                  comprou: editingLead.comprou,
                  valor_estimado: editingLead.valor_estimado,
                  ultima_msg_em: editingLead.ultima_msg_em,
                  nao_lidas: editingLead.nao_lidas,
                  empresa: editingLead.empresa,
                  canal: editingLead.canal,
                  tags: editingLead.tags,
                })
                const tempMeta = TEMP_META[classifyLeadQualification(editingLead, stageMap)]
                return (
                  <div className="space-y-3 pb-4 border-b border-[var(--crm-border)]">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={tempMeta.tone}>{tempMeta.label}</StatusBadge>
                      <span
                        title={scoreInfo.reasons.join(' · ') || 'Lead score automático'}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${scoreInfo.badgeClass}`}
                      >
                        Score {scoreInfo.score}
                      </span>
                      <StatusBadge tone={editingLead.ia_pausada ? 'warning' : 'success'}>
                        {editingLead.ia_pausada ? 'IA pausada / Transbordo' : 'IA ativa'}
                      </StatusBadge>
                    </div>

                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--crm-text)]">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--crm-accent)]" />
                        <span>Resumo da IA</span>
                      </div>
                      <p className="text-[12.5px] leading-relaxed text-[var(--crm-text-muted)] whitespace-pre-line">
                        {editingLead.intent_summary?.trim() ||
                          'A IA ainda não gerou um resumo para este lead.'}
                      </p>
                    </div>

                    {editingLead.ultima_msg_preview && (
                      <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 px-3 py-2">
                        <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] mb-0.5">
                          Última mensagem
                          {editingLead.ultima_msg_em
                            ? ` · ${new Date(editingLead.ultima_msg_em).toLocaleString('pt-BR', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}`
                            : ''}
                        </p>
                        <p className="text-[12px] text-[var(--crm-text)] line-clamp-3">
                          {editingLead.ultima_msg_preview}
                        </p>
                      </div>
                    )}

                    {Array.isArray(editingLead.tags) && editingLead.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {editingLead.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 py-0.5 text-[11px] text-[var(--crm-text-muted)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}

              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Nome</label>
                <input
                  value={editLeadName}
                  onChange={(e) => setEditLeadName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Telefone</label>
                  <input
                    value={editLeadPhone}
                    onChange={(e) => setEditLeadPhone(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Empresa</label>
                  <input
                    value={editLeadCompany}
                    onChange={(e) => setEditLeadCompany(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Valor (R$)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editLeadValue}
                  onChange={(e) => setEditLeadValue(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Etapa</label>
                  <select
                    value={editLeadStageId}
                    onChange={(e) => setEditLeadStageId(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                  >
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Status</label>
                  <select
                    value={editLeadTemp}
                    onChange={(e) => setEditLeadTemp(e.target.value as LeadTemperature)}
                    className="w-full h-10 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                  >
                    <option value="quente">Quente</option>
                    <option value="morno">Morno</option>
                    <option value="frio">Frio</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">
                  Nota / Anotações internas
                </label>
                <textarea
                  rows={4}
                  value={editLeadNotes}
                  onChange={(e) => setEditLeadNotes(e.target.value)}
                  placeholder="Adicione observações, histórico ou contexto comercial deste lead..."
                  className="w-full p-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] resize-y focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 px-6 py-4 border-t border-[var(--crm-border)] bg-[var(--crm-surface)] shrink-0">
              <FintechButton
                type="button"
                variant="secondary"
                onClick={() => navigate(`/inbox?contato=${editingLead.id}`)}
              >
                <MessageSquare className="w-4 h-4" />
                <span>Abrir conversa</span>
              </FintechButton>
              <div className="flex items-center gap-2">
                <FintechButton type="button" variant="secondary" onClick={() => setEditingLead(null)}>
                  Cancelar
                </FintechButton>
                <FintechButton type="submit" variant="contrast" loading={saving}>
                  Salvar
                </FintechButton>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Novo lead */}
      {leadModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setLeadModalOpen(false)}
        >
          <form
            onSubmit={handleCreateLead}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">Novo lead</h2>
              <button
                type="button"
                onClick={() => setLeadModalOpen(false)}
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Nome</label>
                <input
                  required
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="Nome do contato"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Telefone (WhatsApp)</label>
                <input
                  value={newLeadPhone}
                  onChange={(e) => setNewLeadPhone(e.target.value)}
                  placeholder="+55 41 99999-9999"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Valor estimado (R$)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newLeadValue}
                    onChange={(e) => setNewLeadValue(e.target.value)}
                    placeholder="0,00"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-medium text-[var(--crm-text)]">Etapa inicial</label>
                  <select
                    value={newLeadStageId}
                    onChange={(e) => setNewLeadStageId(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setLeadModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Salvar lead
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Nova etapa */}
      {stageModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setStageModalOpen(false)}
        >
          <form
            onSubmit={handleCreateStage}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">Nova etapa</h2>
              <button
                type="button"
                onClick={() => setStageModalOpen(false)}
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Nome da etapa</label>
                <input
                  required
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  placeholder="Ex.: Proposta enviada"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-medium text-[var(--crm-text)]">Cor</label>
                <input
                  type="color"
                  value={newStageColor}
                  onChange={(e) => setNewStageColor(e.target.value)}
                  className="w-14 h-10 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] cursor-pointer"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <FintechButton type="button" variant="secondary" onClick={() => setStageModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={saving}>
                Criar etapa
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default PipelinePage
