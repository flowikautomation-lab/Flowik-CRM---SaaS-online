import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  FintechButton,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import {
  Bot,
  Calendar,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Phone,
  Search,
  Send,
  Tag,
  UserCheck,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Message = Tables<'messages'>
type Stage = Tables<'pipeline_stages'>
type Appointment = Tables<'appointments'>

type FilterMode = 'todas' | 'nao_lidas' | 'ia_pausada'

function getInitials(name: string | null, fallback: string | null): string {
  const src = (name || fallback || 'C').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return src.slice(0, 2).toUpperCase()
}

function InboxListSkeleton() {
  return (
    <div className="divide-y divide-[var(--crm-border)]" aria-busy="true" aria-label="Carregando conversas">
      {[1, 2, 3, 4, 5, 6].map((row) => (
        <div key={row} className="p-3.5 flex items-center gap-3">
          <SkeletonBlock className="h-9 w-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3.5 w-28" />
              <SkeletonBlock className="h-3 w-10" />
            </div>
            <SkeletonBlock className="h-3 w-44" />
          </div>
        </div>
      ))}
    </div>
  )
}

function InboxMessagesSkeleton() {
  return (
    <div className="space-y-4 py-4" aria-busy="true" aria-label="Carregando mensagens">
      <div className="flex justify-start">
        <SkeletonBlock className="h-14 w-64 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <SkeletonBlock className="h-12 w-72 rounded-2xl" />
      </div>
      <div className="flex justify-start">
        <SkeletonBlock className="h-16 w-56 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <SkeletonBlock className="h-10 w-52 rounded-2xl" />
      </div>
    </div>
  )
}

export function InboxPage() {
  const { currentTenant } = useTenant()
  const { profile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    searchParams.get('contato')
  )
  const [messages, setMessages] = useState<Message[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])

  const [loadingContacts, setLoadingContacts] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('todas')
  const [stageFilter, setStageFilter] = useState<string>('all')
  const [showPanel, setShowPanel] = useState(true)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

  const [notesDraft, setNotesDraft] = useState('')
  const [valorDraft, setValorDraft] = useState('')
  const [custoDraft, setCustoDraft] = useState('')
  const [empresaDraft, setEmpresaDraft] = useState('')
  const [tagInput, setTagInput] = useState('')

  // Scroll do chat sempre via scrollTop em viewportRef
  const viewportRef = useRef<HTMLDivElement>(null)
  const scrollToBottom = () => {
    setTimeout(() => {
      if (viewportRef.current) {
        viewportRef.current.scrollTop = viewportRef.current.scrollHeight
      }
    }, 120)
  }

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  )

  const loadContactsAndStages = async () => {
    if (!currentTenant) return
    setLoadingContacts(true)
    const [cRes, sRes] = await Promise.all([
      supabase
        .from('contacts')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('ultima_msg_em', { ascending: false, nullsFirst: false }),
      supabase
        .from('pipeline_stages')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true }),
    ])
    if (cRes.data) setContacts(cRes.data)
    if (sRes.data) setStages(sRes.data)
    setLoadingContacts(false)
  }

  useEffect(() => {
    setSelectedContactId(searchParams.get('contato'))
    void loadContactsAndStages()
  }, [currentTenant?.id])

  useEffect(() => {
    if (!currentTenant) return

    const channel = supabase
      .channel(`inbox-${currentTenant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'contacts',
          filter: `tenant_id=eq.${currentTenant.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setContacts((prev) => [payload.new as Contact, ...prev])
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Contact
            setContacts((prev) =>
              prev
                .map((c) => (c.id === updated.id ? updated : c))
                .sort((a, b) => (b.ultima_msg_em || '').localeCompare(a.ultima_msg_em || ''))
            )
          } else if (payload.eventType === 'DELETE') {
            setContacts((prev) => prev.filter((c) => c.id !== payload.old.id))
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `tenant_id=eq.${currentTenant.id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message
          if (newMsg.contact_id === selectedContactId) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev
              return [...prev, newMsg]
            })
            scrollToBottom()
          }
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          void loadContactsAndStages()
        }
      })

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.id, selectedContactId])

  useEffect(() => {
    if (!currentTenant || !selectedContactId) {
      setMessages([])
      setAppointments([])
      return
    }

    async function fetchConversation() {
      setLoadingMessages(true)
      const [mRes, aRes] = await Promise.all([
        supabase
          .from('messages')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .eq('contact_id', selectedContactId!)
          .order('criado_em', { ascending: true }),
        supabase
          .from('appointments')
          .select('*')
          .eq('tenant_id', currentTenant!.id)
          .eq('contact_id', selectedContactId!)
          .order('inicio', { ascending: true }),
      ])

      if (mRes.data) {
        setMessages(mRes.data)
        scrollToBottom()
      }
      if (aRes.data) {
        setAppointments(aRes.data)
      }
      setLoadingMessages(false)

      const current = contacts.find((c) => c.id === selectedContactId)
      if (current && current.nao_lidas > 0) {
        await supabase
          .from('contacts')
          .update({ nao_lidas: 0 })
          .eq('id', selectedContactId!)
          .eq('tenant_id', currentTenant!.id)
      }
    }

    void fetchConversation()
  }, [selectedContactId, currentTenant?.id])

  useEffect(() => {
    if (!selectedContact) {
      setNotesDraft('')
      setValorDraft('')
      setCustoDraft('')
      setEmpresaDraft('')
      return
    }
    setNotesDraft(selectedContact.notas || '')
    setValorDraft(selectedContact.valor_estimado != null ? String(selectedContact.valor_estimado) : '')
    setCustoDraft(selectedContact.custo != null ? String(selectedContact.custo) : '')
    setEmpresaDraft(selectedContact.empresa || '')
  }, [
    selectedContact?.id,
    selectedContact?.notas,
    selectedContact?.valor_estimado,
    selectedContact?.custo,
    selectedContact?.empresa,
  ])

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (filterMode === 'nao_lidas' && c.nao_lidas <= 0) return false
      if (filterMode === 'ia_pausada' && !c.ia_pausada) return false
      if (stageFilter !== 'all' && c.stage_id !== stageFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(q)
        const matchTel = (c.telefone || '').toLowerCase().includes(q)
        const matchPrev = (c.ultima_msg_preview || '').toLowerCase().includes(q)
        if (!matchNome && !matchTel && !matchPrev) return false
      }
      return true
    })
  }, [contacts, filterMode, stageFilter, search])

  const groupedMessages = useMemo(() => {
    const groups: { label: string; items: Message[] }[] = []
    for (const msg of messages) {
      let label = 'Sem data'
      if (msg.enviada_em) {
        const d = new Date(msg.enviada_em)
        if (isToday(d)) label = 'Hoje'
        else if (isYesterday(d)) label = 'Ontem'
        else label = format(d, "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
      }
      const lastGroup = groups[groups.length - 1]
      if (lastGroup && lastGroup.label === label) {
        lastGroup.items.push(msg)
      } else {
        groups.push({ label, items: [msg] })
      }
    }
    return groups
  }, [messages])

  const handleSelectContact = (id: string) => {
    setSelectedContactId(id)
    setSearchParams({ contato: id })
  }

  const handleToggleIA = async () => {
    if (!currentTenant || !selectedContact) return
    const nextValue = !selectedContact.ia_pausada
    const { error } = await supabase
      .from('contacts')
      .update({ ia_pausada: nextValue })
      .eq('id', selectedContact.id)
      .eq('tenant_id', currentTenant.id)

    if (error) {
      toast.error('Erro ao alterar status da IA.')
      return
    }
    toast.success(nextValue ? 'Conversa assumida. IA pausada.' : 'IA retomada para este contato.')
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !selectedContact || !draft.trim() || sending) return

    const texto = draft.trim()
    setSending(true)
    setDraft('')

    try {
      const { error: fnError } = await supabase.functions.invoke('waha-send', {
        body: {
          tenant_id: currentTenant.id,
          contact_id: selectedContact.id,
          text: texto,
        },
      })

      if (fnError) {
        const { error: dbErr } = await supabase.from('messages').insert({
          tenant_id: currentTenant.id,
          contact_id: selectedContact.id,
          direcao: 'out',
          remetente: 'humano',
          tipo: 'texto',
          conteudo: texto,
          enviada_em: new Date().toISOString(),
        })
        if (dbErr) throw dbErr
        await supabase
          .from('contacts')
          .update({ ia_pausada: true })
          .eq('id', selectedContact.id)
          .eq('tenant_id', currentTenant.id)
        toast.info('Mensagem salva no CRM (função de envio WhatsApp pendente).')
      }
      scrollToBottom()
    } catch {
      toast.error('Erro ao enviar mensagem.')
      setDraft(texto)
    } finally {
      setSending(false)
    }
  }

  const handleUpdateContactField = async (patch: Partial<Contact>) => {
    if (!currentTenant || !selectedContact) return
    const { error } = await supabase
      .from('contacts')
      .update(patch)
      .eq('id', selectedContact.id)
      .eq('tenant_id', currentTenant.id)

    if (error) {
      toast.error('Erro ao atualizar contato.')
    } else {
      toast.success('Contato atualizado.')
    }
  }

  const handleAddTag = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !tagInput.trim() || !selectedContact) return
    e.preventDefault()
    const newTag = tagInput.trim().toLowerCase()
    if (!selectedContact.tags.includes(newTag)) {
      await handleUpdateContactField({ tags: [...selectedContact.tags, newTag] })
    }
    setTagInput('')
  }

  const handleRemoveTag = async (tag: string) => {
    if (!selectedContact) return
    await handleUpdateContactField({
      tags: selectedContact.tags.filter((t) => t !== tag),
    })
  }

  const renderMediaIcon = (tipo: Message['tipo']) => {
    switch (tipo) {
      case 'audio':
        return <Mic className="w-3.5 h-3.5" />
      case 'imagem':
        return <ImageIcon className="w-3.5 h-3.5" />
      case 'pdf':
        return <FileText className="w-3.5 h-3.5" />
      default:
        return <Paperclip className="w-3.5 h-3.5" />
    }
  }

  return (
    <div className="flex h-full overflow-hidden bg-[var(--crm-bg)]">
      {/* Coluna esquerda: lista de conversas */}
      <aside className="h-full w-[310px] shrink-0 border-r border-[var(--crm-border)] bg-[var(--crm-surface)] flex flex-col">
        <div className="p-4 pl-6 border-b border-[var(--crm-border)] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[16px] font-semibold text-[var(--crm-text)]">Conversas</h1>
            <span className="text-[12px] font-medium px-2 py-0.5 rounded-md bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] tabular-nums">
              {filteredContacts.length}
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar contato ou telefone..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
            />
          </div>

          <SegmentedControl
            className="w-full justify-between [&>button]:flex-1 [&>button]:px-2"
            options={[
              { value: 'todas' as const, label: 'Todas' },
              { value: 'nao_lidas' as const, label: 'Não lidas' },
              { value: 'ia_pausada' as const, label: 'Pausada' },
            ]}
            value={filterMode}
            onChange={setFilterMode}
          />

          <select
            aria-label="Filtrar conversas por estágio"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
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

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--crm-border)]">
          {loadingContacts ? (
            <InboxListSkeleton />
          ) : filteredContacts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-[var(--crm-text-subtle)] mx-auto" />
              <p className="text-[13px] font-medium text-[var(--crm-text)]">Nenhuma conversa</p>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Ajuste os filtros ou aguarde novas mensagens no WhatsApp.
              </p>
            </div>
          ) : (
            filteredContacts.map((contact) => {
              const active = contact.id === selectedContactId
              return (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => handleSelectContact(contact.id)}
                  className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--crm-surface-2)]'
                      : 'hover:bg-[var(--crm-surface-2)]/55'
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-[var(--crm-surface-3)] border border-[var(--crm-border)] flex items-center justify-center font-semibold text-[12px] text-[var(--crm-text)] shrink-0">
                    {getInitials(contact.nome, contact.telefone)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                        {contact.nome || contact.telefone || contact.chat_id}
                      </span>
                      {contact.ultima_msg_em && (
                        <span className="text-[12px] text-[var(--crm-text-subtle)] shrink-0 tabular-nums">
                          {format(new Date(contact.ultima_msg_em), 'HH:mm')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-[13px] text-[var(--crm-text-muted)] truncate">
                        {contact.ultima_msg_preview || 'Sem mensagens'}
                      </p>
                      {contact.nao_lidas > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 text-[11px] font-semibold rounded-full bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] inline-flex items-center justify-center shrink-0 tabular-nums">
                          {contact.nao_lidas}
                        </span>
                      )}
                    </div>
                    {contact.ia_pausada && (
                      <div className="mt-1.5">
                        <StatusBadge tone="warning">IA pausada</StatusBadge>
                      </div>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* Coluna central: conversa */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--crm-bg)]">
        {selectedContact ? (
          <>
            <header className="shrink-0 h-16 px-5 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text)] flex items-center justify-center font-semibold text-[12px] shrink-0">
                  {getInitials(selectedContact.nome, selectedContact.telefone)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                      {selectedContact.nome || selectedContact.telefone}
                    </h2>
                    <StatusBadge tone={selectedContact.ia_pausada ? 'warning' : 'success'}>
                      {selectedContact.ia_pausada ? 'Humano' : 'IA ativa'}
                    </StatusBadge>
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)] truncate tabular-nums">
                    {selectedContact.empresa ? `${selectedContact.empresa} · ` : ''}
                    {selectedContact.telefone || selectedContact.chat_id}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <FintechButton
                  variant={selectedContact.ia_pausada ? 'contrast' : 'secondary'}
                  size="sm"
                  onClick={handleToggleIA}
                >
                  {selectedContact.ia_pausada ? (
                    <>
                      <Bot className="w-3.5 h-3.5" />
                      <span>Retomar IA</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Assumir conversa</span>
                    </>
                  )}
                </FintechButton>

                <button
                  type="button"
                  onClick={() => setShowPanel((p) => !p)}
                  aria-label="Alternar painel do contato"
                  title="Alternar painel do contato"
                  className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  {showPanel ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </header>

            <div ref={viewportRef} className="flex-1 overflow-y-auto min-h-0 p-5 space-y-4">
              {loadingMessages ? (
                <InboxMessagesSkeleton />
              ) : groupedMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center">
                  <EmptyStateCard
                    icon={MessageSquare}
                    title="Nenhuma mensagem trocada"
                    description="Envie a primeira mensagem abaixo para iniciar o atendimento com este contato."
                  />
                </div>
              ) : (
                groupedMessages.map((group) => (
                  <div key={group.label} className="space-y-3">
                    <div className="flex justify-center my-2">
                      <span className="px-3 py-1 rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                        {group.label}
                      </span>
                    </div>

                    {group.items.map((msg) => {
                      const isLead = msg.remetente === 'lead'
                      const isIA = msg.remetente === 'ia'

                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isLead ? 'justify-start' : 'justify-end'}`}
                        >
                          <div
                            className={`max-w-[72%] rounded-2xl px-4 py-2.5 space-y-1 ${
                              isLead
                                ? 'bg-[var(--crm-surface)] text-[var(--crm-text)] border border-[var(--crm-border)]'
                                : isIA
                                ? 'bg-[var(--crm-surface-2)] text-[var(--crm-text)] border border-[var(--crm-border-strong)]'
                                : 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                            }`}
                          >
                            {!isLead && (
                              <div className="flex items-center gap-1.5 text-[12px] font-medium opacity-80">
                                {isIA ? (
                                  <>
                                    <Bot className="w-3.5 h-3.5" />
                                    <span>Assistente IA</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>{profile?.nome || 'Atendente'}</span>
                                  </>
                                )}
                              </div>
                            )}

                            {msg.tipo !== 'texto' && (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[12px] font-medium opacity-90">
                                  {renderMediaIcon(msg.tipo)}
                                  <span className="capitalize">{msg.tipo}</span>
                                </div>
                                {msg.tipo === 'imagem' && msg.media_url && (
                                  <img
                                    src={msg.media_url}
                                    alt="Mídia enviada"
                                    className="max-h-56 rounded-xl object-cover"
                                  />
                                )}
                              </div>
                            )}

                            <p className="text-[14px] leading-[21px] whitespace-pre-wrap break-words">
                              {msg.conteudo || 'Mensagem sem conteúdo'}
                            </p>

                            <div className="text-right text-[11px] opacity-65 tabular-nums">
                              {msg.enviada_em ? format(new Date(msg.enviada_em), 'HH:mm') : ''}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="shrink-0 p-4 bg-[var(--crm-surface)] border-t border-[var(--crm-border)] space-y-2 relative"
            >
              {draft.startsWith('/') && (
                <div className="absolute bottom-full left-4 right-4 mb-2 rounded-xl bg-[var(--crm-surface)] border border-[var(--crm-border-strong)] shadow-xl overflow-hidden z-20">
                  <div className="px-4 py-2 bg-[var(--crm-surface-2)] border-b border-[var(--crm-border)] text-[12px] font-semibold text-[var(--crm-text-muted)]">
                    Respostas rápidas
                  </div>
                  {[
                    {
                      cmd: '/ola',
                      label: 'Saudação inicial',
                      text: `Olá ${selectedContact.nome || ''}! Como posso ajudar hoje?`.trim(),
                    },
                    {
                      cmd: '/proposta',
                      label: 'Enviar proposta',
                      text: 'Acabei de encaminhar os detalhes da proposta. Podemos confirmar os próximos passos por aqui?',
                    },
                    {
                      cmd: '/agendar',
                      label: 'Sugerir horário',
                      text: 'Qual o melhor dia e horário para realizarmos o seu atendimento?',
                    },
                    {
                      cmd: '/pix',
                      label: 'Dados de pagamento',
                      text: 'Segue nossa chave PIX / link de pagamento. Assim que concluir, me envie o comprovante por aqui.',
                    },
                  ]
                    .filter((q) => q.cmd.includes(draft.trim().toLowerCase()) || draft.trim() === '/')
                    .map((item) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onClick={() => setDraft(item.text)}
                        className="w-full px-4 py-2.5 text-left hover:bg-[var(--crm-surface-2)] border-b last:border-b-0 border-[var(--crm-border)] cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                            {item.cmd}
                          </span>
                          <span className="text-[13px] text-[var(--crm-text-muted)]">
                            {item.label}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--crm-text-subtle)] truncate mt-0.5">
                          {item.text}
                        </p>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Digite uma mensagem ou / para respostas rápidas..."
                  className="flex-1 h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                />
                <FintechButton
                  type="submit"
                  variant="contrast"
                  disabled={!draft.trim() || sending}
                  loading={sending}
                  className="h-10"
                >
                  <Send className="w-4 h-4" />
                  <span>Enviar</span>
                </FintechButton>
              </div>
              <p className="text-[12px] text-[var(--crm-text-subtle)]">
                Ao responder manualmente, a IA é pausada neste contato.
              </p>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8">
            <EmptyStateCard
              icon={MessageSquare}
              title="Selecione uma conversa"
              description="Escolha um contato na lista ao lado para visualizar o histórico de mensagens e gerenciar os dados do lead."
            />
          </div>
        )}
      </section>

      {/* Coluna direita: painel do contato */}
      {showPanel && selectedContact && (
        <aside className="hidden xl:block h-full w-[310px] shrink-0 border-l border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-y-auto divide-y divide-[var(--crm-border)]">
          <div className="p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">Dados do contato</h3>
            <div>
              <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                {selectedContact.nome || 'Sem nome'}
              </p>
              <div className="flex items-center gap-2 text-[13px] text-[var(--crm-text-muted)] mt-1 tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{selectedContact.telefone || selectedContact.chat_id}</span>
              </div>
            </div>
            <div className="space-y-1.5 pt-1">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                Empresa
              </label>
              <input
                type="text"
                value={empresaDraft}
                onChange={(e) => setEmpresaDraft(e.target.value)}
                onBlur={() =>
                  void handleUpdateContactField({ empresa: empresaDraft.trim() || null })
                }
                placeholder="Nome da empresa"
                className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
          </div>

          <div className="p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">Pipeline e origem</h3>
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                Estágio do funil
              </label>
              <select
                aria-label="Estágio do funil"
                value={selectedContact.stage_id || ''}
                onChange={(e) =>
                  void handleUpdateContactField({ stage_id: e.target.value || null })
                }
                className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Origem</label>
              <select
                aria-label="Origem do contato"
                value={selectedContact.canal || ''}
                onChange={(e) =>
                  void handleUpdateContactField({ canal: e.target.value || null })
                }
                className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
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

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={valorDraft}
                  onChange={(e) => setValorDraft(e.target.value)}
                  onBlur={() =>
                    void handleUpdateContactField({
                      valor_estimado: valorDraft ? parseFloat(valorDraft) : null,
                    })
                  }
                  placeholder="0,00"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Custo (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={custoDraft}
                  onChange={(e) => setCustoDraft(e.target.value)}
                  onBlur={() =>
                    void handleUpdateContactField({
                      custo: custoDraft ? parseFloat(custoDraft) : null,
                    })
                  }
                  placeholder="0,00"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
              <span>Tags</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {selectedContact.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => void handleRemoveTag(tag)}
                  title="Remover tag"
                  className="px-2.5 py-1 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] cursor-pointer transition-colors"
                >
                  {tag} ×
                </button>
              ))}
            </div>
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => void handleAddTag(e)}
              placeholder="Adicionar tag e pressionar Enter"
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
          </div>

          <div className="p-5 space-y-2">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">Notas</h3>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => void handleUpdateContactField({ notas: notesDraft })}
              placeholder="Anotações sobre o lead..."
              className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] resize-none"
            />
          </div>

          <div className="p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
              <span>Agendamentos ({appointments.length})</span>
            </h3>
            {appointments.length === 0 ? (
              <p className="text-[13px] text-[var(--crm-text-subtle)]">
                Nenhum agendamento vinculado.
              </p>
            ) : (
              <div className="divide-y divide-[var(--crm-border)]">
                {appointments.map((apt) => (
                  <div key={apt.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[var(--crm-text)] truncate">
                        {apt.titulo}
                      </span>
                      <StatusBadge tone={apt.origem === 'ia' ? 'info' : 'neutral'}>
                        {apt.origem === 'ia' ? 'IA' : 'Humano'}
                      </StatusBadge>
                    </div>
                    <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                      {format(new Date(apt.inicio), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
    </div>
  )
}
