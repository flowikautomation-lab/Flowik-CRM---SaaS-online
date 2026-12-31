import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import { FintechButton, FintechCard, SkeletonBlock, StatusBadge } from '@/components/ui/fintech'
import {
  AnimatedAssistantMessage,
  AssistantThinkingIndicator,
} from '@/components/assistant/AssistantMotion'
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  Gauge,
  History,
  Loader2,
  MessageCircle,
  MessagesSquare,
  Mic,
  Plug,
  Plus,
  Send,
  ShieldCheck,
  Square,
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

interface PendingActionRecord {
  id: string
  tool: string
  title: string
  summary: string
  changes: string[]
  args: Record<string, unknown>
  route?: string
  status: 'pending' | 'approved' | 'rejected'
  executed_detail?: string
  resolved_at?: string
}

interface ActionRecord {
  tool: string
  label: string
  detail: string
  route?: string
  integration_proposals?: IntegrationProposal[]
  pending_action?: PendingActionRecord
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

const MAX_ACTIVE_THREADS = 7

const FLOWY_ASSISTANT_POSES = [
  '/images/flowy/flowy-tablet.png',
  '/images/flowy/flowy-coffee.png',
  '/images/flowy/flowy-books-wave.png',
  '/images/flowy/flowy-reading.png',
  '/images/flowy/flowy-acai.png',
  '/images/flowy/flowy-milkshake.png',
  '/images/flowy/flowy-sun.png',
  '/images/flowy/flowy-gaming.png',
  '/images/flowy/flowy-selfie.png',
  '/images/flowy/flowy-assistant.png',
] as const

function pickNextAssistantPose(): string {
  try {
    const key = 'flowik:flowy-assistant-pose-idx'
    const raw = window.localStorage.getItem(key)
    const lastIdx = raw !== null ? Number(raw) : -1
    let nextIdx = (Number.isFinite(lastIdx) && lastIdx >= 0 ? lastIdx + 1 : Math.floor(Math.random() * FLOWY_ASSISTANT_POSES.length)) % FLOWY_ASSISTANT_POSES.length
    if (nextIdx === lastIdx) {
      nextIdx = (nextIdx + 1) % FLOWY_ASSISTANT_POSES.length
    }
    window.localStorage.setItem(key, String(nextIdx))
    return FLOWY_ASSISTANT_POSES[nextIdx]
  } catch {
    return FLOWY_ASSISTANT_POSES[0]
  }
}

interface ChatThread {
  id: string
  titulo: string
  arquivada?: boolean
  arquivada_em?: string | null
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

interface MonthlyUsage {
  chars_used: number
  chars_limit: number
  chars_remaining: number
  max_message_chars: number
  plan_slug: string
  plan_name: string
  requests_count: number
  month_start: string
  resets_at: string
}

const QUICK_PROMPTS = [
  {
    title: 'Editar meu agente de IA',
    prompt: 'Revise meu agente de IA atual e ajuste o prompt para ser mais consultivo e ativar mensagens picadas.',
  },
  {
    title: 'Gerenciar FollowUp',
    prompt: 'Liste minhas regras de FollowUp e verifique se há envios pendentes ou falhas na fila.',
  },
  {
    title: 'Revisar Tráfego & Meta Ads',
    prompt: 'Liste minhas ofertas e anúncios sincronizados do Meta Ads para otimizar o funil.',
  },
  {
    title: 'Diagnosticar Google Meu Negócio',
    prompt: 'Consulte minha ficha do Google Meu Negócio e sugira melhorias na descrição e respostas com IA.',
  },
]

const DECORATIVE_EMOJI_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu

function sanitizeAssistantDisplayText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(DECORATIVE_EMOJI_RE, '')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/^\s*\*\s+\*([^*\n]+?):\*/gm, '**$1:**')
    .replace(/^\s*\*\s+\*([^*\n]+?)\*/gm, '- $1')
    .replace(/\*"([^"\n]+)"\*/g, '"$1"')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/,\s*,+/g, ',')
}

function renderInlineFormatting(text: string): ReactNode[] {
  const normalized = text
    .replace(/\*\s+\*([^*\n]+?):\*/g, '**$1:**')
    .replace(/\*"([^"\n]+)"\*/g, '"$1"')
  const parts = normalized.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[var(--crm-text)]">
          {part.slice(2, -2).trim()}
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
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[var(--crm-text)]">
          {part.slice(1, -1).trim()}
        </em>
      )
    }
    return <span key={idx}>{part.replace(/(^|\s)\*(?=\s|$)/g, '$1')}</span>
  })
}

