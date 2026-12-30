import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format, isToday, isYesterday } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { splitAiMessageBubbles } from '@/lib/inboxSplit'
import { computeLeadScore } from '@/lib/leadScoring'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import type { Tables } from '@/types/database'
import { QuickFunnelsSection } from '@/components/funnel/QuickFunnelsSection'
import { CnpjEnrichRow, CopilotBar, ProposalSection } from '@/components/inbox/InboxGrowthExtras'
import { SensitiveValue } from '@/components/ui/SensitiveValue'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  FintechButton,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import {
  Archive,
  ArchiveRestore,
  Bot,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Paperclip,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Tag,
  UserCheck,
  X,
} from 'lucide-react'

type Contact = Tables<'contacts'>
type Message = Tables<'messages'> & { ack_status?: string | null }
type Stage = Tables<'pipeline_stages'>
type Appointment = Tables<'appointments'>

function renderMessageAck(ackStatus?: string | null) {
  const status = String(ackStatus || 'sent').toLowerCase()
  if (status === 'read') {
    return (
      <span title="Visualizada" className="inline-flex items-center shrink-0">
        <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" aria-label="Visualizada" />
      </span>
    )
  }
  if (status === 'delivered') {
    return (
      <span title="Entregue" className="inline-flex items-center shrink-0">
        <CheckCheck className="w-3.5 h-3.5 opacity-70" aria-label="Entregue" />
      </span>
    )
  }
  if (status === 'pending') {
    return (
      <span title="Enviando" className="inline-flex items-center shrink-0">
        <Clock className="w-3 h-3 opacity-60" aria-label="Enviando" />
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span title="Falha no envio" className="inline-flex items-center shrink-0">
        <X className="w-3 h-3 text-red-400" aria-label="Falha no envio" />
      </span>
    )
  }
  return (
    <span title="Enviada" className="inline-flex items-center shrink-0">
      <Check className="w-3.5 h-3.5 opacity-70" aria-label="Enviada" />
    </span>
  )
}

type FilterMode = 'todas' | 'nao_lidas' | 'ia_pausada' | 'arquivadas'
type ChannelFilter = 'all' | 'whatsapp' | 'instagram' | 'facebook' | 'tiktok'

function getChannelMeta(canal?: string | null): {
  key: string
  label: string
  className: string
} {
  const c = String(canal || 'whatsapp').trim().toLowerCase()
  if (c === 'instagram' || c === 'instagram_direct') {
    return {
      key: 'instagram',
      label: 'Instagram',
      className: 'bg-[#E1306C]/12 text-[#C1275C] dark:text-[#F472B6] border-[#E1306C]/30',
    }
  }
  if (c === 'facebook' || c === 'facebook_messenger') {
    return {
      key: 'facebook',
      label: 'Facebook',
      className: 'bg-[#1877F2]/12 text-[#1558B0] dark:text-[#60A5FA] border-[#1877F2]/30',
    }
  }
  if (c === 'email' || c === 'custom_email') {
    return {
      key: 'email',
      label: 'E-mail',
      className: 'bg-[#64748B]/12 text-[#475569] dark:text-[#CBD5E1] border-[#64748B]/30',
    }
  }
  if (c === 'telegram') {
    return {
      key: 'telegram',
      label: 'Telegram',
      className: 'bg-[#26A5E4]/12 text-[#0284C7] dark:text-[#38BDF8] border-[#26A5E4]/30',
    }
  }
  if (c === 'tiktok' || c === 'tiktok_ads' || c === 'tiktok_business') {
    return {
      key: 'tiktok',
      label: c === 'tiktok_ads' ? 'TikTok Ads' : 'TikTok',
      className: 'bg-zinc-900/10 text-zinc-900 dark:text-zinc-100 border-zinc-400/35',
    }
  }
  return {
    key: 'whatsapp',
    label: 'WhatsApp',
    className: 'bg-[#25D366]/12 text-[#15803D] dark:text-[#4ADE80] border-[#25D366]/30',
  }
}

function formatOriginBadge(origem?: string | null): string | null {
  const o = String(origem || '').trim().toLowerCase()
  if (!o) return null
  if (o === 'live_instagram' || o === 'live_facebook') return 'Live'
  if (o === 'comentario') return 'Comentário'
  if (o === 'novo_seguidor') return 'Novo Seguidor'
  if (o === 'aniversario') return 'Aniversário'
  return null
}

function formatConversationListDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  if (isToday(date)) return format(date, 'HH:mm')
  if (isYesterday(date)) return 'Ontem'
  const startToday = new Date()
  startToday.setHours(0, 0, 0, 0)
  const startTarget = new Date(date)
  startTarget.setHours(0, 0, 0, 0)
  const diffDays = Math.round((startToday.getTime() - startTarget.getTime()) / 86_400_000)
  if (diffDays === 2) return 'Antes de ontem'
  return format(date, 'dd/MM/yyyy')
}

