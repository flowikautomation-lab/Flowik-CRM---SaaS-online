import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Forward,
  GripVertical,
  Inbox,
  Mail,
  MailOpen,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import {
  cleanSenderDisplay,
  decodeHtmlEntities,
  formatCleanEmailPlainText,
  htmlToEditablePlainText,
  sanitizeEmailHtml,
} from '@/lib/emailFormatter'
import {
  EmptyStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'

type TabId = 'inbox' | 'enviados' | 'campanhas' | 'agente' | 'resumo'
type InboxFilter = 'all' | 'unread' | 'ai_replied' | 'pending'

interface EmailDomain {
  id: string
  provider?: string
  domain_name: string
  from_email: string
  from_name: string
  verified: boolean
  ai_mode: 'off' | 'draft' | 'autopilot'
  ai_prompt: string | null
  ai_tone: string
  auto_welcome_form_enabled: boolean
  auto_welcome_whatsapp_enabled: boolean
  welcome_subject: string
  welcome_body_html: string
  daily_digest_enabled: boolean
  daily_digest_send_whatsapp: boolean
  daily_digest_hour: string
}

interface EmailThread {
  id: string
  contact_id: string | null
  subject: string
  participant_email: string
  participant_name: string | null
  status: 'pending' | 'ai_replied' | 'replied' | 'archived'
  is_unread: boolean
  ai_draft_reply: string | null
  snippet: string | null
  message_count: number
  last_message_at: string
}

interface EmailMessage {
  id: string
  direction: 'inbound' | 'outbound'
  sender_type: 'lead' | 'human' | 'ai' | 'campaign'
  from_email: string
  to_email: string
  subject: string
  body_text: string | null
  body_html: string | null
  delivery_status: string
  created_at: string
}

interface EmailCampaign {
  id: string
  nome: string
  subject: string
  status: string
  scheduled_at: string | null
  sent_at: string | null
  total_recipients: number
  sent_count: number
  delivered_count: number
  opened_count: number
  clicked_count: number
  bounced_count: number
  failed_count: number
  created_at: string
}

interface EmailTemplate {
  id: string
  nome: string
  categoria: string
  subject: string
  body_html: string
}

interface EmailDigest {
  id: string
  digest_date: string
  total_received: number
  hot_leads_count: number
  urgent_count: number
  complaints_count: number
  summary_markdown: string
  highlights: string[]
  recommended_actions: string[]
  sent_whatsapp: boolean
  created_at: string
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function FormattedEmailBody({ message }: { message: EmailMessage }) {
  const hasRichHtml =
    Boolean(message.body_html) &&
    /<(p|div|table|br|h[1-6]|ul|ol|a|img|strong|b)\b/i.test(message.body_html || '')

  if (hasRichHtml) {
    const safeHtml = sanitizeEmailHtml(message.body_html)
    return (
      <div
        className="text-[13.5px] leading-[1.65] text-[var(--crm-text)] break-words [&_a]:text-[var(--crm-accent)] [&_a]:underline [&_a]:break-all [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-3 [&_h1]:text-base [&_h1]:font-semibold [&_h1]:mb-2 [&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:mb-2 [&_h3]:text-[14px] [&_h3]:font-semibold [&_h3]:mb-1.5 [&_table]:w-full [&_table]:max-w-full [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_hr]:my-3 [&_hr]:border-[var(--crm-border)]"
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    )
  }

  const blocks = formatCleanEmailPlainText(message.body_text || message.body_html)
  if (blocks.length === 0) {
    return <p className="text-[13px] text-[var(--crm-text-muted)] italic">(Sem conteúdo textual)</p>
  }

  return (
    <div className="space-y-2.5 text-[13.5px] leading-[1.65] text-[var(--crm-text)]">
      {blocks.map((block, idx) => {
        if (block.type === 'divider') {
          return <hr key={idx} className="my-3 border-[var(--crm-border)]" />
        }
        if (block.type === 'heading') {
          return (
            <h4 key={idx} className="text-[14.5px] font-semibold text-[var(--crm-text)] pt-1">
              {block.text}
            </h4>
          )
        }
        if (block.type === 'meta') {
          const sepIdx = block.text.indexOf(':')
          const key = sepIdx > 0 ? block.text.slice(0, sepIdx + 1) : ''
          const val = sepIdx > 0 ? block.text.slice(sepIdx + 1).trim() : block.text
          return (
            <p key={idx} className="text-[12.5px] text-[var(--crm-text-muted)] leading-snug">
              {key && <strong className="text-[var(--crm-text)] font-medium">{key} </strong>}
              <span className="break-words">{val}</span>
              {block.links?.map((lnk, li) => (
                <a
                  key={li}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-1.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--crm-accent)] hover:underline"
                >
                  {lnk.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </p>
          )
        }
        if (block.type === 'bullet') {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[var(--crm-text-subtle)] shrink-0" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="break-words">{block.text}</p>
                {block.links && block.links.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {block.links.map((lnk, li) => (
                      <a
                        key={li}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--crm-accent)] hover:border-[var(--crm-accent)]/40 transition-colors"
                      >
                        {lnk.label}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        }
        return (
          <div key={idx} className="space-y-1.5">
            {block.text && <p className="break-words">{block.text}</p>}
            {block.links && block.links.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {block.links.map((lnk, li) => (
                  <a
                    key={li}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--crm-accent)] hover:border-[var(--crm-accent)]/40 transition-colors"
                  >
                    {lnk.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function EmailsPage() {
  const { user, profile } = useAuth()
  const { currentTenant } = useTenant()
  const tenantId = currentTenant?.id
  const orgId = currentTenant?.organization_id
  const splitStorageKey = `flowik:email-split-pct:${user?.id || 'default'}`

  const [activeTab, setActiveTab] = useState<TabId>('inbox')
  const [loading, setLoading] = useState(true)
  const [domain, setDomain] = useState<EmailDomain | null>(null)

  // Resizable split pane width (list column %, viewer takes remaining space)
  const [splitPct, setSplitPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(`flowik:email-split-pct:${user?.id || 'default'}`))
      if (Number.isFinite(saved) && saved >= 24 && saved <= 58) return saved
    } catch {
      // ignore
    }
    return 35
  })
  const [isDraggingSplit, setIsDraggingSplit] = useState(false)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const splitPctRef = useRef(splitPct)
  splitPctRef.current = splitPct

  useEffect(() => {
    const prefs = (profile as { ui_preferences?: Record<string, unknown> } | null)?.ui_preferences
    const remotePct = Number(prefs?.email_inbox_list_pct)
    if (Number.isFinite(remotePct) && remotePct >= 24 && remotePct <= 58) {
      setSplitPct(remotePct)
      try {
        localStorage.setItem(splitStorageKey, String(remotePct))
      } catch {
        // ignore
      }
      return
    }
    try {
      const localPct = Number(localStorage.getItem(splitStorageKey))
      if (Number.isFinite(localPct) && localPct >= 24 && localPct <= 58) {
        setSplitPct(localPct)
      }
    } catch {
      // ignore
    }
  }, [profile, splitStorageKey])

  const persistSplitPct = useCallback(
    async (value: number) => {
      const clamped = Math.round(Math.max(24, Math.min(58, value)) * 10) / 10
      setSplitPct(clamped)
      try {
        localStorage.setItem(splitStorageKey, String(clamped))
      } catch {
        // ignore
      }
      if (user?.id) {
        const currentPrefs =
          ((profile as { ui_preferences?: Record<string, unknown> } | null)?.ui_preferences &&
          typeof (profile as { ui_preferences?: Record<string, unknown> }).ui_preferences === 'object'
            ? (profile as { ui_preferences?: Record<string, unknown> }).ui_preferences
            : {}) || {}
        await (
          supabase as unknown as {
            from: (t: string) => {
              update: (v: Record<string, unknown>) => {
                eq: (c: string, val: string) => Promise<unknown>
              }
            }
          }
        )
          .from('profiles')
          .update({
            ui_preferences: {
              ...currentPrefs,
              email_inbox_list_pct: clamped,
            },
          })
          .eq('id', user.id)
          .then(
            () => undefined,
            () => undefined
          )
      }
    },
    [user?.id, profile, splitStorageKey]
  )

  const startSplitResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault()
      setIsDraggingSplit(true)
      const onMove = (ev: PointerEvent) => {
        const container = splitContainerRef.current
        if (!container) return
        const rect = container.getBoundingClientRect()
        if (rect.width <= 0) return
        const pct = ((ev.clientX - rect.left) / rect.width) * 100
        setSplitPct(Math.max(24, Math.min(58, pct)))
      }
      const onUp = () => {
        setIsDraggingSplit(false)
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        void persistSplitPct(splitPctRef.current)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [persistSplitPct]
  )

  // Inbox & Sent state
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all')
  const [threads, setThreads] = useState<EmailThread[]>([])
  const [sentMessages, setSentMessages] = useState<EmailMessage[]>([])
  const [selectedSentId, setSelectedSentId] = useState<string | null>(null)
  const [syncingGmail, setSyncingGmail] = useState(false)
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [messages, setMessages] = useState<EmailMessage[]>([])
  const [replyText, setReplyText] = useState('')
  const [forwardTo, setForwardTo] = useState('')
  const [composerMode, setComposerMode] = useState<'reply' | 'forward'>('reply')
  const [busyAction, setBusyAction] = useState(false)

  // Campaigns state
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([])
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [optOutsCount, setOptOutsCount] = useState(0)
  const [stages, setStages] = useState<Array<{ id: string; nome: string }>>([])
  const [contactsWithEmailCount, setContactsWithEmailCount] = useState(0)
  const [campModalOpen, setCampModalOpen] = useState(false)
  const [campNome, setCampNome] = useState('')
  const [campSubject, setCampSubject] = useState('')
  const [campBody, setCampBody] = useState(
    'Olá!\n\nPreparamos uma condição especial para você conhecer nossas soluções.\n\nResponda este e-mail se quiser receber os detalhes.'
  )
  const [campStageId, setCampStageId] = useState('')
  const [campOrigem, setCampOrigem] = useState('')
  const [campTemp, setCampTemp] = useState('')
  const [campTag, setCampTag] = useState('')
  const [campScheduledAt, setCampScheduledAt] = useState('')
  const [sendingCampaign, setSendingCampaign] = useState(false)

  // AI Agent & Digest settings
  const [aiMode, setAiMode] = useState<'off' | 'draft' | 'autopilot'>('draft')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiTone, setAiTone] = useState('Cordial, consultivo e objetivo')
  const [autoWelcomeForm, setAutoWelcomeForm] = useState(false)
  const [autoWelcomeWa, setAutoWelcomeWa] = useState(false)
  const [welcomeSubject, setWelcomeSubject] = useState('')
  const [welcomeBody, setWelcomeBody] = useState('')
  const [digestEnabled, setDigestEnabled] = useState(true)
  const [digestWhatsapp, setDigestWhatsapp] = useState(false)
  const [digestHour, setDigestHour] = useState('08:00')
  const [savingSettings, setSavingSettings] = useState(false)

  // Digests feed
  const [digests, setDigests] = useState<EmailDigest[]>([])
  const [generatingDigest, setGeneratingDigest] = useState(false)

  const orgHeaders = useCallback(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' }
    if (orgId) h['x-organization-id'] = orgId
    return h
  }, [orgId])

  const loadDomainAndSettings = useCallback(async () => {
    if (!orgId) return
    const res = await fetch('/api/email/domain', {
      credentials: 'same-origin',
      headers: orgHeaders(),
    })
    if (res.ok) {
      const json = (await res.json()) as { domain: EmailDomain | null }
      setDomain(json.domain)
      if (json.domain) {
        setAiMode(json.domain.ai_mode || 'draft')
        setAiPrompt(json.domain.ai_prompt || '')
        setAiTone(json.domain.ai_tone || 'Cordial, consultivo e objetivo')
        setAutoWelcomeForm(Boolean(json.domain.auto_welcome_form_enabled))
        setAutoWelcomeWa(Boolean(json.domain.auto_welcome_whatsapp_enabled))
        setWelcomeSubject(
          (json.domain.welcome_subject || '')
            .replace(/\s*,\s*\{\{\s*nome\s*\}\}/gi, '')
            .replace(/\{\{\s*nome\s*\}\}/gi, '')
            .trim()
        )
        setWelcomeBody(htmlToEditablePlainText(json.domain.welcome_body_html || ''))
        setDigestEnabled(Boolean(json.domain.daily_digest_enabled))
        setDigestWhatsapp(Boolean(json.domain.daily_digest_send_whatsapp))
        setDigestHour(json.domain.daily_digest_hour || '08:00')
      }
    }
  }, [orgId, orgHeaders])

  const seenThreadIdsRef = useRef<Set<string> | null>(null)

  const loadThreads = useCallback(
    async (forceSync = false, opts?: { silentSync?: boolean }) => {
      if (!tenantId) return
      const shouldSync = forceSync || Boolean(opts?.silentSync)
      const res = await fetch(
        `/api/email/inbox?tenant_id=${encodeURIComponent(tenantId)}&filter=${encodeURIComponent(inboxFilter)}${shouldSync ? '&sync=1' : ''}`,
        { credentials: 'same-origin' }
      )
      if (res.ok) {
        const json = (await res.json()) as {
          threads?: EmailThread[]
          sentMessages?: EmailMessage[]
          synced?: { importedReceived: number; importedSent: number }
        }
        const incomingThreads = json.threads || []
        const prevSeen = seenThreadIdsRef.current
        if (prevSeen !== null) {
          const brandNew = incomingThreads.filter(
            (t) => !prevSeen.has(t.id) && Boolean(t.is_unread)
          )
          const importedCount = json.synced?.importedReceived || 0
          if (brandNew.length > 0 && !forceSync) {
            const first = brandNew[0]
            toast.info(
              brandNew.length === 1
                ? `Novo e-mail de ${first.participant_name || first.participant_email || 'remetente desconhecido'}`
                : `${brandNew.length} novos e-mails recebidos`,
              { description: first.subject || undefined }
            )
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(
                  brandNew.length === 1
                    ? `Novo e-mail: ${first.participant_name || first.participant_email || ''}`
                    : `${brandNew.length} novos e-mails`,
                  { body: first.subject || 'Abra o CRM para visualizar.' }
                )
              } catch {
                // ignore
              }
            }
          } else if (importedCount > 0 && !forceSync) {
            toast.info(`${importedCount} novo(s) e-mail(s) recebido(s)!`)
          }
        }
        seenThreadIdsRef.current = new Set(incomingThreads.map((t) => t.id))

        setThreads(incomingThreads)
        if (Array.isArray(json.sentMessages)) {
          setSentMessages(json.sentMessages)
        }
        if (forceSync) {
          const total =
            (json.synced?.importedReceived || 0) + (json.synced?.importedSent || 0)
          toast.success(
            total > 0
              ? `Sincronizado! ${json.synced?.importedReceived || 0} recebido(s) e ${json.synced?.importedSent || 0} enviado(s).`
              : 'Caixa de entrada e enviados já estão atualizados.'
          )
        }
      }
    },
    [tenantId, inboxFilter]
  )

  const handleSyncGmailNow = async () => {
    setSyncingGmail(true)
    try {
      await loadThreads(true)
    } finally {
      setSyncingGmail(false)
    }
  }

  const loadMessages = useCallback(
    async (threadId: string) => {
      if (!tenantId) return
      const res = await fetch(
        `/api/email/inbox?tenant_id=${encodeURIComponent(tenantId)}&thread_id=${encodeURIComponent(threadId)}`,
        { credentials: 'same-origin' }
      )
      if (res.ok) {
        const json = (await res.json()) as { messages: EmailMessage[] }
        setMessages(json.messages || [])
      }
    },
    [tenantId]
  )

  const loadCampaigns = useCallback(async () => {
    if (!tenantId) return
    const res = await fetch(`/api/email/campaigns?tenant_id=${encodeURIComponent(tenantId)}`, {
      credentials: 'same-origin',
    })
    if (res.ok) {
      const json = (await res.json()) as {
        campaigns: EmailCampaign[]
        templates: EmailTemplate[]
        optOuts: unknown[]
        stages: Array<{ id: string; nome: string }>
        contactsWithEmailCount: number
      }
      setCampaigns(json.campaigns || [])
      setTemplates(json.templates || [])
      setOptOutsCount((json.optOuts || []).length)
      setStages(json.stages || [])
      setContactsWithEmailCount(json.contactsWithEmailCount || 0)
    }
  }, [tenantId])

  const loadDigests = useCallback(async () => {
    if (!tenantId) return
    const res = await fetch(`/api/email/digest?tenant_id=${encodeURIComponent(tenantId)}`, {
      credentials: 'same-origin',
    })
    if (res.ok) {
      const json = (await res.json()) as { digests: EmailDigest[] }
      setDigests(json.digests || [])
    }
  }, [tenantId])

  useEffect(() => {
    if (!tenantId || !orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    void Promise.all([
      loadDomainAndSettings(),
      loadThreads(false, { silentSync: true }),
      loadCampaigns(),
      loadDigests(),
    ]).finally(() => setLoading(false))
  }, [tenantId, orgId, loadDomainAndSettings, loadThreads, loadCampaigns, loadDigests])

  // Auto-sync silently every 2 min while tab is visible (reduces external Gmail API load at scale)
  useEffect(() => {
    if (!tenantId) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadThreads(false, { silentSync: true })
      }
    }, 120_000)
    return () => window.clearInterval(timer)
  }, [tenantId, loadThreads])

  const filterMountedRef = useRef(false)
  useEffect(() => {
    if (!filterMountedRef.current) {
      filterMountedRef.current = true
      return
    }
    void loadThreads()
  }, [inboxFilter, loadThreads])

  // Realtime inbox + digests
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`emails-live-${tenantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'email_threads', filter: `tenant_id=eq.${tenantId}` },
        () => void loadThreads()
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'email_messages', filter: `tenant_id=eq.${tenantId}` },
        (payload) => {
          const row = payload.new as { direction?: string } | undefined
          if (row?.direction === 'inbound') {
            void loadThreads()
          }
          if (selectedThreadId) void loadMessages(selectedThreadId)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'email_daily_digests', filter: `tenant_id=eq.${tenantId}` },
        () => void loadDigests()
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId, selectedThreadId, loadThreads, loadMessages, loadDigests])

  const selectedThread = threads.find((t) => t.id === selectedThreadId) || null

  const handleSelectThread = async (thread: EmailThread) => {
    setSelectedThreadId(thread.id)
    setComposerMode('reply')
    setReplyText(thread.ai_draft_reply || '')
    await loadMessages(thread.id)
    if (thread.is_unread && tenantId) {
      await fetch('/api/email/inbox', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId, thread_id: thread.id, is_unread: false }),
      })
      setThreads((prev) =>
        prev.map((t) => (t.id === thread.id ? { ...t, is_unread: false } : t))
      )
    }
  }

  const handleToggleUnread = async (thread: EmailThread) => {
    if (!tenantId) return
    const next = !thread.is_unread
    await fetch('/api/email/inbox', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenant_id: tenantId, thread_id: thread.id, is_unread: next }),
    })
    setThreads((prev) => prev.map((t) => (t.id === thread.id ? { ...t, is_unread: next } : t)))
  }

  const handleGenerateAiDraft = async () => {
    if (!tenantId || !selectedThread) return
    setBusyAction(true)
    try {
      const res = await fetch('/api/email/inbox', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          thread_id: selectedThread.id,
          action: 'generate_ai_draft',
        }),
      })
      const json = (await res.json()) as { ok?: boolean; draft?: string; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao gerar sugestão.')
      setReplyText(json.draft || '')
      toast.success('Rascunho gerado pela IA!')
      await loadThreads()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar rascunho.')
    } finally {
      setBusyAction(false)
    }
  }

  const handleSendReplyOrForward = async () => {
    if (!tenantId || !selectedThread) return
    if (!replyText.trim()) {
      toast.error('Escreva uma mensagem antes de enviar.')
      return
    }
    if (composerMode === 'forward' && !forwardTo.trim()) {
      toast.error('Informe o e-mail de destino para encaminhar.')
      return
    }
    setBusyAction(true)
    try {
      const res = await fetch('/api/email/inbox', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          thread_id: selectedThread.id,
          action: composerMode,
          body_text: replyText.trim(),
          to_email: composerMode === 'forward' ? forwardTo.trim() : undefined,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Falha ao enviar e-mail.')
      toast.success(composerMode === 'forward' ? 'E-mail encaminhado!' : 'Resposta enviada!')
      setReplyText('')
      setForwardTo('')
      await Promise.all([loadThreads(), loadMessages(selectedThread.id)])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar.')
    } finally {
      setBusyAction(false)
    }
  }

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId) return
    setSendingCampaign(true)
    try {
      const res = await fetch('/api/email/campaigns', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_campaign',
          tenant_id: tenantId,
          nome: campNome.trim(),
          subject: campSubject.trim(),
          body_html: campBody,
          scheduled_at: campScheduledAt ? new Date(campScheduledAt).toISOString() : null,
          segment_filters: {
            stage_id: campStageId || null,
            origem: campOrigem.trim() || null,
            temperatura: campTemp || null,
            tag: campTag.trim() || null,
          },
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        scheduled?: boolean
        sent_count?: number
        total_recipients?: number
        error?: string
      }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao criar campanha.')
      toast.success(
        json.scheduled
          ? `Campanha agendada para ${json.total_recipients || 0} lead(s)!`
          : `Campanha enviada: ${json.sent_count || 0}/${json.total_recipients || 0} entregue(s) ao provedor.`
      )
      setCampModalOpen(false)
      setCampNome('')
      setCampSubject('')
      await loadCampaigns()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao disparar campanha.')
    } finally {
      setSendingCampaign(false)
    }
  }

  const handleSaveAiSettings = async () => {
    setSavingSettings(true)
    try {
      const res = await fetch('/api/email/domain', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: orgHeaders(),
        body: JSON.stringify({
          ai_mode: aiMode,
          ai_prompt: aiPrompt || null,
          ai_tone: aiTone,
          auto_welcome_form_enabled: autoWelcomeForm,
          auto_welcome_whatsapp_enabled: autoWelcomeWa,
          welcome_subject: welcomeSubject,
          welcome_body_html: welcomeBody,
          daily_digest_enabled: digestEnabled,
          daily_digest_send_whatsapp: digestWhatsapp,
          daily_digest_hour: digestHour,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao salvar configurações.')
      toast.success('Configurações do Agente de IA de E-mail salvas!')
      await loadDomainAndSettings()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.')
    } finally {
      setSavingSettings(false)
    }
  }

  const handleGenerateDigestNow = async () => {
    if (!tenantId) return
    setGeneratingDigest(true)
    try {
      const res = await fetch('/api/email/digest', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao gerar resumo.')
      toast.success('Resumo diário das últimas 24h gerado!')
      await loadDigests()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar resumo.')
    } finally {
      setGeneratingDigest(false)
    }
  }

  const totals = campaigns.reduce(
    (acc, c) => ({
      sent: acc.sent + (c.sent_count || 0),
      delivered: acc.delivered + (c.delivered_count || 0),
      opened: acc.opened + (c.opened_count || 0),
      clicked: acc.clicked + (c.clicked_count || 0),
      bounced: acc.bounced + (c.bounced_count || 0),
    }),
    { sent: 0, delivered: 0, opened: 0, clicked: 0, bounced: 0 }
  )

  if (loading) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
        <PageHeader title="E-mails" subtitle="E-mail Marketing, Inbox, Agente de IA e Resumo Diário" />
        <SkeletonBlock className="h-64 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="E-mails"
        subtitle="Domínio próprio, caixa de entrada unificada, campanhas segmentadas, respostas com IA e resumo diário."
        actions={
          <div data-tour-focus="emails-hub" className="flex flex-wrap items-center gap-2">
            {domain ? (
              <>
                <StatusBadge tone={domain.verified ? 'success' : 'warning'} dot>
                  {domain.from_email}
                </StatusBadge>
                {domain.provider === 'gmail_oauth' && (
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    loading={syncingGmail}
                    onClick={() => void handleSyncGmailNow()}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Sincronizar Gmail
                  </FintechButton>
                )}
              </>
            ) : (
              <Link to="/integracoes">
                <FintechButton variant="secondary" size="sm">
                  Conectar domínio
                </FintechButton>
              </Link>
            )}
            <FintechButton variant="primary" size="sm" onClick={() => setCampModalOpen(true)}>
              <Plus className="w-4 h-4" /> Nova campanha
            </FintechButton>
          </div>
        }
      />

      {!domain && (
        <EmptyStateCard
          icon={Mail}
          title="Configure seu e-mail personalizado em Integrações"
          description="Conecte seu domínio próprio (Resend ou SMTP) para verificar SPF/DKIM/DMARC, receber e-mails no CRM, disparar campanhas e ativar o Agente de IA."
          action={
            <Link to="/integracoes">
              <FintechButton variant="primary">Ir para Integrações</FintechButton>
            </Link>
          }
        />
      )}

      <UnderlineTabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as TabId)}
        tabs={[
          { id: 'inbox', label: 'Caixa de Entrada', count: threads.length },
          { id: 'enviados', label: 'Enviados', count: sentMessages.length },
          { id: 'campanhas', label: 'Campanhas', count: campaigns.length },
          { id: 'agente', label: 'Agente de IA & Automações' },
          { id: 'resumo', label: 'Resumo Diário (IA)', count: digests.length },
        ]}
      />

      {/* TAB 1.5: ENVIADOS */}
      {activeTab === 'enviados' && (() => {
        const selectedSent = sentMessages.find((m) => m.id === selectedSentId) || sentMessages[0] || null
        return (
          <div className="flex flex-col lg:flex-row gap-4 min-h-[540px]">
            <FintechCard
              className="w-full lg:w-[36%] lg:shrink-0 flex flex-col gap-3"
              padding="p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5 text-[var(--crm-accent)]" />
                  E-mails enviados ({sentMessages.length})
                </span>
                {domain?.provider === 'gmail_oauth' && (
                  <button
                    type="button"
                    disabled={syncingGmail}
                    onClick={() => void handleSyncGmailNow()}
                    className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {syncingGmail ? 'Sincronizando...' : 'Atualizar do Gmail'}
                  </button>
                )}
              </div>

              {sentMessages.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[var(--crm-text-muted)] space-y-2">
                  <Send className="w-8 h-8 mx-auto opacity-45" />
                  <p>Nenhum e-mail enviado encontrado ainda.</p>
                </div>
              ) : (
                <div className="space-y-2 overflow-y-auto max-h-[600px]">
                  {sentMessages.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedSentId(m.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        selectedSent?.id === m.id
                          ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-2)]'
                          : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[12.5px] font-semibold text-[var(--crm-text)] truncate">
                          Para: {m.to_email}
                        </p>
                        <span className="text-[11px] tabular-nums text-[var(--crm-text-subtle)] shrink-0">
                          {formatDateTime(m.created_at)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--crm-accent)] truncate mt-0.5">
                        De: {m.from_email}
                      </p>
                      <p className="text-[12px] font-medium text-[var(--crm-text)] truncate mt-1">
                        {decodeHtmlEntities(m.subject) || '(Sem assunto)'}
                      </p>
                      <p className="text-[11px] text-[var(--crm-text-muted)] truncate mt-0.5">
                        {htmlToEditablePlainText(m.body_text || m.body_html || '').slice(0, 120)}
                      </p>
                      <div className="flex items-center gap-1.5 mt-2">
                        <StatusBadge tone="success">{m.delivery_status || 'enviado'}</StatusBadge>
                        {m.sender_type === 'ai' && <StatusBadge tone="info">IA</StatusBadge>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </FintechCard>

            <FintechCard className="flex-1 min-w-0 flex flex-col gap-4">
              {!selectedSent ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 text-[var(--crm-text-muted)] gap-2">
                  <Send className="w-9 h-9 opacity-40" />
                  <p className="text-[13px]">Selecione um e-mail enviado ao lado para visualizar.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="pb-3 border-b border-[var(--crm-border)] space-y-1.5">
                    <h3 className="text-[15.5px] font-semibold text-[var(--crm-text)]">
                      {decodeHtmlEntities(selectedSent.subject) || '(Sem assunto)'}
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--crm-text-muted)]">
                      <span>
                        <strong className="text-[var(--crm-text)]">De:</strong> {selectedSent.from_email} ·{' '}
                        <strong className="text-[var(--crm-text)]">Para:</strong> {selectedSent.to_email}
                      </span>
                      <span className="tabular-nums">{formatDateTime(selectedSent.created_at)}</span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-5 max-h-[540px] overflow-y-auto">
                    <FormattedEmailBody message={selectedSent} />
                  </div>
                </div>
              )}
            </FintechCard>
          </div>
        )
      })()}

      {/* TAB 1: INBOX (RESIZABLE SPLIT PANE, SAVED PER USER) */}
      {activeTab === 'inbox' && (
        <div
          ref={splitContainerRef}
          className={`flex flex-col lg:flex-row gap-4 lg:gap-0 min-h-[580px] ${
            isDraggingSplit ? 'select-none cursor-col-resize' : ''
          }`}
        >
          <div
            style={{ ['--email-list-w' as string]: `${splitPct}%` }}
            className="w-full lg:w-[var(--email-list-w)] lg:shrink-0 flex flex-col min-w-0"
          >
            <FintechCard className="flex-1 flex flex-col gap-3" padding="p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'Todos'],
                    ['unread', 'Não lidos'],
                    ['ai_replied', 'Respondidos IA'],
                    ['pending', 'Pendentes'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInboxFilter(id)}
                    className={`px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                      inboxFilter === id
                        ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                        : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {threads.length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[var(--crm-text-muted)] space-y-2">
                  <Inbox className="w-8 h-8 mx-auto opacity-50" />
                  <p>Nenhuma conversa de e-mail encontrada.</p>
                </div>
              ) : (
                <div className="space-y-2 overflow-y-auto max-h-[640px] pr-1">
                  {threads.map((t) => {
                    const sender = cleanSenderDisplay(t.participant_name, t.participant_email)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => void handleSelectThread(t)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                          selectedThreadId === t.id
                            ? 'border-[var(--crm-accent)] bg-[var(--crm-surface-2)]'
                            : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p
                              className={`text-[13px] truncate text-[var(--crm-text)] ${
                                t.is_unread ? 'font-bold' : 'font-semibold'
                              }`}
                            >
                              {sender.displayName}
                            </p>
                            <p className="text-[11px] font-medium text-[var(--crm-accent)] truncate">
                              {sender.displayEmail}
                            </p>
                          </div>
                          <span className="text-[11px] tabular-nums text-[var(--crm-text-subtle)] shrink-0">
                            {formatDateTime(t.last_message_at)}
                          </span>
                        </div>
                        <p className="text-[12px] font-medium text-[var(--crm-text)] truncate mt-1.5">
                          {decodeHtmlEntities(t.subject)}
                        </p>
                        <p className="text-[11.5px] text-[var(--crm-text-muted)] truncate mt-0.5">
                          {decodeHtmlEntities(t.snippet)}
                        </p>
                        <div className="flex items-center gap-1.5 mt-2">
                          {t.is_unread && <StatusBadge tone="info">Não lido</StatusBadge>}
                          {t.status === 'ai_replied' && <StatusBadge tone="success">IA respondeu</StatusBadge>}
                          {t.contact_id && <StatusBadge tone="neutral">Lead CRM</StatusBadge>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </FintechCard>
          </div>

          {/* Interactive Draggable Divider (Desktop) */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Arraste para redimensionar o visualizador de e-mail"
            title="Arraste para ajustar a largura da caixa de leitura"
            onPointerDown={startSplitResize}
            className="hidden lg:flex w-4 shrink-0 items-center justify-center cursor-col-resize group select-none"
          >
            <div
              className={`w-1.5 h-16 rounded-full flex items-center justify-center transition-colors ${
                isDraggingSplit
                  ? 'bg-[var(--crm-accent)]'
                  : 'bg-[var(--crm-border-strong)]/70 group-hover:bg-[var(--crm-accent)]/80'
              }`}
            >
              <GripVertical className="w-3 h-3 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </div>

          <FintechCard className="flex-1 min-w-0 flex flex-col justify-between gap-4">
            {!selectedThread ? (
              <div className="flex-1 flex flex-col items-center justify-center py-20 text-[var(--crm-text-muted)] gap-2">
                <MailOpen className="w-9 h-9 opacity-40" />
                <p className="text-[13px]">Selecione uma conversa ao lado para ler e responder.</p>
                <p className="text-[11.5px] text-[var(--crm-text-subtle)] hidden lg:block">
                  Dica: arraste a barra central para aumentar ou diminuir o visualizador.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--crm-border)]">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="text-[16px] font-semibold text-[var(--crm-text)] break-words">
                        {decodeHtmlEntities(selectedThread.subject)}
                      </h3>
                      <p className="text-[12.5px] text-[var(--crm-text-muted)] break-all">
                        <strong className="text-[var(--crm-text)]">Remetente:</strong>{' '}
                        {selectedThread.participant_name
                          ? `${decodeHtmlEntities(selectedThread.participant_name)} <${selectedThread.participant_email}>`
                          : selectedThread.participant_email}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleToggleUnread(selectedThread)}
                      >
                        {selectedThread.is_unread ? 'Marcar como lido' : 'Marcar não lido'}
                      </FintechButton>
                    </div>
                  </div>

                  <div className="space-y-3 min-h-[340px] max-h-[560px] overflow-y-auto pr-1.5">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-4 ${
                          m.direction === 'outbound'
                            ? 'bg-[var(--crm-surface-2)] border-[var(--crm-border-strong)] ml-4'
                            : 'bg-[var(--crm-bg)] border-[var(--crm-border)] mr-2'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-[var(--crm-border)]/70 text-[11.5px] text-[var(--crm-text-subtle)]">
                          <span className="font-semibold text-[var(--crm-text)] break-all">
                            {m.sender_type === 'ai'
                              ? `Agente de IA (${m.from_email})`
                              : m.direction === 'outbound'
                                ? `Você (${m.from_email})`
                                : `${m.from_email}`}
                          </span>
                          <span className="tabular-nums shrink-0">
                            {formatDateTime(m.created_at)} · {m.delivery_status}
                          </span>
                        </div>
                        <FormattedEmailBody message={m} />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-3 border-t border-[var(--crm-border)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setComposerMode('reply')}
                        className={`px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer ${
                          composerMode === 'reply'
                            ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                            : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
                        }`}
                      >
                        Responder
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode('forward')}
                        className={`px-2.5 py-1 rounded-lg text-[12px] font-medium cursor-pointer inline-flex items-center gap-1 ${
                          composerMode === 'forward'
                            ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                            : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
                        }`}
                      >
                        <Forward className="w-3 h-3" /> Encaminhar
                      </button>
                    </div>
                    <FintechButton
                      variant="secondary"
                      size="sm"
                      loading={busyAction}
                      onClick={() => void handleGenerateAiDraft()}
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Sugerir resposta com IA
                    </FintechButton>
                  </div>

                  {composerMode === 'forward' && (
                    <input
                      type="email"
                      value={forwardTo}
                      onChange={(e) => setForwardTo(e.target.value)}
                      placeholder="Encaminhar para: email@destino.com"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  )}

                  <textarea
                    rows={4}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Escreva sua resposta ou clique em 'Sugerir resposta com IA'..."
                    className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />

                  <div className="flex justify-end">
                    <FintechButton
                      variant="primary"
                      size="sm"
                      loading={busyAction}
                      onClick={() => void handleSendReplyOrForward()}
                    >
                      <Send className="w-3.5 h-3.5" />
                      {composerMode === 'forward' ? 'Encaminhar e-mail' : 'Enviar resposta'}
                    </FintechButton>
                  </div>
                </div>
              </>
            )}
          </FintechCard>
        </div>
      )}

      {/* TAB 2: CAMPAIGNS */}
      {activeTab === 'campanhas' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Enviados', totals.sent, 'text-[var(--crm-text)]'],
              ['Entregues', totals.delivered, 'text-[var(--crm-success-text)]'],
              ['Abertos', totals.opened, 'text-[var(--crm-sky-text)]'],
              ['Clicados', totals.clicked, 'text-[var(--crm-accent)]'],
              ['Bounces', totals.bounced, 'text-[var(--crm-danger-text)]'],
            ].map(([label, val, color]) => (
              <FintechCard key={String(label)} padding="p-4">
                <p className="text-[11px] text-[var(--crm-text-subtle)]">{label}</p>
                <p className={`text-[22px] font-semibold tabular-nums mt-1 ${color}`}>
                  {Number(val).toLocaleString('pt-BR')}
                </p>
              </FintechCard>
            ))}
          </div>

          <FintechCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Campanhas de E-mail ({campaigns.length})
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  {contactsWithEmailCount} contato(s) com e-mail · {optOutsCount} descadastrado(s) (opt-out respeitado automaticamente).
                </p>
              </div>
              <FintechButton variant="primary" size="sm" onClick={() => setCampModalOpen(true)}>
                <Plus className="w-4 h-4" /> Criar campanha
              </FintechButton>
            </div>

            {campaigns.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                Nenhuma campanha enviada ainda.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--crm-border)] text-[11px] uppercase text-[var(--crm-text-subtle)]">
                      <th className="py-2 pr-3">Campanha</th>
                      <th className="py-2 px-2">Status</th>
                      <th className="py-2 px-2 text-right">Env.</th>
                      <th className="py-2 px-2 text-right">Entr.</th>
                      <th className="py-2 px-2 text-right">Abertos</th>
                      <th className="py-2 px-2 text-right">Cliques</th>
                      <th className="py-2 pl-2 text-right">Bounces</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => (
                      <tr key={c.id} className="border-b border-[var(--crm-border)]/60">
                        <td className="py-2.5 pr-3">
                          <p className="font-medium text-[var(--crm-text)]">{c.nome}</p>
                          <p className="text-[11px] text-[var(--crm-text-muted)]">{c.subject}</p>
                        </td>
                        <td className="py-2.5 px-2">
                          <StatusBadge tone={c.status === 'sent' ? 'success' : c.status === 'failed' ? 'danger' : 'warning'}>
                            {c.status}
                          </StatusBadge>
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums">{c.sent_count}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">{c.delivered_count}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">{c.opened_count}</td>
                        <td className="py-2.5 px-2 text-right tabular-nums">{c.clicked_count}</td>
                        <td className="py-2.5 pl-2 text-right tabular-nums">{c.bounced_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </FintechCard>

          {templates.length > 0 && (
            <FintechCard className="space-y-2">
              <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                Templates salvos ({templates.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-[var(--crm-border)] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--crm-text)] truncate">{tpl.nome}</p>
                      <p className="text-[11px] text-[var(--crm-text-muted)] truncate">{tpl.subject}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/email/campaigns', {
                          method: 'POST',
                          credentials: 'same-origin',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            action: 'delete_template',
                            tenant_id: tenantId,
                            template_id: tpl.id,
                          }),
                        })
                        await loadCampaigns()
                      }}
                      className="p-1.5 text-[var(--crm-danger-text)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </FintechCard>
          )}
        </div>
      )}

      {/* TAB 3: AI AGENT & AUTOMATIONS */}
      {activeTab === 'agente' && (
        <FintechCard className="space-y-5">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[var(--crm-accent)]" />
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Agente de IA para E-mails & Boas-vindas Automáticas
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                Modo de resposta da IA
              </label>
              <select
                value={aiMode}
                onChange={(e) => setAiMode(e.target.value as 'off' | 'draft' | 'autopilot')}
                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
              >
                <option value="off">Desligado (apenas manual)</option>
                <option value="draft">Rascunho assistido (IA sugere, humano aprova)</option>
                <option value="autopilot">Piloto automático (IA responde direto)</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                Tom de voz
              </label>
              <input
                type="text"
                value={aiTone}
                onChange={(e) => setAiTone(e.target.value)}
                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
              Prompt / Instruções do Agente de E-mail
            </label>
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="Explique como o agente deve responder dúvidas, propostas e objeções por e-mail."
              className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--crm-border)]">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] p-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                  Boas-vindas via Formulário / Ofertas
                </p>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Dispara e-mail automático quando um lead enviar e-mail no formulário.
                </p>
              </div>
              <ToggleSwitch checked={autoWelcomeForm} onChange={setAutoWelcomeForm} />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] p-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                  Captura automática via WhatsApp (IA)
                </p>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Salva e-mails citados no WhatsApp e dispara o fluxo de boas-vindas.
                </p>
              </div>
              <ToggleSwitch checked={autoWelcomeWa} onChange={setAutoWelcomeWa} />
            </label>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={welcomeSubject}
              onChange={(e) => setWelcomeSubject(e.target.value)}
              placeholder="Assunto do e-mail de boas-vindas"
              className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
            />
            <textarea
              rows={4}
              value={welcomeBody}
              onChange={(e) => setWelcomeBody(e.target.value)}
              placeholder="Escreva normalmente sua mensagem de boas-vindas. O CRM personaliza automaticamente com o nome do lead."
              className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] leading-relaxed"
            />
            <p className="text-[11px] text-[var(--crm-text-muted)]">
              Escreva como um e-mail normal. O CRM adapta automaticamente a saudação para o nome de cada contato sem precisar de códigos ou variáveis.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[var(--crm-border)]">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] p-3">
              <span className="text-[12px] font-medium text-[var(--crm-text)]">Resumo diário ativo</span>
              <ToggleSwitch checked={digestEnabled} onChange={setDigestEnabled} />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--crm-border)] p-3">
              <span className="text-[12px] font-medium text-[var(--crm-text)]">Enviar resumo no WhatsApp</span>
              <ToggleSwitch checked={digestWhatsapp} onChange={setDigestWhatsapp} />
            </label>
            <input
              type="time"
              value={digestHour}
              onChange={(e) => setDigestHour(e.target.value)}
              className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
            />
          </div>

          <div className="flex justify-end">
            <FintechButton variant="primary" loading={savingSettings} onClick={() => void handleSaveAiSettings()}>
              <Save className="w-4 h-4" /> Salvar configurações
            </FintechButton>
          </div>
        </FintechCard>
      )}

      {/* TAB 4: DAILY DIGEST */}
      {activeTab === 'resumo' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Resumos Diários da Caixa de Entrada (IA)
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Análise automática das últimas 24h destacando oportunidades, urgências e reclamações.
              </p>
            </div>
            <FintechButton
              variant="primary"
              size="sm"
              loading={generatingDigest}
              onClick={() => void handleGenerateDigestNow()}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Gerar resumo das últimas 24h
            </FintechButton>
          </div>

          {digests.length === 0 ? (
            <EmptyStateCard
              icon={Sparkles}
              title="Nenhum resumo gerado ainda"
              description="Clique em 'Gerar resumo das últimas 24h' para que a IA analise seus e-mails recebidos."
              action={
                <FintechButton variant="primary" loading={generatingDigest} onClick={() => void handleGenerateDigestNow()}>
                  Gerar agora
                </FintechButton>
              }
            />
          ) : (
            <div className="space-y-4">
              {digests.map((d) => (
                <FintechCard key={d.id} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[var(--crm-text)]">
                      Resumo de {d.digest_date}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge tone="neutral">{d.total_received} recebidos</StatusBadge>
                      <StatusBadge tone="success">{d.hot_leads_count} quentes</StatusBadge>
                      <StatusBadge tone="warning">{d.urgent_count} urgentes</StatusBadge>
                      <StatusBadge tone="danger">{d.complaints_count} reclamações</StatusBadge>
                      {d.sent_whatsapp && (
                        <StatusBadge tone="info">
                          <CheckCircle2 className="w-3 h-3" /> Enviado WhatsApp
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                  <p className="text-[13px] text-[var(--crm-text)] whitespace-pre-wrap leading-relaxed">
                    {d.summary_markdown}
                  </p>
                  {Array.isArray(d.recommended_actions) && d.recommended_actions.length > 0 && (
                    <div className="pt-2 border-t border-[var(--crm-border)] space-y-1">
                      <p className="text-[11px] font-semibold uppercase text-[var(--crm-text-subtle)]">
                        Ações recomendadas
                      </p>
                      <ul className="list-disc pl-5 text-[12px] text-[var(--crm-text-muted)] space-y-0.5">
                        {d.recommended_actions.map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </FintechCard>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Campaign Builder Modal */}
      {campModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-[var(--crm-text)]">
                Nova Campanha de E-mail Marketing
              </h2>
              <button
                type="button"
                onClick={() => setCampModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSendCampaign(e)} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={campNome}
                  onChange={(e) => setCampNome(e.target.value)}
                  placeholder="Nome da campanha *"
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
                <input
                  type="text"
                  required
                  value={campSubject}
                  onChange={(e) => setCampSubject(e.target.value)}
                  placeholder="Assunto da campanha *"
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                <select
                  value={campStageId}
                  onChange={(e) => setCampStageId(e.target.value)}
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-2 text-[12px] text-[var(--crm-text)]"
                >
                  <option value="">Todas as etapas</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
                <select
                  value={campTemp}
                  onChange={(e) => setCampTemp(e.target.value)}
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-2 text-[12px] text-[var(--crm-text)]"
                >
                  <option value="">Qualquer temperatura</option>
                  <option value="quente">Quente</option>
                  <option value="morno">Morno</option>
                  <option value="frio">Frio</option>
                </select>
                <input
                  type="text"
                  value={campOrigem}
                  onChange={(e) => setCampOrigem(e.target.value)}
                  placeholder="Origem (ex.: meta)"
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-2 text-[12px] text-[var(--crm-text)]"
                />
                <input
                  type="text"
                  value={campTag}
                  onChange={(e) => setCampTag(e.target.value)}
                  placeholder="Tag (opcional)"
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-2 text-[12px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <textarea
                  rows={6}
                  required
                  value={campBody}
                  onChange={(e) => setCampBody(e.target.value)}
                  placeholder="Escreva sua mensagem normalmente. O CRM personaliza a saudação com o nome de cada contato automaticamente."
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2.5 text-[13px] leading-relaxed text-[var(--crm-text)]"
                />
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Não precisa usar variáveis nem código HTML: basta escrever seu texto em parágrafos normais.
                </p>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Agendar envio (opcional; deixe vazio para enviar agora)
                </label>
                <input
                  type="datetime-local"
                  value={campScheduledAt}
                  onChange={(e) => setCampScheduledAt(e.target.value)}
                  className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[12px] text-[var(--crm-text)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <FintechButton variant="secondary" type="button" onClick={() => setCampModalOpen(false)}>
                  Cancelar
                </FintechButton>
                <FintechButton variant="primary" type="submit" loading={sendingCampaign}>
                  <Send className="w-4 h-4" />
                  {campScheduledAt ? 'Agendar campanha' : 'Disparar campanha agora'}
                </FintechButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default EmailsPage
