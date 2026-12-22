import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import { FintechButton, FintechCard, SkeletonBlock, StatusBadge } from '@/components/ui/fintech'
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  FileText,
  Gauge,
  History,
  MessageCircle,
  MessagesSquare,
  Plug,
  Plus,
  Send,
  Table2,
  Trash2,
  Webhook,
  X,
} from 'lucide-react'

interface IntegrationProposal {
  id: string
  name: string
  description: string
  reason: string
  connected: boolean
  category: 'canais' | 'produtividade' | 'automacao'
  authType: 'google_oauth' | 'modal'
}

interface ActionRecord {
  tool: string
  label: string
  detail: string
  route?: string
  integration_proposals?: IntegrationProposal[]
}

const INTEGRATION_STYLE_MAP: Record<
  string,
  { tileBg: string; tileFg: string; icon: React.ComponentType<{ className?: string }> }
> = {
  google_calendar: { tileBg: '#1A73E8', tileFg: '#FFFFFF', icon: Calendar },
  google_sheets: { tileBg: '#0F9D58', tileFg: '#FFFFFF', icon: Table2 },
  whatsapp: { tileBg: '#25D366', tileFg: '#0D0D12', icon: MessageCircle },
  notion: { tileBg: '#FFFFFF', tileFg: '#0D0D12', icon: FileText },
  webhooks: { tileBg: '#353849', tileFg: '#F8F9FB', icon: Webhook },
  telegram: { tileBg: '#26A5E4', tileFg: '#FFFFFF', icon: Send },
  instagram_direct: { tileBg: '#E1306C', tileFg: '#FFFFFF', icon: Camera },
  facebook_messenger: { tileBg: '#0084FF', tileFg: '#FFFFFF', icon: MessagesSquare },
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
    title: 'Editar meu agente de IA',
    prompt: 'Revise meu agente de IA atual e ajuste o prompt para ser mais consultivo e ativar mensagens picadas.',
  },
  {
    title: 'Criar fluxo de automação',
    prompt: 'Crie um fluxo para palavra-chave "orçamento" que envie uma resposta inicial e marque a tag interesse.',
  },
  {
    title: 'Conectar Google Calendar',
    prompt: 'Quero que a IA agende reuniões direto na minha agenda. Me mostre as integrações recomendadas.',
  },
  {
    title: 'Resumir funil e leads quentes',
    prompt: 'Resuma meu funil atual, liste os leads mais quentes e sugira ajustes nas regras do funil.',
  },
]

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--crm-text)]">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <span
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] font-medium"
        >
          {part.slice(1, -1)}
        </span>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div className="space-y-1.5 text-[14px] leading-[22px] text-[var(--crm-text)]">
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-1.5" />
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
          const cleanHeading = trimmed.replace(/^#{1,3}\s+/, '')
          return (
            <p key={i} className="font-semibold text-[var(--crm-text)] pt-1">
              {renderInlineFormatting(cleanHeading)}
            </p>
          )
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="text-[var(--crm-text-muted)] mt-0.5 select-none">•</span>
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
  const { user, profile } = useAuth()
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null)
  const [aiDisabledError, setAiDisabledError] = useState(false)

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
            role:
              m.role === 'user' || m.role === 'assistant' || m.role === 'tool'
                ? m.role
                : 'assistant',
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
    void loadThreads()
    void loadUsage()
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
          ? 'Você atingiu o limite semanal de caracteres na Assistente.'
          : `Sua mensagem tem ${chars} caracteres, mas restam apenas ${usage.chars_remaining} nesta semana.`
      setErrorBanner(msg)
      toast.error(msg)
      return
    }

    setErrorBanner(null)
    setAiDisabledError(false)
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
        let serverMessage = data?.error || error?.message || 'Erro ao consultar o Assistente.'
        let errorCode = String(data?.code || '')
        if (error && 'context' in error && error.context instanceof Response) {
          try {
            const errJson = await error.context.json()
            if (errJson?.error) serverMessage = errJson.error
            if (errJson?.code) errorCode = String(errJson.code)
            if (errJson?.usage) setUsage(errJson.usage as WeeklyUsage)
          } catch {
            // fallback para mensagem padrão
          }
        }
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId))
        if (!textOverride) setDraft(textToSend)
        setAiDisabledError(errorCode === 'AI_DISABLED')
        setErrorBanner(serverMessage)
        toast.error(serverMessage)
        void loadUsage()
        return
      }

      if (data?.usage) {
        setUsage(data.usage as WeeklyUsage)
      } else {
        void loadUsage()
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

  const handleConnectProposal = async (proposal: IntegrationProposal) => {
    if (proposal.connected || proposal.authType !== 'google_oauth' || !currentTenant?.organization_id) {
      navigate(`/integracoes?open=${encodeURIComponent(proposal.id)}`)
      return
    }
    setConnectingProvider(proposal.id)
    try {
      const res = await fetch(
        `/api/integrations/google/start?app=${encodeURIComponent(proposal.id)}`,
        {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'x-organization-id': currentTenant.organization_id },
        }
      )
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !json.url) {
        navigate(`/integracoes?open=${encodeURIComponent(proposal.id)}`)
        return
      }
      window.location.assign(json.url)
    } catch {
      navigate(`/integracoes?open=${encodeURIComponent(proposal.id)}`)
    } finally {
      setConnectingProvider(null)
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void sendMessage()
    }
  }

  const usagePct = Math.min(
    100,
    Math.round((usage.chars_used / Math.max(usage.chars_limit, 1)) * 100)
  )
  const progressBarColor =
    usagePct >= 95
      ? 'bg-[var(--crm-danger)]'
      : usagePct >= 75
      ? 'bg-[var(--crm-warning)]'
      : 'bg-[var(--crm-accent)]'

  const resetLabel = usage.resets_at
    ? new Date(usage.resets_at).toLocaleDateString('pt-BR', {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
      })
    : 'próxima semana'

  const historySidebarContent = (
    <div className="flex flex-col h-full bg-[var(--crm-surface)] border-r border-[var(--crm-border)] text-[var(--crm-text)]">
      <div className="p-4 flex items-center justify-between gap-2 border-b border-[var(--crm-border)]">
        <FintechButton variant="contrast" size="sm" onClick={handleNewChat} className="flex-1">
          <Plus className="w-4 h-4" />
          <span>Nova conversa</span>
        </FintechButton>

        <button
          type="button"
          onClick={() => setMobileHistoryOpen(false)}
          className="md:hidden w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
          aria-label="Fechar histórico"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        <p className="px-2.5 mb-2 text-[12px] font-medium text-[var(--crm-text-subtle)] select-none">
          Últimos 30 dias
        </p>

        {loadingThreads ? (
          <div className="space-y-2 px-1" aria-busy="true">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        ) : threads.length === 0 ? (
          <p className="px-2.5 py-2 text-[13px] text-[var(--crm-text-muted)]">
            Suas conversas aparecerão aqui.
          </p>
        ) : (
          <div className="space-y-1">
            {threads.map((t) => {
              const isSelected = t.id === activeThreadId
              return (
                <div
                  key={t.id}
                  onClick={() => void handleSelectThread(t.id)}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--crm-surface-2)] text-[var(--crm-text)] font-medium'
                      : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)]/60'
                  }`}
                >
                  <span className="truncate flex-1">{t.titulo}</span>
                  <button
                    type="button"
                    onClick={(e) => void handleDeleteThread(t.id, e)}
                    title="Excluir conversa"
                    aria-label={`Excluir conversa ${t.titulo}`}
                    className="opacity-0 group-hover:opacity-100 text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="p-4 border-t border-[var(--crm-border)] space-y-2 shrink-0">
        <div className="flex items-center justify-between text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-text)]">
            <Gauge className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
            <span>Cota semanal</span>
          </span>
          <span className="tabular-nums text-[var(--crm-text-muted)]">
            {usage.chars_used}/{usage.chars_limit}
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${progressBarColor}`}
            style={{ width: `${Math.max(usagePct, usage.chars_used > 0 ? 4 : 0)}%` }}
          />
        </div>
        <p className="text-[12px] text-[var(--crm-text-subtle)] tabular-nums">
          Restam {usage.chars_remaining} caracteres · renova {resetLabel}
        </p>
      </div>
    </div>
  )

  return (
    <div className="h-full w-full flex overflow-hidden bg-[var(--crm-bg)] text-[var(--crm-text)]">
      <aside className="hidden md:block w-[260px] shrink-0 h-full">{historySidebarContent}</aside>

      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/65"
            onClick={() => setMobileHistoryOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{historySidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 h-full flex flex-col relative">
        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--crm-border)] bg-[var(--crm-surface)]">
          <button
            type="button"
            onClick={() => setMobileHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
          >
            <History className="w-4 h-4" />
            <span>Histórico</span>
          </button>
          <span className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
            {usage.chars_remaining} / {usage.chars_limit}
          </span>
        </div>

        <div ref={viewportRef} className="flex-1 overflow-y-auto min-h-0">
          {loadingMessages ? (
            <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-5" aria-busy="true">
              <div className="flex justify-end">
                <SkeletonBlock className="h-12 w-64 rounded-2xl" />
              </div>
              <div className="space-y-2.5">
                <SkeletonBlock className="h-4 w-3/4" />
                <SkeletonBlock className="h-4 w-2/3" />
                <SkeletonBlock className="h-4 w-1/2" />
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="min-h-full flex flex-col justify-center max-w-2xl w-full mx-auto px-6 py-10">
              <div className="space-y-6">
                <div className="space-y-3">
                  <img
                    src="/crm/flowik-mark.svg"
                    alt="Flowik"
                    width={44}
                    height={26}
                    className="h-7 w-auto object-contain select-none crm-logo-mark-canvas"
                  />
                  <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
                    Assistente Flowik
                  </h1>
                  <p className="text-[14px] leading-[21px] text-[var(--crm-text-muted)] max-w-xl">
                    Edite agentes de IA, crie fluxos, ajuste configurações do CRM e conecte
                    integrações diretamente pela conversa.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={sending || quotaDepleted}
                      onClick={() => setDraft(item.prompt)}
                      className="text-left p-4 rounded-2xl bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] border border-[var(--crm-border)] hover:border-[var(--crm-border-strong)] transition-colors cursor-pointer disabled:opacity-50 group"
                    >
                      <p className="text-[14px] font-semibold text-[var(--crm-text)] flex items-center justify-between gap-2">
                        <span>{item.title}</span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--crm-text-subtle)] group-hover:text-[var(--crm-text)] shrink-0" />
                      </p>
                      <p className="text-[13px] text-[var(--crm-text-muted)] mt-1 line-clamp-2">
                        {item.prompt}
                      </p>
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
                    <div className="max-w-[82%] rounded-2xl bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] px-4 py-3 text-[14px] leading-[21px] whitespace-pre-wrap">
                      {msg.conteudo}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-3.5">
                    <div className="shrink-0 w-8 h-8 rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border)] flex items-center justify-center mt-0.5">
                      <img
                        src="/crm/flowik-mark.svg"
                        alt="Flowik"
                        width={20}
                        height={12}
                        className="h-3 w-auto object-contain crm-logo-mark-canvas"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                      <FormattedMessage text={msg.conteudo} />

                      {msg.actions_taken && msg.actions_taken.length > 0 && (() => {
                        const proposals = msg.actions_taken.flatMap((a) =>
                          Array.isArray(a.integration_proposals) ? a.integration_proposals : []
                        )
                        const regularActions = msg.actions_taken.filter(
                          (a) => !Array.isArray(a.integration_proposals) || a.integration_proposals.length === 0
                        )
                        return (
                          <div className="space-y-3 pt-1">
                            {regularActions.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {regularActions.map((act, idx) => (
                                  <button
                                    key={`${act.tool}-${idx}`}
                                    type="button"
                                    onClick={() => act.route && navigate(act.route)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--crm-surface)] border border-[var(--crm-border)] hover:border-[var(--crm-border-strong)] text-[12px] text-[var(--crm-text-muted)] cursor-pointer transition-colors"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--crm-success)] shrink-0" />
                                    <span className="font-medium text-[var(--crm-text)]">
                                      {act.label}:
                                    </span>
                                    <span className="truncate max-w-[220px]">{act.detail}</span>
                                    {act.route && <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />}
                                  </button>
                                ))}
                              </div>
                            )}

                            {proposals.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {proposals.map((prop) => {
                                  const style = INTEGRATION_STYLE_MAP[prop.id] || {
                                    tileBg: '#353849',
                                    tileFg: '#F8F9FB',
                                    icon: Plug,
                                  }
                                  const Icon = style.icon
                                  const isConnecting = connectingProvider === prop.id
                                  return (
                                    <div
                                      key={prop.id}
                                      className="rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 flex flex-col justify-between gap-3"
                                    >
                                      <div className="space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                          <div
                                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-black/10"
                                            style={{ backgroundColor: style.tileBg, color: style.tileFg }}
                                          >
                                            <Icon className="w-5 h-5" />
                                          </div>
                                          <StatusBadge tone={prop.connected ? 'success' : 'neutral'} dot={prop.connected}>
                                            {prop.connected ? 'Conectado' : 'Disponível'}
                                          </StatusBadge>
                                        </div>
                                        <div className="space-y-1">
                                          <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                                            {prop.name}
                                          </p>
                                          <p className="text-[12px] leading-[18px] text-[var(--crm-text-muted)]">
                                            {prop.reason || prop.description}
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 pt-2 border-t border-[var(--crm-border)]">
                                        <FintechButton
                                          type="button"
                                          variant={prop.connected ? 'secondary' : 'contrast'}
                                          size="sm"
                                          loading={isConnecting}
                                          onClick={() => void handleConnectProposal(prop)}
                                          className="flex-1 justify-center"
                                        >
                                          <span>{prop.connected ? 'Gerenciar' : 'Conectar agora'}</span>
                                          <ArrowUpRight className="w-3.5 h-3.5" />
                                        </FintechButton>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        )
                      })()}
                    </div>
                  </div>
                )
              )}

              {sending && (
                <div className="flex items-start gap-3.5">
                  <div className="shrink-0 w-8 h-8 rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border)] flex items-center justify-center">
                    <img
                      src="/crm/flowik-mark.svg"
                      alt="Flowik"
                      width={20}
                      height={12}
                      className="h-3 w-auto object-contain"
                    />
                  </div>
                  <div className="flex-1 space-y-2 pt-1.5">
                    <SkeletonBlock className="h-3.5 w-3/5" />
                    <SkeletonBlock className="h-3.5 w-2/5" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 pb-5 pt-2 shrink-0 space-y-2">
          {(errorBanner || quotaDepleted || exceedsQuota) && (
            <FintechCard
              padding="px-4 py-2.5"
              className="flex items-center gap-2 border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] text-[13px] text-[var(--crm-warning)]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="flex-1">
                {errorBanner ||
                  (quotaDepleted
                    ? `Cota semanal esgotada. Renovação em ${resetLabel}.`
                    : `Mensagem com ${draftChars} caracteres excede os ${usage.chars_remaining} restantes.`)}
              </span>
              {aiDisabledError && profile?.is_super_admin && (
                <FintechButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/admin')}
                >
                  Configurar LLM
                </FintechButton>
              )}
            </FintechCard>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className={`rounded-2xl border bg-[var(--crm-surface)] px-4 py-2.5 flex items-end gap-3 transition-colors ${
              exceedsQuota || quotaDepleted
                ? 'border-[var(--crm-warning)]'
                : 'border-[var(--crm-border-strong)]'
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
                  ? 'Cota semanal atingida...'
                  : 'Peça para editar um agente, criar um fluxo, ajustar o CRM ou conectar integrações...'
              }
              className="flex-1 bg-transparent resize-none border-0 outline-none text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] py-1.5 max-h-32 leading-relaxed disabled:opacity-60"
            />

            <div className="flex items-center gap-2.5 pb-0.5 shrink-0">
              <span
                className={`text-[12px] tabular-nums ${
                  exceedsQuota
                    ? 'text-[var(--crm-danger-text)] font-semibold'
                    : 'text-[var(--crm-text-subtle)]'
                }`}
                title="Caracteres desta mensagem / restantes na semana"
              >
                {draftChars}/{usage.chars_remaining}
              </span>

              <FintechButton
                type="submit"
                variant="contrast"
                size="sm"
                loading={sending}
                disabled={sending || quotaDepleted || draftChars === 0 || exceedsQuota}
                aria-label="Enviar mensagem"
                className="h-9 w-9 p-0 rounded-full"
              >
                {!sending && <Send className="w-4 h-4" />}
              </FintechButton>
            </div>
          </form>

          <p className="text-center text-[12px] text-[var(--crm-text-subtle)] select-none">
            Verifique as informações comerciais antes de enviar aos clientes.
          </p>
        </div>
      </div>
    </div>
  )
}