function ChannelAvatarBadge({ canal }: { canal?: string | null }) {
  const c = (canal || 'whatsapp').toLowerCase()
  if (c.includes('insta')) {
    return (
      <span
        title="Instagram"
        className="w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-[var(--crm-surface)] shadow-sm shrink-0"
        style={{ background: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)' }}
      >
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="2.4">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
        </svg>
      </span>
    )
  }
  if (c.includes('face') || c.includes('messenger')) {
    return (
      <span
        title="Facebook"
        className="w-5 h-5 rounded-full bg-[#1877F2] flex items-center justify-center ring-2 ring-[var(--crm-surface)] shadow-sm shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-white" fill="currentColor">
          <path d="M14 9h3V5h-3c-2.8 0-5 2.2-5 5v2H6v4h3v5h4v-5h3l1-4h-4v-2c0-.6.4-1 1-1z" />
        </svg>
      </span>
    )
  }
  if (c.includes('tiktok')) {
    return (
      <span
        title="TikTok"
        className="w-5 h-5 rounded-full bg-zinc-950 flex items-center justify-center ring-2 ring-[var(--crm-surface)] shadow-sm shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-white" fill="currentColor">
          <path d="M16.5 3c.3 2 1.6 3.6 3.6 3.9v2.8c-1.4 0-2.7-.4-3.7-1.1v5.3a5.2 5.2 0 1 1-5.2-5.2c.3 0 .6 0 .9.1v2.9a2.4 2.4 0 1 0 1.5 2.2V3h2.9Z" />
        </svg>
      </span>
    )
  }
  if (c.includes('mail')) {
    return (
      <span
        title="E-mail"
        className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center ring-2 ring-[var(--crm-surface)] shadow-sm shrink-0"
      >
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-white" fill="none" stroke="currentColor" strokeWidth="2.4">
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </svg>
      </span>
    )
  }
  return (
    <span
      title="WhatsApp"
      className="w-5 h-5 rounded-full bg-[#16A34A] flex items-center justify-center ring-[1.5px] ring-white dark:ring-[var(--crm-surface)] shadow-md shrink-0"
    >
      <svg
        viewBox="0 0 24 24"
        className="w-[13px] h-[13px] text-white"
        fill="currentColor"
        shapeRendering="geometricPrecision"
        aria-hidden="true"
      >
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2Zm0 18.18h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.22 8.22 0 0 1-1.26-4.41c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.2 8.2 0 0 1 2.42 5.83c0 4.54-3.7 8.24-8.24 8.24Zm4.52-6.17c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.78.97-.14.16-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.57.12.16 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29Z" />
      </svg>
    </span>
  )
}

function ContactAvatar({
  contact,
  size = 'md',
  surface = 'surface-3',
  showChannelBadge = false,
}: {
  contact: Pick<Contact, 'id' | 'nome' | 'telefone'> & { canal?: string | null }
  size?: 'md' | 'lg'
  surface?: 'surface-2' | 'surface-3'
  showChannelBadge?: boolean
}) {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [contact.id])

  const dim = size === 'lg' ? 'w-12 h-12 text-[14px]' : 'w-9 h-9 text-[12px]'
  const bg = surface === 'surface-2' ? 'bg-[var(--crm-surface-2)]' : 'bg-[var(--crm-surface-3)]'

  const avatarEl = !failed ? (
    <img
      src={`/api/inbox/avatar/${contact.id}`}
      alt={contact.nome || contact.telefone || 'Foto do contato'}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${dim} rounded-full object-cover border border-[var(--crm-border)] shrink-0 ${bg}`}
    />
  ) : (
    <svg
      viewBox="0 0 96 96"
      className={`${dim} rounded-full shrink-0`}
      role="img"
      aria-label="Avatar vazio"
    >
      <circle cx="48" cy="48" r="48" fill="#BDBDBD" />
      <clipPath id={`inbox-empty-av-${contact.id}`}>
        <circle cx="48" cy="48" r="48" />
      </clipPath>
      <g clipPath={`url(#inbox-empty-av-${contact.id})`} fill="#8E8E8E">
        <circle cx="48" cy="36" r="16" />
        <path d="M16 86c0-17.673 14.327-32 32-32s32 14.327 32 32v14H16V86z" />
      </g>
    </svg>
  )

  if (!showChannelBadge) return avatarEl

  return (
    <div className="relative shrink-0">
      {avatarEl}
      <div className="absolute -bottom-1 -right-1">
        <ChannelAvatarBadge canal={contact.canal} />
      </div>
    </div>
  )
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
  const [activeAgents, setActiveAgents] = useState<
    Array<{
      id: string
      nome: string
      tipo: string
      pilar?: string | null
      palavras_chave_roteamento?: string[] | null
    }>
  >([])
  const [routingRules, setRoutingRules] = useState<
    Array<{ condicao: string; valor: string | null; destino: string; agente_id: string | null }>
  >([])
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    searchParams.get('contato') || searchParams.get('contact')
  )
  const selectedContactIdRef = useRef<string | null>(selectedContactId)
  useEffect(() => {
    selectedContactIdRef.current = selectedContactId
  }, [selectedContactId])
  const [messages, setMessages] = useState<Message[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])

  const [loadingContacts, setLoadingContacts] = useState(true)
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [search, setSearch] = useState('')
  const [filterMode, setFilterMode] = useState<FilterMode>('todas')
  const [stageFilter, setStageFilter] = useState<string>('all')
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all')
  const [sortMode, setSortMode] = useState<'recentes' | 'score'>('recentes')
  const [showPanel, setShowPanel] = useState(true)
  const [leftPanelWidth, setLeftPanelWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('flowik:inbox-left-width') || 0)
      if (saved >= 240 && saved <= 520) return saved
    } catch {
      // ignore
    }
    return 310
  })
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('flowik:inbox-right-width') || 0)
      if (saved >= 260 && saved <= 540) return saved
    } catch {
      // ignore
    }
    return 310
  })
  const startResize = (side: 'left' | 'right', e: React.MouseEvent) => {
    e.preventDefault()
    const startX = e.clientX
    const startWidth = side === 'left' ? leftPanelWidth : rightPanelWidth
    const onMove = (ev: MouseEvent) => {
      const delta = ev.clientX - startX
      const next = side === 'left'
        ? Math.max(240, Math.min(520, startWidth + delta))
        : Math.max(260, Math.min(540, startWidth - delta))
      if (side === 'left') {
        setLeftPanelWidth(next)
        try { localStorage.setItem('flowik:inbox-left-width', String(next)) } catch { /* ignore */ }
      } else {
        setRightPanelWidth(next)
        try { localStorage.setItem('flowik:inbox-right-width', String(next)) } catch { /* ignore */ }
      }
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }
  const [transcribingIds, setTranscribingIds] = useState<Record<string, boolean>>({})
  const [audioTranscripts, setAudioTranscripts] = useState<
    Record<string, { transcricao: string; resumo_audio?: string | null }>
  >({})

  const [draft, setDraft] = useState('')
  const [sendingMedia, setSendingMedia] = useState(false)
  const [generatingSummary, setGeneratingSummary] = useState(false)
  const [generatingLostReport, setGeneratingLostReport] = useState(false)
  const [lostReportsMap, setLostReportsMap] = useState<Record<string, string>>({})
  const [quickFunnels, setQuickFunnels] = useState<Array<{ id: string; nome: string; emoji: string; cor: string; descricao: string | null }>>([])
  const [firingFunnelId, setFiringFunnelId] = useState<string | null>(null)
  const [funnelModalOpen, setFunnelModalOpen] = useState(false)
  const [scanModal, setScanModal] = useState<{
    url: string
    loading: boolean
    safe?: boolean
    level?: 'safe' | 'warning' | 'blocked'
    reasons?: string[]
  } | null>(null)
  const handleSafeLinkClick = async (rawUrl: string) => {
    const normalized = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `https://${rawUrl}`
    setScanModal({ url: normalized, loading: true })
    try {
      const res = await fetch('/api/inbox/scan-link', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        safe?: boolean
        level?: 'safe' | 'warning' | 'blocked'
        reasons?: string[]
      }
      setScanModal({
        url: normalized,
        loading: false,
        safe: Boolean(json.safe),
        level: json.level || (json.safe ? 'safe' : 'warning'),
        reasons: Array.isArray(json.reasons) ? json.reasons : [],
      })
    } catch {
      setScanModal({
        url: normalized,
        loading: false,
        safe: false,
        level: 'warning',
        reasons: ['Não foi possível concluir a varredura de segurança agora.'],
      })
    }
  }
  const renderMessageWithSafeLinks = (text: string, isLeadBubble: boolean) => {
    const parts = text.split(/(https?:\/\/[^\s<]+)/gi)
    if (parts.length === 1) return text
    return parts.map((part, idx) => {
      if (/^https?:\/\//i.test(part)) {
        const cleanUrl = part.replace(/[.,;!?)]+$/, '')
        const trailing = part.slice(cleanUrl.length)
        return (
          <span key={idx}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void handleSafeLinkClick(cleanUrl)
              }}
              className={`inline-flex items-center gap-1 underline underline-offset-2 cursor-pointer break-all text-left ${
                isLeadBubble ? 'text-[var(--crm-accent)]' : 'text-sky-300'
              }`}
            >
              <ShieldCheck className="w-3 h-3 shrink-0 inline" />
              <span>{cleanUrl}</span>
            </button>
            {trailing}
          </span>
        )
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>
    })
  }
  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File
    previewUrl: string
    kind: 'imagem' | 'pdf' | 'documento' | 'audio'
    caption: string
  } | null>(null)
  const [attachMenuOpen, setAttachMenuOpen] = useState(false)
  const [locationModalOpen, setLocationModalOpen] = useState(false)
  const [locationUrlDraft, setLocationUrlDraft] = useState('')
  const [locationLabelDraft, setLocationLabelDraft] = useState('')
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [brokenMediaIds, setBrokenMediaIds] = useState<Record<string, boolean>>({})
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const docInputRef = useRef<HTMLInputElement>(null)
  const audioFileInputRef = useRef<HTMLInputElement>(null)
  const attachMenuRef = useRef<HTMLDivElement>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const recordingTimerRef = useRef<number | null>(null)
  const cancelRecordingRef = useRef(false)

  const [notesDraft, setNotesDraft] = useState('')
  const [valorDraft, setValorDraft] = useState('')
  const [custoDraft, setCustoDraft] = useState('')
  const [empresaDraft, setEmpresaDraft] = useState('')
  const [tagInput, setTagInput] = useState('')
  const pendingSnapBottomRef = useRef(false)

  // Scroll instantâneo para o final da conversa (sem animação varrendo do topo)
  const viewportRef = useRef<HTMLDivElement>(null)
  const snapToBottom = () => {
    const el = viewportRef.current
    if (!el) return
    const prev = el.style.scrollBehavior
    el.style.scrollBehavior = 'auto'
    el.scrollTop = el.scrollHeight
    el.style.scrollBehavior = prev
  }
  const scrollToBottom = () => {
    pendingSnapBottomRef.current = true
    snapToBottom()
    requestAnimationFrame(() => {
      snapToBottom()
    })
  }

  useLayoutEffect(() => {
    if (!loadingMessages && pendingSnapBottomRef.current) {
      pendingSnapBottomRef.current = false
      snapToBottom()
      requestAnimationFrame(() => snapToBottom())
    }
  }, [loadingMessages, messages, selectedContactId])

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  )

  const activeAgentLabel = useMemo(() => {
    if (!selectedContact || selectedContact.ia_pausada) return null
    if (activeAgents.length === 0) return 'IA ativa'
    const lastIn = [...messages].reverse().find((m) => m.direcao === 'in')
    const lowerText = String(lastIn?.conteudo || selectedContact.ultima_msg_preview || '').toLowerCase()

    const posVendasAgent = activeAgents.find((a) => {
      const p = String(a.pilar || '').toLowerCase()
      const n = String(a.nome || '').toLowerCase()
      return p === 'pos_vendas' || p === 'pos_venda' || n.includes('pós-venda') || n.includes('pos-venda')
    })
    const suporteAgent = activeAgents.find((a) => {
      const p = String(a.pilar || '').toLowerCase()
      const n = String(a.nome || '').toLowerCase()
      return a.tipo === 'suporte' || p === 'suporte' || n.includes('suporte')
    })

    // Check explicit keyword routing rules first
    for (const r of routingRules) {
      const val = String(r.valor || '').toLowerCase().trim()
      const keywordHit =
        r.condicao === 'palavra_chave' &&
        Boolean(val) &&
        val
          .split(',')
          .map((k) => k.trim())
          .some((k) => k && lowerText.includes(k))
      if (keywordHit) {
        if (r.destino === 'humano') return 'Humano'
        const matched = r.agente_id ? activeAgents.find((a) => a.id === r.agente_id) : null
        if (matched) return `IA ativa: ${matched.nome}`
      }
    }

    // Check agent-level routing keywords (palavras_chave_roteamento)
    for (const ag of [suporteAgent, posVendasAgent]) {
      if (!ag) continue
      const kws = Array.isArray(ag.palavras_chave_roteamento) ? ag.palavras_chave_roteamento : []
      if (kws.some((kw) => {
        const clean = String(kw || '').trim().toLowerCase()
        return clean.length >= 2 && lowerText.includes(clean)
      })) {
        return `IA ativa: ${ag.nome}`
      }
    }

    // Built-in technical support intent detection
    const SUPPORT_KEYWORDS = [
      'suporte',
      'erro',
      'problema',
      'não funciona',
      'nao funciona',
      'parou de funcionar',
      'bug',
      'defeito',
      'quebrou',
      'travando',
      'falha',
      'ajuda técnica',
      'ajuda tecnica',
      'reclamação',
      'reclamacao',
      'garantia',
      'troca',
      'reembolso',
      'consertar',
      'técnico',
      'tecnico',
      'não abre',
      'nao abre',
    ]
    if (suporteAgent && SUPPORT_KEYWORDS.some((kw) => lowerText.includes(kw))) {
      return `IA ativa: ${suporteAgent.nome}`
    }

    // Post-sale / closed-won routing (always routes to Pós-vendas agent)
    const stageRow = selectedContact.stage_id
      ? (stages.find((s) => s.id === selectedContact.stage_id) as
          | { nome?: string; tipo?: string | null }
          | undefined)
      : undefined
    const isGanhoStage =
      stageRow?.tipo === 'ganho' ||
      String(stageRow?.nome || '').trim().toLowerCase() === 'ganho'
    if ((selectedContact.comprou || isGanhoStage) && posVendasAgent) {
      return `IA ativa: ${posVendasAgent.nome}`
    }

    // Fallback: explicit non-keyword rules (e.g. sempre) or Atendimento Comercial
    for (const r of routingRules) {
      if (r.condicao === 'sempre') {
        if (r.destino === 'humano') return 'Humano'
        const matched = r.agente_id ? activeAgents.find((a) => a.id === r.agente_id) : null
        if (matched) return `IA ativa: ${matched.nome}`
      }
    }
    const preferred =
      activeAgents.find((a) => a.nome.toLowerCase().includes('atendimento comercial')) ||
      activeAgents.find((a) => a.tipo === 'atendimento') ||
      activeAgents[0]
    return preferred ? `IA ativa: ${preferred.nome}` : 'IA ativa'
  }, [activeAgents, messages, routingRules, selectedContact, stages])

  const aiSenderName = useMemo(() => {
    if (!activeAgentLabel) return 'Agente IA'
    const stripped = activeAgentLabel.replace(/^IA ativa:\s*/i, '').trim()
    if (!stripped || stripped.toLowerCase() === 'ia ativa' || stripped.toLowerCase() === 'humano') {
      return 'Agente IA'
    }
    return stripped
  }, [activeAgentLabel])

  const isAiTyping = useMemo(() => {
    if (!selectedContact || selectedContact.ia_pausada || messages.length === 0) return false
    const lastMsg = messages[messages.length - 1]
    if (lastMsg.remetente !== 'lead' || !lastMsg.enviada_em) return false
    const ageMs = Date.now() - new Date(lastMsg.enviada_em).getTime()
    return ageMs >= 0 && ageMs < 45_000
  }, [messages, selectedContact])

  const loadContactsAndStages = async (opts?: { silent?: boolean }) => {
    if (!currentTenant) return
    if (!opts?.silent) setLoadingContacts(true)
    const [cRes, sRes, aRes, rRes] = await Promise.all([
      supabase
        .from('contacts')
        .select('id, tenant_id, nome, telefone, chat_id, empresa, canal, stage_id, valor_estimado, custo, lead_temperature, comprou, tags, notas, nao_lidas, ia_pausada, arquivado, arquivado_em, ultima_msg_em, ultima_msg_preview, avatar_url, intent_summary, relatorio_perda, criado_em, atualizado_em')
        .eq('tenant_id', currentTenant.id)
        .order('ultima_msg_em', { ascending: false, nullsFirst: false }),
      supabase
        .from('pipeline_stages')
        .select('id, tenant_id, nome, cor, ordem, tipo')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true }),
      supabase
        .from('ai_agents')
        .select('id, nome, tipo, pilar, palavras_chave_roteamento')
        .eq('tenant_id', currentTenant.id)
        .eq('ativo', true)
        .order('criado_em', { ascending: true }),
      supabase
        .from('routing_rules')
        .select('condicao, valor, destino, agente_id')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true }),
    ])
    if (cRes.data) {
      const cRows = cRes.data as unknown as Array<Contact & { relatorio_perda?: string | null }>
      setContacts(cRows)
      const reports: Record<string, string> = {}
      for (const r of cRows) {
        if (r.relatorio_perda) reports[r.id] = r.relatorio_perda
      }
      if (Object.keys(reports).length > 0) setLostReportsMap((prev) => ({ ...prev, ...reports }))
    }
    const refreshQuickFunnelsLocal = () => {
      void (supabase as unknown as { from: (t: string) => any })
        .from('quick_funnels')
        .select('id, nome, emoji, cor, descricao')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true })
        .then((res: { data?: Array<{ id: string; nome: string; emoji: string; cor: string; descricao: string | null }> | null }) => {
          if (Array.isArray(res?.data)) setQuickFunnels(res.data)
        })
        .catch(() => undefined)
    }
    refreshQuickFunnelsLocal()
    if (sRes.data) setStages(sRes.data as Stage[])
    if (aRes.data) {
      setActiveAgents(
        aRes.data as unknown as Array<{
          id: string
          nome: string
          tipo: string
          pilar?: string | null
          palavras_chave_roteamento?: string[] | null
        }>
      )
    }
    if (rRes.data) {
      setRoutingRules(
        rRes.data as Array<{
          condicao: string
          valor: string | null
          destino: string
          agente_id: string | null
        }>
      )
    }
    if (!opts?.silent) setLoadingContacts(false)
  }

  useEffect(() => {
    const fromUrl = searchParams.get('contato') || searchParams.get('contact')
    if (fromUrl !== selectedContactIdRef.current) {
      setSelectedContactId(fromUrl)
    }
  }, [searchParams])

  useEffect(() => {
    if (!attachMenuOpen) return
    const onPointerDown = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAttachMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [attachMenuOpen])

  useEffect(() => {
    void loadContactsAndStages()
  }, [currentTenant?.id])

  useEffect(() => {
    if (!currentTenant) return

    const syncActiveConversation = async () => {
      await loadContactsAndStages({ silent: true })
      const activeId = selectedContactIdRef.current
      if (!activeId) return
      const { data } = await supabase
        .from('messages')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .eq('contact_id', activeId)
        .order('criado_em', { ascending: true })
      if (data) {
        setMessages((prev) => {
          const pendingOptimistic = prev.filter(
            (m) =>
              m.id.startsWith('optimistic-') &&
              (m.ack_status === 'pending' || m.ack_status === 'failed') &&
              !data.some(
                (srv) =>
                  srv.direcao === 'out' &&
                  srv.remetente === 'humano' &&
                  (srv.conteudo || '').trim() === (m.conteudo || '').trim()
              )
          )
          const merged = pendingOptimistic.length > 0 ? [...data, ...pendingOptimistic] : data
          if (
            prev.length === merged.length &&
            prev[prev.length - 1]?.id === merged[merged.length - 1]?.id
          ) {
            return prev
          }
          scrollToBottom()
          return merged
        })
      }
    }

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
            const incoming = payload.new as Contact
            setContacts((prev) => (prev.some((c) => c.id === incoming.id) ? prev : [incoming, ...prev]))
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Contact
            setContacts((prev) => {
              const exists = prev.some((c) => c.id === updated.id)
              const next = exists
                ? prev.map((c) => (c.id === updated.id ? updated : c))
                : [updated, ...prev]
              return next.sort((a, b) => (b.ultima_msg_em || '').localeCompare(a.ultima_msg_em || ''))
            })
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
          const activeId = selectedContactIdRef.current
          if (newMsg.contact_id === activeId) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === newMsg.id)) return prev
              if (newMsg.direcao === 'out' && newMsg.remetente === 'humano') {
                const optIdx = prev.findIndex(
                  (m) =>
                    m.id.startsWith('optimistic-') &&
                    (m.conteudo || '').trim() === (newMsg.conteudo || '').trim()
                )
                if (optIdx !== -1) {
                  const next = [...prev]
                  next[optIdx] = newMsg
                  return next
                }
              }
              return [...prev, newMsg]
            })
            scrollToBottom()
            if (newMsg.direcao === 'in') {
              void supabase
                .from('contacts')
                .update({ nao_lidas: 0 })
                .eq('id', newMsg.contact_id)
                .eq('tenant_id', currentTenant.id)
            }
          }

          setContacts((prev) => {
            const exists = prev.some((c) => c.id === newMsg.contact_id)
            if (!exists) {
              void loadContactsAndStages({ silent: true })
              return prev
            }
            const preview = (newMsg.conteudo || `[${newMsg.tipo}]`).slice(0, 120)
            const msgTs = newMsg.criado_em || new Date().toISOString()
            return prev
              .map((c) =>
                c.id === newMsg.contact_id
                  ? {
                      ...c,
                      ultima_msg_em: msgTs,
                      ultima_msg_preview: preview,
                      nao_lidas:
                        newMsg.direcao === 'in' && newMsg.contact_id !== activeId
                          ? (c.nao_lidas || 0) + 1
                          : newMsg.contact_id === activeId
                            ? 0
                            : c.nao_lidas,
                    }
                  : c
              )
              .sort((a, b) => (b.ultima_msg_em || '').localeCompare(a.ultima_msg_em || ''))
          })
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          void syncActiveConversation()
        }
      })

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncActiveConversation()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    const fallbackTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncActiveConversation()
      }
    }, 45_000)

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(fallbackTimer)
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.id])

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
          .select('id, tenant_id, contact_id, direcao, remetente, tipo, conteudo, media_url, media_mimetype, external_id, enviada_em, criado_em, canal, origem_evento, ack_status, transcricao, resumo_audio')
          .eq('tenant_id', currentTenant!.id)
          .eq('contact_id', selectedContactId!)
          .order('criado_em', { ascending: true }),
        supabase
          .from('appointments')
          .select('id, tenant_id, contact_id, titulo, inicio, fim, status, origem')
          .eq('tenant_id', currentTenant!.id)
          .eq('contact_id', selectedContactId!)
          .order('inicio', { ascending: true }),
      ])

      if (mRes.data) {
        const rows = mRes.data as unknown as Array<
          Message & { transcricao?: string | null; resumo_audio?: string | null }
        >
        setMessages(rows)
        const cached: Record<string, { transcricao: string; resumo_audio?: string | null }> = {}
        for (const r of rows) {
          if (r.transcricao) {
            cached[r.id] = { transcricao: r.transcricao, resumo_audio: r.resumo_audio || null }
          }
        }
        if (Object.keys(cached).length > 0) {
          setAudioTranscripts((prev) => ({ ...prev, ...cached }))
        }
        scrollToBottom()
      }
      if (aRes.data) {
        setAppointments(aRes.data as Appointment[])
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

  const handleTranscribeAudio = async (messageId: string) => {
    if (transcribingIds[messageId]) return
    setTranscribingIds((prev) => ({ ...prev, [messageId]: true }))
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(messageId)}/transcribe`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        transcricao?: string
        resumo_audio?: string | null
      }
      if (!res.ok || !json.transcricao) {
        toast.error(json.error || 'Não foi possível transcrever o áudio.')
        return
      }
      setAudioTranscripts((prev) => ({
        ...prev,
        [messageId]: {
          transcricao: json.transcricao!,
          resumo_audio: json.resumo_audio || null,
        },
      }))
    } catch {
      toast.error('Erro de conexão ao transcrever o áudio.')
    } finally {
      setTranscribingIds((prev) => ({ ...prev, [messageId]: false }))
    }
  }

  const archivedCount = useMemo(
    () => contacts.filter((c) => Boolean(c.arquivado)).length,
    [contacts]
  )

  const filteredContacts = useMemo(() => {
    const list = contacts.filter((c) => {
      const isArchived = Boolean(c.arquivado)
      if (filterMode === 'arquivadas') {
        if (!isArchived) return false
      } else {
        if (isArchived) return false
      }
      if (filterMode === 'nao_lidas' && c.nao_lidas <= 0) return false
      if (filterMode === 'ia_pausada' && !c.ia_pausada) return false
      if (stageFilter !== 'all' && c.stage_id !== stageFilter) return false
      if (channelFilter !== 'all') {
        const meta = getChannelMeta(c.canal)
        if (meta.key !== channelFilter) return false
      }
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(q)
        const matchTel = (c.telefone || '').toLowerCase().includes(q)
        const matchPrev = (c.ultima_msg_preview || '').toLowerCase().includes(q)
        if (!matchNome && !matchTel && !matchPrev) return false
      }
      return true
    })
    if (sortMode === 'score') {
      return [...list].sort(
        (a, b) =>
          computeLeadScore({
            lead_temperature: b.lead_temperature,
            comprou: b.comprou,
            valor_estimado: b.valor_estimado,
            ultima_msg_em: b.ultima_msg_em,
            nao_lidas: b.nao_lidas,
            empresa: b.empresa,
            canal: b.canal,
            tags: b.tags,
          }).score -
          computeLeadScore({
            lead_temperature: a.lead_temperature,
            comprou: a.comprou,
            valor_estimado: a.valor_estimado,
            ultima_msg_em: a.ultima_msg_em,
            nao_lidas: a.nao_lidas,
            empresa: a.empresa,
            canal: a.canal,
            tags: a.tags,
          }).score
      )
    }
    return list
  }, [contacts, filterMode, stageFilter, channelFilter, search, sortMode])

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
      toast.error(error.message ? `Erro ao alterar status da IA: ${error.message}` : 'Erro ao alterar status da IA.')
      return
    }
    setContacts((prev) =>
      prev.map((c) => (c.id === selectedContact.id ? { ...c, ia_pausada: nextValue } : c))
    )
    toast.success(nextValue ? 'Conversa assumida. IA pausada.' : 'IA retomada para este contato.')
  }

  const handleToggleArchive = async (contact: Contact, e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (!currentTenant) return
    const nextArchived = !Boolean(contact.arquivado)
    const archivedAt = nextArchived ? new Date().toISOString() : null
    const { error } = await supabase
      .from('contacts')
      .update({ arquivado: nextArchived, arquivado_em: archivedAt })
      .eq('id', contact.id)
      .eq('tenant_id', currentTenant.id)

    if (error) {
      toast.error(
        error.message
          ? `Erro ao ${nextArchived ? 'arquivar' : 'desarquivar'} contato: ${error.message}`
          : 'Erro ao atualizar arquivo do contato.'
      )
      return
    }

    const updated = contacts.map((c) =>
      c.id === contact.id ? { ...c, arquivado: nextArchived, arquivado_em: archivedAt } : c
    )
    setContacts(updated)

    if (
      selectedContactId === contact.id &&
      nextArchived &&
      filterMode !== 'arquivadas'
    ) {
      const nextActive = updated.find((c) => !c.arquivado && c.id !== contact.id)
      if (nextActive) {
        setSelectedContactId(nextActive.id)
        setSearchParams({ contato: nextActive.id })
      } else {
        setSelectedContactId(null)
        setSearchParams({})
      }
    } else if (
      selectedContactId === contact.id &&
      !nextArchived &&
      filterMode === 'arquivadas'
    ) {
      const nextArchivedContact = updated.find((c) => Boolean(c.arquivado) && c.id !== contact.id)
      if (nextArchivedContact) {
        setSelectedContactId(nextArchivedContact.id)
        setSearchParams({ contato: nextArchivedContact.id })
      } else {
        setSelectedContactId(null)
        setSearchParams({})
      }
    }

    toast.success(
      nextArchived ? 'Contato arquivado.' : 'Contato restaurado para o Inbox.'
    )
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !selectedContact || !draft.trim()) return

    const texto = draft.trim()
    const contactId = selectedContact.id
    const channelMeta = getChannelMeta(selectedContact.canal)
    const nowIso = new Date().toISOString()
    const optimisticId = `optimistic-${crypto.randomUUID()}`

    const optimisticMsg: Message = {
      id: optimisticId,
      tenant_id: currentTenant.id,
      contact_id: contactId,
      direcao: 'out',
      remetente: 'humano',
      tipo: 'texto',
      conteudo: texto,
      media_url: null,
      origem_evento: null,
      external_id: null,
      metadata: null,
      enviada_em: nowIso,
      criado_em: nowIso,
      ack_status: 'pending',
    } as unknown as Message

    setDraft('')
    setMessages((prev) => [...prev, optimisticMsg])
    setContacts((prev) =>
      prev
        .map((c) =>
          c.id === contactId
            ? {
                ...c,
                ultima_msg_em: nowIso,
                ultima_msg_preview: texto.slice(0, 120),
                ia_pausada:
                  channelMeta.key === 'whatsapp' ? true : c.ia_pausada,
              }
            : c
        )
        .sort((a, b) => (b.ultima_msg_em || '').localeCompare(a.ultima_msg_em || ''))
    )
    scrollToBottom()

    try {
      if (channelMeta.key === 'instagram' || channelMeta.key === 'facebook' || channelMeta.key === 'tiktok') {
        const res = await fetch('/api/inbox/send-social', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(currentTenant.organization_id
              ? { 'x-organization-id': currentTenant.organization_id }
              : {}),
          },
          body: JSON.stringify({
            tenant_id: currentTenant.id,
            contact_id: contactId,
            text: texto,
          }),
        })
        const json = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          message?: Message
          error?: string
        }
        if (!res.ok || !json.ok) {
          throw new Error(json.error || `Erro ao enviar mensagem pelo ${channelMeta.label}.`)
        }
        setMessages((prev) => {
          if (json.message) {
            if (prev.some((m) => m.id === json.message!.id)) {
              return prev.filter((m) => m.id !== optimisticId)
            }
            return prev.map((m) => (m.id === optimisticId ? json.message! : m))
          }
          return prev.map((m) =>
            m.id === optimisticId ? { ...m, ack_status: 'sent' } : m
          )
        })
        return
      }

      // Primary: Next.js route with live WAHA probe, auto-heal & external_id persistence
      let apiRes: Response | null = null
      let apiJson: { ok?: boolean; message?: Message; error?: string; code?: string } | null = null
      try {
        apiRes = await fetch('/api/inbox/send-text', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(currentTenant.organization_id
              ? { 'x-organization-id': currentTenant.organization_id }
              : {}),
          },
          body: JSON.stringify({
            tenant_id: currentTenant.id,
            contact_id: contactId,
            text: texto,
          }),
        })
        apiJson = (await apiRes.json().catch(() => null)) as {
          ok?: boolean
          message?: Message
          error?: string
          code?: string
        } | null
      } catch {
        apiRes = null
      }

      if (apiRes?.ok && apiJson?.ok) {
        const serverMsg = apiJson.message ?? null
        setMessages((prev) => {
          if (serverMsg) {
            if (prev.some((m) => m.id === serverMsg.id)) {
              return prev.filter((m) => m.id !== optimisticId)
            }
            return prev.map((m) => (m.id === optimisticId ? serverMsg : m))
          }
          return prev.map((m) =>
            m.id === optimisticId ? { ...m, ack_status: 'sent' } : m
          )
        })
        return
      }

      // If primary returned a deterministic client/policy/quota error, surface it honestly
      if (apiRes && [400, 401, 402, 403, 404, 409].includes(apiRes.status)) {
        throw new Error(apiJson?.error || 'Não foi possível enviar a mensagem pelo WhatsApp.')
      }

      // Fallback: Supabase Edge Function `waha-send` if the Next.js sender hit a transient outage
      const { data: fnData, error: fnError } = await supabase.functions.invoke('waha-send', {
        body: {
          tenant_id: currentTenant.id,
          contact_id: contactId,
          text: texto,
        },
      })

      if (fnError) {
        throw new Error(
          apiJson?.error ||
            'Falha ao entregar mensagem no WhatsApp. Verifique se o aparelho está conectado.'
        )
      }

      const serverMsg = (fnData as { message?: Message } | null)?.message ?? null
      setMessages((prev) => {
        if (serverMsg) {
          if (prev.some((m) => m.id === serverMsg.id)) {
            return prev.filter((m) => m.id !== optimisticId)
          }
          return prev.map((m) => (m.id === optimisticId ? serverMsg : m))
        }
        return prev.map((m) =>
          m.id === optimisticId ? { ...m, ack_status: 'sent' } : m
        )
      })
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === optimisticId ? { ...m, ack_status: 'failed' } : m
        )
      )
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar mensagem.')
    }
  }

  const handleSendMedia = async (file: File, caption?: string) => {
    if (!currentTenant || !selectedContact || sendingMedia) return
    setSendingMedia(true)
    try {
      const formData = new FormData()
      formData.append('tenant_id', currentTenant.id)
      formData.append('contact_id', selectedContact.id)
      if (caption?.trim()) formData.append('caption', caption.trim())
      formData.append('file', file)

      const res = await fetch('/api/inbox/send-media', {
        method: 'POST',
        body: formData,
        credentials: 'same-origin',
      })
      const payload = (await res.json().catch(() => ({}))) as {
        message?: Message
        error?: string
      }
      if (!res.ok || !payload.message) {
        throw new Error(payload.error || 'Erro ao enviar mídia.')
      }

      const savedMsg = payload.message
      setMessages((prev) => {
        if (prev.some((m) => m.id === savedMsg.id)) return prev
        return [...prev, savedMsg]
      })
      if (caption?.trim()) setDraft('')
      scrollToBottom()
      toast.success('Mídia enviada pelo WhatsApp.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar mídia.')
    } finally {
      setSendingMedia(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
      if (docInputRef.current) docInputRef.current.value = ''
      if (audioFileInputRef.current) audioFileInputRef.current.value = ''
    }
  }

  const closePendingAttachment = () => {
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) {
        try {
          URL.revokeObjectURL(prev.previewUrl)
        } catch {
          // ignore
        }
      }
      return null
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const mime = (file.type || '').toLowerCase()
    const isImage = mime.startsWith('image/')
    const isAudio = mime.startsWith('audio/')
    const isPdf = mime === 'application/pdf' || /\.pdf$/i.test(file.name)
    const kind: 'imagem' | 'pdf' | 'documento' | 'audio' = isImage
      ? 'imagem'
      : isAudio
        ? 'audio'
        : isPdf
          ? 'pdf'
          : 'documento'
    const previewUrl = URL.createObjectURL(file)
    setPendingAttachment((prev) => {
      if (prev?.previewUrl) {
        try {
          URL.revokeObjectURL(prev.previewUrl)
        } catch {
          // ignore
        }
      }
      return { file, previewUrl, kind, caption: draft }
    })
  }

  const stopRecordingTimer = () => {
    if (recordingTimerRef.current != null) {
      window.clearInterval(recordingTimerRef.current)
      recordingTimerRef.current = null
    }
    setRecordingSeconds(0)
  }

  const handleStartRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Gravação de áudio não suportada neste navegador.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const preferredMime = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : ''
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)

      audioChunksRef.current = []
      cancelRecordingRef.current = false
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        stopRecordingTimer()
        setIsRecording(false)
        if (cancelRecordingRef.current) return
        const mime = recorder.mimeType || 'audio/webm'
        const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm'
        const blob = new Blob(audioChunksRef.current, { type: mime })
        if (blob.size > 0) {
          const audioFile = new File([blob], `audio-${Date.now()}.${ext}`, { type: mime })
          void handleSendMedia(audioFile)
        }
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setIsRecording(true)
      setRecordingSeconds(0)
      recordingTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1)
      }, 1000)
    } catch {
      toast.error('Permissão de microfone negada ou indisponível.')
    }
  }

  const handleStopRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel
    const rec = mediaRecorderRef.current
    if (rec && rec.state !== 'inactive') {
      rec.stop()
    } else {
      stopRecordingTimer()
      setIsRecording(false)
    }
  }

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current != null) {
        window.clearInterval(recordingTimerRef.current)
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelRecordingRef.current = true
        mediaRecorderRef.current.stop()
      }
    }
  }, [])

  const isLostStage = (stage?: Stage | null) => {
    if (!stage) return false
    const t = String(stage.tipo || '').toLowerCase()
    if (t === 'perdido') return true
    const n = String(stage.nome || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
    return n.includes('perdido')
  }

  const autoLostReportTriggeredRef = useRef<Set<string>>(new Set())

  const runAutoLostReport = async (contact: Contact) => {
    if (!currentTenant) return
    if (autoLostReportTriggeredRef.current.has(contact.id)) return
    const saved = (contact as unknown as { relatorio_perda?: string | null }).relatorio_perda
    if (saved || lostReportsMap[contact.id]) return
    autoLostReportTriggeredRef.current.add(contact.id)
    setGeneratingLostReport(true)
    try {
      const res = await fetch('/api/inbox/lost-report', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: currentTenant.id, contactId: contact.id }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; report?: string }
      if (res.ok && json.report) {
        setLostReportsMap((prev) => ({ ...prev, [contact.id]: json.report! }))
        const label = contact.nome || contact.telefone || 'lead'
        toast.info(`Relatório de perda criado pela IA para ${label}!`, {
          description: 'Abra Dados do contato para ver o diagnóstico completo.',
          duration: 7000,
        })
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(`Relatório de perda (IA) · ${label}`, {
              body: 'A IA gerou automaticamente a análise do motivo da perda.',
            })
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setGeneratingLostReport(false)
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
      setContacts((prev) => prev.map((c) => (c.id === selectedContact.id ? { ...c, ...patch } : c)))
      toast.success('Contato atualizado.')
      if (patch.stage_id) {
        const nextStage = stages.find((s) => s.id === patch.stage_id)
        if (isLostStage(nextStage)) {
          void runAutoLostReport({ ...selectedContact, ...patch })
        }
      }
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
      <aside
        data-tour-focus="inbox-workspace"
        style={{ width: leftPanelWidth }}
        className="h-full shrink-0 border-r border-[var(--crm-border)] bg-[var(--crm-surface)] flex flex-col"
      >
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

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filtrar conversas por estágio"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            >
              <option value="all">Todos os estágios</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar conversas por canal"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
              className="w-full h-9 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px] text-[var(--crm-text)]"
            >
              <option value="all">Todos os canais</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="facebook">Facebook</option>
              <option value="tiktok">TikTok</option>
            </select>
          </div>
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="text-[var(--crm-text-subtle)]">Ordenar por</span>
            <button
              type="button"
              onClick={() => setSortMode((m) => (m === 'recentes' ? 'score' : 'recentes'))}
              className="font-semibold text-[var(--crm-accent)] hover:underline cursor-pointer"
            >
              {sortMode === 'score' ? 'Maior Lead Score' : 'Mais recentes'}
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              setFilterMode((prev) => (prev === 'arquivadas' ? 'todas' : 'arquivadas'))
            }
            className={`w-full h-9 px-3 rounded-lg border text-[12.5px] font-medium inline-flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              filterMode === 'arquivadas'
                ? 'border-[var(--crm-accent)] bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
                : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0 truncate">
              {filterMode === 'arquivadas' ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Vendo arquivadas ({archivedCount}) · Voltar</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Arquivadas</span>
                </>
              )}
            </span>
            {filterMode !== 'arquivadas' && (
              <span className="px-1.5 py-0.5 rounded-md bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[11px] font-semibold tabular-nums shrink-0">
                {archivedCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto crm-elastic-scroll divide-y divide-[var(--crm-border)]">
          {loadingContacts ? (
            <InboxListSkeleton />
          ) : filteredContacts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              {filterMode === 'arquivadas' ? (
                <>
                  <Archive className="w-7 h-7 text-[var(--crm-text-subtle)] mx-auto" />
                  <p className="text-[13px] font-medium text-[var(--crm-text)]">
                    Nenhuma conversa arquivada
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Quando você arquivar um contato no Inbox, ele aparecerá aqui.
                  </p>
                </>
              ) : (
                <>
                  <MessageSquare className="w-7 h-7 text-[var(--crm-text-subtle)] mx-auto" />
                  <p className="text-[13px] font-medium text-[var(--crm-text)]">Nenhuma conversa</p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    Ajuste os filtros ou aguarde novas mensagens no WhatsApp.
                  </p>
                </>
              )}
            </div>
          ) : (
            filteredContacts.map((contact) => {
              const active = contact.id === selectedContactId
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
                  key={contact.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectContact(contact.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleSelectContact(contact.id)
                    }
                  }}
                  className={`group w-full p-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--crm-surface-2)]'
                      : 'hover:bg-[var(--crm-surface-2)]/55'
                  }`}
                >
                  <ContactAvatar contact={contact} surface="surface-3" showChannelBadge />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                        {contact.nome || contact.telefone || contact.chat_id}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {contact.ultima_msg_em && (
                          <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums whitespace-nowrap">
                            {formatConversationListDate(contact.ultima_msg_em)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => void handleToggleArchive(contact, e)}
                          title={contact.arquivado ? 'Desarquivar contato' : 'Arquivar contato'}
                          aria-label={contact.arquivado ? 'Desarquivar contato' : 'Arquivar contato'}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 rounded-md inline-flex items-center justify-center text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface)] transition-opacity cursor-pointer"
                        >
                          {contact.arquivado ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-[13px] text-[var(--crm-text-muted)] truncate">
                        {contact.ultima_msg_preview || 'Sem mensagens'}
                      </p>
                      {contact.nao_lidas > 0 && contact.id !== selectedContactId && (
                        <span className="min-w-[20px] h-5 px-1.5 text-[11px] font-semibold rounded-full bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] inline-flex items-center justify-center shrink-0 tabular-nums">
                          {contact.nao_lidas}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      {(() => {
                        const matchedStage = contact.stage_id
                          ? stages.find((s) => s.id === contact.stage_id)
                          : null
                        if (matchedStage) {
                          return (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[11px] font-medium text-[var(--crm-text)]">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: matchedStage.cor || '#2563EB' }}
                              />
                              <span className="truncate max-w-[140px]">{matchedStage.nome}</span>
                            </span>
                          )
                        }
                        if (contact.comprou) return <StatusBadge tone="success">Cliente</StatusBadge>
                        if (contact.lead_temperature === 'quente') return <StatusBadge tone="danger">Quente</StatusBadge>
                        if (contact.lead_temperature === 'morno') return <StatusBadge tone="warning">Morno</StatusBadge>
                        if (contact.lead_temperature === 'frio') return <StatusBadge tone="info">Frio</StatusBadge>
                        return (
                          <StatusBadge tone="neutral">
                            {scoreInfo.tier === 'quente' ? 'Quente' : scoreInfo.tier === 'morno' ? 'Morno' : 'Frio'}
                          </StatusBadge>
                        )
                      })()}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </aside>

      {/* Handle de redimensionamento da coluna de conversas */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Redimensionar lista de conversas"
        title="Arraste para ajustar a largura (duplo clique restaura)"
        onMouseDown={(e) => startResize('left', e)}
        onDoubleClick={() => {
          setLeftPanelWidth(310)
          try { localStorage.setItem('flowik:inbox-left-width', '310') } catch { /* ignore */ }
        }}
        className="w-1.5 -mx-[3px] z-20 cursor-col-resize hover:bg-[var(--crm-accent)]/50 active:bg-[var(--crm-accent)] transition-colors shrink-0"
      />

      {/* Coluna central: conversa */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--crm-bg)]">
        {selectedContact ? (
          <>
            <header className="shrink-0 min-h-[60px] py-2.5 px-4 sm:px-5 border-b border-[var(--crm-border)] bg-[var(--crm-surface)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <ContactAvatar contact={selectedContact} surface="surface-2" showChannelBadge />
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <h2 className="text-[14px] font-semibold text-[var(--crm-text)] truncate max-w-[260px]">
                    {selectedContact.nome || selectedContact.telefone}
                  </h2>
                  <StatusBadge
                    tone={
                      selectedContact.ia_pausada || currentTenant?.ia_ativa === false
                        ? 'warning'
                        : 'success'
                    }
                  >
                    {selectedContact.ia_pausada
                      ? 'Humano'
                      : currentTenant?.ia_ativa === false
                        ? 'IA geral desligada'
                        : activeAgentLabel || 'IA ativa'}
                  </StatusBadge>
                  {(() => {
                    const headerScore = computeLeadScore(selectedContact)
                    return (
                      <span
                        title={headerScore.reasons.join(' · ') || 'Nota automática do lead'}
                        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums shrink-0 ${headerScore.badgeClass}`}
                      >
                        {headerScore.score}
                      </span>
                    )
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleToggleArchive(selectedContact)}
                  aria-label={selectedContact.arquivado ? 'Desarquivar contato' : 'Arquivar contato'}
                  title={selectedContact.arquivado ? 'Desarquivar contato' : 'Arquivar contato'}
                  className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer transition-colors"
                >
                  {selectedContact.arquivado ? (
                    <ArchiveRestore className="w-4 h-4" />
                  ) : (
                    <Archive className="w-4 h-4" />
                  )}
                </button>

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

            <div ref={viewportRef} className="flex-1 overflow-y-auto crm-elastic-scroll min-h-0 p-5 space-y-4">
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
                      const originLabel = formatOriginBadge(msg.origem_evento)
                      const rawText = (msg.conteudo || '').trim()
                      const isPlaceholder =
                        Boolean(msg.media_url) &&
                        (rawText === '[imagem]' ||
                          rawText === '[audio]' ||
                          rawText === '[pdf]' ||
                          rawText === '[outro]')
                      const aiBubbles =
                        isIA && msg.tipo === 'texto' && !msg.media_url
                          ? splitAiMessageBubbles(rawText)
                          : []

                      if (aiBubbles.length > 1) {
                        return (
                          <div key={msg.id} className="flex justify-end">
                            <div className="max-w-[72%] flex flex-col items-end gap-1.5">
                              {aiBubbles.map((chunk, idx) => (
                                <div
                                  key={`${msg.id}-part-${idx}`}
                                  className="rounded-2xl px-4 py-2.5 space-y-1 bg-[var(--crm-surface-2)] text-[var(--crm-text)] border border-[var(--crm-border-strong)]"
                                >
                                  {idx === 0 && (
                                    <div className="flex items-center gap-1.5 flex-wrap text-[12px] font-medium opacity-85">
                                      <Bot className="w-3.5 h-3.5 shrink-0" />
                                      <span>{aiSenderName}</span>
                                      {originLabel && (
                                        <span className="inline-flex items-center rounded bg-[var(--crm-surface-3)] px-1.5 py-0 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                          {originLabel}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  <p className="text-[14px] leading-[21px] whitespace-pre-wrap break-words">
                                    {chunk}
                                  </p>
                                  {idx === aiBubbles.length - 1 && (
                                    <div className="flex items-center justify-end gap-1 text-[11px] opacity-75 tabular-nums">
                                      <span>{msg.enviada_em ? format(new Date(msg.enviada_em), 'HH:mm') : ''}</span>
                                      {renderMessageAck(msg.ack_status)}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      }

                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isLead ? 'items-start' : 'items-end'} gap-1`}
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
                            {(!isLead || originLabel) && (
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-medium opacity-85">
                                {!isLead && (
                                  isIA ? (
                                    <>
                                      <Bot className="w-3.5 h-3.5 shrink-0" />
                                      <span>{aiSenderName}</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>{profile?.nome || 'Atendente'}</span>
                                    </>
                                  )
                                )}
                                {originLabel && (
                                  <span className="inline-flex items-center rounded bg-[var(--crm-surface-3)] px-1.5 py-0 text-[10px] font-medium text-[var(--crm-text-muted)]">
                                    {originLabel}
                                  </span>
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
                                  msg.media_mimetype === 'application/x-flowik-expired' || brokenMediaIds[msg.id] ? (
                                    <div className="px-3 py-2 rounded-xl bg-black/20 text-[12px] opacity-80">
                                      {msg.media_mimetype === 'application/x-flowik-expired'
                                        ? 'Imagem antiga expirada no WhatsApp.'
                                        : 'Não foi possível carregar a imagem.'}
                                    </div>
                                  ) : (
                                    <img
                                      src={`/api/inbox/media/${msg.id}`}
                                      alt={msg.conteudo && msg.conteudo !== '[imagem]' ? msg.conteudo : 'Imagem enviada'}
                                      loading="lazy"
                                      onClick={() => setLightboxUrl(`/api/inbox/media/${msg.id}`)}
                                      onError={() =>
                                        setBrokenMediaIds((prev) => ({ ...prev, [msg.id]: true }))
                                      }
                                      className="max-h-64 w-auto rounded-xl object-cover cursor-pointer border border-white/10"
                                    />
                                  )
                                )}
                                {msg.tipo === 'audio' && msg.media_url && (
                                  msg.media_mimetype === 'application/x-flowik-expired' || brokenMediaIds[msg.id] ? (
                                    <div className="px-3 py-2 rounded-xl bg-black/20 text-[12px] opacity-80">
                                      {msg.media_mimetype === 'application/x-flowik-expired'
                                        ? 'Áudio antigo expirado no WhatsApp.'
                                        : 'Não foi possível reproduzir o áudio.'}
                                    </div>
                                  ) : (
                                    <div className="space-y-1.5">
                                      <audio
                                        controls
                                        preload="metadata"
                                        src={`/api/inbox/media/${msg.id}`}
                                        onError={() =>
                                          setBrokenMediaIds((prev) => ({ ...prev, [msg.id]: true }))
                                        }
                                        className="w-[240px] sm:w-[270px] h-10"
                                      />
                                      {audioTranscripts[msg.id] ? (
                                        <div className="max-w-[270px] rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)]/80 px-2.5 py-2 text-left space-y-1">
                                          {audioTranscripts[msg.id].resumo_audio && (
                                            <p className="text-[11px] font-semibold text-[var(--crm-accent)] leading-snug">
                                              Resumo: {audioTranscripts[msg.id].resumo_audio}
                                            </p>
                                          )}
                                          <p className="text-[12px] text-[var(--crm-text)] leading-relaxed whitespace-pre-wrap break-words">
                                            {audioTranscripts[msg.id].transcricao}
                                          </p>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => void handleTranscribeAudio(msg.id)}
                                          disabled={Boolean(transcribingIds[msg.id])}
                                          className="inline-flex items-center gap-1 text-[11.5px] font-medium opacity-85 hover:opacity-100 underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
                                        >
                                          {transcribingIds[msg.id] ? (
                                            <>
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                              <span>Transcrevendo...</span>
                                            </>
                                          ) : (
                                            <>
                                              <Mic className="w-3 h-3" />
                                              <span>Transcrever</span>
                                            </>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  )
                                )}
                                {(msg.tipo === 'pdf' || msg.tipo === 'outro') && msg.media_url && (
                                  msg.media_mimetype === 'application/x-flowik-expired' ? (
                                    <div className="px-3 py-2 rounded-xl bg-black/20 text-[12px] opacity-80">
                                      Documento antigo expirado no WhatsApp.
                                    </div>
                                  ) : (
                                    <a
                                      href={`/api/inbox/media/${msg.id}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-black/20 hover:bg-black/30 text-[13px] font-medium underline underline-offset-2"
                                    >
                                      <FileText className="w-4 h-4 shrink-0" />
                                      <span>{msg.tipo === 'pdf' ? 'Abrir PDF' : 'Abrir documento'}</span>
                                    </a>
                                  )
                                )}
                              </div>
                            )}

                            {!isPlaceholder && (
                              <p className="text-[14px] leading-[21px] whitespace-pre-wrap break-words">
                                {rawText ? renderMessageWithSafeLinks(rawText, isLead) : 'Mensagem sem conteúdo'}
                              </p>
                            )}

                            <div className="flex items-center justify-end gap-1 text-[11px] opacity-75 tabular-nums">
                              <span>{msg.enviada_em ? format(new Date(msg.enviada_em), 'HH:mm') : ''}</span>
                              {!isLead && renderMessageAck(msg.ack_status)}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))
              )}

              {isAiTyping && (
                <div className="flex justify-end">
                  <div
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] px-4 py-3 shadow-xs"
                    role="status"
                    aria-label="Digitando"
                  >
                    <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)] animate-bounce [animation-delay:0ms]" />
                    <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)] animate-bounce [animation-delay:150ms]" />
                    <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)] animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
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

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,application/pdf"
                className="hidden"
                onChange={handleFileChange}
              />
              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={handleFileChange}
              />

              {attachMenuOpen && (
                <div
                  ref={attachMenuRef}
                  role="menu"
                  aria-label="Opções de anexo"
                  className="absolute bottom-full left-4 mb-2 w-64 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] shadow-xl overflow-hidden z-30 p-1.5 space-y-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false)
                      fileInputRef.current?.click()
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-[var(--crm-surface-2)] text-left flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-4 h-4 text-emerald-500" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-[var(--crm-text)] leading-tight whitespace-nowrap">
                        Imagem / Foto
                      </span>
                      <span className="block text-[11px] text-[var(--crm-text-subtle)] leading-tight">
                        JPG, PNG, WEBP
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false)
                      docInputRef.current?.click()
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-[var(--crm-surface-2)] text-left flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-blue-500" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-[var(--crm-text)] leading-tight whitespace-nowrap">
                        Documento
                      </span>
                      <span className="block text-[11px] text-[var(--crm-text-subtle)] leading-tight whitespace-nowrap">
                        PDF, DOC, XLS, CSV, ZIP
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false)
                      audioFileInputRef.current?.click()
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-[var(--crm-surface-2)] text-left flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center shrink-0">
                      <Mic className="w-4 h-4 text-purple-500" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-[var(--crm-text)] leading-tight whitespace-nowrap">
                        Arquivo de áudio
                      </span>
                      <span className="block text-[11px] text-[var(--crm-text-subtle)] leading-tight">
                        MP3, OGG, M4A, WAV
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false)
                      const commercial = (currentTenant?.commercial_info || {}) as Record<string, unknown>
                      setLocationUrlDraft(String(commercial.maps_url || commercial.google_maps_url || ''))
                      setLocationLabelDraft(String(commercial.endereco || commercial.address || currentTenant?.nome || ''))
                      setLocationModalOpen(true)
                    }}
                    className="w-full px-3 py-2 rounded-lg hover:bg-[var(--crm-surface-2)] text-left flex items-center gap-3 cursor-pointer transition-colors"
                  >
                    <span className="w-8 h-8 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-rose-500" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium text-[var(--crm-text)] leading-tight whitespace-nowrap">
                        Localização
                      </span>
                      <span className="block text-[11px] text-[var(--crm-text-subtle)] leading-tight whitespace-nowrap">
                        Link do Google Maps
                      </span>
                    </span>
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                {isRecording ? (
                  <div className="flex-1 h-10 px-3.5 rounded-lg border border-[var(--crm-danger-text)]/40 bg-[var(--crm-danger-soft)] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--crm-danger-text)] tabular-nums">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--crm-danger-text)] animate-pulse" />
                      <span>
                        Gravando áudio {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                        {String(recordingSeconds % 60).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleStopRecording(true)}
                        className="text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <FintechButton
                        type="button"
                        variant="contrast"
                        size="sm"
                        onClick={() => handleStopRecording(false)}
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Enviar áudio</span>
                      </FintechButton>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setAttachMenuOpen((v) => !v)}
                      disabled={sendingMedia}
                      aria-label="Anexar arquivo ou localização"
                      title="Anexar imagem, documento, áudio ou localização"
                      className="w-10 h-10 shrink-0 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartRecording()}
                      disabled={sendingMedia}
                      aria-label="Gravar áudio"
                      title="Gravar áudio"
                      className="w-10 h-10 shrink-0 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={
                        sendingMedia
                          ? 'Enviando mídia...'
                          : 'Digite uma mensagem ou / para respostas rápidas...'
                      }
                      className="flex-1 h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                    />
                    <FintechButton
                      type="submit"
                      variant="contrast"
                      disabled={!draft.trim() || sendingMedia}
                      loading={sendingMedia}
                      className="h-10"
                    >
                      <Send className="w-4 h-4" />
                      <span>Enviar</span>
                    </FintechButton>
                  </>
                )}
              </div>
              {currentTenant && (
                <CopilotBar
                  tenantId={currentTenant.id}
                  contactId={selectedContact.id}
                  onPickSuggestion={(text) => setDraft(text)}
                />
              )}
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
        <>
        {/* Handle de redimensionamento da coluna de dados do contato */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Redimensionar dados do contato"
          title="Arraste para ajustar a largura (duplo clique restaura)"
          onMouseDown={(e) => startResize('right', e)}
          onDoubleClick={() => {
            setRightPanelWidth(310)
            try { localStorage.setItem('flowik:inbox-right-width', '310') } catch { /* ignore */ }
          }}
          className="hidden xl:block w-1.5 -mx-[3px] z-20 cursor-col-resize hover:bg-[var(--crm-accent)]/50 active:bg-[var(--crm-accent)] transition-colors shrink-0"
        />
        <aside
          style={{ width: rightPanelWidth }}
          className="hidden xl:block h-full shrink-0 border-l border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-y-auto divide-y divide-[var(--crm-border)]"
        >
          <div className="p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">Dados do contato</h3>
            <div className="flex items-center gap-3">
              <ContactAvatar contact={selectedContact} size="lg" surface="surface-2" />
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                  {selectedContact.nome || 'Sem nome'}
                </p>
                <div className="flex items-center gap-2 text-[13px] text-[var(--crm-text-muted)] mt-0.5 tabular-nums truncate">
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <SensitiveValue value={selectedContact.telefone || selectedContact.chat_id} />
                </div>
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
            {currentTenant && (
              <CnpjEnrichRow
                tenantId={currentTenant.id}
                contactId={selectedContact.id}
                initialCnpj={(selectedContact as unknown as { cnpj?: string | null }).cnpj}
                onEnriched={(emp) => setEmpresaDraft(emp)}
              />
            )}
          </div>

          {currentTenant && (
            <ProposalSection
              tenantId={currentTenant.id}
              contactId={selectedContact.id}
              contactName={selectedContact.nome || selectedContact.telefone || 'Cliente'}
            />
          )}

          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">Funil</h3>
              <button
                type="button"
                onClick={() => setFunnelModalOpen(true)}
                className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
              >
                Configurar
              </button>
            </div>
            {quickFunnels.length === 0 ? (
              <p className="text-[12px] text-[var(--crm-text-subtle)]">
                Configure sequências prontas (texto, imagem, PDF e áudio) clicando em{' '}
                <button
                  type="button"
                  onClick={() => setFunnelModalOpen(true)}
                  className="text-[var(--crm-accent)] hover:underline cursor-pointer"
                >
                  Configurar
                </button>{' '}
                para disparar aqui em 1 clique.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {quickFunnels.map((fn) => (
                  <button
                    key={fn.id}
                    type="button"
                    disabled={firingFunnelId === fn.id}
                    onClick={async () => {
                      if (!currentTenant || !selectedContact) return
                      setFiringFunnelId(fn.id)
                      try {
                        const res = await fetch('/api/funnels/dispatch', {
                          method: 'POST',
                          credentials: 'same-origin',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            tenant_id: currentTenant.id,
                            contact_id: selectedContact.id,
                            funnel_id: fn.id,
                          }),
                        })
                        const json = (await res.json().catch(() => ({}))) as {
                          ok?: boolean
                          error?: string
                          sentCount?: number
                          totalItems?: number
                        }
                        if (!res.ok || !json.ok) {
                          toast.error(json.error || 'Erro ao disparar funil.')
                          return
                        }
                        toast.success(
                          `Funil "${fn.nome}" disparado (${json.sentCount}/${json.totalItems})!`
                        )
                      } catch {
                        toast.error('Erro de conexão ao disparar funil.')
                      } finally {
                        setFiringFunnelId(null)
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 hover:bg-[var(--crm-surface-3)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: fn.cor || '#2563EB' }}
                      />
                      <span className="text-[12.5px] font-medium text-[var(--crm-text)] truncate">
                        {fn.emoji} {fn.nome}
                      </span>
                    </span>
                    {firingFunnelId === fn.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--crm-text-muted)] shrink-0" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-[var(--crm-accent)] shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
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

          <div className="p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Resumo da IA</span>
              </h3>
              <button
                type="button"
                disabled={generatingSummary}
                onClick={async () => {
                  if (!currentTenant || !selectedContact) return
                  setGeneratingSummary(true)
                  try {
                    const res = await fetch('/api/inbox/lead-summary', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      credentials: 'same-origin',
                      body: JSON.stringify({
                        contactId: selectedContact.id,
                        tenantId: currentTenant.id,
                      }),
                    })
                    const json = (await res.json().catch(() => ({}))) as {
                      summary?: string
                      error?: string
                    }
                    if (!res.ok || !json.summary) {
                      toast.error(json.error || 'Não foi possível gerar o resumo agora.')
                      return
                    }
                    setContacts((prev) =>
                      prev.map((c) =>
                        c.id === selectedContact.id ? { ...c, intent_summary: json.summary! } : c
                      )
                    )
                    toast.success('Resumo do lead atualizado pela IA!')
                  } catch {
                    toast.error('Erro ao gerar resumo da IA.')
                  } finally {
                    setGeneratingSummary(false)
                  }
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${generatingSummary ? 'animate-spin' : ''}`} />
                <span>{selectedContact.intent_summary ? 'Atualizar' : 'Gerar'}</span>
              </button>
            </div>
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3">
              {selectedContact.intent_summary ? (
                <p className="text-[12.5px] leading-relaxed text-[var(--crm-text)]">
                  {selectedContact.intent_summary}
                </p>
              ) : (
                <p className="text-[12px] text-[var(--crm-text-subtle)] leading-relaxed">
                  Clique em <strong>Gerar</strong> para a IA mapear interesse, objeções e próximo passo deste lead.
                </p>
              )}
            </div>
          </div>

          {isLostStage(stages.find((s) => s.id === selectedContact.stage_id)) && (() => {
            const reportText =
              lostReportsMap[selectedContact.id] ||
              (selectedContact as unknown as { relatorio_perda?: string | null }).relatorio_perda ||
              ''
            return (
              <div className="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
                    Relatório de perda (IA)
                  </h3>
                  <button
                    type="button"
                    disabled={generatingLostReport}
                    onClick={async () => {
                      if (!currentTenant || !selectedContact) return
                      setGeneratingLostReport(true)
                      try {
                        const res = await fetch('/api/inbox/lost-report', {
                          method: 'POST',
                          credentials: 'same-origin',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            tenantId: currentTenant.id,
                            contactId: selectedContact.id,
                          }),
                        })
                        const json = (await res.json().catch(() => ({}))) as {
                          ok?: boolean
                          report?: string
                          error?: string
                        }
                        if (!res.ok || !json.report) {
                          toast.error(json.error || 'Erro ao gerar relatório de perda.')
                          return
                        }
                        setLostReportsMap((prev) => ({ ...prev, [selectedContact.id]: json.report! }))
                        toast.success('Relatório de perda atualizado pela IA!')
                      } catch {
                        toast.error('Erro de conexão ao gerar relatório.')
                      } finally {
                        setGeneratingLostReport(false)
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--crm-danger-text)] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${generatingLostReport ? 'animate-spin' : ''}`} />
                    <span>{reportText ? 'Regerar' : 'Gerar agora'}</span>
                  </button>
                </div>
                {reportText ? (
                  <div className="rounded-xl border border-[var(--crm-danger-text)]/25 bg-[var(--crm-danger-soft)]/40 p-3">
                    <p className="text-[12px] leading-relaxed text-[var(--crm-text)] whitespace-pre-wrap">
                      {reportText}
                    </p>
                  </div>
                ) : (
                  <p className="text-[12px] text-[var(--crm-text-subtle)] leading-relaxed">
                    {generatingLostReport
                      ? 'Gerando relatório de perda automaticamente...'
                      : 'A IA gera automaticamente o diagnóstico quando o lead entra em Perdido.'}
                  </p>
                )}
              </div>
            )
          })()}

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
        </>
      )}

      {funnelModalOpen && currentTenant && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => {
            setFunnelModalOpen(false)
            void (supabase as unknown as { from: (t: string) => any })
              .from('quick_funnels')
              .select('id, nome, emoji, cor, descricao')
              .eq('tenant_id', currentTenant.id)
              .order('ordem', { ascending: true })
              .then((res: { data?: Array<{ id: string; nome: string; emoji: string; cor: string; descricao: string | null }> | null }) => {
                if (Array.isArray(res?.data)) setQuickFunnels(res.data)
              })
              .catch(() => undefined)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Configurar funis de disparo rápido"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-bg)] shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--crm-border)] bg-[var(--crm-surface)]">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Configurar Funis de Disparo Rápido
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Crie sequências como Oferta ou Apresentação com texto, imagem, PDF/documento e áudio pré-gravado. 100% sincronizado com a{' '}
                  <a href="/crm/funil" className="text-[var(--crm-accent)] hover:underline">
                    página Funil
                  </a>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFunnelModalOpen(false)
                  void (supabase as unknown as { from: (t: string) => any })
                    .from('quick_funnels')
                    .select('id, nome, emoji, cor, descricao')
                    .eq('tenant_id', currentTenant.id)
                    .order('ordem', { ascending: true })
                    .then((res: { data?: Array<{ id: string; nome: string; emoji: string; cor: string; descricao: string | null }> | null }) => {
                      if (Array.isArray(res?.data)) setQuickFunnels(res.data)
                    })
                    .catch(() => undefined)
                }}
                className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-5">
              <QuickFunnelsSection
                tenantId={currentTenant.id}
                compact
                onChanged={() => {
                  void (supabase as unknown as { from: (t: string) => any })
                    .from('quick_funnels')
                    .select('id, nome, emoji, cor, descricao')
                    .eq('tenant_id', currentTenant.id)
                    .order('ordem', { ascending: true })
                    .then((res: { data?: Array<{ id: string; nome: string; emoji: string; cor: string; descricao: string | null }> | null }) => {
                      if (Array.isArray(res?.data)) setQuickFunnels(res.data)
                    })
                    .catch(() => undefined)
                }}
              />
            </div>
          </div>
        </div>
      )}

      {pendingAttachment && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={closePendingAttachment}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault()
              const target = pendingAttachment
              closePendingAttachment()
              await handleSendMedia(target.file, target.caption)
            }}
            className="w-full max-w-lg rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-[var(--crm-border)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Pré-visualizar anexo
                </h3>
                <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                  {pendingAttachment.file.name} ({(pendingAttachment.file.size / 1024).toFixed(0)} KB)
                </p>
              </div>
              <button
                type="button"
                onClick={closePendingAttachment}
                className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] inline-flex items-center justify-center cursor-pointer"
                aria-label="Fechar pré-visualização"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-auto flex items-center justify-center bg-[var(--crm-surface-2)]/40 min-h-[180px]">
              {pendingAttachment.kind === 'imagem' && (
                <img
                  src={pendingAttachment.previewUrl}
                  alt={pendingAttachment.file.name}
                  className="max-h-[52vh] max-w-full rounded-xl object-contain border border-[var(--crm-border)]"
                />
              )}
              {pendingAttachment.kind === 'pdf' && (
                <iframe
                  src={pendingAttachment.previewUrl}
                  title={pendingAttachment.file.name}
                  className="w-full h-[52vh] rounded-xl border border-[var(--crm-border)] bg-white"
                />
              )}
              {pendingAttachment.kind === 'audio' && (
                <div className="w-full max-w-sm space-y-3 text-center py-6">
                  <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center mx-auto">
                    <Mic className="w-6 h-6" />
                  </div>
                  <audio controls src={pendingAttachment.previewUrl} className="w-full" />
                </div>
              )}
              {pendingAttachment.kind === 'documento' && (
                <div className="w-full max-w-sm rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto">
                    <FileText className="w-6 h-6" />
                  </div>
                  <p className="text-[14px] font-semibold text-[var(--crm-text)] break-all">
                    {pendingAttachment.file.name}
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)]">
                    {(pendingAttachment.file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[var(--crm-border)] space-y-3">
              {pendingAttachment.kind !== 'audio' && (
                <input
                  type="text"
                  value={pendingAttachment.caption}
                  onChange={(e) =>
                    setPendingAttachment((prev) => (prev ? { ...prev, caption: e.target.value } : null))
                  }
                  placeholder="Adicionar legenda (opcional)..."
                  className="w-full h-10 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13.5px] text-[var(--crm-text)]"
                />
              )}
              <div className="flex items-center justify-end gap-2">
                <FintechButton type="button" variant="secondary" size="sm" onClick={closePendingAttachment}>
                  Cancelar
                </FintechButton>
                <FintechButton type="submit" variant="contrast" size="sm" disabled={sendingMedia}>
                  <Send className="w-3.5 h-3.5" />
                  Enviar agora
                </FintechButton>
              </div>
            </div>
          </form>
        </div>
      )}

      {locationModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setLocationModalOpen(false)}
        >
          <form
            autoComplete="off"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault()
              const parts = [locationLabelDraft.trim(), locationUrlDraft.trim()].filter(Boolean)
              if (parts.length === 0) return
              setDraft((prev) => `${prev ? `${prev}\n` : ''}📍 ${parts.join('\n')}`)
              setLocationModalOpen(false)
              toast.success('Localização adicionada à mensagem. Clique em Enviar!')
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3.5 shadow-2xl"
          >
            <h3 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-rose-500" />
              <span>Enviar localização</span>
            </h3>
            <input
              type="text"
              autoComplete="off"
              name="location-label"
              placeholder="Endereço ou nome do local"
              value={locationLabelDraft}
              onChange={(e) => setLocationLabelDraft(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
            <input
              type="url"
              autoComplete="off"
              name="location-maps-url"
              placeholder="Link do Google Maps (https://maps.google.com/...)"
              value={locationUrlDraft}
              onChange={(e) => setLocationUrlDraft(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <FintechButton type="button" variant="secondary" size="sm" onClick={() => setLocationModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" size="sm">
                Inserir na mensagem
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {scanModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Varredura de segurança do link"
          onClick={() => setScanModal(null)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                {scanModal.loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--crm-accent)]" />
                ) : scanModal.level === 'safe' ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                ) : (
                  <ShieldAlert className={`w-4 h-4 ${scanModal.level === 'blocked' ? 'text-rose-500' : 'text-amber-500'}`} />
                )}
                <span>
                  {scanModal.loading
                    ? 'Verificando link...'
                    : scanModal.level === 'safe'
                      ? 'Link verificado como seguro'
                      : scanModal.level === 'blocked'
                        ? 'Link bloqueado por segurança'
                        : 'Atenção: link suspeito'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setScanModal(null)}
                className="p-1 rounded hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] break-all rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-2.5 text-[var(--crm-text-muted)]">
              {scanModal.url}
            </p>
            {!scanModal.loading && scanModal.reasons && scanModal.reasons.length > 0 && (
              <ul className="space-y-1 text-[12.5px] text-[var(--crm-text)] list-disc pl-4">
                {scanModal.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {!scanModal.loading && scanModal.level === 'safe' && (
              <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                Nenhum indício de phishing, IP interno ou protocolo perigoso foi encontrado.
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <FintechButton variant="secondary" size="sm" onClick={() => setScanModal(null)}>
                Fechar
              </FintechButton>
              {!scanModal.loading && scanModal.level !== 'blocked' && (
                <a
                  href={scanModal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setScanModal(null)}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] text-[12px] font-semibold hover:opacity-90"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{scanModal.level === 'warning' ? 'Abrir por minha conta' : 'Abrir link'}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualização da imagem"
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Fechar visualização"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 border border-white/20 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Visualização ampliada"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[90vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
