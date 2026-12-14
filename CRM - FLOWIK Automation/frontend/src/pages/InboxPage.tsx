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
  Search,
  Send,
  Bot,
  UserCheck,
  PanelRightClose,
  PanelRightOpen,
  Mic,
  Image as ImageIcon,
  FileText,
  Paperclip,
  MessageSquare,
  Phone,
  Calendar,
  Tag,
  AlertCircle,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Message = Tables<'messages'>
type Stage = Tables<'pipeline_stages'>
type Appointment = Tables<'appointments'>

type FilterMode = 'todas' | 'nao_lidas' | 'ia_pausada'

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

  // Painel lateral (edição rápida)
  const [notesDraft, setNotesDraft] = useState('')
  const [valorDraft, setValorDraft] = useState('')
  const [custoDraft, setCustoDraft] = useState('')
  const [empresaDraft, setEmpresaDraft] = useState('')
  const [tagInput, setTagInput] = useState('')

  // Scroll do chat: NUNCA usar scrollIntoView(), sempre scrollTop em viewportRef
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

  // Carrega contatos e estágios do tenant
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
    loadContactsAndStages()
  }, [currentTenant?.id])

  // Realtime para contacts e messages com filter tenant_id=eq.<id>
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
                .sort((a, b) =>
                  (b.ultima_msg_em || '').localeCompare(a.ultima_msg_em || '')
                )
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
          loadContactsAndStages()
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentTenant?.id, selectedContactId])

  // Carrega mensagens e agendamentos ao selecionar contato
  useEffect(() => {
    if (!currentTenant || !selectedContactId) {
      setMessages([])
      setAppointments([])
      return
    }

    const contact = contacts.find((c) => c.id === selectedContactId)
    if (contact) {
      setNotesDraft(contact.notas || '')
      setValorDraft(contact.valor_estimado != null ? String(contact.valor_estimado) : '')
      setCustoDraft(contact.custo != null ? String(contact.custo) : '')
      setEmpresaDraft(contact.empresa || '')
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

      // Zerar nao_lidas ao abrir conversa
      if (contact && contact.nao_lidas > 0) {
        await supabase
          .from('contacts')
          .update({ nao_lidas: 0 })
          .eq('id', selectedContactId!)
          .eq('tenant_id', currentTenant!.id)
      }
    }

    fetchConversation()
  }, [selectedContactId, currentTenant?.id])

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

  // Agrupamento de mensagens por data (Hoje / Ontem / dd de MMMM de yyyy / Sem data)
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
    toast.success(nextValue ? 'Conversa assumida! IA pausada.' : 'IA retomada para este contato.')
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
        // Fallback: se Edge Function ainda não estiver publicada no ambiente, grava direto e avisa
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
        toast.info('Mensagem salva no CRM (Edge Function waha-send pendente de deploy).')
      }
      scrollToBottom()
    } catch (err) {
      console.error(err)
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
    <div className="flex h-full overflow-hidden">
      {/* LeadList -> h-full w-[300px] shrink-0 */}
      <aside className="h-full w-[300px] shrink-0 border-r border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] flex flex-col">
        <div className="p-3 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
              Todas as Conversas
            </h2>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A] text-slate-600 dark:text-slate-300 tabular-nums">
              {filteredContacts.length}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar contato ou telefone..."
              className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-xs focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="inline-flex w-full rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] divide-x divide-[#D8E0EB] dark:divide-[#343C4A] overflow-hidden">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'nao_lidas', label: 'Não lidas' },
                { id: 'ia_pausada', label: 'IA pausada' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id)}
                className={`flex-1 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  filterMode === f.id
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-[#2F3643]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#1E232B] text-xs focus:outline-none focus:border-[#1D4ED8]"
          >
            <option value="all">Todos os estágios</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#343C4A]">
          {loadingContacts ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Carregando contatos...
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">Nenhuma conversa encontrada.</p>
              {import.meta.env.DEV && contacts.length === 0 && (
                <p className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">
                  Dica dev: Verifique se o usuário é membro deste tenant na tabela tenant_members (RLS).
                </p>
              )}
            </div>
          ) : (
            filteredContacts.map((contact) => {
              const active = contact.id === selectedContactId
              return (
                <button
                  key={contact.id}
                  onClick={() => handleSelectContact(contact.id)}
                  className={`w-full p-3 flex items-start gap-2.5 text-left transition-colors cursor-pointer border-l-[3px] ${
                    active
                      ? 'bg-blue-50/90 dark:bg-[#2F3643] border-l-[#1D4ED8]'
                      : 'border-l-transparent hover:bg-slate-50 dark:hover:bg-[#2F3643]/60'
                  }`}
                >
                  <div className="w-9 h-9 rounded-md bg-slate-200 dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-center font-bold text-xs text-slate-700 dark:text-slate-200 shrink-0">
                    {(contact.nome || contact.telefone || '?').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[#1E232B] dark:text-white truncate">
                        {contact.nome || contact.telefone || contact.chat_id}
                      </span>
                      {contact.ultima_msg_em && (
                        <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                          {format(new Date(contact.ultima_msg_em), 'HH:mm')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {contact.ultima_msg_preview || 'Sem mensagens'}
                      </p>
                      {contact.nao_lidas > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#1D4ED8] text-white shrink-0 tabular-nums">
                          {contact.nao_lidas}
                        </span>
                      )}
                    </div>
                    {contact.ia_pausada && (
                      <span className="inline-block mt-1 text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                        IA Pausada
                      </span>
                    )}
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* ChatArea -> flex-1 flex flex-col min-h-0 */}
      <section className="flex-1 flex flex-col min-h-0 bg-[#EEF2F6] dark:bg-[#1E232B]">
        {selectedContact ? (
          <>
            {/* Header -> shrink-0 */}
            <header className="shrink-0 h-13 px-4 border-b border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-800 text-[#1D4ED8] dark:text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
                  {(selectedContact.nome || '?').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#1E232B] dark:text-white truncate">
                    {selectedContact.nome || selectedContact.telefone}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate tabular-nums">
                    {selectedContact.empresa ? `${selectedContact.empresa} · ` : ''}
                    {selectedContact.telefone || selectedContact.chat_id}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleToggleIA}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    selectedContact.ia_pausada
                      ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                      : 'bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                  }`}
                >
                  {selectedContact.ia_pausada ? (
                    <>
                      <Bot className="w-3.5 h-3.5" /> Retomar IA
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" /> Assumir conversa
                    </>
                  )}
                </button>

                <button
                  onClick={() => setShowPanel((p) => !p)}
                  className="p-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] text-slate-500 hover:bg-slate-100 dark:hover:bg-[#323A47] cursor-pointer"
                  title="Alternar painel do contato"
                >
                  {showPanel ? (
                    <PanelRightClose className="w-4 h-4" />
                  ) : (
                    <PanelRightOpen className="w-4 h-4" />
                  )}
                </button>
              </div>
            </header>

            {/* Status bar -> shrink-0 */}
            <div className="shrink-0 px-4 py-1.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                {selectedContact.ia_pausada ? (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                    Atendimento humano ativo — IA pausada neste contato
                  </>
                ) : (
                  <>
                    <Bot className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    Assistente de IA ativo respondendo automaticamente
                  </>
                )}
              </span>
            </div>

            {/* Mensagens -> flex-1 overflow-y-auto min-h-0 */}
            <div
              ref={viewportRef}
              className="flex-1 overflow-y-auto min-h-0 p-4 space-y-4"
            >
              {loadingMessages ? (
                <div className="text-center text-xs text-slate-400 py-8">
                  Carregando mensagens...
                </div>
              ) : groupedMessages.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-8">
                  Nenhuma mensagem trocada ainda.
                </div>
              ) : (
                groupedMessages.map((group) => (
                  <div key={group.label} className="space-y-2.5">
                    <div className="flex justify-center my-2">
                      <span className="px-2.5 py-0.5 rounded bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
                            className={`max-w-[72%] rounded-md px-3.5 py-2 space-y-1 ${
                              isLead
                                ? 'bg-white dark:bg-[#272D37] text-[#1E232B] dark:text-slate-100 border border-[#D8E0EB] dark:border-[#343C4A]'
                                : isIA
                                ? 'bg-[#334155] text-white'
                                : 'bg-[#1D4ED8] text-white'
                            }`}
                          >
                            {!isLead && (
                              <div className="flex items-center gap-1 text-[10px] font-bold opacity-90 uppercase tracking-wider">
                                {isIA ? (
                                  <>
                                    <Bot className="w-3 h-3" /> IA
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-3 h-3" />{' '}
                                    {profile?.nome || 'Atendente'}
                                  </>
                                )}
                              </div>
                            )}

                            {msg.tipo !== 'texto' && (
                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-xs font-medium opacity-90">
                                  {renderMediaIcon(msg.tipo)}
                                  <span className="capitalize">{msg.tipo}</span>
                                </div>
                                {msg.tipo === 'imagem' && msg.media_url && (
                                  <img
                                    src={msg.media_url}
                                    alt="Mídia"
                                    className="max-h-56 rounded object-cover"
                                  />
                                )}
                              </div>
                            )}

                            <p className="text-sm whitespace-pre-wrap break-words">
                              {msg.conteudo || 'Mensagem sem conteúdo'}
                            </p>

                            <div className="text-right text-[10px] opacity-75 tabular-nums">
                              {msg.enviada_em
                                ? format(new Date(msg.enviada_em), 'HH:mm')
                                : ''}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Input area -> shrink-0 */}
            <form
              onSubmit={handleSendMessage}
              className="shrink-0 p-3 bg-white dark:bg-[#272D37] border-t border-[#D8E0EB] dark:border-[#343C4A] space-y-1.5 relative"
            >
              {draft.startsWith('/') && (
                <div className="absolute bottom-full left-3 right-3 mb-1 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] shadow-lg overflow-hidden z-20">
                  <div className="px-3 py-1.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Respostas Rápidas
                  </div>
                  {[
                    {
                      cmd: '/ola',
                      label: 'Saudação Inicial',
                      text: `Olá ${selectedContact.nome || ''}! Como posso ajudar hoje?`.trim(),
                    },
                    {
                      cmd: '/proposta',
                      label: 'Enviar Proposta',
                      text: 'Acabei de encaminhar os detalhes da proposta. Posso agendar uma breve ligação para alinharmos?',
                    },
                    {
                      cmd: '/agendar',
                      label: 'Sugerir Horário',
                      text: 'Qual o melhor dia e horário para realizarmos o seu atendimento?',
                    },
                    {
                      cmd: '/pix',
                      label: 'Dados de Pagamento',
                      text: 'Segue nossa chave PIX / link de pagamento. Assim que concluir, me envie o comprovante por aqui.',
                    },
                  ]
                    .filter((q) => q.cmd.includes(draft.trim().toLowerCase()) || draft.trim() === '/')
                    .map((item) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onClick={() => setDraft(item.text)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-[#2F3643] flex items-center justify-between gap-3 border-b last:border-b-0 border-slate-100 dark:border-[#343C4A] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#1D4ED8] dark:text-blue-400 mr-2 font-mono">
                            {item.cmd}
                          </span>
                          <span className="text-xs font-semibold text-[#1E232B] dark:text-white">
                            {item.label}
                          </span>
                          <p className="text-[11px] text-slate-500 truncate">{item.text}</p>
                        </div>
                      </button>
                    ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Digite uma mensagem ou '/' para respostas rápidas..."
                  className="flex-1 px-3 py-2 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="px-4 py-2 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </div>
              <p className="text-[10px] text-slate-400 px-0.5">
                Ao responder manualmente, a IA é pausada neste contato. Digite <span className="font-mono">/</span> para respostas rápidas.
              </p>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2.5">
            <div className="w-12 h-12 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-center text-slate-400">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-[#1E232B] dark:text-slate-200">
              Selecione uma conversa
            </h3>
            <p className="text-xs text-slate-500 max-w-xs">
              Escolha um contato na lista à esquerda para visualizar o histórico de mensagens e gerenciar o registro.
            </p>
          </div>
        )}
      </section>

      {/* ContactPanel -> h-full w-[320px] shrink-0 (SugarCRM Inspector) */}
      {showPanel && selectedContact && (
        <aside className="h-full w-[320px] shrink-0 border-l border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] overflow-y-auto divide-y divide-[#D8E0EB] dark:divide-[#343C4A]">
          <div className="p-4 space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Dados do Registro
            </h3>
            <div>
              <label className="text-[11px] font-semibold text-slate-500">Nome</label>
              <p className="text-sm font-bold text-[#1E232B] dark:text-white">
                {selectedContact.nome || 'Sem nome'}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>{selectedContact.telefone || selectedContact.chat_id}</span>
            </div>
            <div className="space-y-1 pt-1">
              <label className="text-[11px] font-semibold text-slate-500">Empresa</label>
              <input
                type="text"
                value={empresaDraft}
                onChange={(e) => setEmpresaDraft(e.target.value)}
                onBlur={() =>
                  handleUpdateContactField({ empresa: empresaDraft.trim() || null })
                }
                placeholder="Nome da empresa"
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs"
              />
            </div>
          </div>

          <div className="p-4 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pipeline & Origem
            </h3>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500">
                Estágio do Funil
              </label>
              <select
                value={selectedContact.stage_id || ''}
                onChange={(e) =>
                  handleUpdateContactField({ stage_id: e.target.value || null })
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs font-medium"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-500">Canal</label>
              <select
                value={selectedContact.canal || ''}
                onChange={(e) =>
                  handleUpdateContactField({ canal: e.target.value || null })
                }
                className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs"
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

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Valor (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={valorDraft}
                  onChange={(e) => setValorDraft(e.target.value)}
                  onBlur={() =>
                    handleUpdateContactField({
                      valor_estimado: valorDraft ? parseFloat(valorDraft) : null,
                    })
                  }
                  placeholder="0,00"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  Custo (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={custoDraft}
                  onChange={(e) => setCustoDraft(e.target.value)}
                  onBlur={() =>
                    handleUpdateContactField({
                      custo: custoDraft ? parseFloat(custoDraft) : null,
                    })
                  }
                  placeholder="0,00"
                  className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Tag className="w-3 h-3" /> Tags
            </label>
            <div className="flex flex-wrap gap-1.5">
              {selectedContact.tags.map((tag) => (
                <span
                  key={tag}
                  onClick={() => handleRemoveTag(tag)}
                  title="Clique para remover"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A] text-slate-700 dark:text-slate-300 text-[11px] font-medium cursor-pointer hover:bg-rose-100 hover:text-rose-700"
                >
                  {tag} ×
                </span>
              ))}
            </div>
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleAddTag}
              placeholder="Adicionar tag + Enter"
              className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs"
            />
          </div>

          <div className="p-4 space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Notas
            </label>
            <textarea
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onBlur={() => handleUpdateContactField({ notas: notesDraft })}
              placeholder="Anotações sobre o lead..."
              className="w-full px-2.5 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs resize-none"
            />
          </div>

          <div className="p-4 space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Agendamentos ({appointments.length})
            </label>
            {appointments.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum agendamento vinculado.</p>
            ) : (
              <div className="space-y-2">
                {appointments.map((apt) => (
                  <div
                    key={apt.id}
                    className="p-2.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{apt.titulo}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-[#1D4ED8] dark:text-blue-300 uppercase font-bold">
                        {apt.origem}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {format(new Date(apt.inicio), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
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
