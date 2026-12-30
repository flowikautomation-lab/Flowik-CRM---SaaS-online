import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Activity,
  ArrowDown,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  CreditCard,
  DollarSign,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Flame,
  GripVertical,
  HelpCircle,
  Layers,
  Mail,
  MessageCircle,
  MousePointerClick,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import { MetaAdsReturnModal } from '@/components/offers/MetaAdsReturnModal'
import { OffersGuidedWalkthrough } from '@/components/offers/OffersGuidedWalkthrough'
const AdEnrichmentDrawer = lazy(() =>
  import('@/components/offers/AdEnrichmentDrawer').then((m) => ({ default: m.AdEnrichmentDrawer }))
)
const MetaAdsManagerTab = lazy(() =>
  import('@/components/offers/MetaAdsManagerTab').then((m) => ({ default: m.MetaAdsManagerTab }))
)
import {
  NeuralFunnelCanvas,
  type NeuralTransitionEvent,
} from '@/components/offers/NeuralFunnelCanvas'
import {
  CALM_WORKFLOW_COLORS,
  TRIGGER_MODE_OPTIONS,
  WORKFLOW_TEMPLATES,
  buildDetectedPages,
  extractPagePath,
  friendlyPageLabel,
  humanizeEvent,
  inferTriggerMode,
  type DetectedPageStat,
  type OfferEventDetail,
  type TriggerMode,
  type WorkflowTemplatePreset,
} from '@/components/offers/offerWorkflowUtils'
import type { MetaAdCatalogItem, ReturnModalState } from '@/components/offers/types'

interface OfferRow {
  id: string
  tenant_id: string
  nome: string
  descricao: string | null
  dominio: string | null
  ativo: boolean
  tracking_key: string
  created_at: string
  updated_at: string
  auto_ai_outreach_enabled?: boolean | null
  auto_ai_outreach_stage_id?: string | null
  auto_ai_outreach_prompt?: string | null
  meta_pixel_id?: string | null
  meta_pixel_name?: string | null
}

interface OfferStageRow {
  id: string
  tenant_id: string
  offer_id: string
  nome: string
  cor: string
  icone: string
  event_name: string
  url_match: string | null
  ordem: number
  is_conversao: boolean
  created_at: string
  updated_at: string
  auto_ai_outreach_enabled?: boolean | null
  auto_ai_outreach_stage_id?: string | null
  auto_ai_outreach_prompt?: string | null
  meta_pixel_id?: string | null
  meta_pixel_name?: string | null
}

interface OfferSessionRow {
  id: string
  tenant_id: string
  offer_id: string
  visitor_id: string
  contact_id: string | null
  lead_nome: string | null
  lead_email: string | null
  lead_telefone: string | null
  current_stage_id: string | null
  current_stage_ordem: number
  max_stage_ordem: number
  reached_stage_ids: string[]
  stage_timestamps: Record<string, string>
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
  utm_term: string | null
  ad_id: string | null
  adset_id: string | null
  campaign_id: string | null
  fbclid: string | null
  referrer: string | null
  landing_url: string | null
  user_agent: string | null
  first_seen_at: string
  last_seen_at: string
  converted_at: string | null
  auto_outreach_sent_at?: string | null
  auto_outreach_status?: string | null
}

interface OfferEventRow {
  id: string
  tenant_id: string
  offer_id: string
  session_id: string
  stage_id: string | null
  event_name: string
  page_url: string | null
  properties?: Record<string, unknown> | null
  created_at: string
}

interface EditableStage {
  id: string
  isNew?: boolean
  nome: string
  cor: string
  icone: string
  event_name: string
  url_match: string
  ordem: number
  is_conversao: boolean
}

type TabId = 'funil' | 'anuncios' | 'editor' | 'instalacao'
type PeriodFilter = '7d' | '30d' | '90d' | 'all'

const STAGE_ICON_OPTIONS = [
  { id: 'PlayCircle', label: 'Vídeo / VSL', Icon: PlayCircle },
  { id: 'Eye', label: 'Visualização', Icon: Eye },
  { id: 'FileText', label: 'Formulário', Icon: FileText },
  { id: 'ShoppingCart', label: 'Checkout', Icon: ShoppingCart },
  { id: 'CheckCircle2', label: 'Compra', Icon: CheckCircle2 },
  { id: 'MousePointerClick', label: 'Clique', Icon: MousePointerClick },
  { id: 'CreditCard', label: 'Pagamento', Icon: CreditCard },
  { id: 'Flame', label: 'Interesse', Icon: Flame },
  { id: 'Target', label: 'Meta', Icon: Target },
  { id: 'UserCheck', label: 'Lead Qualificado', Icon: UserCheck },
  { id: 'Sparkles', label: 'Conversão', Icon: Sparkles },
  { id: 'Activity', label: 'Evento', Icon: Activity },
] as const

const STAGE_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> =
  STAGE_ICON_OPTIONS.reduce(
    (acc, item) => {
      acc[item.id] = item.Icon
      return acc
    },
    {} as Record<string, React.ComponentType<{ className?: string }>>
  )

const COLOR_PRESETS = CALM_WORKFLOW_COLORS.map((c) => c.hex)

const DEFAULT_STAGES: Array<Omit<EditableStage, 'id' | 'isNew' | 'ordem'>> = [
  {
    nome: 'Página inicial',
    cor: '#0F172A',
    icone: 'Eye',
    event_name: 'page_home',
    url_match: '/',
    is_conversao: false,
  },
  {
    nome: 'Funcionalidades',
    cor: '#2563EB',
    icone: 'Activity',
    event_name: 'view_features',
    url_match: '/features, /funcionalidades, /ai',
    is_conversao: false,
  },
  {
    nome: 'Planos e oferta',
    cor: '#D97706',
    icone: 'Target',
    event_name: 'view_offer',
    url_match: '/pricing, /planos, /oferta',
    is_conversao: false,
  },
  {
    nome: 'Checkout',
    cor: '#2563EB',
    icone: 'ShoppingCart',
    event_name: 'initiate_checkout',
    url_match: '/checkout',
    is_conversao: false,
  },
  {
    nome: 'Conversão',
    cor: '#0D9488',
    icone: 'CheckCircle2',
    event_name: 'purchase',
    url_match: '/assinatura-ativa, /obrigado',
    is_conversao: true,
  },
]

function normalizeEventName(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64)
}

