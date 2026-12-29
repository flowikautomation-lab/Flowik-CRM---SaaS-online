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
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageSquareText,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Store,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { PageSkeleton, StatusBadge, UnderlineTabs } from '@/components/ui/fintech'

interface BusinessMediaItem {
  id: string
  url: string
  category: string
  description?: string
}

interface BusinessProductItem {
  id: string
  name: string
  category: string
  price_label: string
  description?: string
  image_url?: string | null
}

interface DiagnosticSection {
  id: string
  title: string
  score: number
  maxScore: number
  status: 'otimo' | 'atencao' | 'critico'
  currentSummary: string
  recommendation: string
  actionTab: 'reviews' | 'catalog' | 'settings'
}

interface BusinessDiagnostic {
  score?: number
  overallStatus?: 'otimo' | 'atencao' | 'critico'
  summary: string
  suggestedDescription?: string
  strengths: string[]
  actions: string[]
  sections?: DiagnosticSection[]
  generatedAt?: string
}

interface BusinessProfile {
  business_title: string | null
  primary_phone: string | null
  website_url: string | null
  address_text: string | null
  business_hours_text: string | null
  description: string | null
  maps_url: string | null
  primary_category: string | null
  logo_url: string | null
  cover_url: string | null
  photos: BusinessMediaItem[]
  products: BusinessProductItem[]
  ai_diagnostic: BusinessDiagnostic | null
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

type GbpTab = 'diagnostic' | 'catalog' | 'reviews' | 'settings'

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
    maps_url: '',
    primary_category: '',
    logo_url: '',
    cover_url: '',
    photos: [],
    products: [],
    ai_diagnostic: null,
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
  const [activeTab, setActiveTab] = useState<GbpTab>('diagnostic')
  const [reviewFilter, setReviewFilter] = useState<'all' | 'pending' | 'replied' | 'attention'>('all')
  const [syncing, setSyncing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [loadingInsights, setLoadingInsights] = useState(false)
  const [insights, setInsights] = useState<BusinessDiagnostic | null>(null)
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({})
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null)

