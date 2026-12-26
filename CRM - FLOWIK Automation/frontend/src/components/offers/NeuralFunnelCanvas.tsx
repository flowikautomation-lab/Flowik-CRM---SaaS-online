import React, { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Eye,
  Info,
  Radio,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { formatAdMoney, type MetaAdCatalogItem } from './types'

export interface NeuralStageInput {
  stage: {
    id: string
    nome: string
    cor: string
    icone: string
    event_name: string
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

export interface NeuralTransitionEvent {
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
  iconMap: Record<string, React.ComponentType<{ className?: string }>>
  selectedStageId: string | null
  selectedAdId: string | null
  onSelectStage: (stageId: string | null) => void
  onSelectAd: (adId: string | null) => void
  onInspectAd: (ad: MetaAdCatalogItem) => void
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

function NeuralConnector({
  active,
  advanceRate,
  dropoffRate,
  hasData,
  color,
}: {
  active: boolean
  advanceRate?: number
  dropoffRate?: number
  hasData?: boolean
  color: string
}) {
  return (
    <div className="flex flex-col items-center justify-center shrink-0 w-[68px] sm:w-[78px] select-none">
      {hasData && advanceRate !== undefined && dropoffRate !== undefined && (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--crm-success-text)] tabular-nums mb-1">
          <TrendingUp className="w-2.5 h-2.5" />
          {advanceRate}%
        </span>
      )}
      <div className="relative w-full h-7 flex items-center">
        <svg viewBox="0 0 76 28" className="w-full h-7 overflow-visible" aria-hidden="true">
          <path
            d="M 2 14 C 24 14, 52 14, 74 14"
            fill="none"
            stroke="var(--crm-border-strong)"
            strokeWidth={active ? 2 : 1.5}
            strokeDasharray={active ? undefined : '4 4'}
            strokeOpacity={active ? 0.55 : 0.45}
          />
          {active && (
            <>
              <motion.path
                d="M 2 14 C 24 14, 52 14, 74 14"
                fill="none"
                stroke={color}
                strokeWidth={2}
                strokeOpacity={0.65}
                strokeDasharray="10 22"
                initial={{ strokeDashoffset: 32 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
              />
              <motion.circle
                cy={14}
                r={3.2}
                fill={color}
                initial={{ cx: 4, opacity: 0.2 }}
                animate={{ cx: 72, opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              />
            </>
          )}
          <circle cx={2} cy={14} r={2.5} fill={active ? color : 'var(--crm-border-strong)'} />
          <polygon
            points="70,10 76,14 70,18"
            fill={active ? color : 'var(--crm-border-strong)'}
          />
        </svg>
      </div>
      {hasData && dropoffRate !== undefined ? (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--crm-danger-text)] tabular-nums mt-1">
          <TrendingDown className="w-2.5 h-2.5" />
          -{dropoffRate}%
        </span>
      ) : (
        <span className="text-[10px] text-[var(--crm-text-subtle)] mt-1">—</span>
      )}
    </div>
  )
}

export function NeuralFunnelCanvas({
  realtimeLive,
  nowMs,
  currency = 'BRL',
  stageMetrics,
  sessions,
  catalogAds,
  recentEvents,
  iconMap,
  selectedStageId,
  selectedAdId,
  onSelectStage,
  onSelectAd,
  onInspectAd,
  onActivatePixelForAd,
  isPreviewOnly = false,
}: NeuralFunnelCanvasProps) {
  const { liveByStage, liveByAd, totalLiveVisitors, stageNameById, adNameById } = useMemo(() => {
    const stageCounts = new Map<string, number>()
    const adCounts = new Map<string, number>()
    let total = 0

    for (const s of sessions) {
      const seenMs = new Date(s.last_seen_at).getTime()
      if (!Number.isFinite(seenMs) || nowMs - seenMs > LIVE_WINDOW_MS) continue
      total += 1
      if (s.current_stage_id) {
        stageCounts.set(s.current_stage_id, (stageCounts.get(s.current_stage_id) || 0) + 1)
      }
      if (s.ad_id) {
        adCounts.set(s.ad_id, (adCounts.get(s.ad_id) || 0) + 1)
      }
    }

    const sNames = new Map<string, string>()
    for (const m of stageMetrics) sNames.set(m.stage.id, m.stage.nome)
    const aNames = new Map<string, string>()
    for (const a of catalogAds) aNames.set(a.ad_id, a.ad_name)

    return {
      liveByStage: stageCounts,
      liveByAd: adCounts,
      totalLiveVisitors: total,
      stageNameById: sNames,
      adNameById: aNames,
    }
  }, [sessions, nowMs, stageMetrics, catalogAds])

  const displayedAds = useMemo(() => {
    const active = catalogAds.filter((a) => a.ad_status === 'ACTIVE')
    return (active.length > 0 ? active : catalogAds).slice(0, 6)
  }, [catalogAds])

  const hasFilters = Boolean(selectedStageId || selectedAdId)

  return (
    <div data-tour-focus="ofertas-neural">
      <FintechCard className="space-y-5 overflow-hidden">
      {/* Header with Live Presence Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Linha do Tempo Neural ao Vivo
            </h2>
            <StatusBadge tone={totalLiveVisitors > 0 ? 'success' : realtimeLive ? 'info' : 'neutral'} dot>
              {totalLiveVisitors > 0
                ? `${totalLiveVisitors} visitante(s) ao vivo agora`
                : realtimeLive
                  ? 'Monitorando em tempo real'
                  : 'Conectando WebSocket'}
            </StatusBadge>
          </div>
          <p className="text-[12px] text-[var(--crm-text-muted)]">
            Clique em um anúncio para ver o público e otimizar ou clique em uma etapa para filtrar os leads abaixo.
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
              Limpar filtros
            </FintechButton>
          )}
        </div>
      </div>

      {/* Neural Node Graph (Horizontal Scroll on Smaller Screens) */}
      <div className="relative rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-4 sm:p-5 overflow-x-auto">
        <div className="flex items-center min-w-max">
          {/* Origin Column: Synced Active Meta Ads */}
          {displayedAds.length > 0 && (
            <>
              <div className="flex flex-col gap-2.5 w-[236px] shrink-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--crm-text-subtle)] px-1 flex items-center gap-1.5">
                  <BarChart3 className="w-3 h-3 text-[#1877F2]" />
                  Anúncios ativos ({displayedAds.length})
                </p>
                {displayedAds.map((ad) => {
                  const liveCount = liveByAd.get(ad.ad_id) || 0
                  const isSelected = selectedAdId === ad.ad_id
                  const isActive = ad.ad_status === 'ACTIVE'
                  return (
                    <div
                      key={ad.ad_id}
                      onClick={() => onSelectAd(isSelected ? null : ad.ad_id)}
                      className={`group rounded-xl border p-3 bg-[var(--crm-surface)] transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[var(--crm-accent)] ring-1 ring-[var(--crm-accent)]/35'
                          : liveCount > 0
                            ? 'border-[var(--crm-success)]/60'
                            : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isActive ? 'bg-[var(--crm-success)]' : 'bg-[var(--crm-text-subtle)]'
                            } ${liveCount > 0 ? 'animate-pulse' : ''}`}
                          />
                          <p className="text-[12px] font-semibold text-[var(--crm-text)] truncate">
                            {ad.ad_name}
                          </p>
                        </div>
                        <button
                          type="button"
                          title="Ver público, copy e otimização"
                          onClick={(e) => {
                            e.stopPropagation()
                            onInspectAd(ad)
                          }}
                          className="p-1 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer shrink-0"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-[var(--crm-text-muted)] truncate mt-0.5">
                        {ad.campaign_name}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                        <span className="tabular-nums text-[var(--crm-text-subtle)]">
                          {formatAdMoney(ad.insights?.spend || 0, currency)} ·{' '}
                          {ad.insights?.clicks || 0} cliques
                        </span>
                        {liveCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] font-semibold tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--crm-success)] animate-ping" />
                            {liveCount}
                          </span>
                        )}
                      </div>
                      {isPreviewOnly && onActivatePixelForAd && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onActivatePixelForAd(ad)
                          }}
                          className="mt-2 w-full h-7 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] text-[11px] font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          Ativar Pixel nesta oferta
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>

              <NeuralConnector
                active={totalLiveVisitors > 0 || sessions.length > 0}
                color="#1877F2"
              />
            </>
          )}

          {/* Funnel Stage Nodes */}
          {stageMetrics.map((item, idx) => {
            const Icon = iconMap[item.stage.icone] || Eye
            const selected = selectedStageId === item.stage.id
            const liveCount = liveByStage.get(item.stage.id) || 0
            const prevReached = idx > 0 ? stageMetrics[idx - 1].reachedCount : 0
            const flowActive = item.reachedCount > 0 || liveCount > 0

            return (
              <React.Fragment key={item.stage.id}>
                {idx > 0 && (
                  <NeuralConnector
                    active={flowActive}
                    hasData={prevReached > 0}
                    advanceRate={item.advanceRate}
                    dropoffRate={item.dropoffRate}
                    color={item.stage.cor}
                  />
                )}

                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => onSelectStage(selected ? null : item.stage.id)}
                  style={{ borderTopColor: item.stage.cor }}
                  className={`relative w-[192px] shrink-0 text-left rounded-xl border border-t-[3px] p-4 transition-all cursor-pointer bg-[var(--crm-surface)] ${
                    selected
                      ? 'border-[var(--crm-accent)] ring-1 ring-[var(--crm-accent)]/35'
                      : liveCount > 0
                        ? 'border-[var(--crm-success)]/60 shadow-sm'
                        : 'border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]'
                  }`}
                >
                  {liveCount > 0 && (
                    <motion.span
                      animate={{ opacity: [0.65, 1, 0.65] }}
                      transition={{ duration: 1.8, repeat: Infinity }}
                      className="absolute -top-2.5 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--crm-success)] text-white text-[10px] font-semibold tabular-nums shadow-sm"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      {liveCount} ao vivo
                    </motion.span>
                  )}

                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${item.stage.cor}1F`,
                        color: item.stage.cor,
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    {item.stage.is_conversao && (
                      <span className="text-[10px] font-semibold uppercase tracking-[0.04em] px-1.5 py-0.5 rounded bg-[var(--crm-success-soft)] text-[var(--crm-success-text)]">
                        Meta
                      </span>
                    )}
                  </div>

                  <p className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                    {item.stage.nome}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--crm-text-subtle)] truncate mt-0.5">
                    {item.stage.event_name}
                  </p>

                  <div className="mt-3 h-1.5 w-full rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, item.overallRate)}%`,
                        backgroundColor: item.stage.cor,
                      }}
                    />
                  </div>

                  <div className="mt-2.5 flex items-end justify-between gap-2">
                    <div>
                      <p className="text-[22px] leading-none font-semibold tabular-nums text-[var(--crm-text)]">
                        {item.reachedCount.toLocaleString('pt-BR')}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--crm-text-muted)] tabular-nums">
                        {item.overallRate}% do funil
                      </p>
                    </div>
                    <span
                      title="Visitantes estacionados nesta etapa"
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] tabular-nums"
                    >
                      <Radio className="w-3 h-3 text-[var(--crm-text-subtle)]" />
                      {item.currentCount}
                    </span>
                  </div>
                </motion.button>
              </React.Fragment>
            )
          })}
        </div>
      </div>

      {/* Live Transitions Ticker */}
      {!isPreviewOnly && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--crm-text-subtle)] inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" />
            Últimas transições em tempo real
          </p>
          {recentEvents.length === 0 ? (
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Aguardando transições ao vivo do Pixel da oferta.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {recentEvents.slice(0, 8).map((ev) => {
                const stName = ev.stage_id ? stageNameById.get(ev.stage_id) : null
                const adName = ev.ad_id ? adNameById.get(ev.ad_id) : null
                return (
                  <div
                    key={ev.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 px-2.5 py-1.5 text-[11px]"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--crm-success)] shrink-0" />
                    <span className="font-semibold text-[var(--crm-text)]">
                      {stName || ev.event_name}
                    </span>
                    {adName && (
                      <span className="text-[var(--crm-text-muted)] truncate max-w-[140px]">
                        via {adName}
                      </span>
                    )}
                    <span className="text-[var(--crm-text-subtle)] tabular-nums">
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
