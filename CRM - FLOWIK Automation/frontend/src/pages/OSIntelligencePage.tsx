import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import {
  Plus,
  Send,
  Trash2,
  Loader2,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  History,
  X,
  Gauge,
} from 'lucide-react'

interface ActionRecord {
  tool: string
  label: string
  detail: string
  route?: string
}

interface ChatThread {
  id: string
  titulo: string
  criado_em: string
  atualizado_em: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'tool'
  conteudo: string
  char_count: number
  actions_taken: ActionRecord[]
  criado_em: string
}

interface WeeklyUsage {
  chars_used: number
  chars_limit: number
  chars_remaining: number
  requests_count: number
  week_start: string
  resets_at: string
}

const QUICK_PROMPTS = [
  {
    title: 'Resumir funil e leads quentes',
    prompt: 'Resuma meu funil atual e liste os leads mais quentes com próximos passos.',
  },
  {
    title: 'Follow-up para leads parados',
    prompt: 'Crie mensagens curtas de follow-up no WhatsApp para meus leads sem resposta.',
  },
  {
    title: 'Montar proposta com produtos',
    prompt: 'Consulte meus produtos ativos e monte um modelo de proposta comercial.',
  },
  {
    title: 'Analisar canais com melhor ROI',
    prompt: 'Analise meus canais de aquisição comparando custo e valor estimado.',
  },
]

function OSIntelligenceLogo({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="drop-shadow-[0_0_16px_rgba(139,92,246,0.45)]"
    >
      <g stroke="#7C3AED" strokeWidth="2.4" strokeLinecap="round">
        <ellipse cx="32" cy="32" rx="22" ry="11" transform="rotate(0 32 32)" />
        <ellipse cx="32" cy="32" rx="22" ry="11" transform="rotate(45 32 32)" stroke="#A78BFA" />
        <ellipse cx="32" cy="32" rx="22" ry="11" transform="rotate(90 32 32)" />
        <ellipse cx="32" cy="32" rx="22" ry="11" transform="rotate(135 32 32)" stroke="#C4B5FD" />
      </g>
      <circle cx="32" cy="32" r="3.5" fill="#A78BFA" />
    </svg>
  )
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-white/[0.08] font-mono text-[12px] text-[#C4B5FD]"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="space-y-1.5 text-[14px] leading-relaxed text-white/85">
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-1.5" />
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
          const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '')
          return (
            <p key={i} className="font-semibold text-white pt-1">
              {renderInlineFormatting(cleanHeading)}
            </p>
          )
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-[#A78BFA] mt-0.5 select-none">•</span>
              <span className="flex-1">{renderInlineFormatting(trimmed.slice(2))}</span>
            </div>
          )
        }
        return <p key={i}>{renderInlineFormatting(line)}</p>
      })}
    </div>
  )
}