function generateTrackingKeyHex(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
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

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

// Untyped helper for tables introduced by migration 202612250003
// (avoids touching the large generated database.ts file).
function offersDb() {
  return supabase as unknown as {
    from: (table: string) => any
  }
}

function SortableStageEditorCard({
  stage,
  index,
  total,
  detectedPaths,
  onChange,
  onRemove,
  canRemove,
}: {
  stage: EditableStage
  index: number
  total: number
  detectedPaths: string[]
  onChange: (id: string, patch: Partial<EditableStage>) => void
  onRemove: (id: string) => void
  canRemove: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
  })
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 30 : 'auto',
    opacity: isDragging ? 0.94 : 1,
  }
  const Icon = STAGE_ICON_MAP[stage.icone] || Eye
  const mode: TriggerMode = inferTriggerMode(stage)

  const handleModeChange = (nextMode: TriggerMode) => {
    if (nextMode === 'url') {
      onChange(stage.id, {
        event_name: stage.event_name.startsWith('visit_') || stage.event_name === 'page_home'
          ? stage.event_name
          : `visit_${normalizeEventName(stage.nome) || index + 1}`,
        url_match: stage.url_match || '/',
      })
    } else if (nextMode === 'form') {
      onChange(stage.id, { event_name: 'lead_form', icone: 'FileText' })
    } else if (nextMode === 'click') {
      onChange(stage.id, { event_name: 'cta_click', icone: 'MousePointerClick' })
    } else if (nextMode === 'checkout') {
      onChange(stage.id, {
        event_name: 'initiate_checkout',
        url_match: stage.url_match || '/checkout',
        icone: 'ShoppingCart',
      })
    } else if (nextMode === 'purchase') {
      onChange(stage.id, {
        event_name: 'purchase',
        url_match: stage.url_match || '/obrigado',
        icone: 'CheckCircle2',
        is_conversao: true,
      })
    }
  }

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <div
        className={`rounded-xl border bg-[var(--crm-surface)] p-4 transition-colors ${
          isDragging
            ? 'border-[var(--crm-text)] shadow-lg'
            : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center gap-3.5">
          {/* Drag + Step Index */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              {...attributes}
              {...listeners}
              aria-label="Reordenar etapa"
              className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-grab active:cursor-grabbing"
            >
              <GripVertical className="w-4 h-4" />
            </button>
            <span className="w-7 h-7 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[12px] font-semibold tabular-nums text-[var(--crm-text)] shrink-0">
              {index + 1}
            </span>
            <Icon className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
          </div>

          {/* Core Human-Friendly Workflow Fields */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-[var(--crm-text-subtle)] mb-1">
                Nome desta etapa
              </label>
              <input
                type="text"
                value={stage.nome}
                onChange={(e) => onChange(stage.id, { nome: e.target.value })}
                placeholder="Ex.: Planos e preços"
                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-text)]"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-[var(--crm-text-subtle)] mb-1">
                O que ativa esta etapa?
              </label>
              <select
                value={mode}
                onChange={(e) => handleModeChange(e.target.value as TriggerMode)}
                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-text)]"
              >
                {TRIGGER_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              {mode === 'custom' ? (
                <>
                  <label className="block text-[11px] font-medium text-[var(--crm-text-subtle)] mb-1">
                    Código do evento
                  </label>
                  <input
                    type="text"
                    value={stage.event_name}
                    onChange={(e) =>
                      onChange(stage.id, { event_name: e.target.value.toLowerCase().replace(/\s+/g, '_') })
                    }
                    onBlur={(e) =>
                      onChange(stage.id, {
                        event_name: normalizeEventName(e.target.value) || `etapa_${index + 1}`,
                      })
                    }
                    placeholder="Ex.: view_vsl"
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] font-mono text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-text)]"
                  />
                </>
              ) : (
                <>
                  <label className="block text-[11px] font-medium text-[var(--crm-text-subtle)] mb-1">
                    {mode === 'url' ? 'Endereço da página (ex.: /pricing)' : 'Página opcional (ex.: /contato)'}
                  </label>
                  <input
                    type="text"
                    value={stage.url_match}
                    onChange={(e) => onChange(stage.id, { url_match: e.target.value })}
                    placeholder={mode === 'url' ? 'Ex.: /pricing, /planos' : 'Qualquer página'}
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-text)]"
                  />
                </>
              )}
            </div>
          </div>

          {/* Minimal Actions */}
          <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-1 lg:pt-4">
            <div className="hidden sm:flex items-center gap-1" title="Tom discreto da etapa">
              {CALM_WORKFLOW_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  aria-label={`Cor ${c.label}`}
                  onClick={() => onChange(stage.id, { cor: c.hex })}
                  className={`w-3.5 h-3.5 rounded-full cursor-pointer transition-transform ${
                    stage.cor === c.hex
                      ? 'ring-2 ring-offset-2 ring-[var(--crm-text)] ring-offset-[var(--crm-surface)] scale-110'
                      : 'opacity-45 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--crm-text-muted)] cursor-pointer select-none">
              <ToggleSwitch
                checked={stage.is_conversao}
                onChange={(val) => onChange(stage.id, { is_conversao: val })}
                label="Marcar como conversão final"
              />
              <span>Meta final</span>
            </label>

            <button
              type="button"
              disabled={!canRemove}
              onClick={() => onRemove(stage.id)}
              title={canRemove ? 'Remover etapa' : 'Mantenha ao menos 1 etapa'}
              className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* One-click detected path chips (helps non-technical users pick real URLs) */}
        {mode !== 'custom' && detectedPaths.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-[var(--crm-border)]/70 flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] text-[var(--crm-text-subtle)] mr-1">
              Páginas do seu site:
            </span>
            {detectedPaths.slice(0, 6).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onChange(stage.id, { url_match: p })}
                className={`rounded-md border px-2 py-0.5 text-[10.5px] transition-colors cursor-pointer ${
                  stage.url_match.trim() === p
                    ? 'border-[var(--crm-text)] bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-medium'
                    : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Vertical Workflow Connector Arrow */}
      {index < total - 1 && (
        <div className="flex flex-col items-center py-1 select-none" aria-hidden="true">
          <div className="w-[1.5px] h-3.5 bg-[var(--crm-border-strong)]" />
          <ArrowDown className="w-3.5 h-3.5 -mt-1 text-[var(--crm-text-subtle)]" />
        </div>
      )}
    </div>
  )
}

interface MetaAdAccountDTO {
  id: string
  accountId: string
  name: string
  currency: string
  accountStatus: number
}

interface MetaAdsInsightsDTO {
  connected: boolean
  tokenExpired: boolean
  error?: string
  adAccounts: MetaAdAccountDTO[]
  selectedAccount: MetaAdAccountDTO | null
  summary: {
    spend: number
    impressions: number
    clicks: number
    ctr: number
    cpc: number
    cpm: number
    reach: number
  } | null
  campaignNamesById: Record<string, string>
  adsetNamesById: Record<string, string>
  adNamesById: Record<string, string>
  spendByCampaignId: Record<string, number>
  spendByAdId: Record<string, number>
  clicksByAdId: Record<string, number>
  catalogAds?: MetaAdCatalogItem[]
  pixel?: {
    id: string | null
    name: string | null
    autoConfigured: boolean
    pixels?: Array<{ id: string; name: string }>
  }
}

function formatMoney(value: number, currency = 'BRL'): string {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: currency || 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)
  } catch {
    return `R$ ${value.toFixed(2)}`
  }
}

export function OfertasPage() {
  const { currentTenant } = useTenant()
  const tenantId = currentTenant?.id
  const [searchParams, setSearchParams] = useSearchParams()

  const [offers, setOffers] = useState<OfferRow[]>([])
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('offer')
      return fromUrl || null
    } catch {
      return null
    }
  })
  const [stages, setStages] = useState<OfferStageRow[]>([])
  const [editableStages, setEditableStages] = useState<EditableStage[]>([])
  const [sessions, setSessions] = useState<OfferSessionRow[]>([])
  const [loadingOffers, setLoadingOffers] = useState(true)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [activeTab, setActiveTabState] = useState<TabId>(() => {
    try {
      const raw = new URLSearchParams(window.location.search).get('tab')
      if (raw === 'funil' || raw === 'anuncios' || raw === 'editor' || raw === 'instalacao') {
        return raw
      }
    } catch {
      // ignore
    }
    return 'funil'
  })
  const setActiveTab = useCallback(
    (next: TabId) => {
      setActiveTabState(next)
      setSearchParams(
        (prev) => {
          const updated = new URLSearchParams(prev)
          updated.set('tab', next)
          return updated
        },
        { replace: true }
      )
    },
    [setSearchParams]
  )
  const [period, setPeriod] = useState<PeriodFilter>('30d')
  const [stageFilterId, setStageFilterId] = useState<string | null>(null)
  const [adFilterKey, setAdFilterKey] = useState<string | null>(null)
  const [realtimeLive, setRealtimeLive] = useState(false)

  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null)
  const [sessionEventsMap, setSessionEventsMap] = useState<Record<string, OfferEventRow[]>>({})
  const [loadingSessionEvents, setLoadingSessionEvents] = useState<string | null>(null)

  const [savingStages, setSavingStages] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [rotatingKey, setRotatingKey] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showWebhookUrl, setShowWebhookUrl] = useState(false)
  const [showOfferKey, setShowOfferKey] = useState(false)
  const [autoOutreachEnabled, setAutoOutreachEnabled] = useState(false)
  const [autoOutreachStageId, setAutoOutreachStageId] = useState('')
  const [autoOutreachPrompt, setAutoOutreachPrompt] = useState('')
  const [savingOutreach, setSavingOutreach] = useState(false)
  const [testOutreachOpen, setTestOutreachOpen] = useState(false)
  const [testOutreachPhone, setTestOutreachPhone] = useState('')
  const [testOutreachSending, setTestOutreachSending] = useState(false)
  const [roiMaxSpendNoLead, setRoiMaxSpendNoLead] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('flowik:roi-max-spend') || '100')
      return Number.isFinite(v) && v > 0 ? v : 100
    } catch {
      return 100
    }
  })
  const [roiMaxDropoffPct, setRoiMaxDropoffPct] = useState<number>(() => {
    try {
      const v = Number(window.localStorage.getItem('flowik:roi-max-dropoff') || '70')
      return Number.isFinite(v) && v > 0 ? v : 70
    } catch {
      return 70
    }
  })
  const [waConnected, setWaConnected] = useState(false)
  const [emailConnected, setEmailConnected] = useState(false)
  const [metaConnected, setMetaConnected] = useState(false)
  const [metaAds, setMetaAds] = useState<MetaAdsInsightsDTO | null>(null)
  const [loadingMetaAds, setLoadingMetaAds] = useState(false)
  const [switchingAdAccount, setSwitchingAdAccount] = useState(false)
  const [catalogAds, setCatalogAds] = useState<MetaAdCatalogItem[]>([])
  const [syncingAds, setSyncingAds] = useState(false)
  const [returnModalState, setReturnModalState] = useState<ReturnModalState | null>(null)
  const [selectedCatalogAd, setSelectedCatalogAd] = useState<MetaAdCatalogItem | null>(null)
  const [selectedAdIdFilter, setSelectedAdIdFilter] = useState<string | null>(null)
  const [recentEvents, setRecentEvents] = useState<NeuralTransitionEvent[]>([])
  const [allOfferEvents, setAllOfferEvents] = useState<OfferEventDetail[]>([])
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [walkthroughOpen, setWalkthroughOpen] = useState(false)

  useEffect(() => {
    if (!tenantId || !metaAds?.connected || metaAds.tokenExpired) return
    if (returnModalState?.open) return
    const key = `flowik:ofertas-guide-done:${tenantId}`
    try {
      if (!window.localStorage.getItem(key)) {
        setWalkthroughOpen(true)
      }
    } catch {
      // ignore storage errors
    }
  }, [tenantId, metaAds?.connected, metaAds?.tokenExpired, returnModalState?.open])

  const closeWalkthrough = () => {
    setWalkthroughOpen(false)
    if (!tenantId) return
    try {
      window.localStorage.setItem(`flowik:ofertas-guide-done:${tenantId}`, '1')
    } catch {
      // ignore storage errors
    }
  }

  useEffect(() => {
    if (activeTab !== 'funil') return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now())
      }
    }, 15_000)
    return () => window.clearInterval(id)
  }, [activeTab])

  const [offerModalOpen, setOfferModalOpen] = useState(false)
  const [editingOffer, setEditingOffer] = useState<OfferRow | null>(null)
  const [formNome, setFormNome] = useState('')
  const [formDescricao, setFormDescricao] = useState('')
  const [formDominio, setFormDominio] = useState('')
  const [savingOffer, setSavingOffer] = useState(false)

  const reloadTimerRef = useRef<number | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const selectedOffer = useMemo(
    () => offers.find((o) => o.id === selectedOfferId) || null,
    [offers, selectedOfferId]
  )

  const loadOffers = useCallback(async () => {
    if (!tenantId) {
      setLoadingOffers(false)
      return
    }
    setLoadingOffers(true)
    setErrorMsg(null)
    try {
      const { data, error } = await offersDb()
        .from('offers')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })

      if (error) throw error
      const rows = (data || []) as OfferRow[]
      setOffers(rows)
      setSelectedOfferId((prev) => {
        if (prev && rows.some((r) => r.id === prev)) return prev
        try {
          const saved = window.localStorage.getItem(`flowik:selected-offer:${tenantId}`)
          if (saved && rows.some((r) => r.id === saved)) return saved
        } catch {
          // ignore
        }
        return rows[0]?.id || null
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar ofertas.')
    } finally {
      setLoadingOffers(false)
    }
  }, [tenantId])

  const loadOfferDetails = useCallback(
    async (offerId: string, silent = false) => {
      if (!tenantId || !offerId) return
      if (!silent) setLoadingDetails(true)
      try {
        let sessionsQuery = offersDb()
          .from('offer_sessions')
          .select('*')
          .eq('tenant_id', tenantId)
          .eq('offer_id', offerId)
          .order('last_seen_at', { ascending: false })
          .limit(500)

        if (period !== 'all') {
          const days = period === '7d' ? 7 : period === '30d' ? 30 : 90
          const sinceIso = new Date(Date.now() - days * 86400000).toISOString()
          sessionsQuery = sessionsQuery.gte('last_seen_at', sinceIso)
        }

        const [stagesRes, sessionsRes, eventsRes] = await Promise.all([
          offersDb()
            .from('offer_stages')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('offer_id', offerId)
            .order('ordem', { ascending: true }),
          sessionsQuery,
          offersDb()
            .from('offer_events')
            .select('id, event_name, stage_id, ad_id, page_url, properties, created_at, session_id')
            .eq('tenant_id', tenantId)
            .eq('offer_id', offerId)
            .order('created_at', { ascending: false })
            .limit(250),
        ])

        if (stagesRes.error) throw stagesRes.error
        if (sessionsRes.error) throw sessionsRes.error

        const stageRows = (stagesRes.data || []) as OfferStageRow[]
        setStages(stageRows)
        if (!silent) {
          setEditableStages(
            stageRows.map((s) => ({
              id: s.id,
              nome: s.nome,
              cor: s.cor,
              icone: s.icone,
              event_name: s.event_name,
              url_match: s.url_match || '',
              ordem: s.ordem,
              is_conversao: s.is_conversao,
            }))
          )
        }
        setSessions((sessionsRes.data || []) as OfferSessionRow[])
        if (!eventsRes.error) {
          const evRows = (eventsRes.data || []) as OfferEventDetail[]
          setAllOfferEvents(evRows)
          setRecentEvents(evRows.slice(0, 12) as NeuralTransitionEvent[])
        }
      } catch (err) {
        if (!silent) {
          toast.error(err instanceof Error ? err.message : 'Erro ao carregar dados do funil.')
        }
      } finally {
        if (!silent) setLoadingDetails(false)
      }
    },
    [tenantId, period]
  )

  useEffect(() => {
    void loadOffers()
  }, [loadOffers])

  const loadMetaAdsInsights = useCallback(async () => {
    if (!currentTenant?.organization_id) return
    setLoadingMetaAds(true)
    try {
      const res = await fetch(`/api/integrations/meta-ads?period=${encodeURIComponent(period)}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'x-organization-id': currentTenant.organization_id },
      })
      if (!res.ok) return
      const data = (await res.json()) as MetaAdsInsightsDTO
      setMetaAds(data)
      if (Array.isArray(data.catalogAds)) {
        setCatalogAds(data.catalogAds)
      }
    } catch {
      // Non-blocking insights load
    } finally {
      setLoadingMetaAds(false)
    }
  }, [currentTenant?.organization_id, period])

  const handleSyncMetaAds = useCallback(
    async (opts?: { fromReturnModal?: boolean }) => {
      if (!currentTenant?.organization_id) return
      setSyncingAds(true)
      if (opts?.fromReturnModal) {
        setReturnModalState((prev) =>
          prev ? { ...prev, syncState: 'syncing', syncError: undefined } : prev
        )
      }
      try {
        const res = await fetch('/api/integrations/meta-ads/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'x-organization-id': currentTenant.organization_id,
          },
          body: JSON.stringify({ period }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          error?: string
          syncedCount?: number
          activeCount?: number
          ads?: MetaAdCatalogItem[]
        }
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `HTTP ${res.status}`)
        }
        if (Array.isArray(data.ads)) {
          setCatalogAds(data.ads)
        }
        await loadMetaAdsInsights()
        if (opts?.fromReturnModal) {
          setReturnModalState((prev) =>
            prev
              ? {
                  ...prev,
                  syncState: 'done',
                  syncedCount: data.syncedCount ?? 0,
                  activeCount: data.activeCount ?? 0,
                }
              : prev
          )
        } else {
          toast.success(
            `${data.syncedCount ?? 0} anúncio(s) sincronizado(s) (${data.activeCount ?? 0} ativo(s))!`
          )
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao sincronizar anúncios Meta.'
        if (opts?.fromReturnModal) {
          setReturnModalState((prev) =>
            prev ? { ...prev, syncState: 'error', syncError: msg } : prev
          )
        } else {
          toast.error(msg)
        }
      } finally {
        setSyncingAds(false)
      }
    },
    [currentTenant?.organization_id, period, loadMetaAdsInsights]
  )

  useEffect(() => {
    void loadMetaAdsInsights()
  }, [loadMetaAdsInsights])

  useEffect(() => {
    const state = searchParams.get('meta_ads')
    if (!state) return
    const accountName = searchParams.get('account') || undefined
    if (state === 'connected') {
      setReturnModalState({
        open: true,
        status: 'success',
        accountName,
        syncState: 'syncing',
      })
      void loadMetaAdsInsights()
      void handleSyncMetaAds({ fromReturnModal: true })
    } else {
      const errorCopy: Record<string, { title: string; message: string }> = {
        not_configured: {
          title: 'App Meta não configurado',
          message: 'Defina META_APP_ID e META_APP_SECRET nas variáveis do servidor e tente novamente.',
        },
        cancelled: {
          title: 'Conexão cancelada',
          message: 'Você cancelou a autorização no painel da Meta. Nenhuma alteração foi feita.',
        },
        no_ad_accounts: {
          title: 'Nenhuma conta de anúncios encontrada',
          message:
            'O perfil Meta autorizado não possui nenhuma Conta de Anúncios acessível. Verifique suas permissões no Business Manager.',
        },
        forbidden: {
          title: 'Permissão negada',
          message: 'Somente Owner e Admin podem conectar o Meta Ads neste workspace.',
        },
        trial_expired: {
          title: 'Período de teste expirado',
          message: 'Assine um plano para conectar o Meta Ads e continuar sincronizando suas campanhas.',
        },
        invalid_state: {
          title: 'Sessão de autorização expirada',
          message: 'Por segurança, o link expirou após 10 minutos. Clique em tentar novamente.',
        },
      }
      const mapped = errorCopy[state] || {
        title: 'Falha ao conectar Meta Ads',
        message: 'Não foi possível concluir a autorização com a Meta. Tente novamente.',
      }
      setReturnModalState({
        open: true,
        status: 'error',
        errorTitle: mapped.title,
        errorMessage: mapped.message,
      })
    }
    const next = new URLSearchParams(searchParams)
    next.delete('meta_ads')
    next.delete('app')
    next.delete('reason')
    next.delete('account')
    setSearchParams(next, { replace: true })
  }, [handleSyncMetaAds, loadMetaAdsInsights, searchParams, setSearchParams])

  const startMetaAdsOAuth = () => {
    const params = new URLSearchParams({
      app: 'meta_ads',
      return_to: '/crm/trafego-funil',
      tenant_id: currentTenant?.id || '',
    })
    if (currentTenant?.organization_id) {
      params.set('org_id', currentTenant.organization_id)
    }
    window.location.assign(`/api/integrations/meta/start?${params.toString()}`)
  }

  const handleSwitchAdAccount = async (adAccountId: string) => {
    if (!currentTenant?.organization_id || !adAccountId) return
    setSwitchingAdAccount(true)
    try {
      const res = await fetch('/api/integrations/meta-ads', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ adAccountId }),
      })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error || 'Erro ao trocar conta de anúncios.')
      }
      toast.success('Conta de anúncios atualizada!')
      await loadMetaAdsInsights()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao trocar conta.')
    } finally {
      setSwitchingAdAccount(false)
    }
  }

  useEffect(() => {
    if (!currentTenant?.organization_id) return
    let active = true
    const headers = { 'x-organization-id': currentTenant.organization_id }
    Promise.all([
      fetch('/api/integrations/whatsapp/status', { credentials: 'same-origin', headers })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/api/integrations/channels', { credentials: 'same-origin', headers })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([waData, chData]) => {
      if (!active) return
      const sessionsList = Array.isArray(waData?.sessions) ? waData.sessions : []
      const hasWa =
        waData?.session?.status === 'connected' ||
        sessionsList.some((s: { status?: string }) => s?.status === 'connected' || s?.status === 'WORKING')
      setWaConnected(Boolean(hasWa))
      const chList = Array.isArray(chData?.channels) ? chData.channels : []
      setEmailConnected(
        chList.some((c: { channel?: string; status?: string }) => c.channel === 'custom_email' && c.status === 'connected')
      )
      setMetaConnected(
        chList.some(
          (c: { channel?: string; status?: string }) =>
            (c.channel === 'instagram_direct' || c.channel === 'facebook_messenger') &&
            c.status === 'connected'
        )
      )
    })
    return () => {
      active = false
    }
  }, [currentTenant?.organization_id])

  useEffect(() => {
    if (!tenantId || !selectedOfferId) return
    try {
      window.localStorage.setItem(`flowik:selected-offer:${tenantId}`, selectedOfferId)
    } catch {
      // ignore
    }
    setSearchParams(
      (prev) => {
        if (prev.get('offer') === selectedOfferId) return prev
        const updated = new URLSearchParams(prev)
        updated.set('offer', selectedOfferId)
        return updated
      },
      { replace: true }
    )
  }, [tenantId, selectedOfferId, setSearchParams])

  useEffect(() => {
    if (!selectedOfferId) {
      setStages([])
      setEditableStages([])
      setSessions([])
      return
    }
    setStageFilterId(null)
    setAdFilterKey(null)
    setExpandedSessionId(null)
    void loadOfferDetails(selectedOfferId)
  }, [selectedOfferId, loadOfferDetails])

  // Supabase Realtime subscription for live funnel monitoring
  useEffect(() => {
    if (!tenantId || !selectedOfferId) {
      setRealtimeLive(false)
      return
    }

    const scheduleReload = () => {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current)
      }
      reloadTimerRef.current = window.setTimeout(() => {
        void loadOfferDetails(selectedOfferId, true)
      }, 350)
    }

    const channel = supabase
      .channel(`offers-live-${selectedOfferId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'offer_sessions',
          filter: `offer_id=eq.${selectedOfferId}`,
        },
        () => scheduleReload()
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'offer_events',
          filter: `offer_id=eq.${selectedOfferId}`,
        },
        (payload) => {
          scheduleReload()
          const row = payload.new as OfferEventRow | undefined
          if (row?.id) {
            const detail: OfferEventDetail = {
              id: row.id,
              event_name: row.event_name,
              stage_id: row.stage_id,
              ad_id: (payload.new as { ad_id?: string | null })?.ad_id || null,
              page_url: row.page_url || null,
              properties: row.properties || null,
              created_at: row.created_at,
              session_id: row.session_id,
            }
            setAllOfferEvents((prev) => [detail, ...prev.filter((e) => e.id !== row.id)].slice(0, 250))
            setRecentEvents((prev) => [detail as NeuralTransitionEvent, ...prev.filter((e) => e.id !== row.id)].slice(0, 12))
          }
          if (row?.session_id && expandedSessionId === row.session_id) {
            setSessionEventsMap((prev) => ({
              ...prev,
              [row.session_id]: [...(prev[row.session_id] || []), row],
            }))
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'meta_ads_catalog',
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          void loadMetaAdsInsights()
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === 'SUBSCRIBED')
      })

    return () => {
      if (reloadTimerRef.current !== null) {
        window.clearTimeout(reloadTimerRef.current)
        reloadTimerRef.current = null
      }
      setRealtimeLive(false)
      void supabase.removeChannel(channel)
    }
  }, [tenantId, selectedOfferId, loadOfferDetails, loadMetaAdsInsights, expandedSessionId])

  const metrics = useMemo(() => {
    const ordered = [...stages].sort((a, b) => a.ordem - b.ordem)
    const conversionIds = new Set(ordered.filter((s) => s.is_conversao).map((s) => s.id))
    const reachedMap = new Map<string, number>()
    const currentMap = new Map<string, number>()
    for (const s of ordered) {
      reachedMap.set(s.id, 0)
      currentMap.set(s.id, 0)
    }

    let totalConversions = 0
    const adMap = new Map<
      string,
      {
        key: string
        campaign: string
        adset: string
        ad: string
        utmSource: string
        sessions: number
        conversions: number
      }
    >()

    for (const session of sessions) {
      const reachedSet = new Set(session.reached_stage_ids || [])
      if (session.current_stage_id) {
        reachedSet.add(session.current_stage_id)
        currentMap.set(
          session.current_stage_id,
          (currentMap.get(session.current_stage_id) || 0) + 1
        )
      }
      for (const sid of reachedSet) {
        if (reachedMap.has(sid)) {
          reachedMap.set(sid, (reachedMap.get(sid) || 0) + 1)
        }
      }
      const isConverted =
        Boolean(session.converted_at) || Array.from(reachedSet).some((id) => conversionIds.has(id))
      if (isConverted) totalConversions += 1

      const campaign = (session.campaign_id || session.utm_campaign || 'Sem campanha').trim()
      const adset = (session.adset_id || session.utm_term || 'Sem conjunto').trim()
      const ad = (session.ad_id || session.utm_content || 'Sem anúncio').trim()
      const utmSource = (session.utm_source || 'direto').trim()
      const key = `${campaign}||${adset}||${ad}`
      const existing = adMap.get(key)
      if (existing) {
        existing.sessions += 1
        if (isConverted) existing.conversions += 1
      } else {
        adMap.set(key, {
          key,
          campaign,
          adset,
          ad,
          utmSource,
          sessions: 1,
          conversions: isConverted ? 1 : 0,
        })
      }
    }

    const firstCount = ordered.length > 0 ? reachedMap.get(ordered[0].id) || 0 : 0
    const baseline = firstCount > 0 ? firstCount : sessions.length

    const stageMetrics = ordered.map((stage, idx) => {
      const reachedCount = reachedMap.get(stage.id) || 0
      const currentCount = currentMap.get(stage.id) || 0
      if (idx === 0) {
        return {
          stage,
          reachedCount,
          currentCount,
          advanceRate: reachedCount > 0 ? 100 : 0,
          dropoffCount: 0,
          dropoffRate: 0,
          overallRate: baseline > 0 ? round1((reachedCount / baseline) * 100) : 0,
        }
      }
      const prevReached = reachedMap.get(ordered[idx - 1].id) || 0
      const advanceRate = prevReached > 0 ? round1((reachedCount / prevReached) * 100) : 0
      const dropoffCount = Math.max(0, prevReached - reachedCount)
      const dropoffRate = prevReached > 0 ? round1((dropoffCount / prevReached) * 100) : 0
      const overallRate = baseline > 0 ? round1((reachedCount / baseline) * 100) : 0
      return {
        stage,
        reachedCount,
        currentCount,
        advanceRate,
        dropoffCount,
        dropoffRate,
        overallRate,
      }
    })

    const attribution = Array.from(adMap.values())
      .map((r) => ({
        ...r,
        conversionRate: r.sessions > 0 ? round1((r.conversions / r.sessions) * 100) : 0,
      }))
      .sort((a, b) => b.sessions - a.sessions || b.conversions - a.conversions)

    return {
      stageMetrics,
      totalSessions: sessions.length,
      totalConversions,
      overallConversionRate:
        sessions.length > 0 ? round1((totalConversions / sessions.length) * 100) : 0,
      attribution,
    }
  }, [stages, sessions])

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (stageFilterId) {
        const inStage =
          s.current_stage_id === stageFilterId || (s.reached_stage_ids || []).includes(stageFilterId)
        if (!inStage) return false
      }
      if (adFilterKey) {
        const campaign = (s.campaign_id || s.utm_campaign || 'Sem campanha').trim()
        const adset = (s.adset_id || s.utm_term || 'Sem conjunto').trim()
        const ad = (s.ad_id || s.utm_content || 'Sem anúncio').trim()
        if (`${campaign}||${adset}||${ad}` !== adFilterKey) return false
      }
      return true
    })
  }, [sessions, stageFilterId, adFilterKey])

  const stageById = useMemo(() => {
    const map = new Map<string, OfferStageRow>()
    for (const s of stages) map.set(s.id, s)
    return map
  }, [stages])

  const detectedPages = useMemo(
    () => buildDetectedPages(allOfferEvents, nowMs),
    [allOfferEvents, nowMs]
  )

  const detectedPaths = useMemo(
    () => detectedPages.map((p) => p.path),
    [detectedPages]
  )

  const sessionJourneyById = useMemo(() => {
    const map = new Map<
      string,
      { currentPath: string; currentLabel: string; visitedPaths: string[]; lastEventLabel: string }
    >()
    // allOfferEvents is sorted newest-first
    for (const ev of allOfferEvents) {
      const props = ev.properties || {}
      const rawPath =
        typeof props.page_path === 'string' && props.page_path.trim()
          ? props.page_path.trim()
          : extractPagePath(ev.page_url)
      const cleanPath = rawPath.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/'
      const title = typeof props.page_title === 'string' ? props.page_title : null
      const existing = map.get(ev.session_id)
      if (!existing) {
        map.set(ev.session_id, {
          currentPath: cleanPath,
          currentLabel: friendlyPageLabel(cleanPath, title),
          visitedPaths: [cleanPath],
          lastEventLabel: humanizeEvent(ev.event_name, ev.page_url, props),
        })
      } else if (!existing.visitedPaths.includes(cleanPath)) {
        existing.visitedPaths.push(cleanPath)
      }
    }
    return map
  }, [allOfferEvents])

  const handleApplyWorkflowTemplate = (tpl: WorkflowTemplatePreset) => {
    setEditableStages(
      tpl.stages.map((st, idx) => ({
        id: `new-${crypto.randomUUID()}`,
        isNew: true,
        nome: st.nome,
        cor: st.cor,
        icone: st.icone,
        event_name: st.event_name,
        url_match: st.url_match,
        ordem: idx,
        is_conversao: st.is_conversao,
      }))
    )
    toast.success(`Modelo "${tpl.name}" aplicado. Clique em Salvar fluxo para ativar.`)
  }

  const handleAddPageAsStage = (pg: DetectedPageStat) => {
    const idx = editableStages.length
    const cleanSlug = normalizeEventName(pg.path === '/' ? 'page_home' : `visit_${pg.path}`) || `pagina_${idx + 1}`
    setEditableStages((prev) => [
      ...prev,
      {
        id: `new-${crypto.randomUUID()}`,
        isNew: true,
        nome: pg.label,
        cor: CALM_WORKFLOW_COLORS[idx % CALM_WORKFLOW_COLORS.length].hex,
        icone: 'Eye',
        event_name: cleanSlug,
        url_match: pg.path,
        ordem: idx,
        is_conversao: false,
      },
    ])
    setActiveTab('editor')
    toast.success(`Página "${pg.label}" (${pg.path}) adicionada ao fluxo. Clique em Salvar fluxo!`)
  }

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      toast.success('Copiado para a área de transferência!')
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000)
    } catch {
      toast.error('Não foi possível copiar.')
    }
  }

  const openCreateOfferModal = () => {
    setEditingOffer(null)
    setFormNome('')
    setFormDescricao('')
    setFormDominio('')
    setOfferModalOpen(true)
  }

  const openEditOfferModal = (offer: OfferRow) => {
    setEditingOffer(offer)
    setFormNome(offer.nome)
    setFormDescricao(offer.descricao || '')
    setFormDominio(offer.dominio || '')
    setOfferModalOpen(true)
  }

  const handleSaveOffer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId) return
    const nome = formNome.trim()
    if (!nome) {
      toast.error('Informe o nome da oferta.')
      return
    }
    setSavingOffer(true)
    try {
      if (editingOffer) {
        const { error } = await offersDb()
          .from('offers')
          .update({
            nome,
            descricao: formDescricao.trim() || null,
            dominio: formDominio.trim() || null,
          })
          .eq('id', editingOffer.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
        toast.success('Oferta atualizada.')
        setOfferModalOpen(false)
        await loadOffers()
      } else {
        const { data: created, error } = await offersDb()
          .from('offers')
          .insert({
            tenant_id: tenantId,
            nome,
            descricao: formDescricao.trim() || null,
            dominio: formDominio.trim() || null,
            ativo: true,
          })
          .select('*')
          .single()

        if (error || !created) throw error || new Error('Falha ao criar oferta.')
        const offerRow = created as OfferRow

        const defaultRows = DEFAULT_STAGES.map((st, idx) => ({
          tenant_id: tenantId,
          offer_id: offerRow.id,
          nome: st.nome,
          cor: st.cor,
          icone: st.icone,
          event_name: st.event_name,
          url_match: st.url_match || null,
          ordem: idx,
          is_conversao: st.is_conversao,
        }))

        const { error: stageErr } = await offersDb().from('offer_stages').insert(defaultRows)
        if (stageErr) throw stageErr

        toast.success('Oferta criada com 5 etapas iniciais!')
        setOfferModalOpen(false)
        setSelectedOfferId(offerRow.id)
        await loadOffers()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar oferta.')
    } finally {
      setSavingOffer(false)
    }
  }

  const handleDeleteOffer = async (offer: OfferRow) => {
    if (!tenantId) return
    if (!window.confirm(`Excluir a oferta "${offer.nome}" e todo o histórico de sessões/eventos?`)) {
      return
    }
    try {
      const { error } = await offersDb()
        .from('offers')
        .delete()
        .eq('id', offer.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
      toast.success('Oferta removida.')
      await loadOffers()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir oferta.')
    }
  }

  const handleStageDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setEditableStages((prev) => {
      const oldIdx = prev.findIndex((item) => item.id === active.id)
      const newIdx = prev.findIndex((item) => item.id === over.id)
      if (oldIdx < 0 || newIdx < 0) return prev
      return arrayMove(prev, oldIdx, newIdx).map((item, idx) => ({ ...item, ordem: idx }))
    })
  }

  const handleUpdateEditableStage = (id: string, patch: Partial<EditableStage>) => {
    setEditableStages((prev) => prev.map((st) => (st.id === id ? { ...st, ...patch } : st)))
  }

  const handleAddStage = () => {
    const idx = editableStages.length
    const tempId = `new-${crypto.randomUUID()}`
    setEditableStages((prev) => [
      ...prev,
      {
        id: tempId,
        isNew: true,
        nome: `Etapa ${idx + 1}`,
        cor: COLOR_PRESETS[idx % COLOR_PRESETS.length],
        icone: 'Activity',
        event_name: `etapa_${idx + 1}`,
        url_match: '',
        ordem: idx,
        is_conversao: false,
      },
    ])
  }

  const handleRemoveEditableStage = (id: string) => {
    if (editableStages.length <= 1) return
    setEditableStages((prev) => prev.filter((s) => s.id !== id).map((s, idx) => ({ ...s, ordem: idx })))
  }

  const handleSaveStages = async () => {
    if (!tenantId || !selectedOfferId) return
    const normalized = editableStages.map((s, idx) => ({
      ...s,
      nome: s.nome.trim() || `Etapa ${idx + 1}`,
      event_name: normalizeEventName(s.event_name) || `etapa_${idx + 1}`,
      ordem: idx,
    }))

    // Guarantee unique event_name inside the same offer (prevents 409 UNIQUE violation)
    const usedEvents = new Set<string>()
    for (let i = 0; i < normalized.length; i++) {
      let candidate = normalized[i].event_name
      let suffix = 2
      while (usedEvents.has(candidate)) {
        candidate = `${normalized[i].event_name.slice(0, 56)}_${suffix}`
        suffix += 1
      }
      normalized[i].event_name = candidate
      usedEvents.add(candidate)
    }

    setSavingStages(true)
    try {
      const existingById = new Map(stages.map((s) => [s.id, s]))
      const keepIds = new Set(normalized.filter((s) => !s.isNew).map((s) => s.id))
      const toDelete = Array.from(existingById.keys()).filter((id) => !keepIds.has(id))

      // Step 1: Delete removed stages first so their event_name slugs are freed
      if (toDelete.length > 0) {
        const { error: delErr } = await offersDb()
          .from('offer_stages')
          .delete()
          .in('id', toDelete)
          .eq('tenant_id', tenantId)
        if (delErr) throw delErr
      }

      // Step 2: Free any event_name on kept rows that collides with another row's target slug
      const tmpStamp = Date.now().toString(36)
      const keptRows = normalized.filter((s) => !s.isNew)
      for (const s of keptRows) {
        const prev = existingById.get(s.id)
        if (prev && prev.event_name !== s.event_name) {
          const { error: tmpErr } = await offersDb()
            .from('offer_stages')
            .update({ event_name: `__tmp_${s.id.slice(0, 8)}_${tmpStamp}_${s.ordem}` })
            .eq('id', s.id)
            .eq('tenant_id', tenantId)
          if (tmpErr) throw tmpErr
        }
      }

      // Step 3: Persist final values for kept rows
      for (const s of keptRows) {
        const { error: updErr } = await offersDb()
          .from('offer_stages')
          .update({
            nome: s.nome,
            cor: s.cor,
            icone: s.icone,
            event_name: s.event_name,
            url_match: s.url_match.trim() || null,
            ordem: s.ordem,
            is_conversao: s.is_conversao,
          })
          .eq('id', s.id)
          .eq('tenant_id', tenantId)
        if (updErr) throw updErr
      }

      // Step 4: Insert newly added stages in a clean batch
      const newRows = normalized
        .filter((s) => s.isNew)
        .map((s) => ({
          tenant_id: tenantId,
          offer_id: selectedOfferId,
          nome: s.nome,
          cor: s.cor,
          icone: s.icone,
          event_name: s.event_name,
          url_match: s.url_match.trim() || null,
          ordem: s.ordem,
          is_conversao: s.is_conversao,
        }))
      if (newRows.length > 0) {
        const { error: insErr } = await offersDb().from('offer_stages').insert(newRows)
        if (insErr) throw insErr
      }

      toast.success('Fluxo salvo com sucesso!')
      await loadOfferDetails(selectedOfferId)
    } catch (err) {
      const e = err as { message?: string; details?: string }
      toast.error(e?.details || e?.message || 'Erro ao salvar etapas.')
    } finally {
      setSavingStages(false)
    }
  }

  useEffect(() => {
    if (!selectedOffer) {
      setAutoOutreachEnabled(false)
      setAutoOutreachStageId('')
      setAutoOutreachPrompt('')
      return
    }
    setAutoOutreachEnabled(Boolean(selectedOffer.auto_ai_outreach_enabled))
    setAutoOutreachStageId(selectedOffer.auto_ai_outreach_stage_id || '')
    setAutoOutreachPrompt(selectedOffer.auto_ai_outreach_prompt || '')
  }, [selectedOffer])

  const handleSaveOutreachSettings = async () => {
    if (!tenantId || !selectedOffer || !currentTenant?.organization_id) return
    setSavingOutreach(true)
    try {
      const res = await fetch(`/api/offers/${encodeURIComponent(selectedOffer.id)}/outreach`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({
          auto_ai_outreach_enabled: autoOutreachEnabled,
          auto_ai_outreach_stage_id: autoOutreachStageId || null,
          auto_ai_outreach_prompt: autoOutreachPrompt.trim() || null,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        error?: string
        offer?: {
          id: string
          auto_ai_outreach_enabled: boolean
          auto_ai_outreach_stage_id: string | null
          auto_ai_outreach_prompt: string | null
        }
      }
      if (!res.ok || !json.offer) {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
      const saved = json.offer
      setAutoOutreachEnabled(Boolean(saved.auto_ai_outreach_enabled))
      setAutoOutreachStageId(saved.auto_ai_outreach_stage_id || '')
      setAutoOutreachPrompt(saved.auto_ai_outreach_prompt || '')
      setOffers((prev) =>
        prev.map((o) =>
          o.id === saved.id
            ? {
                ...o,
                auto_ai_outreach_enabled: Boolean(saved.auto_ai_outreach_enabled),
                auto_ai_outreach_stage_id: saved.auto_ai_outreach_stage_id,
                auto_ai_outreach_prompt: saved.auto_ai_outreach_prompt,
              }
            : o
        )
      )
      toast.success('Configuração de contato automático por IA salva!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar configuração de IA.')
    } finally {
      setSavingOutreach(false)
    }
  }

  const handleToggleSessionExpand = async (sessionId: string) => {
    if (expandedSessionId === sessionId) {
      setExpandedSessionId(null)
      return
    }
    setExpandedSessionId(sessionId)
    if (!tenantId || sessionEventsMap[sessionId]) return
    setLoadingSessionEvents(sessionId)
    try {
      const { data, error } = await offersDb()
        .from('offer_events')
        .select('id, tenant_id, offer_id, session_id, stage_id, event_name, page_url, properties, created_at')
        .eq('tenant_id', tenantId)
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })
      if (error) throw error
      setSessionEventsMap((prev) => ({
        ...prev,
        [sessionId]: (data || []) as OfferEventRow[],
      }))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar eventos da sessão.')
    } finally {
      setLoadingSessionEvents(null)
    }
  }

  const handleSendTestEvent = async () => {
    if (!selectedOffer) return
    const firstStageEvent = stages[0]?.event_name || 'view_vsl'
    setSendingTest(true)
    try {
      const res = await fetch('/api/offers/events', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-offer-key': selectedOffer.tracking_key,
        },
        body: JSON.stringify({
          visitor_id: `teste_${Date.now().toString(36)}`,
          event_name: firstStageEvent,
          page_url: selectedOffer.dominio
            ? `https://${selectedOffer.dominio.replace(/^https?:\/\//, '')}`
            : window.location.origin,
          utm_source: 'meta',
          utm_medium: 'paid_social',
          utm_campaign: 'campanha_teste_flowik',
          utm_content: 'criativo_01',
          ad_id: 'TEST_AD_001',
          campaign_id: 'TEST_CAMP_001',
          lead_nome: 'Lead Teste (Pixel)',
          properties: { origem: 'painel_ofertas_teste' },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
      toast.success(`Evento "${firstStageEvent}" enviado com sucesso!`)
      await loadOfferDetails(selectedOffer.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao enviar evento de teste.')
    } finally {
      setSendingTest(false)
    }
  }

  const handleRotateKey = async () => {
    if (!tenantId || !selectedOffer) return
    if (
      !window.confirm(
        'Rotacionar a chave de rastreamento invalidará imediatamente o pixel/webhook atual. Deseja continuar?'
      )
    ) {
      return
    }
    setRotatingKey(true)
    try {
      const nextKey = generateTrackingKeyHex()
      const { error } = await offersDb()
        .from('offers')
        .update({ tracking_key: nextKey })
        .eq('id', selectedOffer.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
      setOffers((prev) =>
        prev.map((o) => (o.id === selectedOffer.id ? { ...o, tracking_key: nextKey } : o))
      )
      toast.success('Nova chave gerada! Atualize o script nas suas páginas.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao rotacionar chave.')
    } finally {
      setRotatingKey(false)
    }
  }

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://flowik.online'
  const pixelSnippet = selectedOffer
    ? `<script async src="${baseOrigin}/api/offers/pixel.js?key=${selectedOffer.tracking_key}"></script>`
    : ''
  const customTrackSnippet = `// Disparar uma etapa do funil
window.flowikTrack('view_vsl');
window.flowikTrack('initiate_checkout');

// Identificar lead (ex.: ao enviar formulário)
window.flowikIdentify({
  nome: 'Maria Silva',
  email: 'maria@exemplo.com',
  telefone: '5511999999999'
});`
  const webhookSnippet = selectedOffer
    ? `curl -X POST "${baseOrigin}/api/offers/events" \\
  -H "Content-Type: application/json" \\
  -H "x-offer-key: ${selectedOffer.tracking_key}" \\
  -d '{
    "visitor_id": "cliente_123",
    "event_name": "purchase",
    "utm_source": "meta",
    "utm_campaign": "black_friday",
    "ad_id": "120208123456",
    "campaign_id": "120208000001",
    "fbclid": "IwAR...",
    "lead_nome": "João Souza",
    "lead_email": "joao@exemplo.com",
    "lead_telefone": "5511988887777"
  }'`
    : ''

  const webhookSnippetDisplay = selectedOffer
    ? webhookSnippet
        .replace(
          selectedOffer.tracking_key,
          showOfferKey ? selectedOffer.tracking_key : '••••••••••••••••••••••••'
        )
        .replace(
          `${baseOrigin}/api/offers/events`,
          showWebhookUrl ? `${baseOrigin}/api/offers/events` : 'https://••••••••••••••••••••'
        )
    : ''

  const handleRunTestOutreach = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedOffer || !currentTenant?.organization_id || !testOutreachPhone.trim()) return
    setTestOutreachSending(true)
    try {
      const res = await fetch(`/api/offers/${encodeURIComponent(selectedOffer.id)}/test-outreach`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ phone: testOutreachPhone.trim(), lead_nome: 'Teste' }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        sentCount?: number
        totalBubbles?: number
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Falha ao enviar disparo de teste.')
        return
      }
      toast.success(
        `Disparo enviado! ${json.sentCount}/${json.totalBubbles} mensagem(ns) entregue(s) no WhatsApp.`
      )
      setTestOutreachOpen(false)
    } catch {
      toast.error('Erro de conexão ao testar disparo.')
    } finally {
      setTestOutreachSending(false)
    }
  }

  const handleToggleAutoOutreachQuick = async (next: boolean) => {
    if (!tenantId || !selectedOffer || !currentTenant?.organization_id || savingOutreach) return
    const targetOfferId = selectedOffer.id
    const prevValue = Boolean(selectedOffer.auto_ai_outreach_enabled)
    setSavingOutreach(true)
    setAutoOutreachEnabled(next)
    try {
      const res = await fetch(`/api/offers/${encodeURIComponent(targetOfferId)}/outreach`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ auto_ai_outreach_enabled: next }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        error?: string
        offer?: { id: string; auto_ai_outreach_enabled: boolean }
      }
      if (!res.ok || !json.offer) {
        throw new Error(json.error || `HTTP ${res.status}`)
      }
      const persisted = Boolean(json.offer.auto_ai_outreach_enabled)
      setAutoOutreachEnabled(persisted)
      setOffers((prev) =>
        prev.map((o) => (o.id === targetOfferId ? { ...o, auto_ai_outreach_enabled: persisted } : o))
      )
      toast.success(
        persisted ? 'Contato automático por IA ativado!' : 'Contato automático por IA desativado.'
      )
    } catch (err) {
      setAutoOutreachEnabled(prevValue)
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar configuração.')
    } finally {
      setSavingOutreach(false)
    }
  }

  const metaUtmTemplate =
    'utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}'

  if (loadingOffers) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
        <PageHeader title="Ofertas" subtitle="Rastreamento de funil e atribuição Meta Ads em tempo real" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <SkeletonBlock className="h-24 rounded-xl" />
          <SkeletonBlock className="h-24 rounded-xl" />
          <SkeletonBlock className="h-24 rounded-xl" />
        </div>
        <SkeletonBlock className="h-64 rounded-xl" />
      </div>
    )
  }

  if (errorMsg) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
        <PageHeader title="Ofertas" subtitle="Rastreamento de funil e atribuição Meta Ads em tempo real" />
        <ErrorStateCard description={errorMsg} onRetry={() => void loadOffers()} />
      </div>
    )
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Ofertas"
        subtitle="Rastreie campanhas do Meta Ads ponta a ponta, visualize drop-off por etapa e acompanhe leads ao vivo."
        actions={
          <div data-tour-focus="ofertas-actions" className="flex flex-wrap items-center gap-2">
            {selectedOffer && (
              <StatusBadge tone={realtimeLive ? 'success' : 'neutral'} dot>
                {realtimeLive ? 'Tempo real ativo' : 'Reconectando'}
              </StatusBadge>
            )}
            {metaAds?.connected && !metaAds.tokenExpired ? (
              <StatusBadge tone="success" dot>
                Meta Ads conectado
              </StatusBadge>
            ) : (
              <FintechButton variant="secondary" size="md" onClick={startMetaAdsOAuth}>
                <BarChart3 className="w-4 h-4 text-[#1877F2]" />
                Conectar Meta Ads
              </FintechButton>
            )}
            <FintechButton
              variant="secondary"
              size="md"
              onClick={() => setWalkthroughOpen(true)}
            >
              <HelpCircle className="w-4 h-4" />
              Passo a passo
            </FintechButton>
            <FintechButton variant="contrast" size="md" onClick={openCreateOfferModal}>
              <Plus className="w-4 h-4" />
              Nova Oferta
            </FintechButton>
          </div>
        }
      />

      {offers.length === 0 ? (
        <div className="space-y-5">
          {catalogAds.length > 0 && (
            <NeuralFunnelCanvas
              realtimeLive={realtimeLive}
              nowMs={nowMs}
              currency={metaAds?.selectedAccount?.currency}
              stageMetrics={DEFAULT_STAGES.map((st, idx) => ({
                stage: {
                  id: `preview-${idx}`,
                  nome: st.nome,
                  cor: st.cor,
                  icone: st.icone,
                  event_name: st.event_name,
                  is_conversao: st.is_conversao,
                },
                reachedCount: 0,
                currentCount: 0,
                advanceRate: 0,
                dropoffCount: 0,
                dropoffRate: 0,
                overallRate: 0,
              }))}
              sessions={[]}
              catalogAds={catalogAds}
              recentEvents={[]}
              detectedPages={[]}
              iconMap={STAGE_ICON_MAP}
              selectedStageId={null}
              selectedAdId={selectedAdIdFilter}
              onSelectStage={() => undefined}
              onSelectAd={setSelectedAdIdFilter}
              onInspectAd={setSelectedCatalogAd}
              isPreviewOnly
              onActivatePixelForAd={(ad) => {
                setEditingOffer(null)
                setFormNome(ad.campaign_name || ad.ad_name)
                setFormDescricao(`Anúncio: ${ad.ad_name}`)
                try {
                  setFormDominio(ad.destination_url ? new URL(ad.destination_url).hostname : '')
                } catch {
                  setFormDominio('')
                }
                setOfferModalOpen(true)
              }}
            />
          )}
          <FintechCard padding="p-6 sm:p-8" className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-[var(--crm-border)]">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--crm-text-subtle)]">
                  <Target className="w-3.5 h-3.5" />
                  Rastreamento Meta Ads & Funis
                </span>
                <h2 className="text-[22px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--crm-text)]">
                  Configure seu primeiro funil de ofertas em 3 passos
                </h2>
                <p className="text-[14px] leading-[22px] text-[var(--crm-text-muted)]">
                  Conecte seus canais para automação, gere um pixel exclusivo por oferta e saiba exatamente de qual anúncio cada venda ou abandono veio.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <FintechButton variant="contrast" size="md" onClick={openCreateOfferModal}>
                  <Plus className="w-4 h-4" />
                  Criar primeira oferta
                </FintechButton>
                <Link to="/integracoes">
                  <FintechButton variant="secondary" size="md">
                    Configurar integrações
                  </FintechButton>
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Step 1: Connect integrations */}
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--crm-text-subtle)] tabular-nums">
                      Passo 01
                    </span>
                    <StatusBadge tone={waConnected || emailConnected ? 'success' : 'neutral'}>
                      {waConnected && emailConnected
                        ? 'Tudo pronto'
                        : waConnected || emailConnected
                          ? 'Parcial'
                          : 'Opcional'}
                    </StatusBadge>
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                      Conecte suas integrações
                    </h3>
                    <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                      Habilite abordagem automática por IA no WhatsApp e e-mail de boas-vindas ao capturar leads.
                    </p>
                  </div>
                  <div className="space-y-2 pt-1">
                    <Link
                      to="/integracoes?open=whatsapp"
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] hover:border-[var(--crm-border-strong)] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--crm-text)]">
                        <MessageCircle className="w-3.5 h-3.5 text-[#25D366]" />
                        WhatsApp (WAHA)
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${waConnected ? 'text-[var(--crm-success-text)]' : 'text-[var(--crm-text-subtle)]'}`}>
                        {waConnected ? 'Conectado' : 'Conectar'}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </Link>
                    <Link
                      to="/integracoes"
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] hover:border-[var(--crm-border-strong)] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--crm-text)]">
                        <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                        E-mail Personalizado
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${emailConnected ? 'text-[var(--crm-success-text)]' : 'text-[var(--crm-text-subtle)]'}`}>
                        {emailConnected ? 'Conectado' : 'Configurar'}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={startMetaAdsOAuth}
                      className="w-full flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] hover:border-[var(--crm-border-strong)] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--crm-text)]">
                        <BarChart3 className="w-3.5 h-3.5 text-[#1877F2]" />
                        Meta Ads (Gerenciador)
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${metaAds?.connected && !metaAds.tokenExpired ? 'text-[var(--crm-success-text)]' : 'text-[var(--crm-accent)]'}`}>
                        {metaAds?.connected && !metaAds.tokenExpired ? 'Conectado' : 'Conectar 1 clique'}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </button>
                    <Link
                      to="/integracoes"
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] hover:border-[var(--crm-border-strong)] transition-colors"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[var(--crm-text)]">
                        <Layers className="w-3.5 h-3.5 text-[#1877F2]" />
                        Instagram / Facebook
                      </span>
                      <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${metaConnected ? 'text-[var(--crm-success-text)]' : 'text-[var(--crm-text-subtle)]'}`}>
                        {metaConnected ? 'Conectado' : 'Configurar'}
                        <ArrowUpRight className="w-3 h-3" />
                      </span>
                    </Link>
                  </div>
                </div>
              </div>

              {/* Step 2: Create offer & install pixel */}
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--crm-text-subtle)] tabular-nums">
                    Passo 02
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                      Instale o Pixel e as UTMs
                    </h3>
                    <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                      Ao criar a oferta, copie 1 linha de <code className="font-mono text-[12px]">&lt;script&gt;</code> para a sua página de vendas/VSL e cole os parâmetros abaixo no Gerenciador de Anúncios da Meta.
                    </p>
                  </div>
                  <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-text-subtle)] mb-1">
                      Parâmetros de URL (Meta Ads)
                    </p>
                    <p className="font-mono text-[11px] text-[var(--crm-text-muted)] break-all leading-relaxed">
                      {metaUtmTemplate}
                    </p>
                  </div>
                </div>
                <FintechButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopy('empty-utm', metaUtmTemplate)}
                  className="self-start"
                >
                  {copiedId === 'empty-utm' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Copiar parâmetros UTM
                </FintechButton>
              </div>

              {/* Step 3: Monitor timeline */}
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--crm-text-subtle)] tabular-nums">
                    Passo 03
                  </span>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                      Analise avanço e abandono ao vivo
                    </h3>
                    <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                      As etapas chegam pré-configuradas (VSL → Oferta → Formulário → Checkout → Comprou) e você pode editar, reordenar e testar em segundos.
                    </p>
                  </div>
                  <ul className="space-y-1.5 text-[12px] text-[var(--crm-text-muted)] pt-1">
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--crm-success)] shrink-0" />
                      Clique em qualquer etapa para listar os leads nela
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--crm-success)] shrink-0" />
                      Atribuição exata por campanha, conjunto e ad_id
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--crm-success)] shrink-0" />
                      Atualização em tempo real sem recarregar a página
                    </li>
                  </ul>
                </div>
                <FintechButton
                  variant="contrast"
                  size="sm"
                  onClick={openCreateOfferModal}
                  className="self-start"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Criar oferta agora
                </FintechButton>
              </div>
            </div>
          </FintechCard>
        </div>
      ) : (
        <>
          {/* Offer Selector Bar */}
          <FintechCard padding="p-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-2 flex-wrap">
                {offers.map((offer) => {
                  const active = offer.id === selectedOfferId
                  return (
                    <button
                      key={offer.id}
                      type="button"
                      onClick={() => setSelectedOfferId(offer.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                          : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)] hover:border-[var(--crm-border-strong)]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>{offer.nome}</span>
                    </button>
                  )
                })}
              </div>

              {selectedOffer && (
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={period}
                    onChange={(e) => setPeriod(e.target.value as PeriodFilter)}
                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 text-[12px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                  >
                    <option value="7d">Últimos 7 dias</option>
                    <option value="30d">Últimos 30 dias</option>
                    <option value="90d">Últimos 90 dias</option>
                    <option value="all">Todo o período</option>
                  </select>
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadOfferDetails(selectedOffer.id)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Atualizar
                  </FintechButton>
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    onClick={() => openEditOfferModal(selectedOffer)}
                  >
                    Editar
                  </FintechButton>
                  <FintechButton
                    variant="dangerOutline"
                    size="sm"
                    onClick={() => void handleDeleteOffer(selectedOffer)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </FintechButton>
                </div>
              )}
            </div>
          </FintechCard>

          {selectedOffer && (
            <>
              <UnderlineTabs
                activeId={activeTab}
                onChange={(id) => setActiveTab(id as TabId)}
                tabs={[
                  { id: 'funil', label: 'Funil em Tempo Real', count: metrics.totalSessions },
                  { id: 'anuncios', label: 'Anúncios Meta Ads', count: catalogAds.length },
                  { id: 'editor', label: 'Editor de Fluxo', count: editableStages.length },
                  { id: 'instalacao', label: 'Instalação (Pixel & Webhook)' },
                ]}
              />

              {activeTab === 'anuncios' && (
                <Suspense fallback={<SkeletonBlock className="h-64 w-full rounded-2xl" />}>
                  <MetaAdsManagerTab
                    orgId={currentTenant?.organization_id || ''}
                    connected={Boolean(metaAds?.connected)}
                    tokenExpired={Boolean(metaAds?.tokenExpired)}
                    catalogAds={catalogAds}
                    offers={offers.map((o) => ({ id: o.id, nome: o.nome, dominio: o.dominio }))}
                    sessions={sessions}
                    syncingAds={syncingAds}
                    onSyncAds={() => void handleSyncMetaAds()}
                    onRefreshAds={() => void loadMetaAdsInsights()}
                    onConnectMeta={startMetaAdsOAuth}
                  />
                </Suspense>
              )}

              {activeTab === 'funil' && (
                <div className="space-y-6">
                  {/* Low-ROI Alerts (Meta Ads + Funnel Drop-off) */}
                  {(() => {
                    const leadsByAd = new Map<string, number>()
                    for (const s of sessions) {
                      if (s.ad_id && (s.lead_telefone || s.lead_email || s.converted_at)) {
                        leadsByAd.set(s.ad_id, (leadsByAd.get(s.ad_id) || 0) + 1)
                      }
                    }
                    const lowRoiAds = catalogAds.filter(
                      (ad) =>
                        Number(ad.insights?.spend || 0) >= roiMaxSpendNoLead &&
                        (leadsByAd.get(ad.ad_id) || 0) === 0
                    )
                    const highDropStages = metrics.stageMetrics.filter(
                      (sm) => sm.reachedCount >= 3 && sm.dropoffRate >= roiMaxDropoffPct
                    )
                    if (lowRoiAds.length === 0 && highDropStages.length === 0) return null
                    return (
                      <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-800 dark:text-amber-300">
                            <Flame className="w-4 h-4" />
                            <span>Alertas de performance / ROI baixo</span>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--crm-text-muted)]">
                            <label className="inline-flex items-center gap-1">
                              Gasto s/ lead: R$
                              <input
                                type="number"
                                min={10}
                                value={roiMaxSpendNoLead}
                                onChange={(e) => {
                                  const v = Math.max(10, Number(e.target.value) || 100)
                                  setRoiMaxSpendNoLead(v)
                                  try { window.localStorage.setItem('flowik:roi-max-spend', String(v)) } catch {}
                                }}
                                className="w-16 h-6 rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-1.5 text-[11px] text-[var(--crm-text)]"
                              />
                            </label>
                            <label className="inline-flex items-center gap-1">
                              Drop-off &ge;
                              <input
                                type="number"
                                min={20}
                                max={99}
                                value={roiMaxDropoffPct}
                                onChange={(e) => {
                                  const v = Math.min(99, Math.max(20, Number(e.target.value) || 70))
                                  setRoiMaxDropoffPct(v)
                                  try { window.localStorage.setItem('flowik:roi-max-dropoff', String(v)) } catch {}
                                }}
                                className="w-12 h-6 rounded border border-[var(--crm-border)] bg-[var(--crm-surface)] px-1.5 text-[11px] text-[var(--crm-text)]"
                              />
                              %
                            </label>
                          </div>
                        </div>
                        <ul className="space-y-1 text-[12px] text-[var(--crm-text)]">
                          {lowRoiAds.slice(0, 3).map((ad) => (
                            <li key={ad.ad_id}>
                              • Anúncio <strong>{ad.ad_name || ad.ad_id}</strong> gastou{' '}
                              <strong>R$ {Number(ad.insights?.spend || 0).toFixed(2)}</strong> sem gerar leads.
                            </li>
                          ))}
                          {highDropStages.slice(0, 3).map((sm) => (
                            <li key={sm.stage.id}>
                              • Etapa <strong>{sm.stage.nome}</strong> teve abandono de{' '}
                              <strong>{Math.round(sm.dropoffRate)}%</strong> ({sm.dropoffCount} de {sm.reachedCount} visitantes).
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })()}

                  {/* Real-Time Meta Ads Live Strip */}
                  {!metaAds?.connected ? (
                    <FintechCard padding="p-4" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                          <BarChart3 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[var(--crm-text)]">
                            Conecte o Meta Ads em 1 clique
                          </p>
                          <p className="text-[12px] text-[var(--crm-text-muted)]">
                            Traga investimento real, cliques, impressões, CTR, CPC, CPA e os nomes reais das suas campanhas e anúncios ao vivo.
                          </p>
                        </div>
                      </div>
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        onClick={startMetaAdsOAuth}
                        className="shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Conectar Meta Ads
                      </FintechButton>
                    </FintechCard>
                  ) : metaAds.tokenExpired ? (
                    <FintechCard padding="p-4" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-[rgba(255,189,76,0.4)] bg-[var(--crm-warning-soft)]">
                      <div className="space-y-0.5">
                        <p className="text-[13px] font-semibold text-[var(--crm-warning)]">
                          Autorização do Meta Ads expirada
                        </p>
                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                          {metaAds.error || 'Reconecte sua conta de anúncios para continuar vendo métricas em tempo real.'}
                        </p>
                      </div>
                      <FintechButton variant="contrast" size="sm" onClick={startMetaAdsOAuth} className="shrink-0">
                        Reconectar Meta Ads
                      </FintechButton>
                    </FintechCard>
                  ) : (
                    <FintechCard padding="p-4" className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="w-7 h-7 rounded-lg bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                            <BarChart3 className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                            Meta Ads ao vivo
                          </span>
                          {metaAds.adAccounts.length > 1 ? (
                            <select
                              disabled={switchingAdAccount}
                              value={metaAds.selectedAccount?.id || ''}
                              onChange={(e) => void handleSwitchAdAccount(e.target.value)}
                              className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-1 text-[12px] text-[var(--crm-text)]"
                            >
                              {metaAds.adAccounts.map((acc) => (
                                <option key={acc.id} value={acc.id}>
                                  {acc.name} ({acc.currency})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <StatusBadge tone="success" dot>
                              {metaAds.selectedAccount?.name || metaAds.selectedAccount?.id}
                            </StatusBadge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <FintechButton
                            variant="contrast"
                            size="sm"
                            loading={syncingAds}
                            onClick={() => void handleSyncMetaAds()}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Sincronizar anúncios
                          </FintechButton>
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            loading={loadingMetaAds}
                            onClick={() => void loadMetaAdsInsights()}
                          >
                            Atualizar métricas
                          </FintechButton>
                          <FintechButton variant="ghost" size="sm" onClick={startMetaAdsOAuth}>
                            Reconectar
                          </FintechButton>
                        </div>
                      </div>

                      {metaAds.summary && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)]">Investimento</p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                              {formatMoney(metaAds.summary.spend, metaAds.selectedAccount?.currency)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)]">Cliques</p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                              {metaAds.summary.clicks.toLocaleString('pt-BR')}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)]">Impressões</p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                              {metaAds.summary.impressions.toLocaleString('pt-BR')}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)]">CTR</p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                              {metaAds.summary.ctr.toFixed(2)}%
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)]">CPC</p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                              {formatMoney(metaAds.summary.cpc, metaAds.selectedAccount?.currency)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                            <p className="text-[11px] text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                              <DollarSign className="w-3 h-3" /> CPA do Funil
                            </p>
                            <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-success-text)]">
                              {metrics.totalConversions > 0
                                ? formatMoney(
                                    metaAds.summary.spend / metrics.totalConversions,
                                    metaAds.selectedAccount?.currency
                                  )
                                : '—'}
                            </p>
                          </div>
                        </div>
                      )}
                    </FintechCard>
                  )}

                  {/* KPI Summary (inclui Impressões/Visualizações e Cliques reais do Pixel) */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <FintechCard padding="p-4">
                      <p className="text-[11.5px] font-medium text-[var(--crm-text-subtle)]">
                        Visitantes únicos
                      </p>
                      <p className="mt-1.5 text-[24px] font-semibold tracking-tight tabular-nums text-[var(--crm-text)]">
                        {metrics.totalSessions.toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        Sessões com consentimento
                      </p>
                    </FintechCard>

                    <FintechCard padding="p-4">
                      <p className="text-[11.5px] font-medium text-[var(--crm-text-subtle)]">
                        Impressões (Páginas)
                      </p>
                      <p className="mt-1.5 text-[24px] font-semibold tracking-tight tabular-nums text-[var(--crm-text)]">
                        {allOfferEvents.filter((e) => e.event_name === 'page_view').length.toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        Visualizações totais
                      </p>
                    </FintechCard>

                    <FintechCard padding="p-4">
                      <p className="text-[11.5px] font-medium text-[var(--crm-text-subtle)]">
                        Cliques em botões
                      </p>
                      <p className="mt-1.5 text-[24px] font-semibold tracking-tight tabular-nums text-[var(--crm-text)]">
                        {allOfferEvents.filter((e) => e.event_name === 'cta_click').length.toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        CTAs e links no site
                      </p>
                    </FintechCard>

                    <FintechCard padding="p-4">
                      <p className="text-[11.5px] font-medium text-[var(--crm-text-subtle)]">
                        Conversões finais
                      </p>
                      <p className="mt-1.5 text-[24px] font-semibold tracking-tight tabular-nums text-[var(--crm-success-text)]">
                        {metrics.totalConversions.toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        Chegaram à meta final
                      </p>
                    </FintechCard>

                    <FintechCard padding="p-4">
                      <p className="text-[11.5px] font-medium text-[var(--crm-text-subtle)]">
                        Taxa de conversão
                      </p>
                      <p className="mt-1.5 text-[24px] font-semibold tracking-tight tabular-nums text-[var(--crm-text)]">
                        {metrics.overallConversionRate.toFixed(1)}%
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                        Visitantes que converteram
                      </p>
                    </FintechCard>
                  </div>

                  {/* Interactive Neural Funnel Canvas & Live Presence */}
                  {loadingDetails ? (
                    <FintechCard>
                      <SkeletonBlock className="h-56 rounded-xl" />
                    </FintechCard>
                  ) : (
                    <NeuralFunnelCanvas
                      realtimeLive={realtimeLive}
                      nowMs={nowMs}
                      currency={metaAds?.selectedAccount?.currency}
                      stageMetrics={metrics.stageMetrics}
                      sessions={sessions}
                      catalogAds={catalogAds}
                      recentEvents={recentEvents}
                      detectedPages={detectedPages}
                      iconMap={STAGE_ICON_MAP}
                      selectedStageId={stageFilterId}
                      selectedAdId={selectedAdIdFilter}
                      onSelectStage={setStageFilterId}
                      onSelectAd={(adId) => {
                        setSelectedAdIdFilter(adId)
                        if (!adId) {
                          setAdFilterKey(null)
                          return
                        }
                        const match = metrics.attribution.find((r) => r.ad === adId)
                        setAdFilterKey(match ? match.key : null)
                      }}
                      onInspectAd={setSelectedCatalogAd}
                      onAddPageAsStage={handleAddPageAsStage}
                      onOpenWorkflowEditor={() => setActiveTab('editor')}
                    />
                  )}

                  {/* Empty events onboarding guide */}
                  {!loadingDetails && sessions.length === 0 ? (
                    <EmptyStateCard
                      icon={Code2}
                      title="Nenhum evento recebido para esta oferta ainda"
                      description="Instale o snippet do pixel na sua página de vendas/VSL ou envie um evento de teste para ver o funil ganhando vida em tempo real."
                      action={
                        <div className="flex flex-wrap justify-center gap-2">
                          <FintechButton
                            variant="primary"
                            onClick={() => setActiveTab('instalacao')}
                          >
                            Ver instruções de instalação
                          </FintechButton>
                          <FintechButton
                            variant="secondary"
                            loading={sendingTest}
                            onClick={() => void handleSendTestEvent()}
                          >
                            <Send className="w-3.5 h-3.5" />
                            Enviar evento de teste
                          </FintechButton>
                        </div>
                      }
                    />
                  ) : (
                    <>
                      {/* Meta Ads Attribution Breakdown */}
                      <FintechCard className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                              Atribuição por Campanha / Anúncio
                            </h2>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                              Clique em uma linha para filtrar os leads daquele criativo.
                            </p>
                          </div>
                          {adFilterKey && (
                            <StatusBadge tone="info">
                              <Filter className="w-3 h-3" /> Filtro de anúncio ativo
                            </StatusBadge>
                          )}
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[13px]">
                            <thead>
                              <tr className="border-b border-[var(--crm-border)] text-[11px] uppercase tracking-wider text-[var(--crm-text-subtle)]">
                                <th className="py-2.5 pr-4 font-medium">Campanha</th>
                                <th className="py-2.5 px-3 font-medium">Conjunto / Termo</th>
                                <th className="py-2.5 px-3 font-medium">Anúncio / Criativo</th>
                                <th className="py-2.5 px-3 font-medium">Fonte</th>
                                {metaAds?.connected && !metaAds.tokenExpired && (
                                  <>
                                    <th className="py-2.5 px-3 font-medium text-right">Investimento</th>
                                    <th className="py-2.5 px-3 font-medium text-right">CPA</th>
                                  </>
                                )}
                                <th className="py-2.5 px-3 font-medium text-right">Sessões</th>
                                <th className="py-2.5 px-3 font-medium text-right">Conversões</th>
                                <th className="py-2.5 pl-3 font-medium text-right">Taxa</th>
                              </tr>
                            </thead>
                            <tbody>
                              {metrics.attribution.map((row) => {
                                const selected = adFilterKey === row.key
                                const resolvedCamp = metaAds?.campaignNamesById?.[row.campaign]
                                const resolvedAdset = metaAds?.adsetNamesById?.[row.adset]
                                const resolvedAd = metaAds?.adNamesById?.[row.ad]
                                const rowSpend =
                                  metaAds?.spendByAdId?.[row.ad] ??
                                  metaAds?.spendByCampaignId?.[row.campaign] ??
                                  null
                                return (
                                  <tr
                                    key={row.key}
                                    onClick={() =>
                                      setAdFilterKey((prev) => (prev === row.key ? null : row.key))
                                    }
                                    className={`border-b border-[var(--crm-border)]/60 cursor-pointer transition-colors ${
                                      selected
                                        ? 'bg-[var(--crm-accent)]/10'
                                        : 'hover:bg-[var(--crm-surface-2)]'
                                    }`}
                                  >
                                    <td className="py-2.5 pr-4 font-medium text-[var(--crm-text)]">
                                      <div>{resolvedCamp || row.campaign}</div>
                                      {resolvedCamp && (
                                        <div className="text-[11px] font-mono text-[var(--crm-text-subtle)]">{row.campaign}</div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-[var(--crm-text-muted)]">
                                      <div>{resolvedAdset || row.adset}</div>
                                      {resolvedAdset && (
                                        <div className="text-[11px] font-mono text-[var(--crm-text-subtle)]">{row.adset}</div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-[var(--crm-text-muted)]">
                                      <div>{resolvedAd || row.ad}</div>
                                      {resolvedAd && (
                                        <div className="text-[11px] font-mono text-[var(--crm-text-subtle)]">{row.ad}</div>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <StatusBadge tone="neutral">{row.utmSource}</StatusBadge>
                                    </td>
                                    {metaAds?.connected && !metaAds.tokenExpired && (
                                      <>
                                        <td className="py-2.5 px-3 text-right tabular-nums text-[var(--crm-text)]">
                                          {rowSpend !== null
                                            ? formatMoney(rowSpend, metaAds.selectedAccount?.currency)
                                            : '—'}
                                        </td>
                                        <td className="py-2.5 px-3 text-right tabular-nums text-[var(--crm-text)]">
                                          {rowSpend !== null && row.conversions > 0
                                            ? formatMoney(
                                                rowSpend / row.conversions,
                                                metaAds.selectedAccount?.currency
                                              )
                                            : '—'}
                                        </td>
                                      </>
                                    )}
                                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--crm-text)]">
                                      {row.sessions}
                                    </td>
                                    <td className="py-2.5 px-3 text-right tabular-nums text-[var(--crm-success-text)] font-medium">
                                      {row.conversions}
                                    </td>
                                    <td className="py-2.5 pl-3 text-right tabular-nums font-semibold text-[var(--crm-text)]">
                                      {row.conversionRate.toFixed(1)}%
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </FintechCard>

                      {/* Real-time Leads Table */}
                      <FintechCard className="space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                              Leads e sessões em tempo real ({filteredSessions.length})
                            </h2>
                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                              Clique em uma sessão para expandir o histórico completo de eventos e timestamps.
                            </p>
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[13px]">
                            <thead>
                              <tr className="border-b border-[var(--crm-border)] text-[11px] uppercase tracking-wider text-[var(--crm-text-subtle)]">
                                <th className="py-2.5 pr-3 w-8" />
                                <th className="py-2.5 pr-4 font-medium">Lead / Visitante</th>
                                <th className="py-2.5 px-3 font-medium">Etapa atual</th>
                                <th className="py-2.5 px-3 font-medium">Origem / Anúncio</th>
                                <th className="py-2.5 px-3 font-medium">Contato</th>
                                <th className="py-2.5 pl-3 font-medium text-right">Último evento</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredSessions.map((session) => {
                                const stage = session.current_stage_id
                                  ? stageById.get(session.current_stage_id)
                                  : undefined
                                const expanded = expandedSessionId === session.id
                                const evs = sessionEventsMap[session.id] || []
                                return (
                                  <React.Fragment key={session.id}>
                                    <tr
                                      onClick={() => void handleToggleSessionExpand(session.id)}
                                      className="border-b border-[var(--crm-border)]/60 hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                                    >
                                      <td className="py-3 pr-2 text-[var(--crm-text-subtle)]">
                                        {expanded ? (
                                          <ChevronDown className="w-4 h-4" />
                                        ) : (
                                          <ChevronRight className="w-4 h-4" />
                                        )}
                                      </td>
                                      <td className="py-3 pr-4">
                                        <p className="font-medium text-[var(--crm-text)] flex items-center gap-1.5 flex-wrap">
                                          <span>{session.lead_nome || `Visitante ${session.visitor_id.slice(-8)}`}</span>
                                          {session.auto_outreach_sent_at && (
                                            <StatusBadge tone="success">IA contatou</StatusBadge>
                                          )}
                                        </p>
                                        <p className="text-[11px] font-mono text-[var(--crm-text-subtle)]">
                                          {session.visitor_id}
                                        </p>
                                      </td>
                                      <td className="py-3 px-3">
                                        {(() => {
                                          const journey = sessionJourneyById.get(session.id)
                                          const fallbackPath = extractPagePath(session.landing_url)
                                          const fallbackLabel = friendlyPageLabel(fallbackPath)
                                          return (
                                            <div className="space-y-0.5">
                                              {stage ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]">
                                                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: stage.cor }} />
                                                  {stage.nome}
                                                </span>
                                              ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]">
                                                  {journey?.currentLabel || fallbackLabel}
                                                </span>
                                              )}
                                              <p className="text-[10.5px] text-[var(--crm-text-subtle)] truncate max-w-[210px]">
                                                {journey && journey.visitedPaths.length > 1
                                                  ? [...journey.visitedPaths].reverse().slice(-3).join(' → ')
                                                  : journey?.currentPath || fallbackPath}
                                              </p>
                                            </div>
                                          )
                                        })()}
                                      </td>
                                      <td className="py-3 px-3 text-[12px] text-[var(--crm-text-muted)]">
                                        <p className="font-medium text-[var(--crm-text)]">
                                          {session.campaign_id || session.utm_campaign || 'Sem campanha'}
                                        </p>
                                        <p className="text-[11px]">
                                          {session.ad_id || session.utm_content || '—'}
                                          {session.fbclid ? ' · fbclid' : ''}
                                        </p>
                                      </td>
                                      <td className="py-3 px-3 text-[12px] text-[var(--crm-text-muted)]">
                                        <p>{session.lead_email || '—'}</p>
                                        <p>{session.lead_telefone || ''}</p>
                                      </td>
                                      <td className="py-3 pl-3 text-right text-[12px] tabular-nums text-[var(--crm-text-muted)] whitespace-nowrap">
                                        {formatDateTime(session.last_seen_at)}
                                      </td>
                                    </tr>

                                    {expanded && (
                                      <tr className="bg-[var(--crm-surface-2)]/70 border-b border-[var(--crm-border)]">
                                        <td colSpan={6} className="px-6 py-4">
                                          {loadingSessionEvents === session.id ? (
                                            <SkeletonBlock className="h-16 rounded-xl" />
                                          ) : evs.length === 0 ? (
                                            <p className="text-[12px] text-[var(--crm-text-muted)]">
                                              Nenhum evento detalhado encontrado.
                                            </p>
                                          ) : (
                                            <div className="space-y-2">
                                              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                                                Jornada do lead ({evs.length} eventos)
                                              </p>
                                              <div className="flex flex-col gap-2 pl-2 border-l-2 border-[var(--crm-border-strong)]">
                                                {evs.map((ev) => {
                                                  const evStage = ev.stage_id
                                                    ? stageById.get(ev.stage_id)
                                                    : undefined
                                                  return (
                                                    <div
                                                      key={ev.id}
                                                      className="flex flex-wrap items-center justify-between gap-2 pl-3 text-[12px]"
                                                    >
                                                      <div className="flex items-center gap-2">
                                                        <span
                                                          className="w-2.5 h-2.5 rounded-full shrink-0"
                                                          style={{
                                                            backgroundColor: evStage?.cor || '#64748B',
                                                          }}
                                                        />
                                                        <span className="font-semibold text-[var(--crm-text)]">
                                                          {evStage?.nome || humanizeEvent(ev.event_name, ev.page_url, ev.properties)}
                                                        </span>
                                                        {ev.page_url && (
                                                          <span className="text-[11px] text-[var(--crm-text-muted)] truncate max-w-[300px]">
                                                            {extractPagePath(ev.page_url)}
                                                          </span>
                                                        )}
                                                      </div>
                                                      <span className="tabular-nums text-[11px] text-[var(--crm-text-subtle)]">
                                                        {formatDateTime(ev.created_at)}
                                                      </span>
                                                    </div>
                                                  )
                                                })}
                                              </div>
                                            </div>
                                          )}
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </FintechCard>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'editor' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                        Editor de Fluxo
                      </h2>
                      <p className="text-[12px] text-[var(--crm-text-muted)]">
                        Defina a ordem das páginas ou ações que seu visitante percorre. Arraste para reordenar ou use um modelo pronto abaixo.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <FintechButton variant="secondary" size="sm" onClick={handleAddStage}>
                        <Plus className="w-4 h-4" />
                        Adicionar etapa
                      </FintechButton>
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        loading={savingStages}
                        onClick={() => void handleSaveStages()}
                      >
                        <Save className="w-4 h-4" />
                        Salvar fluxo
                      </FintechButton>
                    </div>
                  </div>

                  {/* Quick Templates for Any Website Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {WORKFLOW_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyWorkflowTemplate(tpl)}
                        className="text-left rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-2)]/60 p-3 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                            {tpl.name}
                          </span>
                          <span className="text-[10.5px] text-[var(--crm-text-subtle)] tabular-nums">
                            {tpl.stages.length} etapas
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--crm-text-muted)]">
                          {tpl.description}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div
                    className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/35 p-4 sm:p-5"
                    style={{
                      backgroundImage:
                        'radial-gradient(var(--crm-border-strong) 0.7px, transparent 0.7px)',
                      backgroundSize: '18px 18px',
                    }}
                  >
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={handleStageDragEnd}
                    >
                      <SortableContext
                        items={editableStages.map((s) => s.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div>
                          {editableStages.map((stage, idx) => (
                            <SortableStageEditorCard
                              key={stage.id}
                              stage={stage}
                              index={idx}
                              total={editableStages.length}
                              detectedPaths={detectedPaths}
                              onChange={handleUpdateEditableStage}
                              onRemove={handleRemoveEditableStage}
                              canRemove={editableStages.length > 1}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>

                    <div className="flex justify-center pt-3">
                      <FintechButton variant="secondary" size="sm" onClick={handleAddStage}>
                        <Plus className="w-3.5 h-3.5" />
                        Adicionar nova etapa ao fluxo
                      </FintechButton>
                    </div>
                  </div>

                  <FintechCard className="space-y-4 mt-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                          Contato Automático por IA (Opt-in via WhatsApp)
                        </h3>
                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                          Quando ativado, assim que um lead preencher o telefone na etapa escolhida, o Agente de IA inicia o atendimento automaticamente pelo WhatsApp conectado.
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={autoOutreachEnabled}
                        onChange={setAutoOutreachEnabled}
                        label="Ativar contato automático por IA"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          Etapa gatilho
                        </label>
                        <select
                          value={autoOutreachStageId}
                          onChange={(e) => setAutoOutreachStageId(e.target.value)}
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                        >
                          <option value="">Qualquer etapa com telefone capturado</option>
                          {stages.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.nome} ({st.event_name})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                          Instrução da primeira mensagem (opcional)
                        </label>
                        <textarea
                          rows={2}
                          value={autoOutreachPrompt}
                          onChange={(e) => setAutoOutreachPrompt(e.target.value)}
                          placeholder="Ex.: Pergunte qual horário é melhor para agendar uma demonstração rápida."
                          className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] resize-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                            Não tem balão de WhatsApp no site? Use este formulário pronto
                          </p>
                          <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                            Cole no seu site para o visitante preencher Nome, WhatsApp e E-mail e a IA entrar em contato automaticamente.
                          </p>
                        </div>
                        <FintechButton
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            void handleCopy(
                              'embed-form',
                              `<form id="flowik-lead-form" style="max-width:380px;display:grid;gap:10px;font-family:system-ui,sans-serif">\n  <input name="nome" placeholder="Seu nome" required style="padding:10px 12px;border:1px solid #d4d4d8;border-radius:8px" />\n  <input name="telefone" type="tel" placeholder="Seu WhatsApp com DDD" required style="padding:10px 12px;border:1px solid #d4d4d8;border-radius:8px" />\n  <input name="email" type="email" placeholder="Seu e-mail (opcional)" style="padding:10px 12px;border:1px solid #d4d4d8;border-radius:8px" />\n  <button type="submit" style="padding:11px 16px;border:0;border-radius:8px;background:#111827;color:#fff;font-weight:600;cursor:pointer">Quero atendimento no WhatsApp</button>\n</form>\n<script>\ndocument.getElementById('flowik-lead-form').addEventListener('submit',function(e){\n  e.preventDefault();\n  var f=e.target;\n  fetch('${baseOrigin}/api/offers/events',{\n    method:'POST',\n    headers:{'Content-Type':'application/json','x-offer-key':'${selectedOffer.tracking_key}'},\n    body:JSON.stringify({\n      visitor_id:'form_'+Date.now().toString(36),\n      event_name:'lead_form',\n      page_url:window.location.href,\n      lead_nome:f.nome.value,\n      lead_telefone:f.telefone.value,\n      lead_email:f.email.value\n    })\n  }).then(function(){f.innerHTML='<p style="font-weight:600;color:#059669">Recebemos seus dados! Nossa equipe vai chamar você no WhatsApp.</p>';});\n});\n</script>`
                            )
                          }
                        >
                          {copiedId === 'embed-form' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          Copiar formulário
                        </FintechButton>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        loading={savingOutreach}
                        onClick={() => void handleSaveOutreachSettings()}
                      >
                        <Save className="w-4 h-4" />
                        Salvar contato automático
                      </FintechButton>
                    </div>
                  </FintechCard>
                </div>
              )}

              {activeTab === 'instalacao' && (
                <div className="space-y-5">
                  {/* Status Banner: Meta API & Pixel auto-configured on connect */}
                  <FintechCard
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      metaAds?.connected && !metaAds.tokenExpired
                        ? 'border-[var(--crm-success)]/35 bg-[var(--crm-success-soft)]/50'
                        : 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)]/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          metaAds?.connected && !metaAds.tokenExpired
                            ? 'bg-[var(--crm-success)]/15 text-[var(--crm-success-text)]'
                            : 'bg-[var(--crm-surface)] text-[var(--crm-accent)] border border-[var(--crm-border)]'
                        }`}
                      >
                        <ShieldCheck className="w-4.5 h-4.5" />
                      </span>
                      <div className="space-y-0.5">
                        <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                          {metaAds?.connected && !metaAds.tokenExpired
                            ? 'API do Meta Ads e Meta Pixel configurados automaticamente'
                            : 'Conecte o Meta Ads para configurar API e Pixel automaticamente'}
                        </h2>
                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                          {metaAds?.connected && !metaAds.tokenExpired
                            ? selectedOffer?.meta_pixel_id || metaAds.pixel?.id
                              ? `Pixel detectado: ${selectedOffer?.meta_pixel_name || metaAds.pixel?.name || 'Meta Pixel'} (${selectedOffer?.meta_pixel_id || metaAds.pixel?.id}). Use esta seção apenas para conectar sua landing page e seu servidor ou gateway de pagamento.`
                              : 'Sua conta Meta Ads está vinculada. Se você criar um Pixel no Gerenciador de Eventos, ele será detectado automaticamente na próxima sincronização. Use esta seção apenas para conectar sua landing page e seu servidor ou gateway de pagamento.'
                            : 'Você não precisa colar chaves da API nem configurar o Pixel manualmente. Conecte sua conta Meta Ads em 1 clique.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!(metaAds?.connected && !metaAds.tokenExpired) && (
                        <FintechButton variant="primary" size="sm" onClick={startMetaAdsOAuth}>
                          Conectar Meta Ads
                        </FintechButton>
                      )}
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setWalkthroughOpen(true)}
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        Ver passo a passo
                      </FintechButton>
                    </div>
                  </FintechCard>

                  {/* Card 1: Landing Page Script */}
                  <FintechCard className="space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                          <Code2 className="w-4 h-4 text-[var(--crm-accent)]" />
                          1. Conectar sua Landing Page
                        </h2>
                        <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
                          Cole este script dentro do <code className="font-mono">&lt;head&gt;</code> das suas páginas de vendas, VSL, formulário e obrigado.
                        </p>
                      </div>
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopy('pixel', pixelSnippet)}
                      >
                        {copiedId === 'pixel' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copiar script
                      </FintechButton>
                    </div>
                    <pre className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 text-[12px] font-mono text-[var(--crm-text)] overflow-x-auto whitespace-pre-wrap break-all">
                      {pixelSnippet}
                    </pre>

                    {/* AI IDE Ready-to-copy prompt */}
                    <div className="rounded-xl border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/5 p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-[13px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[var(--crm-accent)]" />
                            Prompt pronto para IDE de IA (Cursor, Antigravity, Lovable, Bolt, Windsurf)
                          </p>
                          <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                            Copie e cole na sua IDE de IA para conectar automaticamente o pixel, os eventos do funil e o envio de formulário ao Flowik CRM.
                          </p>
                        </div>
                        <FintechButton
                          variant="contrast"
                          size="sm"
                          onClick={() =>
                            void handleCopy(
                              'ide-prompt',
                              `Integre esta landing page ao meu funil "${selectedOffer.nome}" no Flowik CRM seguindo exatamente estes passos:\n\n1. Adicione este script dentro da tag <head> de todas as páginas da landing page (home, VSL, formulário, checkout e obrigado):\n${pixelSnippet}\n\n2. Capture os parâmetros UTM da URL (utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid, ad_id, adset_id, campaign_id) e mantenha-os no envio dos formulários.\n\n3. Dispare os eventos de funil conforme as ações do usuário via POST para ${baseOrigin}/api/offers/events com os headers Content-Type: application/json e x-offer-key: ${selectedOffer.tracking_key}:\n   - Ao enviar qualquer formulário de lead (captura de nome, WhatsApp/telefone e e-mail): event_name = "lead_form", enviando lead_nome, lead_telefone, lead_email, page_url e visitor_id.\n   - Ao clicar em botão de compra / checkout: event_name = "initiate_checkout".\n   - Ao carregar página de obrigado / compra confirmada: event_name = "purchase".\n\n4. Preserve o design atual da landing page, não bloqueie a renderização se a rede estiver lenta e respeite o consentimento de cookies do usuário antes de disparar o pixel.\n\n5. Ao terminar, liste os arquivos modificados e como testar o disparo do evento.`
                            )
                          }
                        >
                          {copiedId === 'ide-prompt' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copiar prompt para IDE
                        </FintechButton>
                      </div>
                      <pre className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-[11px] font-mono text-[var(--crm-text-muted)] overflow-x-auto whitespace-pre-wrap max-h-44 overflow-y-auto">
                        {`Integre esta landing page ao meu funil "${selectedOffer.nome}" no Flowik CRM...\n\n• Script <head>: ${pixelSnippet}\n• Endpoint POST: ${baseOrigin}/api/offers/events\n• Header x-offer-key: ${selectedOffer.tracking_key}\n• Eventos: lead_form (com lead_nome, lead_telefone, lead_email), initiate_checkout e purchase`}
                      </pre>
                    </div>

                    <details className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 px-4 py-3 text-[12px]">
                      <summary className="cursor-pointer font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] select-none">
                        Opcional: disparar eventos personalizados via JavaScript (VSL, formulário e checkout)
                      </summary>
                      <div className="pt-3 space-y-2">
                        <div className="flex justify-end">
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleCopy('track', customTrackSnippet)}
                          >
                            {copiedId === 'track' ? (
                              <Check className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            Copiar exemplo
                          </FintechButton>
                        </div>
                        <pre className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-[11.5px] font-mono text-[var(--crm-text)] overflow-x-auto">
                          {customTrackSnippet}
                        </pre>
                      </div>
                    </details>
                  </FintechCard>

                  {/* Card 2: Server / Payment Gateway Webhook */}
                  <FintechCard className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-[var(--crm-accent)]" />
                          2. Conectar seu Servidor ou Gateway de Pagamento (Webhook)
                        </h2>
                        <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
                          Compatível com Hotmart, Kiwify, Stripe, Eduzz, Asaas, Yampi, n8n ou seu servidor próprio. Envie um <code className="font-mono">POST</code> com o header <code className="font-mono">x-offer-key</code>.
                        </p>
                      </div>
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleCopy('webhook', webhookSnippet)}
                      >
                        {copiedId === 'webhook' ? (
                          <Check className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        Copiar cURL
                      </FintechButton>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                            Endpoint Webhook (POST)
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setShowWebhookUrl((v) => !v)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                              title={showWebhookUrl ? 'Ocultar endpoint' : 'Mostrar endpoint'}
                              aria-label={showWebhookUrl ? 'Ocultar endpoint' : 'Mostrar endpoint'}
                            >
                              {showWebhookUrl ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy('webhook-url', `${baseOrigin}/api/offers/events`)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
                            >
                              {copiedId === 'webhook-url' ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              Copiar
                            </button>
                          </div>
                        </div>
                        <p className="font-mono text-[12px] text-[var(--crm-text)] break-all select-all">
                          {showWebhookUrl
                            ? `${baseOrigin}/api/offers/events`
                            : 'https://••••••••••••••••••••••••••••'}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--crm-text-subtle)]">
                            Header x-offer-key
                          </span>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setShowOfferKey((v) => !v)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                              title={showOfferKey ? 'Ocultar chave' : 'Mostrar chave'}
                              aria-label={showOfferKey ? 'Ocultar chave' : 'Mostrar chave'}
                            >
                              {showOfferKey ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy('offer-key', selectedOffer.tracking_key)
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
                            >
                              {copiedId === 'offer-key' ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              Copiar
                            </button>
                          </div>
                        </div>
                        <p className="font-mono text-[12px] text-[var(--crm-text)] break-all select-all">
                          {showOfferKey
                            ? selectedOffer.tracking_key
                            : '••••••••••••••••••••••••••••••••'}
                        </p>
                      </div>
                    </div>

                    <pre className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4 text-[12px] font-mono text-[var(--crm-text)] overflow-x-auto">
                      {webhookSnippetDisplay}
                    </pre>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--crm-border)]">
                      <p className="text-[12px] text-[var(--crm-text-muted)]">
                        Valide o recebimento em tempo real ou rotacione a chave se ela foi exposta.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <FintechButton
                          variant="primary"
                          size="sm"
                          loading={sendingTest}
                          onClick={() => void handleSendTestEvent()}
                        >
                          <Send className="w-3.5 h-3.5" />
                          Enviar evento de teste
                        </FintechButton>
                        <FintechButton
                          variant="dangerOutline"
                          size="sm"
                          loading={rotatingKey}
                          onClick={() => void handleRotateKey()}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Rotacionar chave
                        </FintechButton>
                      </div>
                    </div>
                  </FintechCard>

                  {/* Card 3: Connect Site Form directly to AI Agent (toggle + link to Agent settings) */}
                  <FintechCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="w-9 h-9 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-accent)] flex items-center justify-center shrink-0">
                        <MessageCircle className="w-4.5 h-4.5" />
                      </span>
                      <div>
                        <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                          3. Conectar Formulário do Site ao Agente de IA
                        </h2>
                        <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
                          Ative para que leads capturados no formulário sejam abordados automaticamente no WhatsApp. Configure mensagens picadas e sequência dentro de Atendimento Comercial.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-[11.5px] font-medium ${
                          savingOutreach
                            ? 'text-[var(--crm-text-muted)]'
                            : autoOutreachEnabled
                              ? 'text-[var(--crm-success-text)]'
                              : 'text-[var(--crm-text-subtle)]'
                        }`}
                      >
                        {savingOutreach ? 'Salvando...' : autoOutreachEnabled ? 'Ativo' : 'Desativado'}
                      </span>
                      <ToggleSwitch
                        checked={autoOutreachEnabled}
                        disabled={savingOutreach}
                        onChange={(next) => void handleToggleAutoOutreachQuick(next)}
                        label="Ligar ou desligar contato automático por IA"
                      />
                      <button
                        type="button"
                        onClick={() => setTestOutreachOpen(true)}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] text-[var(--crm-text)] text-[12.5px] font-medium hover:bg-[var(--crm-surface-3)] transition-colors cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Testar disparo real
                      </button>
                      <Link
                        to="/roteadores?open=atendimento&tab=formulario"
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] text-[12.5px] font-semibold hover:opacity-90 transition-opacity"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        Configurar
                      </Link>
                    </div>
                  </FintechCard>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Test Real Outreach Simulator Modal */}
      {testOutreachOpen && selectedOffer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md"
          onClick={() => setTestOutreachOpen(false)}
        >
          <form
            onSubmit={handleRunTestOutreach}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Simulador de Disparo Real
              </h3>
              <p className="text-[12.5px] text-[var(--crm-text-muted)] mt-1">
                Envia a sequência configurada em <strong>Atendimento Comercial → Formulário do Site</strong> direto para o seu WhatsApp para validar o fluxo antes de subir tráfego pago.
              </p>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                Seu número de WhatsApp (com DDD)
              </label>
              <input
                type="tel"
                required
                placeholder="Ex.: 41987850821"
                value={testOutreachPhone}
                onChange={(e) => setTestOutreachPhone(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13.5px] text-[var(--crm-text)]"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <FintechButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setTestOutreachOpen(false)}
              >
                Cancelar
              </FintechButton>
              <FintechButton type="submit" size="sm" disabled={testOutreachSending}>
                <Send className="w-3.5 h-3.5" />
                {testOutreachSending ? 'Enviando...' : 'Enviar teste agora'}
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {/* Create / Edit Offer Modal */}
      {offerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
                  {editingOffer ? 'Editar oferta' : 'Nova oferta'}
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  {editingOffer
                    ? 'Atualize os dados da oferta.'
                    : 'As 5 etapas padrão (VSL → Oferta → Formulário → Checkout → Comprou) serão criadas automaticamente e podem ser editadas.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOfferModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveOffer(e)} className="space-y-4">
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Nome da oferta *
                </label>
                <input
                  type="text"
                  required
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Ex.: Lançamento Dezembro - Meta Ads"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Domínio da página (opcional)
                </label>
                <input
                  type="text"
                  value={formDominio}
                  onChange={(e) => setFormDominio(e.target.value)}
                  placeholder="Ex.: oferta.suaempresa.com.br"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={2}
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  placeholder="Notas sobre o produto, público ou campanha."
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <FintechButton
                  type="button"
                  variant="secondary"
                  onClick={() => setOfferModalOpen(false)}
                >
                  Cancelar
                </FintechButton>
                <FintechButton type="submit" variant="primary" loading={savingOffer}>
                  {editingOffer ? 'Salvar alterações' : 'Criar oferta'}
                </FintechButton>
              </div>
            </form>
          </div>
        </div>
      )}

      <MetaAdsReturnModal
        state={returnModalState}
        onClose={() => setReturnModalState(null)}
        onRetryConnect={startMetaAdsOAuth}
        onTriggerSync={() => void handleSyncMetaAds({ fromReturnModal: true })}
      />

      <OffersGuidedWalkthrough
        open={walkthroughOpen}
        onClose={closeWalkthrough}
        pixelId={selectedOffer?.meta_pixel_id || metaAds?.pixel?.id}
        pixelName={selectedOffer?.meta_pixel_name || metaAds?.pixel?.name}
        onJumpToTab={setActiveTab}
      />

      <Suspense fallback={null}>
        <AdEnrichmentDrawer
        ad={selectedCatalogAd}
        currency={metaAds?.selectedAccount?.currency}
        funnelStats={(() => {
          if (!selectedCatalogAd) {
            return { sessions: 0, liveVisitors: 0, conversions: 0 }
          }
          const matching = sessions.filter((s) => s.ad_id === selectedCatalogAd.ad_id)
          const liveVisitors = matching.filter(
            (s) => nowMs - new Date(s.last_seen_at).getTime() <= 90_000
          ).length
          const conversionIds = new Set(stages.filter((st) => st.is_conversao).map((st) => st.id))
          const conversions = matching.filter(
            (s) =>
              Boolean(s.converted_at) ||
              (s.reached_stage_ids || []).some((id) => conversionIds.has(id))
          ).length
          return { sessions: matching.length, liveVisitors, conversions }
        })()}
        onClose={() => setSelectedCatalogAd(null)}
      />
      </Suspense>
    </div>
  )
}

export default OfertasPage
