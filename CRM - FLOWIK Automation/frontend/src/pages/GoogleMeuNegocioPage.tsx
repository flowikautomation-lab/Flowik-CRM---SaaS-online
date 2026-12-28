import React, { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  HelpCircle,
  Loader2,
  MapPin,
  MessageSquareText,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  X,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { PageSkeleton } from '@/components/ui/fintech'

interface BusinessProfile {
  business_title: string | null
  primary_phone: string | null
  website_url: string | null
  address_text: string | null
  business_hours_text: string | null
  description: string | null
  auto_reply_enabled: boolean
  reply_tone: string | null
  reply_instructions: string | null
}

interface BusinessReview {
  id: string
  reviewer_name: string | null
  star_rating: number
  comment: string | null
  review_created_at: string | null
  reply_status: string | null
  reply_text: string | null
  ai_draft_reply: string | null
  replied_at: string | null
}

interface BusinessKpis {
  totalReviews: number
  averageRating: number
  ratingBreakdown: Record<number, number>
  repliedCount: number
  pendingCount: number
  draftReadyCount: number
  responseRatePct: number
  positivePct: number
  lastSyncedAt: string | null
  lastError: string | null
}

interface BusinessInsights {
  summary: string
  strengths: string[]
  actions: string[]
}

export function GoogleMeuNegocioPage() {
  const { currentTenant } = useTenant()
  const [searchParams, setSearchParams] = useSearchParams()
  const orgId = currentTenant?.organization_id || ''
  const tenantId = currentTenant?.id || ''

  const [loading, setLoading] = useState(true)
  const [connected, setConnected] = useState(false)
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null)
  const [profile, setProfile] = useState<BusinessProfile>({
    business_title: '',
    primary_phone: '',
    website_url: '',
    address_text: '',
    business_hours_text: '',
    description: '',
    auto_reply_enabled: false,
    reply_tone: 'Cordial, profissional e objetivo',
    reply_instructions: '',
  })
  const [reviews, setReviews] = useState<BusinessReview[]>([])
  const [kpis, setKpis] = useState<BusinessKpis>({
    totalReviews: 0,
    averageRating: 0,
    ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    repliedCount: 0,
    pendingCount: 0,
    draftReadyCount: 0,
    responseRatePct: 0,
    positivePct: 0,
    lastSyncedAt: null,
    lastError: null,
  })
  const [activeTab, setActiveTab] = useState<'reviews' | 'settings'>('reviews')
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending' | 'replied' | 'attention'>('all')
  const [syncing, setSyncing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [loadingInsights, setLoadingInsights] = useState(false)
  const [insights, setInsights] = useState<BusinessInsights | null>(null)
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({})
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null)

  // Guided setup wizard for companies that do NOT have a Google Business Profile yet
  const [setupWizardOpen, setSetupWizardOpen] = useState(false)
  const [wizName, setWizName] = useState('')
  const [wizCategory, setWizCategory] = useState('')
  const [wizCity, setWizCity] = useState('')
  const [wizDiff, setWizDiff] = useState('')
  const [wizStep, setWizStep] = useState<1 | 2 | 3>(1)

  const loadData = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        credentials: 'include',
        headers: { 'x-organization-id': orgId },
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => ({}))) as {
        connected?: boolean
        connectedEmail?: string | null
        profile?: Partial<BusinessProfile> | null
        reviews?: BusinessReview[]
        kpis?: BusinessKpis
        error?: string
      }
      if (!res.ok) {
        toast.error(json.error || 'Não foi possível carregar os dados do Google Meu Negócio.')
        return
      }
      setConnected(Boolean(json.connected))
      setConnectedEmail(json.connectedEmail || null)
      if (json.profile) {
        setProfile({
          business_title: json.profile.business_title || '',
          primary_phone: json.profile.primary_phone || '',
          website_url: json.profile.website_url || '',
          address_text: json.profile.address_text || '',
          business_hours_text: json.profile.business_hours_text || '',
          description: json.profile.description || '',
          auto_reply_enabled: Boolean(json.profile.auto_reply_enabled),
          reply_tone: json.profile.reply_tone || 'Cordial, profissional e objetivo',
          reply_instructions: json.profile.reply_instructions || '',
        })
        if (json.profile.business_title) setWizName((p) => p || json.profile!.business_title!)
      } else if (currentTenant?.nome) {
        setWizName((p) => p || currentTenant.nome)
      }
      const list = Array.isArray(json.reviews) ? json.reviews : []
      setReviews(list)
      if (json.kpis) setKpis(json.kpis)
      const initialDrafts: Record<string, string> = {}
      for (const r of list) {
        if (r.ai_draft_reply) initialDrafts[r.id] = r.ai_draft_reply
      }
      setDraftEdits((prev) => ({ ...initialDrafts, ...prev }))
    } finally {
      setLoading(false)
    }
  }, [orgId, currentTenant?.nome])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Handle OAuth return feedback cleanly
  useEffect(() => {
    const status = searchParams.get('google_oauth')
    if (!status) return
    if (status === 'connected') {
      toast.success('Google Meu Negócio conectado! Sincronizando ficha e avaliações...')
      void loadData()
    } else if (status === 'cancelled') {
      toast.info('Conexão com o Google Meu Negócio cancelada.')
    } else if (status === 'not_configured') {
      toast.error('OAuth do Google ainda não configurado nas variáveis do servidor.')
    } else if (status === 'error' || status === 'invalid_state') {
      toast.error('Não foi possível concluir a autenticação do Google Meu Negócio. Tente novamente.')
    }
    const next = new URLSearchParams(searchParams)
    next.delete('google_oauth')
    next.delete('app')
    next.delete('reason')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, loadData])

  // Direct full-page navigation (avoids CSP connect-src blocking 302 redirect to accounts.google.com)
  const handleConnectGoogle = () => {
    if (!orgId) {
      toast.error('Workspace não identificado.')
      return
    }
    setConnecting(true)
    const params = new URLSearchParams({
      app: 'google_business',
      return_to: '/crm/google-meu-negocio',
      org_id: orgId,
    })
    if (tenantId) params.set('tenant_id', tenantId)
    window.location.assign(`/api/integrations/google/start?${params.toString()}`)
  }

  const handleSync = async () => {
    if (!orgId) return
    setSyncing(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({ action: 'sync' }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível sincronizar agora.')
        return
      }
      toast.success('Ficha e avaliações sincronizadas com o Google Meu Negócio!')
      await loadData()
    } finally {
      setSyncing(false)
    }
  }

  const handleGenerateInsights = async () => {
    if (!orgId) return
    setLoadingInsights(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({ action: 'ai_insights' }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        insights?: BusinessInsights
        error?: string
      }
      if (!res.ok || !json.insights) {
        toast.error(json.error || 'Não foi possível gerar análise de IA agora.')
        return
      }
      setInsights(json.insights)
      toast.success('Diagnóstico de IA atualizado!')
    } finally {
      setLoadingInsights(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    setSaving(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify(profile),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar configurações.')
        return
      }
      toast.success('Configurações do Google Meu Negócio salvas!')
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleReviewAiDraft = async (reviewId: string) => {
    if (!orgId) return
    setBusyReviewId(reviewId)
    try {
      const res = await fetch('/api/integrations/google-business/reviews/reply', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({ review_id: reviewId, action: 'generate_draft' }),
      })
      const json = (await res.json().catch(() => ({}))) as { draft?: string; error?: string }
      if (!res.ok || !json.draft) {
        toast.error(json.error || 'Erro ao gerar rascunho com IA.')
        return
      }
      setDraftEdits((prev) => ({ ...prev, [reviewId]: json.draft! }))
      toast.success('Sugestão gerada pela IA!')
    } finally {
      setBusyReviewId(null)
    }
  }

  const handlePublishReply = async (reviewId: string) => {
    if (!orgId) return
    const text = (draftEdits[reviewId] || '').trim()
    if (!text) {
      toast.error('Escreva ou gere uma resposta antes de publicar.')
      return
    }
    setBusyReviewId(reviewId)
    try {
      const res = await fetch('/api/integrations/google-business/reviews/reply', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({ review_id: reviewId, action: 'publish', reply_text: text }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível publicar a resposta.')
        return
      }
      toast.success('Resposta publicada no Google Meu Negócio!')
      await loadData()
    } finally {
      setBusyReviewId(null)
    }
  }

  const generatedSeoDescription = `${wizName || 'Nossa empresa'} atua em ${wizCity || 'sua região'} especializada em ${wizCategory || 'atendimento de excelência'}. ${
    wizDiff ? `Nosso diferencial: ${wizDiff}. ` : ''
  }Atendimento ágil, consultivo e personalizado pelo WhatsApp e Google. Entre em contato ou agende sua visita!`

  const handleSaveWizardDraftToCrm = async () => {
    if (!orgId) return
    setSaving(true)
    try {
      await fetch('/api/integrations/google-business', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({
          business_title: wizName || profile.business_title,
          address_text: wizCity || profile.address_text,
          description: generatedSeoDescription,
        }),
      })
      toast.success('Rascunho da sua ficha salvo no CRM!')
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const filteredReviews = reviews.filter((r) => {
    if (reviewFilter === 'pending') return r.reply_status !== 'replied' && !r.reply_text
    if (reviewFilter === 'replied') return r.reply_status === 'replied' || Boolean(r.reply_text)
    if (reviewFilter === 'attention') return (r.star_rating || 5) <= 3
    return true
  })

  if (loading) {
    return <PageSkeleton />
  }

  return (
    <div data-tour-focus="gmb-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-[#4285F4]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--crm-text)]">
                Google Meu Negócio
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                  connected
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connected ? 'bg-emerald-500' : 'bg-zinc-400'
                  }`}
                />
                {connected ? 'Conectado' : 'Não conectado'}
              </span>
            </div>
            <p className="text-xs text-[var(--crm-text-muted)]">
              {connected && connectedEmail
                ? `Conta vinculada: ${connectedEmail}`
                : 'Acompanhe métricas de reputação, avaliações reais e responda clientes com IA.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setWizStep(1)
              setSetupWizardOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-text)] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-emerald-500" />
            Criar ficha no Google
          </button>
          <button
            type="button"
            onClick={handleGenerateInsights}
            disabled={loadingInsights}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-text)] transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingInsights ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
            )}
            Diagnóstico IA
          </button>
          {connected && (
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--crm-text)] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar
            </button>
          )}
          <button
            type="button"
            onClick={handleConnectGoogle}
            disabled={connecting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {connecting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ExternalLink className="w-3.5 h-3.5" />
            )}
            {connected ? 'Reconectar Google' : 'Conectar Google Meu Negócio'}
          </button>
        </div>
      </div>

      {/* KPI Row + Star Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
              <span className="text-xs font-medium">Nota média</span>
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            </div>
            <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
              {kpis.averageRating > 0 ? kpis.averageRating.toFixed(1) : '—'}
            </p>
            <p className="text-[11px] text-[var(--crm-text-muted)]">
              {kpis.positivePct}% positivas (4★–5★)
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
              <span className="text-xs font-medium">Avaliações</span>
              <MessageSquareText className="w-4 h-4 text-[#2563EB]" />
            </div>
            <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
              {kpis.totalReviews}
            </p>
            <p className="text-[11px] text-[var(--crm-text-muted)]">Sincronizadas</p>
          </div>

          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
              <span className="text-xs font-medium">Taxa resposta</span>
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
              {kpis.responseRatePct}%
            </p>
            <p className="text-[11px] text-[var(--crm-text-muted)]">
              {kpis.repliedCount} respondida(s)
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
              <span className="text-xs font-medium">Pendentes</span>
              <Clock className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
              {kpis.pendingCount}
            </p>
            <p className="text-[11px] text-[var(--crm-text-muted)]">
              {profile.auto_reply_enabled ? 'Piloto IA ativo' : 'Revisão manual'}
            </p>
          </div>
        </div>

        {/* 1★-5★ Rating Breakdown */}
        <div className="lg:col-span-5 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--crm-text)]">
              Distribuição das estrelas
            </span>
            {kpis.lastSyncedAt && (
              <span className="text-[11px] text-[var(--crm-text-subtle)]">
                Sync: {new Date(kpis.lastSyncedAt).toLocaleDateString('pt-BR')}
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = kpis.ratingBreakdown[stars] || 0
              const pct = kpis.totalReviews > 0 ? Math.round((count / kpis.totalReviews) * 100) : 0
              return (
                <div key={stars} className="flex items-center gap-2 text-xs">
                  <span className="w-7 text-[var(--crm-text-muted)] tabular-nums font-medium">
                    {stars}★
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-[11px] text-[var(--crm-text-muted)] tabular-nums">
                    {count}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* AI Insights Banner */}
      {insights && (
        <div className="rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/[0.05] p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#2563EB]">
            <Sparkles className="w-4 h-4" />
            Análise Inteligente da sua Ficha Local
          </div>
          <p className="text-sm text-[var(--crm-text)]">{insights.summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-[var(--crm-text)]">Pontos fortes</p>
              {insights.strengths.map((s) => (
                <p key={s} className="flex items-start gap-1.5 text-[var(--crm-text-muted)]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{s}</span>
                </p>
              ))}
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-[var(--crm-text)]">Próximas ações recomendadas</p>
              {insights.actions.map((a) => (
                <p key={a} className="flex items-start gap-1.5 text-[var(--crm-text-muted)]">
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span>{a}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--crm-border)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'reviews'
              ? 'bg-[var(--crm-text)] text-[var(--crm-bg)]'
              : 'bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
          }`}
        >
          Avaliações ({reviews.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[var(--crm-text)] text-[var(--crm-bg)]'
              : 'bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
          }`}
        >
          Ficha & Piloto Automático IA
        </button>
      </div>

      {activeTab === 'reviews' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Todas (${reviews.length})` },
                { id: 'pending', label: `Pendentes (${kpis.pendingCount})` },
                { id: 'replied', label: `Respondidas (${kpis.repliedCount})` },
                { id: 'attention', label: 'Atenção (1★–3★)' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setReviewFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  reviewFilter === f.id
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {!connected && reviews.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 sm:p-10 text-center space-y-4">
              <Store className="w-10 h-10 text-[#4285F4] mx-auto" />
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold text-[var(--crm-text)]">
                  Conecte seu Google Meu Negócio em 1 clique
                </h2>
                <p className="text-xs text-[var(--crm-text-muted)] max-w-lg mx-auto leading-relaxed">
                  Importe sua ficha comercial e avaliações reais do Google para responder clientes
                  automaticamente com IA. Ainda não tem ficha cadastrada? Nosso assistente guia
                  você na criação em minutos.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleConnectGoogle}
                  disabled={connecting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Já tenho ficha — Conectar com Google
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWizStep(1)
                    setSetupWizardOpen(true)
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[var(--crm-text)] px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  Não tenho ainda — Criar e configurar passo a passo
                </button>
              </div>
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 text-center text-xs text-[var(--crm-text-muted)]">
              Nenhuma avaliação encontrada nesse filtro. Clique em <strong>Sincronizar</strong> para
              buscar novas avaliações do Google.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReviews.map((rev) => {
                const isReplied = rev.reply_status === 'replied' || Boolean(rev.reply_text)
                const busy = busyReviewId === rev.id
                return (
                  <div
                    key={rev.id}
                    className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-semibold text-[var(--crm-text)]">
                          {rev.reviewer_name || 'Cliente Google'}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`w-3.5 h-3.5 ${
                                idx < (rev.star_rating || 5)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-[var(--crm-border-strong)]'
                              }`}
                            />
                          ))}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isReplied
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {isReplied ? 'Respondida' : 'Pendente'}
                        </span>
                        {rev.review_created_at && (
                          <span className="text-[11px] text-[var(--crm-text-subtle)]">
                            {new Date(rev.review_created_at).toLocaleDateString('pt-BR')}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[var(--crm-text)] leading-relaxed">
                      {rev.comment || 'Avaliação sem comentário escrito.'}
                    </p>

                    {isReplied ? (
                      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3 text-xs space-y-1">
                        <p className="font-semibold text-[var(--crm-text)]">Resposta publicada:</p>
                        <p className="text-[var(--crm-text-muted)]">{rev.reply_text}</p>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={2}
                          value={draftEdits[rev.id] ?? ''}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({ ...prev, [rev.id]: e.target.value }))
                          }
                          placeholder="Escreva uma resposta ou clique em Gerar resposta com IA..."
                          className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewAiDraft(rev.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-text)] cursor-pointer disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                            )}
                            Gerar resposta com IA
                          </button>
                          <button
                            type="button"
                            disabled={busy || !(draftEdits[rev.id] || '').trim()}
                            onClick={() => void handlePublishReply(rev.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Publicar no Google
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Nome da empresa na ficha
              </span>
              <input
                value={profile.business_title || ''}
                onChange={(e) => setProfile({ ...profile, business_title: e.target.value })}
                placeholder="Ex.: Clínica Flowik Odontologia"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Telefone comercial
              </span>
              <input
                value={profile.primary_phone || ''}
                onChange={(e) => setProfile({ ...profile, primary_phone: e.target.value })}
                placeholder="(41) 99999-9999"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Website
              </span>
              <input
                value={profile.website_url || ''}
                onChange={(e) => setProfile({ ...profile, website_url: e.target.value })}
                placeholder="https://suaempresa.com.br"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Endereço
              </span>
              <input
                value={profile.address_text || ''}
                onChange={(e) => setProfile({ ...profile, address_text: e.target.value })}
                placeholder="Rua, número, bairro, cidade"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[var(--crm-text)]">
              Descrição comercial (SEO local)
            </span>
            <textarea
              rows={3}
              value={profile.description || ''}
              onChange={(e) => setProfile({ ...profile, description: e.target.value })}
              placeholder="Descreva seus serviços principais, diferenciais e região atendida..."
              className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
            />
          </label>

          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[var(--crm-text)]">
                  Responder avaliações automaticamente com IA
                </p>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Quando novas avaliações forem sincronizadas, a IA prepara ou publica respostas no
                  tom da sua marca.
                </p>
              </div>
              <input
                type="checkbox"
                checked={profile.auto_reply_enabled}
                onChange={(e) =>
                  setProfile({ ...profile, auto_reply_enabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#2563EB] cursor-pointer"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-[var(--crm-text)]">Tom de voz</span>
                <input
                  value={profile.reply_tone || ''}
                  onChange={(e) => setProfile({ ...profile, reply_tone: e.target.value })}
                  placeholder="Ex.: Cordial, próximo e agradecido"
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-[var(--crm-text)]">
                  Instruções extras para a IA
                </span>
                <input
                  value={profile.reply_instructions || ''}
                  onChange={(e) => setProfile({ ...profile, reply_instructions: e.target.value })}
                  placeholder="Ex.: Em notas abaixo de 3★, convidar para atendimento no WhatsApp"
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-xs text-[var(--crm-text)]"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Salvar configurações
          </button>
        </form>
      )}

      {/* Guided Creation Wizard for companies that don't have Google Business Profile yet */}
      {setupWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Assistente de Configuração · Passo {wizStep} de 3
                </span>
                <h2 className="text-lg font-semibold text-[var(--crm-text)] mt-0.5">
                  Criar e configurar seu Google Meu Negócio
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSetupWizardOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {wizStep === 1 && (
              <div className="space-y-3.5">
                <p className="text-xs text-[var(--crm-text-muted)] leading-relaxed">
                  Preencha as informações básicas abaixo para montarmos o texto pronto e otimizado
                  para busca local do Google antes de criar sua ficha gratuita.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-[var(--crm-text)]">Nome da empresa</span>
                    <input
                      value={wizName}
                      onChange={(e) => setWizName(e.target.value)}
                      placeholder="Ex.: Clínica Sorriso Prime"
                      className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-[var(--crm-text)]">Categoria principal</span>
                    <input
                      value={wizCategory}
                      onChange={(e) => setWizCategory(e.target.value)}
                      placeholder="Ex.: Clínica odontológica / Imobiliária"
                      className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-[var(--crm-text)]">Cidade / Bairro</span>
                    <input
                      value={wizCity}
                      onChange={(e) => setWizCity(e.target.value)}
                      placeholder="Ex.: Curitiba - PR"
                      className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-[var(--crm-text)]">Principal diferencial</span>
                    <input
                      value={wizDiff}
                      onChange={(e) => setWizDiff(e.target.value)}
                      placeholder="Ex.: Atendimento 24h e avaliação gratuita"
                      className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                    />
                  </label>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleSaveWizardDraftToCrm()
                      setWizStep(2)
                    }}
                    className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Gerar descrição e avançar →
                  </button>
                </div>
              </div>
            )}

            {wizStep === 2 && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--crm-text)]">
                      Descrição pronta para colar no Google (SEO Local)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(generatedSeoDescription)
                        toast.success('Descrição copiada!')
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </button>
                  </div>
                  <p className="text-xs text-[var(--crm-text-muted)] leading-relaxed">
                    {generatedSeoDescription}
                  </p>
                </div>

                <ol className="space-y-2 text-xs text-[var(--crm-text)] list-decimal list-inside">
                  <li>
                    Clique no botão abaixo para abrir o cadastro oficial gratuito do{' '}
                    <strong>Perfil da Empresa no Google</strong>.
                  </li>
                  <li>
                    Faça login com o mesmo Gmail que você vai conectar ao Flowik CRM.
                  </li>
                  <li>
                    Informe o nome, categoria, endereço/região e cole a descrição otimizada acima.
                  </li>
                  <li>Conclua a verificação rápida do Google (SMS, vídeo ou telefone).</li>
                </ol>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setWizStep(1)}
                    className="rounded-xl px-3.5 py-2 text-xs text-[var(--crm-text-muted)] cursor-pointer"
                  >
                    ← Voltar
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="https://business.google.com/create"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] px-4 py-2 text-xs font-semibold text-[var(--crm-text)]"
                    >
                      Abrir Google Meu Negócio
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setWizStep(3)}
                      className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Já criei minha ficha →
                    </button>
                  </div>
                </div>
              </div>
            )}

            {wizStep === 3 && (
              <div className="space-y-4 text-center py-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-[var(--crm-text)]">
                    Agora conecte sua conta Google ao Flowik CRM
                  </h3>
                  <p className="text-xs text-[var(--crm-text-muted)] max-w-md mx-auto leading-relaxed">
                    Ao conectar, o Flowik sincroniza suas avaliações em tempo real e ativa o
                    piloto automático de respostas com inteligência artificial.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setWizStep(2)}
                    className="rounded-xl px-4 py-2 text-xs text-[var(--crm-text-muted)] cursor-pointer"
                  >
                    ← Voltar
                  </button>
                  <button
                    type="button"
                    onClick={handleConnectGoogle}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Conectar Google Meu Negócio agora
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