export function OSIntelligencePage() {
  const { user } = useAuth()
  const { currentTenant } = useTenant()
  const navigate = useNavigate()

  const [threads, setThreads] = useState<ChatThread[]>([])
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadingThreads, setLoadingThreads] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false)

  const [usage, setUsage] = useState<WeeklyUsage>({
    chars_used: 0,
    chars_limit: 1000,
    chars_remaining: 1000,
    requests_count: 0,
    week_start: '',
    resets_at: '',
  })

  const viewportRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const loadUsage = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_ai_weekly_usage')
    if (!error && data && typeof data === 'object') {
      const u = data as unknown as WeeklyUsage
      setUsage({
        chars_used: Number(u.chars_used ?? 0),
        chars_limit: Number(u.chars_limit ?? 1000),
        chars_remaining: Number(u.chars_remaining ?? 1000),
        requests_count: Number(u.requests_count ?? 0),
        week_start: String(u.week_start ?? ''),
        resets_at: String(u.resets_at ?? ''),
      })
    }
  }, [])

  const loadThreads = useCallback(async () => {
    if (!currentTenant || !user) return
    setLoadingThreads(true)
    const { data, error } = await supabase
      .from('ai_chat_threads')
      .select('id, titulo, criado_em, atualizado_em')
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', user.id)
      .order('atualizado_em', { ascending: false })
      .limit(30)

    if (!error && data) {
      setThreads(data)
    }
    setLoadingThreads(false)
  }, [currentTenant?.id, user?.id])

  const loadMessages = useCallback(
    async (threadId: string) => {
      if (!currentTenant || !user) return
      setLoadingMessages(true)
      const { data, error } = await supabase
        .from('ai_chat_messages')
        .select('id, role, conteudo, char_count, actions_taken, criado_em')
        .eq('thread_id', threadId)
        .eq('tenant_id', currentTenant.id)
        .eq('user_id', user.id)
        .order('criado_em', { ascending: true })

      if (!error && data) {
        setMessages(
          data.map((m) => ({
            id: m.id,
            role: m.role,
            conteudo: m.conteudo,
            char_count: m.char_count,
            actions_taken: Array.isArray(m.actions_taken)
              ? (m.actions_taken as unknown as ActionRecord[])
              : [],
            criado_em: m.criado_em,
          }))
        )
      }
      setLoadingMessages(false)
    },
    [currentTenant?.id, user?.id]
  )

  useEffect(() => {
    setActiveThreadId(null)
    setMessages([])
    setErrorBanner(null)
    loadThreads()
    loadUsage()
  }, [loadThreads, loadUsage])

  useEffect(() => {
    const timer = setTimeout(() => {
      if (viewportRef.current) {
        viewportRef.current.scrollTop = viewportRef.current.scrollHeight
      }
    }, 120)
    return () => clearTimeout(timer)
  }, [messages, sending])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
  }, [draft])

  const handleNewChat = () => {
    setActiveThreadId(null)
    setMessages([])
    setErrorBanner(null)
    setMobileHistoryOpen(false)
    textareaRef.current?.focus()
  }

  const handleSelectThread = async (threadId: string) => {
    setActiveThreadId(threadId)
    setErrorBanner(null)
    setMobileHistoryOpen(false)
    await loadMessages(threadId)
  }

  const handleDeleteThread = async (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!currentTenant || !user) return
    const { error } = await supabase
      .from('ai_chat_threads')
      .delete()
      .eq('id', threadId)
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', user.id)

    if (error) {
      toast.error('Erro ao excluir conversa.')
      return
    }
    setThreads((prev) => prev.filter((t) => t.id !== threadId))
    if (activeThreadId === threadId) {
      setActiveThreadId(null)
      setMessages([])
    }
  }

  const trimmedDraft = draft.trim()
  const draftChars = [...trimmedDraft].length
  const exceedsQuota = draftChars > usage.chars_remaining
  const quotaDepleted = usage.chars_remaining <= 0

  const sendMessage = async (textOverride?: string) => {
    const textToSend = (textOverride ?? draft).trim()
    const chars = [...textToSend].length
    if (!currentTenant || !textToSend || sending) return

    if (chars > usage.chars_remaining) {
      const msg =
        usage.chars_remaining <= 0
          ? 'Você atingiu o limite semanal de 1.000 caracteres na OS Intelligence.'
          : `Sua mensagem tem ${chars} caracteres, mas restam apenas ${usage.chars_remaining} nesta semana.`
      setErrorBanner(msg)
      toast.error(msg)
      return
    }

    setErrorBanner(null)
    setSending(true)
    if (!textOverride) setDraft('')

    const tempUserId = `temp-user-${Date.now()}`
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      role: 'user',
      conteudo: textToSend,
      char_count: chars,
      actions_taken: [],
      criado_em: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, optimisticUser])

    try {
      const { data, error } = await supabase.functions.invoke('crm-ai-assistant', {
        body: {
          tenant_id: currentTenant.id,
          thread_id: activeThreadId || undefined,
          message: textToSend,
        },
      })

      if (error || data?.error) {
        let serverMessage = data?.error || error?.message || 'Erro ao consultar a OS Intelligence.'
        if (error && 'context' in error && error.context instanceof Response) {
          try {
            const errJson = await error.context.json()
            if (errJson?.error) serverMessage = errJson.error
            if (errJson?.usage) setUsage(errJson.usage as WeeklyUsage)
          } catch {
            // fallback para mensagem padrão
          }
        }
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId))
        if (!textOverride) setDraft(textToSend)
        setErrorBanner(serverMessage)
        toast.error(serverMessage)
        loadUsage()
        return
      }

      if (data?.usage) {
        setUsage(data.usage as WeeklyUsage)
      } else {
        loadUsage()
      }

      const returnedThreadId = String(data.thread_id)
      const returnedTitle = String(data.thread_title || textToSend.slice(0, 56))
      const assistantMsg = data.assistant_message as ChatMessage

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsg.id,
          role: 'assistant',
          conteudo: assistantMsg.conteudo,
          char_count: 0,
          actions_taken: Array.isArray(assistantMsg.actions_taken)
            ? assistantMsg.actions_taken
            : [],
          criado_em: assistantMsg.criado_em,
        },
      ])

      if (!activeThreadId) {
        setActiveThreadId(returnedThreadId)
        setThreads((prev) => [
          {
            id: returnedThreadId,
            titulo: returnedTitle,
            criado_em: new Date().toISOString(),
            atualizado_em: new Date().toISOString(),
          },
          ...prev,
        ])
      } else {
        setThreads((prev) => {
          const hit = prev.find((t) => t.id === returnedThreadId)
          if (!hit) return prev
          const updated = { ...hit, atualizado_em: new Date().toISOString() }
          return [updated, ...prev.filter((t) => t.id !== returnedThreadId)]
        })
      }
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const usagePct = Math.min(100, Math.round((usage.chars_used / Math.max(usage.chars_limit, 1)) * 100))
  const progressBarColor =
    usagePct >= 95 ? 'bg-rose-500' : usagePct >= 75 ? 'bg-amber-400' : 'bg-[#8B5CF6]'

  const resetLabel = usage.resets_at
    ? new Date(usage.resets_at).toLocaleDateString('pt-BR', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      })
    : 'próxima semana'

  const historySidebarContent = (
    <div className="flex flex-col h-full bg-[#0A0A0E] border-r border-white/[0.06] text-white">
      <div className="p-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-2 rounded-full bg-[#141419] hover:bg-[#1C1C24] border border-white/[0.08] px-4 py-2 text-xs font-medium text-white/90 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-white/75" />
          <span>Nova conversa</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileHistoryOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-white/55 hover:text-white"
          aria-label="Fechar histórico"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3 min-h-0">
        <p className="px-2.5 mb-2 text-[11px] font-medium text-white/45 select-none">
          Últimos 30 dias
        </p>

        {loadingThreads ? (
          <div className="px-3 py-4 text-xs text-white/40 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Carregando histórico...
          </div>
        ) : threads.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-white/35">
            Suas conversas comerciais aparecerão aqui.
          </p>
        ) : (
          <div className="space-y-1">
            {threads.map((t) => {
              const isSelected = t.id === activeThreadId
              return (
                <div
                  key={t.id}
                  onClick={() => handleSelectThread(t.id)}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#1B1E28] text-white font-medium'
                      : 'text-white/65 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="truncate flex-1">{t.titulo}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteThread(t.id, e)}
                    title="Excluir conversa"
                    className="opacity-0 group-hover:opacity-100 text-white/40 hover:text-rose-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Rodapé com Cota Semanal de 1.000 caracteres */}
      <div className="p-4 border-t border-white/[0.06] space-y-2 shrink-0">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-white/80">
            <Gauge className="w-3.5 h-3.5 text-[#A78BFA]" />
            Cota semanal
          </span>
          <span className="font-mono tabular-nums text-white/60">
            {usage.chars_used}/{usage.chars_limit}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${progressBarColor}`}
            style={{ width: `${Math.max(usagePct, usage.chars_used > 0 ? 4 : 0)}%` }}
          />
        </div>
        <p className="text-[10px] text-white/40">
          Restam <span className="font-mono text-white/70">{usage.chars_remaining}</span> chars ·
          renova {resetLabel}
        </p>
      </div>
    </div>
  )

  return (
    <div className="h-full w-full flex overflow-hidden bg-[#060609] text-white">
      {/* Sidebar Desktop de Histórico */}
      <aside className="hidden md:block w-[260px] shrink-0 h-full">{historySidebarContent}</aside>

      {/* Drawer Mobile de Histórico */}
      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileHistoryOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{historySidebarContent}</div>
        </div>
      )}

      {/* Área Central do Chat */}
      <div className="flex-1 min-w-0 h-full flex flex-col relative">
        {/* Barra móvel compacta */}
        <div className="md:hidden flex items-center justify-between px-4 py-2.5 border-b border-white/[0.06] bg-[#0A0A0E]">
          <button
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs text-white/75 hover:text-white cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>Histórico</span>
          </button>
          <span className="text-[11px] font-mono text-white/60">
            {usage.chars_remaining} / {usage.chars_limit} chars
          </span>
        </div>

        {/* Corpo rolável: Boas-vindas ou Conversa */}
        <div ref={viewportRef} className="flex-1 overflow-y-auto min-h-0">
          {loadingMessages ? (
            <div className="h-full flex items-center justify-center text-xs text-white/50 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#8B5CF6]" />
              Carregando conversa...
            </div>
          ) : messages.length === 0 ? (
            <div className="min-h-full flex flex-col justify-center max-w-2xl w-full mx-auto px-6 py-10">
              <div className="space-y-4">
                <OSIntelligenceLogo size={46} />
                <div className="space-y-2">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                    Bem-vindo de volta
                  </h1>
                  <p className="text-sm text-white/60 leading-relaxed max-w-xl">
                    Sou a <span className="text-white/90 font-medium">OS Intelligence</span> — sua
                    assistente comercial conectada ao workspace{' '}
                    <span className="text-[#C4B5FD] font-medium">
                      {currentTenant?.nome || 'atual'}
                    </span>
                    . Posso consultar leads, produtos, criar agendamentos e atualizar seu funil.
                  </p>
                </div>

                {/* 4 Atalhos Comerciais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-4">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={sending || quotaDepleted}
                      onClick={() => setDraft(item.prompt)}
                      className="text-left p-3.5 rounded-xl bg-[#111116] hover:bg-[#17171F] border border-white/[0.07] hover:border-[#8B5CF6]/50 transition-all cursor-pointer disabled:opacity-50 group"
                    >
                      <p className="text-xs font-medium text-white/90 group-hover:text-white flex items-center justify-between gap-2">
                        <span>{item.title}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-white/35 group-hover:text-[#A78BFA] shrink-0" />
                      </p>
                      <p className="text-[11px] text-white/45 mt-1 line-clamp-1">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[82%] rounded-2xl bg-[#171722] border border-white/[0.08] px-4 py-3 text-[14px] text-white/95 whitespace-pre-wrap">
                      {msg.conteudo}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-3.5">
                    <div className="shrink-0 w-7 h-7 rounded-full bg-[#141419] border border-[#8B5CF6]/35 flex items-center justify-center mt-0.5">
                      <OSIntelligenceLogo size={18} />
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <FormattedMessage text={msg.conteudo} />

                      {msg.actions_taken && msg.actions_taken.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {msg.actions_taken.map((act, idx) => (
                            <button
                              key={`${act.tool}-${idx}`}
                              type="button"
                              onClick={() => act.route && navigate(act.route)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#161424] border border-[#8B5CF6]/30 hover:border-[#A78BFA] text-[11px] text-[#C4B5FD] cursor-pointer transition-colors"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span className="font-medium">{act.label}:</span>
                              <span className="text-white/75 truncate max-w-[220px]">
                                {act.detail}
                              </span>
                              {act.route && <ArrowUpRight className="w-3 h-3 shrink-0" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}

              {sending && (
                <div className="flex items-center gap-3.5 text-xs text-white/55">
                  <div className="shrink-0 w-7 h-7 rounded-full bg-[#141419] border border-[#8B5CF6]/35 flex items-center justify-center">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#A78BFA]" />
                  </div>
                  <span>OS Intelligence analisando dados do seu CRM...</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Barra de Envio em Pílula na Base (estilo referência) */}
        <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 pb-4 pt-2 shrink-0 space-y-2">
          {(errorBanner || quotaDepleted || exceedsQuota) && (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="flex-1">
                {errorBanner ||
                  (quotaDepleted
                    ? `Cota semanal de 1.000 caracteres esgotada. Renovação em ${resetLabel}.`
                    : `Mensagem com ${draftChars} chars excede os ${usage.chars_remaining} chars restantes da semana.`)}
              </span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className={`rounded-[26px] border-[1.5px] bg-[#111116] px-4 py-2 flex items-end gap-3 transition-all ${
              exceedsQuota || quotaDepleted
                ? 'border-amber-500/60'
                : 'border-[#8B5CF6]/75 focus-within:border-[#A78BFA] shadow-[0_0_24px_rgba(139,92,246,0.18)]'
            }`}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              disabled={sending || quotaDepleted}
              onChange={(e) => {
                setDraft(e.target.value)
                if (errorBanner) setErrorBanner(null)
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                quotaDepleted
                  ? 'Cota semanal de 1.000 caracteres atingida...'
                  : 'Pergunte qualquer coisa à OS Intelligence...'
              }
              className="flex-1 bg-transparent resize-none border-0 outline-none text-sm text-white placeholder:text-white/40 py-1.5 max-h-32 leading-relaxed disabled:opacity-60"
            />

            <div className="flex items-center gap-2.5 pb-0.5 shrink-0">
              <span
                className={`text-[11px] font-mono tabular-nums ${
                  exceedsQuota
                    ? 'text-rose-400 font-semibold'
                    : draftChars > 0
                      ? 'text-white/60'
                      : 'text-white/35'
                }`}
                title="Caracteres desta mensagem / restantes na semana"
              >
                {draftChars}/{usage.chars_remaining}
              </span>

              <button
                type="submit"
                disabled={sending || quotaDepleted || draftChars === 0 || exceedsQuota}
                aria-label="Enviar mensagem"
                className="w-8 h-8 rounded-full border border-white/15 bg-white/[0.06] hover:bg-[#8B5CF6] hover:border-[#8B5CF6] text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </form>

          <p className="text-center text-[11px] text-white/40 select-none">
            Gerado por OS Intelligence. Verifique a precisão das informações comerciais.
          </p>
        </div>
      </div>
    </div>
  )
}