function FormattedMessage({ text }: { text: string }) {
  const lines = sanitizeAssistantDisplayText(text).split('\n')
  return (
    <div className="space-y-1.5 text-[14px] leading-[22px] text-[var(--crm-text)]">
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} className="h-1" />
        if (/^[-*_]{3,}$/.test(trimmed)) {
          return <hr key={i} className="my-2 border-[var(--crm-border)]" />
        }
        if (/^#{1,4}\s+/.test(trimmed)) {
          const cleanHeading = trimmed.replace(/^#{1,4}\s+/, '').trim()
          if (!cleanHeading) return null
          return (
            <p key={i} className="font-semibold text-[var(--crm-text)] pt-1.5">
              {renderInlineFormatting(cleanHeading)}
            </p>
          )
        }
        const bulletMatch = line.match(/^(\s*)[-*•]\s+(.*)$/)
        if (bulletMatch) {
          const isNested = bulletMatch[1].length >= 2
          return (
            <div key={i} className={`flex items-start gap-2 ${isNested ? 'pl-5' : 'pl-1.5'}`}>
              <span className="text-[var(--crm-text-muted)] mt-0.5 select-none">•</span>
              <span className="flex-1 min-w-0">{renderInlineFormatting(bulletMatch[2])}</span>
            </div>
          )
        }
        const numberedMatch = trimmed.match(/^(\d+)\.\s+(.*)$/)
        if (numberedMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-1">
              <span className="font-semibold text-[var(--crm-text-muted)] tabular-nums shrink-0">
                {numberedMatch[1]}.
              </span>
              <span className="flex-1 min-w-0">{renderInlineFormatting(numberedMatch[2])}</span>
            </div>
          )
        }
        return <p key={i}>{renderInlineFormatting(trimmed)}</p>
      })}
    </div>
  )
}