  // Add product modal state
  const [newProdOpen, setNewProdOpen] = useState(false)
  const [newProdName, setNewProdName] = useState('')
  const [newProdCat, setNewProdCat] = useState('')
  const [newProdPrice, setNewProdPrice] = useState('')
  const [newProdDesc, setNewProdDesc] = useState('')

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
        const p = json.profile
        setProfile({
          business_title: p.business_title || '',
          primary_phone: p.primary_phone || '',
          website_url: p.website_url || '',
          address_text: p.address_text || '',
          business_hours_text: p.business_hours_text || '',
          description: p.description || '',
          maps_url: p.maps_url || '',
          primary_category: p.primary_category || '',
          logo_url: p.logo_url || '',
          cover_url: p.cover_url || '',
          photos: Array.isArray(p.photos) ? p.photos : [],
          products: Array.isArray(p.products) ? p.products : [],
          ai_diagnostic: p.ai_diagnostic || null,
          auto_reply_enabled: Boolean(p.auto_reply_enabled),
          reply_tone: p.reply_tone || 'Cordial, profissional e objetivo',
          reply_instructions: p.reply_instructions || '',
        })
        if (p.ai_diagnostic) setInsights(p.ai_diagnostic)
        if (p.business_title) setWizName((prev) => prev || p.business_title!)
      } else if (currentTenant?.nome) {
        setWizName((prev) => prev || currentTenant.nome)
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

  useEffect(() => {
    const status = searchParams.get('google_oauth')
    if (!status) return
    if (status === 'connected') {
      toast.success('Google Meu Negócio conectado! Sincronizando ficha, fotos e avaliações...')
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
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        quotaPending?: boolean
        error?: string
      }
      if (!res.ok || !json.ok) {
        if (json.quotaPending) {
          toast.warning(
            json.error ||
              'Cota da API Google Business Profile zerada. Solicite liberação no Google Cloud para sincronizar automaticamente.',
            {
              duration: 9000,
              action: {
                label: 'Solicitar no Google',
                onClick: () =>
                  window.open(
                    'https://support.google.com/business/contact/api_default',
                    '_blank',
                    'noopener,noreferrer'
                  ),
              },
            }
          )
          await loadData()
          return
        }
        toast.error(json.error || 'Não foi possível sincronizar agora.')
        return
      }
      toast.success('Ficha, fotos, serviços e avaliações sincronizados!')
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
        body: JSON.stringify({ action: 'ai_diagnostic' }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        insights?: BusinessDiagnostic
        error?: string
      }
      if (!res.ok || !json.insights) {
        toast.error(json.error || 'Não foi possível gerar o diagnóstico de IA agora.')
        return
      }
      setInsights(json.insights)
      setActiveTab('diagnostic')
      toast.success('Relatório de diagnóstico IA atualizado!')
    } finally {
      setLoadingInsights(false)
    }
  }

  const persistProfilePatch = async (patch: Record<string, unknown>, successMsg: string) => {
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
        body: JSON.stringify(patch),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar.')
        return
      }
      toast.success(successMsg)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    await persistProfilePatch(
      {
        business_title: profile.business_title,
        primary_category: profile.primary_category,
        primary_phone: profile.primary_phone,
        website_url: profile.website_url,
        address_text: profile.address_text,
        business_hours_text: profile.business_hours_text,
        description: profile.description,
        maps_url: profile.maps_url,
        logo_url: profile.logo_url || null,
        cover_url: profile.cover_url || null,
        auto_reply_enabled: profile.auto_reply_enabled,
        reply_tone: profile.reply_tone,
        reply_instructions: profile.reply_instructions,
      },
      'Configurações do Google Meu Negócio salvas!'
    )
  }

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newProdName.trim()) return
    const nextItem: BusinessProductItem = {
      id: `local-${Date.now()}`,
      name: newProdName.trim(),
      category: newProdCat.trim() || profile.primary_category || 'Serviço',
      price_label: newProdPrice.trim() || 'Sob consulta',
      description: newProdDesc.trim(),
    }
    const nextProducts = [...profile.products, nextItem]
    await persistProfilePatch({ products: nextProducts }, 'Item adicionado ao catálogo!')
    setNewProdName('')
    setNewProdCat('')
    setNewProdPrice('')
    setNewProdDesc('')
    setNewProdOpen(false)
  }

  const handleRemoveProduct = async (id: string) => {
    const nextProducts = profile.products.filter((p) => p.id !== id)
    await persistProfilePatch({ products: nextProducts }, 'Item removido do catálogo.')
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

  const filteredReviews = reviews.filter((r) => {
    if (reviewFilter === 'pending') return r.reply_status !== 'replied' && !r.reply_text
    if (reviewFilter === 'replied') return r.reply_status === 'replied' || Boolean(r.reply_text)
    if (reviewFilter === 'attention') return (r.star_rating || 5) <= 3
    return true
  })

  const completenessScore = (() => {
    let pts = 0
    if (profile.business_title) pts += 15
    if (profile.primary_category) pts += 15
    if (profile.address_text) pts += 10
    if (profile.primary_phone) pts += 10
    if (profile.website_url) pts += 10
    if (profile.description && profile.description.length >= 120) pts += 15
    if (profile.logo_url || profile.photos.length > 0) pts += 15
    if (profile.products.length > 0) pts += 10
    return Math.min(100, pts)
  })()

  if (loading) return <PageSkeleton />

  return (
    <div data-tour-focus="gmb-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header (ZERO duplicate connect button!) */}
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
                : 'Vitrine local, fotos, catálogo com preços, avaliações e diagnóstico de IA em um só lugar.'}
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
            Gerar Diagnóstico IA
          </button>
          {connected && (
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sincronizar ficha
            </button>
          )}
        </div>
      </div>

      {/* Storefront Preview Banner OR Single Connect Hero */}
      {!connected ? (
        <div className="rounded-3xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 sm:p-10 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#4285F4]/10 border border-[#4285F4]/25 flex items-center justify-center mx-auto">
            <Store className="w-7 h-7 text-[#4285F4]" />
          </div>
          <div className="space-y-2 max-w-xl mx-auto">
            <h2 className="text-lg font-semibold text-[var(--crm-text)]">
              Conecte seu Google Meu Negócio em 1 clique
            </h2>
            <p className="text-[13px] text-[var(--crm-text-muted)] leading-relaxed">
              Puxe automaticamente sua logo, capa, fotos, endereço, horários, catálogo de serviços com preços e avaliações reais. A IA analisa cada detalhe e gera um relatório completo do que melhorar.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleConnectGoogle}
              disabled={connecting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {connecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ExternalLink className="w-4 h-4" />
              )}
              Conectar Google Meu Negócio
            </button>
            <button
              type="button"
              onClick={() => {
                setWizStep(1)
                setSetupWizardOpen(true)
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[var(--crm-text)] px-5 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-emerald-500" />
              Ainda não tenho ficha: criar passo a passo
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden">
          <div
            className="h-32 sm:h-40 w-full relative bg-gradient-to-r from-[#2563EB]/15 via-[#4285F4]/10 to-emerald-500/15 bg-cover bg-center"
            style={profile.cover_url ? { backgroundImage: `url(${profile.cover_url})` } : undefined}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
            {profile.maps_url && (
              <a
                href={profile.maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 text-[#0F172A] px-3 py-1.5 text-[11px] font-semibold shadow-sm hover:bg-white transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#4285F4]" />
                Abrir no Google Maps
              </a>
            )}
          </div>

          <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end gap-4 -mt-12 relative">
            <div className="w-20 h-20 rounded-2xl border-4 border-[var(--crm-surface)] bg-[var(--crm-surface-2)] overflow-hidden shadow-md flex items-center justify-center shrink-0">
              {profile.logo_url ? (
                <img
                  src={profile.logo_url}
                  alt={profile.business_title || 'Logo da empresa'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store className="w-8 h-8 text-[#4285F4]" />
              )}
            </div>

            <div className="flex-1 min-w-0 space-y-1 sm:pt-8">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-[var(--crm-text)] truncate">
                  {profile.business_title || currentTenant?.nome || 'Sua empresa no Google'}
                </h2>
                {profile.primary_category && (
                  <StatusBadge tone="info">{profile.primary_category}</StatusBadge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--crm-text-muted)]">
                {profile.address_text && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {profile.address_text}
                  </span>
                )}
                {profile.primary_phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" />
                    {profile.primary_phone}
                  </span>
                )}
                {profile.website_url && (
                  <a
                    href={profile.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--crm-accent)] hover:underline"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Site oficial
                  </a>
                )}
              </div>
            </div>

            <div className="sm:w-52 shrink-0 space-y-1.5 sm:pt-8">
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="text-[var(--crm-text-muted)]">Completude da ficha</span>
                <span className="tabular-nums text-[var(--crm-text)]">{completenessScore}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                  style={{ width: `${completenessScore}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Row + Star Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
              <span className="text-xs font-medium">Nota média</span>
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            </div>
            <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums">
              {kpis.averageRating > 0 ? kpis.averageRating.toFixed(1) : '0.0'}
            </p>
            <p className="text-[11px] text-[var(--crm-text-muted)]">
              {kpis.positivePct}% positivas (4★ e 5★)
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

      {/* Tabs */}
      <UnderlineTabs<GbpTab>
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'diagnostic', label: 'Diagnóstico & Relatório IA' },
          {
            id: 'catalog',
            label: 'Fotos, Produtos & Preços',
            count: profile.photos.length + profile.products.length,
          },
          { id: 'reviews', label: 'Avaliações', count: reviews.length },
          { id: 'settings', label: 'Ficha & Piloto Automático IA' },
        ]}
      />

      {/* TAB 1: STRUCTURED AI DIAGNOSTIC REPORT */}
      {activeTab === 'diagnostic' && (
        <div className="space-y-5">
          {!insights ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 text-center space-y-3">
              <Sparkles className="w-9 h-9 text-[#2563EB] mx-auto" />
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-base font-semibold text-[var(--crm-text)]">
                  Gere o Relatório Completo de Diagnóstico com IA
                </h3>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Nossa IA analisa seu nome, categorias, descrição, fotos, logo, catálogo de preços e avaliações para mostrar exatamente o que melhorar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateInsights}
                disabled={loadingInsights}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {loadingInsights ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Gerar diagnóstico agora
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/[0.04] p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-5">
                <div className="flex items-center gap-4 shrink-0">
                  <div className="w-20 h-20 rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] flex flex-col items-center justify-center shadow-xs">
                    <span className="text-2xl font-bold tabular-nums text-[#2563EB]">
                      {typeof insights.score === 'number' ? insights.score : completenessScore}
                    </span>
                    <span className="text-[10px] text-[var(--crm-text-muted)] font-medium">
                      de 100
                    </span>
                  </div>
                </div>
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[#2563EB] flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      Resumo Executivo do Diagnóstico IA
                    </span>
                    {insights.generatedAt && (
                      <span className="text-[11px] text-[var(--crm-text-subtle)]">
                        Gerado em {new Date(insights.generatedAt).toLocaleDateString('pt-BR')}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--crm-text)] leading-relaxed">{insights.summary}</p>
                </div>
              </div>

              {/* Suggested SEO Description 1-click apply */}
              {insights.suggestedDescription && (
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                      Sugestão de descrição otimizada para SEO Local
                    </h3>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void persistProfilePatch(
                          { description: insights.suggestedDescription },
                          'Descrição otimizada salva na ficha!'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aplicar esta descrição
                    </button>
                  </div>
                  <p className="text-xs text-[var(--crm-text-muted)] leading-relaxed rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] p-3.5">
                    {insights.suggestedDescription}
                  </p>
                </div>
              )}

              {/* 5 Diagnostic Sections */}
              {Array.isArray(insights.sections) && insights.sections.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {insights.sections.map((sec) => {
                    const pct = Math.round((sec.score / Math.max(1, sec.maxScore)) * 100)
                    const badgeTone =
                      sec.status === 'otimo'
                        ? 'success'
                        : sec.status === 'atencao'
                          ? 'warning'
                          : 'danger'
                    const badgeLabel =
                      sec.status === 'otimo'
                        ? 'Ótimo'
                        : sec.status === 'atencao'
                          ? 'Pode melhorar'
                          : 'Prioridade'
                    return (
                      <div
                        key={sec.id}
                        className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-semibold text-[var(--crm-text)]">
                              {sec.title}
                            </h4>
                            <p className="text-[11px] text-[var(--crm-text-muted)] tabular-nums">
                              Pontuação: {sec.score}/{sec.maxScore}
                            </p>
                          </div>
                          <StatusBadge tone={badgeTone}>{badgeLabel}</StatusBadge>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              sec.status === 'otimo'
                                ? 'bg-emerald-500'
                                : sec.status === 'atencao'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-xs text-[var(--crm-text)]">{sec.currentSummary}</p>
                        <p className="text-xs text-[var(--crm-text-muted)] leading-relaxed">
                          <strong className="text-[var(--crm-text)]">Recomendação:</strong>{' '}
                          {sec.recommendation}
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab(sec.actionTab)}
                          className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          Melhorar esta seção
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-2">
                  <p className="font-semibold text-[var(--crm-text)] text-sm">Pontos fortes</p>
                  {insights.strengths.map((s) => (
                    <p key={s} className="flex items-start gap-2 text-[var(--crm-text-muted)]">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </p>
                  ))}
                </div>
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-2">
                  <p className="font-semibold text-[var(--crm-text)] text-sm">
                    Próximas ações recomendadas
                  </p>
                  {insights.actions.map((a) => (
                    <p key={a} className="flex items-start gap-2 text-[var(--crm-text-muted)]">
                      <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      <span>{a}</span>
                    </p>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PHOTOS, LOGO, PRODUCTS & PRICING */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Photos & Logo Gallery */}
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#4285F4]" />
                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                  Logo e Fotos da Empresa ({profile.photos.length})
                </h3>
              </div>
            </div>

            {profile.photos.length === 0 && !profile.logo_url && !profile.cover_url ? (
              <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
                Nenhuma foto sincronizada ainda. Clique em <strong>Sincronizar ficha</strong> após adicionar fotos no seu perfil do Google Meu Negócio.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {profile.photos.map((ph) => (
                  <a
                    key={ph.id}
                    href={ph.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative aspect-square rounded-xl overflow-hidden border border-[var(--crm-border)] bg-[var(--crm-surface-2)]"
                  >
                    <img
                      src={ph.url}
                      alt={ph.description || ph.category}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-2 left-2 rounded-md bg-black/65 text-white px-2 py-0.5 text-[10px] font-semibold">
                      {ph.category}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Products / Services & Pricing */}
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-semibold text-[var(--crm-text)]">
                  Produtos, Serviços e Precificação ({profile.products.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNewProdOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar item
              </button>
            </div>

            {profile.products.length === 0 ? (
              <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
                Nenhum produto ou preço sincronizado. Sincronize sua ficha ou cadastre seus serviços manualmente aqui para que a IA também consulte.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {profile.products.map((prod) => (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--crm-text)]">{prod.name}</p>
                        <button
                          type="button"
                          onClick={() => void handleRemoveProduct(prod.id)}
                          aria-label="Remover item"
                          className="text-[var(--crm-text-subtle)] hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <StatusBadge tone="neutral">{prod.category}</StatusBadge>
                      {prod.description && (
                        <p className="text-xs text-[var(--crm-text-muted)] line-clamp-3">
                          {prod.description}
                        </p>
                      )}
                    </div>
                    <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {prod.price_label || 'Sob consulta'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Todas (${reviews.length})` },
                { id: 'pending', label: `Pendentes (${kpis.pendingCount})` },
                { id: 'replied', label: `Respondidas (${kpis.repliedCount})` },
                { id: 'attention', label: 'Atenção (1★ a 3★)' },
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

          {filteredReviews.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 text-center text-xs text-[var(--crm-text-muted)]">
              Nenhuma avaliação encontrada nesse filtro. Clique em <strong>Sincronizar ficha</strong> para buscar novas avaliações do Google.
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
      )}

      {/* TAB 4: PROFILE SETTINGS & AI AUTOPILOT */}
      {activeTab === 'settings' && (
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
                onChange={(e) => setProfile((p) => ({ ...p, business_title: e.target.value }))}
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)]">Categoria principal</span>
              <input
                value={profile.primary_category || ''}
                onChange={(e) => setProfile((p) => ({ ...p, primary_category: e.target.value }))}
                placeholder="Ex.: Clínica Odontológica, Agência de Marketing"
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Telefone
              </span>
              <input
                value={profile.primary_phone || ''}
                onChange={(e) => setProfile((p) => ({ ...p, primary_phone: e.target.value }))}
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Site oficial
              </span>
              <input
                value={profile.website_url || ''}
                onChange={(e) => setProfile((p) => ({ ...p, website_url: e.target.value }))}
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block md:col-span-2">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Endereço completo
              </span>
              <input
                value={profile.address_text || ''}
                onChange={(e) => setProfile((p) => ({ ...p, address_text: e.target.value }))}
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="space-y-1.5 block md:col-span-2">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Descrição comercial (SEO Local)
              </span>
              <textarea
                rows={4}
                value={profile.description || ''}
                onChange={(e) => setProfile((p) => ({ ...p, description: e.target.value }))}
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 text-xs text-[var(--crm-text)]"
              />
            </label>
          </div>

          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[var(--crm-text)]">
                  Piloto Automático de Avaliações com IA
                </p>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Responde automaticamente novas avaliações no Google usando o nome do cliente e o tom configurado.
                </p>
              </div>
              <input
                type="checkbox"
                checked={profile.auto_reply_enabled}
                onChange={(e) => setProfile((p) => ({ ...p, auto_reply_enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
            <input
              value={profile.reply_tone || ''}
              onChange={(e) => setProfile((p) => ({ ...p, reply_tone: e.target.value }))}
              placeholder="Tom de voz (ex.: Cordial, humano e profissional)"
              className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-xs text-[var(--crm-text)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {connected && (
              <button
                type="button"
                onClick={handleConnectGoogle}
                className="text-xs font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] underline cursor-pointer"
              >
                Trocar conta Google vinculada
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </div>
        </form>
      )}

      {/* Add Product/Service Modal */}
      {newProdOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleAddProduct(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--crm-text)]">
                Adicionar produto ou serviço
              </h3>
              <button
                type="button"
                onClick={() => setNewProdOpen(false)}
                className="p-1 text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              required
              value={newProdName}
              onChange={(e) => setNewProdName(e.target.value)}
              placeholder="Nome do produto ou serviço *"
              className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={newProdCat}
                onChange={(e) => setNewProdCat(e.target.value)}
                placeholder="Categoria"
                className="h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
              <input
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                placeholder="Preço (ex.: R$ 297)"
                className="h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </div>
            <textarea
              rows={3}
              value={newProdDesc}
              onChange={(e) => setNewProdDesc(e.target.value)}
              placeholder="Descrição curta do que está incluso..."
              className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 text-xs text-[var(--crm-text)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewProdOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--crm-border)] text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Salvar item
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Guided Creation Wizard Modal */}
      {setupWizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[var(--crm-text)]">
                  Criar ficha no Google Meu Negócio ({wizStep}/3)
                </h3>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Prepare os dados otimizados com SEO local e crie sua ficha em minutos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetupWizardOpen(false)}
                className="p-1 text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {wizStep === 1 && (
              <div className="space-y-3">
                <input
                  value={wizName}
                  onChange={(e) => setWizName(e.target.value)}
                  placeholder="Nome comercial da empresa"
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
                />
                <input
                  value={wizCategory}
                  onChange={(e) => setWizCategory(e.target.value)}
                  placeholder="Categoria principal (ex.: Clínica, Restaurante)"
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
                />
                <input
                  value={wizCity}
                  onChange={(e) => setWizCity(e.target.value)}
                  placeholder="Cidade e bairro"
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
                />
                <input
                  value={wizDiff}
                  onChange={(e) => setWizDiff(e.target.value)}
                  placeholder="Principal diferencial"
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
                />
              </div>
            )}

            {wizStep === 2 && (
              <div className="space-y-3">
                <p className="text-xs font-medium text-[var(--crm-text)]">
                  Descrição pronta otimizada para SEO Local:
                </p>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 text-xs text-[var(--crm-text)] leading-relaxed">
                  {generatedSeoDescription}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(generatedSeoDescription)
                    toast.success('Descrição copiada!')
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copiar descrição
                </button>
              </div>
            )}

            {wizStep === 3 && (
              <div className="space-y-3 text-xs text-[var(--crm-text-muted)]">
                <p>
                  1. Clique abaixo para abrir o cadastro oficial gratuito do Google Business Profile.
                </p>
                <p>2. Cole o nome, categoria e descrição que você preparou.</p>
                <p>3. Depois de verificar sua ficha, volte aqui e conecte em 1 clique.</p>
                <a
                  href="https://business.google.com/create"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2.5 text-xs font-semibold"
                >
                  <ExternalLink className="w-4 h-4" />
                  Abrir Google Business Profile
                </a>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[var(--crm-border)]">
              <button
                type="button"
                onClick={() => (wizStep > 1 ? setWizStep((s) => (s - 1) as 1 | 2 | 3) : setSetupWizardOpen(false))}
                className="px-4 py-2 rounded-xl border border-[var(--crm-border)] text-xs font-medium cursor-pointer"
              >
                {wizStep > 1 ? 'Voltar' : 'Fechar'}
              </button>
              {wizStep < 3 ? (
                <button
                  type="button"
                  onClick={() => setWizStep((s) => (s + 1) as 1 | 2 | 3)}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                >
                  Próximo passo
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await persistProfilePatch(
                      {
                        business_title: wizName || profile.business_title,
                        primary_category: wizCategory || profile.primary_category,
                        address_text: wizCity || profile.address_text,
                        description: generatedSeoDescription,
                      },
                      'Rascunho salvo no CRM!'
                    )
                    setSetupWizardOpen(false)
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Salvar rascunho no CRM
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default GoogleMeuNegocioPage
