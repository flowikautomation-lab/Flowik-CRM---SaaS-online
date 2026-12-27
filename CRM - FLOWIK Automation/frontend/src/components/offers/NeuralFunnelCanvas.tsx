import React, { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  FileText,
  MousePointerClick,
  Plus,
  X,
} from 'lucide-react'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { formatAdMoney, type MetaAdCatalogItem } from './types'
import {
  describeStageTrigger,
  humanizeEvent,
  type DetectedPageStat,
  type OfferEventDetail,
} from './offerWorkflowUtils'

export interface NeuralStageInput {
  stage: {
    id: string
    nome: string
    cor: string
    icone: string
    event_name: string
    url_match?: string | null
    is_conversao: boolean
  }
  reachedCount: number
  currentCount: number
  advanceRate: number
  dropoffCount: number
  dropoffRate: number
  overallRate: number
}

export interface NeuralSessionInput {
  id: string
  ad_id: string | null
  current_stage_id: string | null
  last_seen_at: string
  lead_nome: string | null
  visitor_id: string
}

export interface NeuralTransitionEvent extends OfferEventDetail {
  id: string
  event_name: string
  stage_id: string | null
  ad_id?: string | null
  created_at: string
  session_id: string
}

interface NeuralFunnelCanvasProps {
  realtimeLive: boolean
  nowMs: number
  currency?: string
  stageMetrics: NeuralStageInput[]
  sessions: NeuralSessionInput[]
  catalogAds: MetaAdCatalogItem[]
  recentEvents: NeuralTransitionEvent[]
  detectedPages: DetectedPageStat[]
  iconMap: Record<string, React.ComponentType<{ className?: string }>>
  selectedStageId: string | null
  selectedAdId: string | null
  onSelectStage: (stageId: string | null) => void
  onSelectAd: (adId: string | null) => void
  onInspectAd: (ad: MetaAdCatalogItem) => void
  onAddPageAsStage?: (page: DetectedPageStat) => void
  onOpenWorkflowEditor?: () => void
  onActivatePixelForAd?: (ad: MetaAdCatalogItem) => void
  isPreviewOnly?: boolean
}

const LIVE_WINDOW_MS = 90_000

function formatRelativeTime(iso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000))
  if (diffSec < 10) return 'agora'
  if (diffSec < 60) return `há ${diffSec}s`
  const min = Math.floor(diffSec / 60)
  if (min < 60) return `há ${min}m`
  const hrs = Math.floor(min / 60)
  return `há ${hrs}h`
}