export function OSIntelligencePage() {
  const { user, profile } = useAuth()
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null)
  const [resolvingActionKey, setResolvingActionKey] = useState<string | null>(null)
  const [animatedMessageIds, setAnimatedMessageIds] = useState<Set<string>>(() => new Set())
  const [aiDisabledError, setAiDisabledError] = useState(false)
  const restoredThreadKeyRef = useRef<string | null>(null)
  const lastThreadStorageKey =
    user?.id && currentTenant?.id
      ? `flowik:assistant-last-thread:${user.id}:${currentTenant.id}`
      : null

  const [threads, setThreads] = useState<ChatThread[]>([])
  const [threadTab, setThreadTab] = useState<'ativas' | 'arquivadas'>('ativas')
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadingThreads, setLoadingThreads] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [mascotSrc] = useState<string>(() => pickNextAssistantPose())

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false)

  // Voice input (Speech-to-Text) state
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<number | null>(null)
  const cancelRecordingRef = useRef(false)
  const recordingSecondsRef = useRef(0)

  const prefersReduced = useReducedMotion()
  const [usage, setUsage] = useState<MonthlyUsage>({
    chars_used: 0,
    chars_limit: 500,
    chars_remaining: 500,
    max_message_chars: 500,
    plan_slug: 'trial',
    plan_name: 'Trial',
    requests_count: 0,
    month_start: '',
    resets_at: '',
  })

  const viewportRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const loadUsage = useCallback(async () => {
    const rpcArgs = currentTenant?.id ? { p_tenant_id: currentTenant.id } : undefined
    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args?: Record<string, unknown>
      ) => Promise<{ data: unknown; error: unknown }>
    )('get_ai_monthly_usage', rpcArgs)
    if (!error && data && typeof data === 'object') {
      const u = data as unknown as MonthlyUsage
      const limit = Number(u.chars_limit ?? 500)
      setUsage({
        chars_used: Number(u.chars_used ?? 0),
        chars_limit: limit,
        chars_remaining: Number(u.chars_remaining ?? limit),
        max_message_chars: Number(u.max_message_chars ?? Math.min(limit, 500)),
        plan_slug: String(u.plan_slug || 'trial'),
        plan_name: String(u.plan_name || 'Trial'),
        requests_count: Number(u.requests_count ?? 0),
        month_start: String(u.month_start ?? ''),
        resets_at: String(u.resets_at ?? ''),
      })
    }
  }, [currentTenant?.id])

  const loadThreads = useCallback(async () => {
    if (!currentTenant || !user) return [] as ChatThread[]
    setLoadingThreads(true)
    const { data, error } = await (supabase.from('ai_chat_threads') as unknown as {
      select: (cols: string) => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: string) => {
            order: (c3: string, opts: { ascending: boolean }) => {
              limit: (n: number) => Promise<{ data: ChatThread[] | null; error: unknown }>
            }
          }
        }
      }
    })
      .select('id, titulo, arquivada, arquivada_em, criado_em, atualizado_em')
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', user.id)
      .order('atualizado_em', { ascending: false })
      .limit(50)

    const loaded = !error && data ? data : []
    if (!error && data) {
      setThreads(loaded)
    }
    setLoadingThreads(false)
    return loaded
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
    let cancelled = false
    setErrorBanner(null)
    setAnimatedMessageIds(new Set())
    void loadUsage()
    void (async () => {
      const loadedThreads = await loadThreads()
      if (cancelled || !lastThreadStorageKey) return
      if (restoredThreadKeyRef.current === lastThreadStorageKey) return
      restoredThreadKeyRef.current = lastThreadStorageKey
      let savedThreadId: string | null = null
      try {
        savedThreadId = window.localStorage.getItem(lastThreadStorageKey)
      } catch {
        savedThreadId = null
      }
      if (savedThreadId && loadedThreads.some((t) => t.id === savedThreadId)) {
        setActiveThreadId(savedThreadId)
        await loadMessages(savedThreadId)
      } else {
        setActiveThreadId(null)
        setMessages([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [lastThreadStorageKey, loadMessages, loadThreads, loadUsage])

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

  const persistActiveThread = (threadId: string | null) => {
    if (!lastThreadStorageKey) return
    try {
      if (threadId) {
        window.localStorage.setItem(lastThreadStorageKey, threadId)
      } else {
        window.localStorage.removeItem(lastThreadStorageKey)
      }
    } catch {
      // ignore storage errors
    }
  }

  const handleNewChat = () => {
    setActiveThreadId(null)
    persistActiveThread(null)
    setMessages([])
    setAnimatedMessageIds(new Set())
    setErrorBanner(null)
    setMobileHistoryOpen(false)
    textareaRef.current?.focus()
  }

  const handleSelectThread = async (threadId: string) => {
    setActiveThreadId(threadId)
    persistActiveThread(threadId)
    setAnimatedMessageIds(new Set())
    setErrorBanner(null)
    setMobileHistoryOpen(false)
    await loadMessages(threadId)
  }

  const activeThreads = threads.filter((t) => !t.arquivada)
  const archivedThreads = threads.filter((t) => Boolean(t.arquivada))
  const visibleThreads = threadTab === 'ativas' ? activeThreads : archivedThreads
  const activeLimitReached = activeThreads.length >= MAX_ACTIVE_THREADS

  const handleToggleArchiveThread = async (thread: ChatThread, archive: boolean, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!currentTenant || !user) return
    if (!archive && activeThreads.length >= MAX_ACTIVE_THREADS) {
      toast.error(`Você já tem ${MAX_ACTIVE_THREADS} conversas ativas. Arquive ou exclua uma antes de restaurar.`)
      return
    }
    const payload = archive
      ? { arquivada: true, arquivada_em: new Date().toISOString() }
      : { arquivada: false, arquivada_em: null }
    const { error } = await (supabase.from('ai_chat_threads') as unknown as {
      update: (vals: Record<string, unknown>) => {
        eq: (c: string, v: string) => {
          eq: (c2: string, v2: string) => {
            eq: (c3: string, v3: string) => Promise<{ error: unknown }>
          }
        }
      }
    })
      .update(payload)
      .eq('id', thread.id)
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', user.id)

    if (error) {
      toast.error(archive ? 'Erro ao arquivar conversa.' : 'Erro ao restaurar conversa.')
      return
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === thread.id
          ? { ...t, arquivada: archive, arquivada_em: archive ? new Date().toISOString() : null }
          : t
      )
    )
    if (archive && activeThreadId === thread.id) {
      setActiveThreadId(null)
      persistActiveThread(null)
      setMessages([])
    }
    toast.success(archive ? 'Conversa arquivada.' : 'Conversa restaurada para ativas.')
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
      persistActiveThread(null)
      setMessages([])
    }
  }

  const trimmedDraft = draft.trim()
  const draftChars = [...trimmedDraft].length
  const maxAllowedNow = Math.min(usage.chars_remaining, usage.max_message_chars || usage.chars_remaining)
  const exceedsPerMessage = usage.max_message_chars > 0 && draftChars > usage.max_message_chars
  const exceedsQuota = draftChars > usage.chars_remaining || exceedsPerMessage
  const quotaDepleted = usage.chars_limit <= 0 || usage.chars_remaining <= 0

  const sendMessage = async (textOverride?: string) => {
    const textToSend = (textOverride ?? draft).trim()
    const chars = [...textToSend].length
    if (!currentTenant || !textToSend || sending) return

    if (!activeThreadId && activeLimitReached) {
      const msg = `Você atingiu o limite de ${MAX_ACTIVE_THREADS} conversas ativas. Arquive ou exclua uma conversa para iniciar outra.`
      setErrorBanner(msg)
      toast.error(msg)
      return
    }

    if (usage.chars_limit <= 0) {
      const msg = 'Seu plano atual está inativo. Atualize seu plano para usar o Assistente Flowik.'
      setErrorBanner(msg)
      toast.error(msg)
      return
    }
    if (exceedsPerMessage) {
      const msg = `Sua mensagem tem ${chars} caracteres, mas o plano ${usage.plan_name} permite até ${usage.max_message_chars} por envio.`
      setErrorBanner(msg)
      toast.error(msg)
      return
    }
    if (chars > usage.chars_remaining) {
      const msg =
        usage.chars_remaining <= 0
          ? `Você atingiu o limite mensal do plano ${usage.plan_name}.`
          : `Sua mensagem tem ${chars} caracteres, mas restam apenas ${usage.chars_remaining} neste mês no plano ${usage.plan_name}.`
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
            if (errJson?.usage) {
              const u = errJson.usage as MonthlyUsage
              setUsage((prev) => ({ ...prev, ...u }))
            }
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
        const u = data.usage as MonthlyUsage
        setUsage((prev) => ({
          ...prev,
          ...u,
          max_message_chars: Number(u.max_message_chars ?? prev.max_message_chars),
          plan_slug: String(u.plan_slug || prev.plan_slug),
          plan_name: String(u.plan_name || prev.plan_name),
        }))
      } else {
        void loadUsage()
      }

      const returnedThreadId = String(data.thread_id)
      const returnedTitle = String(data.thread_title || textToSend.slice(0, 56))
      const savedUserMsg = data.user_message as ChatMessage | undefined
      const assistantMsg = data.assistant_message as ChatMessage

      setAnimatedMessageIds((prev) => {
        const next = new Set(prev)
        next.add(assistantMsg.id)
        return next
      })

      setMessages((prev) => {
        const replaced = savedUserMsg
          ? prev.map((m) => (m.id === tempUserId ? savedUserMsg : m))
          : prev
        return [
          ...replaced,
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
        ]
      })

      persistActiveThread(returnedThreadId)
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

  const handleResolvePendingAction = async (
    messageId: string,
    pendingActionId: string,
    decision: 'approve_action' | 'reject_action'
  ) => {
    if (!currentTenant) return
    const actionKey = `${messageId}:${pendingActionId}`
    setResolvingActionKey(actionKey)
    try {
      const { data, error } = await supabase.functions.invoke('crm-ai-assistant', {
        body: {
          action: decision,
          tenant_id: currentTenant.id,
          message_id: messageId,
          pending_action_id: pendingActionId,
        },
      })
      if (error || data?.error) {
        let serverMessage = data?.error || error?.message || 'Não foi possível processar sua decisão.'
        if (error && 'context' in error && error.context instanceof Response) {
          try {
            const errJson = await error.context.json()
            if (errJson?.error) serverMessage = errJson.error
          } catch {
            // keep fallback
          }
        }
        toast.error(serverMessage)
        return
      }
      if (Array.isArray(data?.actions_taken)) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, actions_taken: data.actions_taken as ActionRecord[] } : m
          )
        )
      }
      if (decision === 'approve_action') {
        toast.success(data?.detail ? `Alteração aplicada: ${data.detail}` : 'Alteração permitida e aplicada no CRM.')
      } else {
        toast.info('Alteração recusada. Nada foi modificado no CRM.')
      }
    } finally {
      setResolvingActionKey(null)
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

  const cleanupRecordingResources = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop())
      mediaStreamRef.current = null
    }
    mediaRecorderRef.current = null
    audioChunksRef.current = []
    setRecording(false)
  }, [])

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true
      cleanupRecordingResources()
    }
  }, [cleanupRecordingResources])

  const formatTimer = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0')
    const s = String(sec % 60).padStart(2, '0')
    return `${m}:${s}`
  }

  const handleStartRecording = async () => {
    if (recording || transcribing || sending || quotaDepleted) return
    if (!currentTenant?.id) return
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Seu navegador não suporta gravação de áudio.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : undefined
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      audioChunksRef.current = []
      cancelRecordingRef.current = false
      recordingSecondsRef.current = 0
      setRecordingSeconds(0)

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data)
        }
      }

      recorder.onstop = () => {
        const shouldCancel = cancelRecordingRef.current
        const durationSec = recordingSecondsRef.current
        const chunks = [...audioChunksRef.current]
        const blobType = recorder.mimeType || 'audio/webm'
        cleanupRecordingResources()

        if (shouldCancel || chunks.length === 0) return
        const blob = new Blob(chunks, { type: blobType })
        void (async () => {
          setTranscribing(true)
          setErrorBanner(null)
          try {
            const form = new FormData()
            form.append('audio', blob, 'assistant-voice.webm')
            form.append('tenant_id', currentTenant.id)
            form.append('duration_seconds', String(durationSec))

            const res = await fetch('/api/assistant/transcribe', {
              method: 'POST',
              credentials: 'same-origin',
              body: form,
            })
            const json = (await res.json().catch(() => ({}))) as {
              ok?: boolean
              text?: string
              error?: string
              code?: string
              billed_chars?: number
              usage?: Partial<typeof usage> | null
            }
            if (json.usage) {
              setUsage((prev) => ({
                ...prev,
                ...json.usage,
                max_message_chars: Number(json.usage?.max_message_chars ?? prev.max_message_chars),
                plan_slug: String(json.usage?.plan_slug || prev.plan_slug),
                plan_name: String(json.usage?.plan_name || prev.plan_name),
              }))
            }
            if (!res.ok || !json.ok || !json.text) {
              throw new Error(json.error || 'Não foi possível transcrever o áudio.')
            }
            const remainingAfter = Number(json.usage?.chars_remaining ?? usage.chars_remaining)
            const transcriptLen = [...json.text].length
            if (remainingAfter < transcriptLen) {
              setDraft(json.text)
              toast.info(
                'Áudio transcrito e contabilizado na cota mensal. Ajuste o texto para caber no saldo restante antes de enviar.'
              )
            } else {
              await sendMessage(json.text)
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erro ao transcrever áudio.'
            setErrorBanner(msg)
            toast.error(msg)
          } finally {
            setTranscribing(false)
          }
        })()
      }

      recorder.start()
      setRecording(true)
      recordingTimerRef.current = window.setInterval(() => {
        recordingSecondsRef.current += 1
        setRecordingSeconds(recordingSecondsRef.current)
      }, 1000)
    } catch (err) {
      cleanupRecordingResources()
      const domErr = err as { name?: string }
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        const msg =
          'Permissão do microfone negada. Libere o acesso ao microfone no navegador para enviar áudio.'
        setErrorBanner(msg)
        toast.error(msg)
      } else {
        toast.error('Não foi possível iniciar a gravação de áudio.')
      }
    }
  }

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      cancelRecordingRef.current = false
      mediaRecorderRef.current.stop()
    }
  }

  const handleCancelRecording = () => {
    cancelRecordingRef.current = true
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    } else {
      cleanupRecordingResources()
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
        day: '2-digit',
        month: '2-digit',
      })
    : 'próximo mês'

  const historySidebarContent = (
    <div className="flex flex-col h-full bg-[var(--crm-surface)] border-r border-[var(--crm-border)] text-[var(--crm-text)]">
      <div className="p-4 flex items-center justify-between gap-2 border-b border-[var(--crm-border)]">
        <FintechButton
          variant="contrast"
          size="sm"
          onClick={handleNewChat}
          disabled={activeLimitReached && !activeThreadId}
          title={activeLimitReached ? `Limite de ${MAX_ACTIVE_THREADS} conversas ativas atingido. Arquive uma para criar outra.` : 'Nova conversa'}
          className="flex-1"
        >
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

      <div className="px-3 pt-3 flex items-center gap-1 border-b border-[var(--crm-border)] pb-2">
        <button
          type="button"
          onClick={() => setThreadTab('ativas')}
          className={`flex-1 rounded-lg px-2 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
            threadTab === 'ativas'
              ? 'bg-[var(--crm-surface-2)] text-[var(--crm-text)]'
              : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
          }`}
        >
          Ativas ({activeThreads.length}/{MAX_ACTIVE_THREADS})
        </button>
        <button
          type="button"
          onClick={() => setThreadTab('arquivadas')}
          className={`flex-1 rounded-lg px-2 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
            threadTab === 'arquivadas'
              ? 'bg-[var(--crm-surface-2)] text-[var(--crm-text)]'
              : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
          }`}
        >
          Arquivadas ({archivedThreads.length})
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 min-h-0">
        <p className="px-2.5 mb-2 text-[11px] font-medium text-[var(--crm-text-subtle)] select-none">
          {threadTab === 'ativas'
            ? `Máx. ${MAX_ACTIVE_THREADS} conversas salvas em todos os planos`
            : 'Conversas arquivadas'}
        </p>

        {loadingThreads ? (
          <div className="space-y-2 px-1" aria-busy="true">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-9 w-full rounded-lg" />
            ))}
          </div>
        ) : visibleThreads.length === 0 ? (
          <p className="px-2.5 py-2 text-[13px] text-[var(--crm-text-muted)]">
            {threadTab === 'ativas'
              ? 'Suas conversas aparecerão aqui.'
              : 'Nenhuma conversa arquivada.'}
          </p>
        ) : (
          <div className="space-y-1">
            {visibleThreads.map((t) => {
              const isSelected = t.id === activeThreadId
              return (
                <div
                  key={t.id}
                  onClick={() => void handleSelectThread(t.id)}
                  className={`group flex items-center justify-between gap-1.5 px-3 py-2 rounded-lg text-[13px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--crm-surface-2)] text-[var(--crm-text)] font-medium'
                      : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)]/60'
                  }`}
                >
                  <span className="truncate flex-1">{t.titulo}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={(e) => void handleToggleArchiveThread(t, !t.arquivada, e)}
                      title={t.arquivada ? 'Restaurar conversa' : 'Arquivar conversa'}
                      aria-label={t.arquivada ? `Restaurar ${t.titulo}` : `Arquivar ${t.titulo}`}
                      className="text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer p-0.5"
                    >
                      {t.arquivada ? (
                        <ArchiveRestore className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteThread(t.id, e)}
                      title="Excluir conversa"
                      aria-label={`Excluir conversa ${t.titulo}`}
                      className="text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] cursor-pointer p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="p-4 border-t border-[var(--crm-border)] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-text)]">
            <Gauge className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
            <span>Cota mensal</span>
          </span>
          <StatusBadge tone={quotaDepleted ? 'warning' : 'neutral'}>{usage.plan_name}</StatusBadge>
        </div>
        <div className="flex items-center justify-between text-[12px] tabular-nums text-[var(--crm-text-muted)]">
          <span>{usage.chars_used.toLocaleString('pt-BR')} usados</span>
          <span>{usage.chars_limit.toLocaleString('pt-BR')} total</span>
        </div>
        <div className="h-2 w-full rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${progressBarColor}`}
            style={{ width: `${Math.max(usagePct, usage.chars_used > 0 ? 4 : 0)}%` }}
          />
        </div>
        <p className="text-[12px] text-[var(--crm-text-subtle)] tabular-nums">
          Restam {usage.chars_remaining.toLocaleString('pt-BR')} caracteres · renova em {resetLabel}
        </p>
      </div>
    </div>
  )

  return (
    <div className="h-full w-full min-w-0 flex overflow-hidden overflow-x-hidden bg-[var(--crm-bg)] text-[var(--crm-text)]">
      <aside className="hidden md:block w-[268px] shrink-0 h-full">{historySidebarContent}</aside>

      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-md"
            onClick={() => setMobileHistoryOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{historySidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 h-full flex flex-col relative overflow-x-hidden">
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
          <AnimatePresence initial={false}>
          {loadingMessages ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.18 }}
              className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 space-y-5"
              aria-busy="true"
            >
              <div className="flex justify-end">
                <SkeletonBlock className="h-12 w-64 rounded-2xl" />
              </div>
              <div className="space-y-2.5">
                <SkeletonBlock className="h-4 w-3/4" />
                <SkeletonBlock className="h-4 w-2/3" />
                <SkeletonBlock className="h-4 w-1/2" />
              </div>
            </motion.div>
          ) : messages.length === 0 ? (
            <motion.div
              key="welcome"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="min-h-full flex flex-col justify-center max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10"
            >
              <div className="space-y-6">
                <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <img
                        src="/crm/flowik-mark.svg"
                        alt="Flowik"
                        width={44}
                        height={26}
                        className="h-6 w-auto object-contain select-none crm-logo-mark-canvas"
                      />
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--crm-accent)] animate-pulse" aria-hidden="true" />
                        Powered by Flowy AI
                      </span>
                    </div>
                    <h1 className="text-[22px] sm:text-[24px] leading-[30px] sm:leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
                      Assistente Flowik
                    </h1>
                    <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 text-[13.5px] leading-[21px] text-[var(--crm-text)] shadow-xs max-w-xl transition-all duration-300">
                      Olá! Eu sou o <strong>Flowy AI</strong>. Posso editar seus agentes, criar fluxos de automação, resumir seus leads ou analisar campanhas. O que deseja fazer hoje?
                    </div>
                  </div>

                  <motion.img
                    src={mascotSrc}
                    alt="Flowy AI"
                    width={160}
                    height={160}
                    animate={prefersReduced ? undefined : { y: [0, -6, 0] }}
                    transition={
                      prefersReduced
                        ? undefined
                        : { y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' } }
                    }
                    className="block mx-auto sm:mx-0 w-24 sm:w-40 h-auto max-h-40 object-contain shrink-0 select-none drop-shadow-[0_12px_26px_rgba(37,99,235,0.16)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {QUICK_PROMPTS.map((item, idx) => (
                    <motion.button
                      key={item.title}
                      type="button"
                      disabled={sending || quotaDepleted}
                      onClick={() => setDraft(item.prompt)}
                      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: idx * 0.04, ease: 'easeOut' }}
                      className="text-left p-4 rounded-2xl bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] border border-[var(--crm-border)] hover:border-[var(--crm-border-strong)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer disabled:opacity-50 group"
                    >
                      <p className="text-[14px] font-semibold text-[var(--crm-text)] flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[var(--crm-accent)]/60 group-hover:bg-[var(--crm-accent)] group-hover:scale-125 transition-all duration-200 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.title}</span>
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--crm-text-subtle)] group-hover:text-[var(--crm-text)] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </p>
                      <p className="text-[13px] text-[var(--crm-text-muted)] mt-1 line-clamp-2">
                        {item.prompt}
                      </p>
                    </motion.button>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="thread"
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6"
            >
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <motion.div
                    key={msg.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="flex justify-end"
                  >
                    <div className="max-w-[85%] sm:max-w-[82%] rounded-2xl bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] px-4 py-3 text-[14px] leading-[21px] whitespace-pre-wrap break-words">
                      {msg.conteudo}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key={msg.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="flex items-start gap-3 sm:gap-3.5"
                  >
                    <img
                      src={mascotSrc}
                      alt="Flowy AI"
                      width={40}
                      height={40}
                      className="shrink-0 w-10 h-10 sm:w-11 sm:h-11 object-contain mt-0.5 select-none drop-shadow-[0_4px_10px_rgba(37,99,235,0.14)]"
                    />
                    <div className="flex-1 min-w-0 space-y-3">
                      <AnimatedAssistantMessage
                        text={msg.conteudo}
                        animate={animatedMessageIds.has(msg.id)}
                        renderFormatted={(chunk) => <FormattedMessage text={chunk} />}
                      />

                      {msg.actions_taken && msg.actions_taken.length > 0 && (() => {
                        const proposals = msg.actions_taken.flatMap((a) =>
                          Array.isArray(a.integration_proposals) ? a.integration_proposals : []
                        )
                        const pendingActions = msg.actions_taken
                          .map((a) => a.pending_action)
                          .filter((p): p is PendingActionRecord => Boolean(p))
                        const regularActions = msg.actions_taken.filter(
                          (a) =>
                            !a.pending_action &&
                            (!Array.isArray(a.integration_proposals) || a.integration_proposals.length === 0)
                        )
                        return (
                          <div className="space-y-3 pt-1">
                            {pendingActions.length > 0 && (
                              <div className="space-y-2.5">
                                {pendingActions.map((pa) => {
                                  const actionKey = `${msg.id}:${pa.id}`
                                  const isResolving = resolvingActionKey === actionKey
                                  return (
                                    <motion.div
                                      key={pa.id}
                                      initial={{ opacity: 0, y: 8 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      transition={{ duration: 0.24, ease: 'easeOut' }}
                                      className={`rounded-2xl border p-4 space-y-3 ${
                                        pa.status === 'pending'
                                          ? 'border-[var(--crm-warning-border)] bg-[var(--crm-warning-soft)]'
                                          : pa.status === 'approved'
                                            ? 'border-[rgba(64,196,170,0.4)] bg-[var(--crm-success-soft)]'
                                            : 'border-[var(--crm-border)] bg-[var(--crm-surface)]'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-2.5 min-w-0">
                                          <ShieldCheck
                                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                                              pa.status === 'pending'
                                                ? 'text-[var(--crm-warning-text)]'
                                                : pa.status === 'approved'
                                                  ? 'text-[var(--crm-success-text)]'
                                                  : 'text-[var(--crm-text-muted)]'
                                            }`}
                                          />
                                          <div className="space-y-0.5 min-w-0">
                                            <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                                              {pa.title}
                                            </p>
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                              {pa.summary}
                                            </p>
                                          </div>
                                        </div>
                                        <StatusBadge
                                          tone={
                                            pa.status === 'approved'
                                              ? 'success'
                                              : pa.status === 'rejected'
                                                ? 'neutral'
                                                : 'warning'
                                          }
                                        >
                                          {pa.status === 'approved'
                                            ? 'Aplicada'
                                            : pa.status === 'rejected'
                                              ? 'Recusada'
                                              : 'Aguardando permissão'}
                                        </StatusBadge>
                                      </div>

                                      {pa.changes && pa.changes.length > 0 && (
                                        <ul className="rounded-xl bg-[var(--crm-surface)] border border-[var(--crm-border)] p-3 space-y-1">
                                          {pa.changes.map((chg, ci) => (
                                            <li
                                              key={ci}
                                              className="text-[12px] text-[var(--crm-text)] flex items-start gap-2"
                                            >
                                              <span className="text-[var(--crm-text-subtle)] select-none">•</span>
                                              <span className="break-words">{chg}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      )}

                                      {pa.status === 'pending' ? (
                                        <div className="flex flex-wrap items-center gap-2 pt-1">
                                          <FintechButton
                                            type="button"
                                            variant="contrast"
                                            size="sm"
                                            loading={isResolving}
                                            disabled={Boolean(resolvingActionKey)}
                                            onClick={() =>
                                              void handleResolvePendingAction(msg.id, pa.id, 'approve_action')
                                            }
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Permitir</span>
                                          </FintechButton>
                                          <FintechButton
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            disabled={Boolean(resolvingActionKey)}
                                            onClick={() =>
                                              void handleResolvePendingAction(msg.id, pa.id, 'reject_action')
                                            }
                                          >
                                            <X className="w-3.5 h-3.5" />
                                            <span>Não quero</span>
                                          </FintechButton>
                                        </div>
                                      ) : pa.status === 'approved' && pa.route ? (
                                        <div className="flex items-center justify-between gap-2 pt-1">
                                          <span className="text-[12px] text-[var(--crm-success-text)] truncate">
                                            {pa.executed_detail || 'Alteração aplicada no CRM.'}
                                          </span>
                                          <FintechButton
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => navigate(pa.route!)}
                                          >
                                            <span>Abrir página</span>
                                            <ArrowUpRight className="w-3.5 h-3.5" />
                                          </FintechButton>
                                        </div>
                                      ) : null}
                                    </motion.div>
                                  )
                                })}
                              </div>
                            )}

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
                  </motion.div>
                )
              )}

              {sending && <AssistantThinkingIndicator mascotSrc={mascotSrc} />}
            </motion.div>
          )}
          </AnimatePresence>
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
                    ? `Cota mensal do plano ${usage.plan_name} esgotada. Renovação em ${resetLabel}.`
                    : exceedsPerMessage
                      ? `Mensagem com ${draftChars} caracteres excede o limite de ${usage.max_message_chars.toLocaleString('pt-BR')} por envio no plano ${usage.plan_name}.`
                      : `Mensagem com ${draftChars} caracteres excede os ${usage.chars_remaining.toLocaleString('pt-BR')} restantes.`)}
              </span>
              {quotaDepleted && (
                <FintechButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/configuracoes?aba=plano')}
                >
                  Ver planos
                </FintechButton>
              )}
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
                  ? 'Cota mensal atingida...'
                  : 'Peça para editar um agente, criar um fluxo, ajustar o CRM ou conectar integrações...'
              }
              className="flex-1 min-w-0 bg-transparent resize-none border-0 outline-none text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] py-1.5 max-h-32 leading-relaxed disabled:opacity-60"
            />

            <div className="flex items-center gap-2 pb-0.5 shrink-0">
              {recording ? (
                <div className="flex items-center gap-2 rounded-full border border-[var(--crm-danger)]/40 bg-[var(--crm-danger-soft)] px-2.5 py-1">
                  <span className="w-2 h-2 rounded-full bg-[var(--crm-danger)] animate-pulse" />
                  <span className="text-[12px] font-semibold tabular-nums text-[var(--crm-danger-text)]">
                    {formatTimer(recordingSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelRecording}
                    aria-label="Cancelar gravação"
                    title="Cancelar gravação"
                    className="p-1 rounded-full text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    aria-label="Enviar áudio para transcrição"
                    title="Parar e enviar áudio"
                    className="h-7 w-7 rounded-full bg-[var(--crm-danger)] text-white flex items-center justify-center cursor-pointer hover:brightness-95"
                  >
                    <Square className="w-3 h-3 fill-white" />
                  </button>
                </div>
              ) : transcribing ? (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--crm-accent)] px-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Transcrevendo áudio...
                </span>
              ) : (
                <>
                  <span
                    className={`hidden sm:inline text-[12px] tabular-nums ${
                      exceedsQuota
                        ? 'text-[var(--crm-danger-text)] font-semibold'
                        : 'text-[var(--crm-text-subtle)]'
                    }`}
                    title="Caracteres desta mensagem / limite disponível agora"
                  >
                    {draftChars}/{maxAllowedNow}
                  </span>

                  <button
                    type="button"
                    disabled={sending || quotaDepleted}
                    onClick={() => void handleStartRecording()}
                    aria-label="Gravar mensagem de voz"
                    title="Falar com o Assistente (áudio → texto)"
                    className="h-9 w-9 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[var(--crm-text)] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Mic className="w-4 h-4" />
                  </button>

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
                </>
              )}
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