export function NeuralFunnelCanvas({
  realtimeLive,
  nowMs,
  currency = 'BRL',
  stageMetrics,
  sessions,
  catalogAds,
  recentEvents,
  detectedPages,
  iconMap,
  selectedStageId,
  selectedAdId,
  onSelectStage,
  onSelectAd,
  onInspectAd,
  onAddPageAsStage,
  onOpenWorkflowEditor,
  onActivatePixelForAd,
  isPreviewOnly = false,
}: NeuralFunnelCanvasProps) {
  const { liveByStage, totalLiveVisitors, mappedPaths, stageNameById } = useMemo(() => {
    const stageCounts = new Map<string, number>()
    let total = 0

    for (const s of sessions) {
      const seenMs = new Date(s.last_seen_at).getTime()
      if (!Number.isFinite(seenMs) || nowMs - seenMs > LIVE_WINDOW_MS) continue
      total += 1
      if (s.current_stage_id) {
        stageCounts.set(s.current_stage_id, (stageCounts.get(s.current_stage_id) || 0) + 1)
      }
    }

    const mapped = new Set<string>()
    const names = new Map<string, string>()
    for (const m of stageMetrics) {
      names.set(m.stage.id, m.stage.nome)
      const rules = String(m.stage.url_match || '')
        .split(',')
        .map((r) => r.trim().toLowerCase().replace(/\/+$/, '') || '')
        .filter(Boolean)
      for (const r of rules) mapped.add(r)
    }

    return {
      liveByStage: stageCounts,
      totalLiveVisitors: total,
      mappedPaths: mapped,
      stageNameById: names,
    }
  }, [sessions, nowMs, stageMetrics])

  const displayedAds = useMemo(() => {
    const active = catalogAds.filter((a) => a.ad_status === 'ACTIVE')
    return (active.length > 0 ? active : catalogAds).slice(0, 4)
  }, [catalogAds])

  const hasFilters = Boolean(selectedStageId || selectedAdId)

  return (
    <div data-tour-focus="ofertas-neural" className="space-y-4">
      <FintechCard padding="p-5" className="space-y-4">
        {/* Clean Minimalist Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Fluxo de conversão em tempo real
              </h2>
              <StatusBadge
                tone={totalLiveVisitors > 0 ? 'success' : realtimeLive ? 'info' : 'neutral'}
                dot
              >
                {totalLiveVisitors > 0
                  ? `${totalLiveVisitors} ao vivo agora`
                  : realtimeLive
                    ? 'Tempo real conectado'
                    : 'Reconectando'}
              </StatusBadge>
            </div>
            <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
              Acompanhe onde cada visitante entra, avança ou para. Clique em uma etapa para filtrar a lista abaixo.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasFilters && (
              <FintechButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  onSelectStage(null)
                  onSelectAd(null)
                }}
              >
                <X className="w-3.5 h-3.5" />
                Limpar filtro
              </FintechButton>
            )}
            {onOpenWorkflowEditor && !isPreviewOnly && (
              <FintechButton variant="secondary" size="sm" onClick={onOpenWorkflowEditor}>
                Configurar fluxo
                <ChevronRight className="w-3.5 h-3.5" />
              </FintechButton>
            )}
          </div>
        </div>

        {/* Active Meta Ads Strip (compact chips instead of tall extra column) */}
        {displayedAds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <span className="text-[11px] font-medium text-[var(--crm-text-subtle)] mr-1">
              Origem Meta Ads:
            </span>
            {displayedAds.map((ad) => {
              const isSelected = selectedAdId === ad.ad_id
              return (
                <div
                  key={ad.ad_id}
                  onClick={() => onSelectAd(isSelected ? null : ad.ad_id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[var(--crm-text)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]'
                      : 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      ad.ad_status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-zinc-400'
                    }`}
                  />
                  <span className="font-medium max-w-[160px] truncate">{ad.ad_name}</span>
                  <span className="tabular-nums opacity-70">
                    {formatAdMoney(ad.insights?.spend || 0, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onInspectAd(ad)
                    }}
                    className="underline opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    detalhes
                  </button>
                  {isPreviewOnly && onActivatePixelForAd && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onActivatePixelForAd(ad)
                      }}
                      className="font-semibold text-[var(--crm-accent)] cursor-pointer"
                    >
                      ativar
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Compact Connected Workflow Grid — ZERO horizontal scrollbar on desktop */}
        <div
          className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/35 p-4"
          style={{
            backgroundImage:
              'radial-gradient(var(--crm-border-strong) 0.7px, transparent 0.7px)',
            backgroundSize: '18px 18px',
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-row lg:items-stretch gap-3 lg:gap-1.5">
            {stageMetrics.map((item, idx) => {
              const Icon = iconMap[item.stage.icone] || Eye
              const selected = selectedStageId === item.stage.id
              const liveCount = liveByStage.get(item.stage.id) || 0
              const prevReached = idx > 0 ? stageMetrics[idx - 1].reachedCount : 0
              const flowActive = item.reachedCount > 0 || liveCount > 0
              const triggerHint = describeStageTrigger(item.stage)

              return (
                <React.Fragment key={item.stage.id}>
                  {idx > 0 && (
                    <div className="hidden lg:flex flex-col items-center justify-center shrink-0 w-9 select-none">
                      {prevReached > 0 ? (
                        <span className="text-[10px] font-semibold tabular-nums text-[var(--crm-success-text)] mb-1">
                          {item.advanceRate}%
                        </span>
                      ) : (
                        <span className="text-[10px] text-transparent mb-1">0%</span>
                      )}
                      <div className="w-full flex items-center">
                        <div
                          className={`h-[1.5px] flex-1 ${
                            flowActive ? 'bg-emerald-500/70' : 'bg-[var(--crm-border-strong)]'
                          }`}
                        />
                        <ArrowRight
                          className={`w-3.5 h-3.5 -ml-1.5 shrink-0 ${
                            flowActive ? 'text-emerald-500' : 'text-[var(--crm-text-subtle)]'
                          }`}
                        />
                      </div>
                      {prevReached > 0 ? (
                        <span className="text-[9.5px] tabular-nums text-[var(--crm-text-subtle)] mt-1">
                          -{item.dropoffRate}%
                        </span>
                      ) : (
                        <span className="text-[9.5px] text-transparent mt-1">-</span>
                      )}
                    </div>
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ y: -1 }}
                    transition={{ duration: 0.14 }}
                    onClick={() => onSelectStage(selected ? null : item.stage.id)}
                    className={`relative flex-1 min-w-0 text-left rounded-xl border p-3.5 transition-all cursor-pointer bg-[var(--crm-surface)] ${
                      selected
                        ? 'border-[var(--crm-text)] ring-1 ring-[var(--crm-text)]/20 shadow-sm'
                        : liveCount > 0
                          ? 'border-emerald-500/60 shadow-sm'
                          : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                    }`}
                  >
                    {/* Node Header */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--crm-text-subtle)]">
                        <span className="w-5 h-5 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[10px] font-semibold tabular-nums text-[var(--crm-text)]">
                          {idx + 1}
                        </span>
                        <Icon className="w-3.5 h-3.5" />
                      </span>

                      {liveCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {liveCount} aqui
                        </span>
                      ) : item.stage.is_conversao ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--crm-success-text)]">
                          <CheckCircle2 className="w-3 h-3" />
                          Meta
                        </span>
                      ) : null}
                    </div>

                    {/* Title + Plain-Language Trigger */}
                    <p className="text-[13px] font-semibold text-[var(--crm-text)] leading-snug truncate">
                      {item.stage.nome}
                    </p>
                    <p
                      title={triggerHint}
                      className="text-[10.5px] text-[var(--crm-text-subtle)] truncate mt-0.5"
                    >
                      {triggerHint}
                    </p>

                    {/* Count + Progress */}
                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <span className="text-[22px] font-semibold leading-none tabular-nums text-[var(--crm-text)]">
                        {item.reachedCount.toLocaleString('pt-BR')}
                      </span>
                      <span className="text-[10.5px] text-[var(--crm-text-muted)] tabular-nums">
                        {item.overallRate}% do total
                      </span>
                    </div>

                    <div className="mt-2 h-1 w-full rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          item.stage.is_conversao ? 'bg-emerald-500' : 'bg-[var(--crm-text)]'
                        }`}
                        style={{ width: `${Math.min(100, item.overallRate)}%` }}
                      />
                    </div>

                    <p className="mt-2 text-[10.5px] text-[var(--crm-text-subtle)] tabular-nums">
                      {item.currentCount === 1
                        ? '1 pessoa parou aqui'
                        : `${item.currentCount} pessoas pararam aqui`}
                    </p>
                  </motion.button>
                </React.Fragment>
              )
            })}
          </div>
        </div>

        {/* Auto-Detected Real Pages Panel — works on ANY website even with zero setup */}
        {!isPreviewOnly && detectedPages.length > 0 && (
          <div className="pt-2 border-t border-[var(--crm-border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                <p className="text-[12px] font-semibold text-[var(--crm-text)]">
                  Páginas detectadas automaticamente no seu site
                </p>
              </div>
              <span className="text-[11px] text-[var(--crm-text-subtle)]">
                Funciona mesmo em sites institucionais sem eventos customizados
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {detectedPages.slice(0, 6).map((pg) => {
                const isAlreadyMapped =
                  mappedPaths.has(pg.path.toLowerCase().replace(/\/+$/, '') || '/') ||
                  Array.from(mappedPaths).some((r) => r !== '/' && pg.path.toLowerCase().includes(r))
                return (
                  <div
                    key={pg.path}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 px-3 py-2 text-[12px]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {pg.liveVisitors > 0 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        )}
                        <p className="font-medium text-[var(--crm-text)] truncate">{pg.label}</p>
                      </div>
                      <p className="text-[10.5px] text-[var(--crm-text-subtle)] truncate tabular-nums">
                        {pg.path} · {pg.uniqueVisitors} {pg.uniqueVisitors === 1 ? 'visitante' : 'visitantes'}
                        {pg.maxScrollAvg > 0 ? ` · ${pg.maxScrollAvg}% rolagem` : ''}
                      </p>
                    </div>
                    {isAlreadyMapped ? (
                      <span className="text-[10px] font-medium text-[var(--crm-success-text)] shrink-0">
                        No fluxo
                      </span>
                    ) : onAddPageAsStage ? (
                      <button
                        type="button"
                        onClick={() => onAddPageAsStage(pg)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] px-2 py-1 text-[10.5px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        Adicionar
                      </button>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Human-Readable Structured Activity Cards */}
        {!isPreviewOnly && (
          <div className="pt-3 border-t border-[var(--crm-border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-semibold text-[var(--crm-text)] inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Atividade recente
              </p>
              <span className="text-[10.5px] text-[var(--crm-text-subtle)]">
                Coletada somente após aceite de cookies e termos
              </span>
            </div>
            {recentEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--crm-border)] bg-[var(--crm-surface-2)]/30 px-4 py-5 text-center text-[12px] text-[var(--crm-text-muted)]">
                Aguardando a primeira visita com consentimento de cookies e termos aceito no site.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {recentEvents.slice(0, 8).map((ev) => {
                  const stName = ev.stage_id ? stageNameById.get(ev.stage_id) : null
                  const title = stName || humanizeEvent(ev.event_name, ev.page_url, ev.properties)
                  const rawPath =
                    typeof ev.properties?.page_path === 'string' && ev.properties.page_path.trim()
                      ? ev.properties.page_path.trim()
                      : ev.page_url
                        ? (() => {
                            try {
                              return new URL(ev.page_url).pathname || '/'
                            } catch {
                              return ev.page_url
                            }
                          })()
                        : '/'

                  const evKey = String(ev.event_name || '').toLowerCase()
                  const EvIcon =
                    evKey === 'cta_click'
                      ? MousePointerClick
                      : evKey === 'scroll_depth'
                        ? ArrowDown
                        : evKey === 'page_exit'
                          ? Clock
                          : evKey === 'lead_form' || evKey === 'form_submit'
                            ? FileText
                            : evKey === 'purchase'
                              ? CheckCircle2
                              : Eye

                  const subtitle =
                    evKey === 'cta_click'
                      ? `Clique registrado em ${rawPath}`
                      : evKey === 'scroll_depth'
                        ? `Engajamento de leitura em ${rawPath}`
                        : evKey === 'page_exit'
                          ? `Tempo de permanência em ${rawPath}`
                          : evKey === 'lead_form' || evKey === 'form_submit'
                            ? `Formulário enviado em ${rawPath}`
                            : evKey === 'purchase'
                              ? `Conversão concluída em ${rawPath}`
                              : `Visualização de página (${rawPath})`

                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)] px-3.5 py-2.5 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] shrink-0">
                          <EvIcon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-medium text-[var(--crm-text)] truncate">
                            {title}
                          </p>
                          <p className="text-[11px] text-[var(--crm-text-subtle)] truncate">
                            {subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10.5px] font-medium text-[var(--crm-text-subtle)] tabular-nums shrink-0">
                        {formatRelativeTime(ev.created_at, nowMs)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </FintechCard>
    </div>
  )
}
