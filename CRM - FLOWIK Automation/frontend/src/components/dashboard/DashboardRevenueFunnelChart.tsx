import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { FintechCard } from '@/components/ui/fintech'
import { useTheme } from '@/contexts/ThemeContext'
import { formatBrl } from '@/lib/dashboard-helpers'

export interface FunnelStageDatum {
  id: string
  nome: string
  cor: string
  tipo?: string | null
  leads: number
  qualificados: number
  quentes: number
  iaAtiva: number
  valor: number
}

interface FunnelChartPoint extends FunnelStageDatum {
  shortName: string
  pct: number
  alcance: number
  alcanceIa: number
  valorAcumulado: number
  dotColor: string
}

function formatStageAxisLabel(name: string): string {
  const clean = name.trim()
  if (clean.length <= 15) return clean
  return `${clean.slice(0, 14)}…`
}

/**
 * Interpolates a horizontal color stop along blue (#3B82F6) -> cyan (#38BDF8) -> lime (#4ADE80)
 * so every vertex dot matches the horizontal gradient stroke like the reference chart.
 */
function pickVertexColor(index: number, total: number, isDark: boolean): string {
  const palette = isDark
    ? ['#60A5FA', '#3B82F6', '#38BDF8', '#22D3EE', '#6EE75F']
    : ['#2563EB', '#2563EB', '#0284C7', '#06B6D4', '#16A34A']
  if (total <= 1) return palette[palette.length - 1]
  const ratio = index / (total - 1)
  const idx = Math.min(palette.length - 1, Math.round(ratio * (palette.length - 1)))
  return palette[idx]
}

function isLostStage(stage: FunnelStageDatum): boolean {
  const t = (stage.tipo || '').toLowerCase()
  if (t === 'perdido') return true
  return /perdid|lost|cancelad/i.test(stage.nome)
}

function RevenueTooltip({
  active,
  payload,
  totalLeads,
}: {
  active?: boolean
  payload?: Array<{ payload: FunnelChartPoint }>
  totalLeads: number
}) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0].payload
  return (
    <div className="rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl text-[12px] space-y-1.5 min-w-[205px]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: item.cor }}
          />
          {item.nome}
        </span>
        <span className="text-[11px] font-semibold tabular-nums text-[var(--crm-text-muted)]">
          {totalLeads > 0 ? `${Math.round((item.alcance / totalLeads) * 100)}% avanço` : '0%'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          Alcance acumulado
        </span>
        <span className="font-semibold text-[var(--crm-text)]">{item.alcance}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
          Com IA ativa
        </span>
        <span className="font-semibold text-[var(--crm-text)]">{item.alcanceIa}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />
          Parados na etapa
        </span>
        <span className="font-semibold text-[var(--crm-text)]">{item.leads}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums pt-1 border-t border-[var(--crm-border)]/70">
        <span className="text-[var(--crm-text-muted)]">Valor estimado</span>
        <span className="font-semibold text-[var(--crm-text)]">{formatBrl(item.valor)}</span>
      </div>
    </div>
  )
}

export function DashboardRevenueFunnelChart({
  stages,
  totalLeads,
  totalValue,
}: {
  stages: FunnelStageDatum[]
  totalLeads: number
  totalValue: number
}) {
  const { theme } = useTheme()
  const prefersReducedMotion = useReducedMotion()
  const isDark = theme === 'dark'

  const { chartData, allStageSummary, maxY, totalIaAtiva, conversionRate } = useMemo(() => {
    const activeStages = stages.filter((s) => !isLostStage(s))
    const progression = activeStages.length >= 2 ? activeStages : stages

    // Compute cumulative reach backward: anyone in stage i passed through stages 0..i
    const suffixLeads = new Array<number>(progression.length).fill(0)
    const suffixIa = new Array<number>(progression.length).fill(0)
    const suffixVal = new Array<number>(progression.length).fill(0)

    for (let i = progression.length - 1; i >= 0; i--) {
      const nextL = i < progression.length - 1 ? suffixLeads[i + 1] : 0
      const nextIa = i < progression.length - 1 ? suffixIa[i + 1] : 0
      const nextVal = i < progression.length - 1 ? suffixVal[i + 1] : 0
      suffixLeads[i] = progression[i].leads + nextL
      suffixIa[i] = progression[i].iaAtiva + nextIa
      suffixVal[i] = progression[i].valor + nextVal
    }

    const built: FunnelChartPoint[] = progression.map((s, idx) => ({
      ...s,
      shortName: formatStageAxisLabel(s.nome),
      pct: totalLeads > 0 ? Math.round((s.leads / totalLeads) * 100) : 0,
      alcance: suffixLeads[idx],
      alcanceIa: suffixIa[idx],
      valorAcumulado: suffixVal[idx],
      dotColor: pickVertexColor(idx, progression.length, isDark),
    }))

    const peak = Math.max(
      1,
      ...built.map((b) => Math.max(b.alcance, b.alcanceIa, b.leads))
    )

    const summary = stages.map((s) => ({
      ...s,
      pct: totalLeads > 0 ? Math.round((s.leads / totalLeads) * 100) : 0,
    }))

    const finalStage = built[built.length - 1]
    const conv =
      totalLeads > 0 && finalStage
        ? Math.round((finalStage.alcance / totalLeads) * 100)
        : 0

    return {
      chartData: built,
      allStageSummary: summary,
      maxY: peak,
      totalIaAtiva: stages.reduce((sum, s) => sum + s.iaAtiva, 0),
      conversionRate: conv,
    }
  }, [stages, totalLeads, isDark])

  const calloutLabel = useMemo(() => {
    if (totalValue > 0) {
      if (totalValue >= 1000) {
        return `R$ ${(totalValue / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
      }
      return formatBrl(totalValue)
    }
    return `${conversionRate}%`
  }, [totalValue, conversionRate])

  const lastIdx = chartData.length - 1
  const accentGreen = isDark ? '#6EE75F' : '#16A34A'
  const accentBlue = isDark ? '#5B8CFF' : '#2563EB'
  const accentCyan = isDark ? '#38BDF8' : '#0284C7'
  const axisColor = isDark ? '#8B95A7' : '#64748B'
  const gridColor = isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.07)'
  const plotBg = isDark ? 'bg-[#0C1018]/80' : 'bg-slate-50/75'
  const fadeOverlayClass = isDark
    ? 'bg-gradient-to-t from-[#0C1018] via-[#0C1018]/35 to-transparent'
    : 'bg-gradient-to-t from-slate-50 via-slate-50/35 to-transparent'
  const cardEase = [0.22, 1, 0.36, 1] as const

  const renderGlowingDot =
    (series: 'alcance' | 'ia' | 'leads') =>
    (props: { cx?: number; cy?: number; index?: number; payload?: FunnelChartPoint }) => {
      const cx = props.cx
      const cy = props.cy
      const idx = props.index ?? 0
      if (cx == null || cy == null) return <g key={`${series}-empty-${idx}`} />

      const baseColor =
        series === 'alcance'
          ? props.payload?.dotColor || accentBlue
          : series === 'ia'
            ? accentGreen
            : accentCyan
      const r = series === 'alcance' ? (idx === lastIdx ? 5.5 : 4.5) : 3.8
      const haloR = series === 'alcance' ? r + 4.5 : r + 3

      return (
        <g key={`${series}-dot-${idx}`}>
          <circle cx={cx} cy={cy} r={haloR} fill={baseColor} fillOpacity={isDark ? 0.2 : 0.16} />
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill={idx === 0 && series === 'leads' ? (isDark ? '#E2E8F0' : '#FFFFFF') : baseColor}
            stroke={idx === 0 && series === 'leads' ? baseColor : isDark ? '#0B0F19' : '#FFFFFF'}
            strokeWidth={1.3}
          />
          {series === 'alcance' && idx === lastIdx && (
            <text
              x={cx + 12}
              y={cy + 4}
              fill={accentGreen}
              fontSize={12}
              fontWeight={700}
              className="tabular-nums select-none"
            >
              {`→ ${calloutLabel}`}
            </text>
          )}
        </g>
      )
    }

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: 0.28, ease: cardEase }}
    >
      <FintechCard className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">
              Distribuição do funil
            </h2>
            <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] tabular-nums">
              Progressão de etapas · {totalLeads} {totalLeads === 1 ? 'lead' : 'leads'} ·{' '}
              {formatBrl(totalValue)} em oportunidades
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-medium text-[var(--crm-text-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentBlue }} />
                Alcance ({totalLeads})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentGreen }} />
                IA ativa ({totalIaAtiva})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accentCyan }} />
                Na etapa
              </span>
            </div>

            <Link
              to="/contatos"
              className="text-[13px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors inline-flex items-center gap-1"
            >
              <span>Gerenciar funil</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[var(--crm-text-muted)]">
            Nenhuma etapa configurada ainda.
          </div>
        ) : (
          <>
            <div className={`relative h-[265px] w-full rounded-xl border border-[var(--crm-border)]/70 ${plotBg} px-2 pt-3 pb-1`}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 18, right: 64, left: -14, bottom: 8 }}
                >
                  <defs>
                    {/* Horizontal left-to-right gradient stroke matching reference (Blue -> Cyan -> Lime) */}
                    <linearGradient id="revStrokeMain" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor={isDark ? '#4F8BFF' : '#2563EB'} />
                      <stop offset="52%" stopColor={isDark ? '#38BDF8' : '#0284C7'} />
                      <stop offset="100%" stopColor={isDark ? '#6EE75F' : '#16A34A'} />
                    </linearGradient>

                    <linearGradient id="revStrokeIa" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor={isDark ? '#38BDF8' : '#0EA5E9'} />
                      <stop offset="100%" stopColor={isDark ? '#4ADE80' : '#16A34A'} />
                    </linearGradient>

                    {/* Horizontal multi-hue area fill fading gently toward bottom */}
                    <linearGradient id="revFillHorizontal" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity={isDark ? 0.34 : 0.24} />
                      <stop offset="50%" stopColor="#0EA5E9" stopOpacity={isDark ? 0.24 : 0.16} />
                      <stop offset="100%" stopColor="#22C55E" stopOpacity={isDark ? 0.3 : 0.22} />
                    </linearGradient>

                    <linearGradient id="revFillSecondary" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity={isDark ? 0.16 : 0.1} />
                      <stop offset="55%" stopColor="#22D3EE" stopOpacity={isDark ? 0.14 : 0.09} />
                      <stop offset="100%" stopColor="#4ADE80" stopOpacity={isDark ? 0.16 : 0.1} />
                    </linearGradient>

                    <linearGradient id="revFillLeads" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity={isDark ? 0.22 : 0.14} />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid stroke={gridColor} strokeWidth={1} vertical horizontal />

                  <XAxis
                    dataKey="shortName"
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    tick={{ fill: axisColor, fontSize: 11.5 }}
                    dy={10}
                  />

                  <YAxis
                    allowDecimals={false}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    domain={[0, Math.ceil(maxY * 1.25)]}
                    tick={{ fill: axisColor, fontSize: 11.5 }}
                  />

                  <Tooltip
                    content={<RevenueTooltip totalLeads={totalLeads} />}
                    cursor={{
                      stroke: isDark ? 'rgba(96,165,250,0.4)' : 'rgba(37,99,235,0.28)',
                      strokeWidth: 1,
                    }}
                  />

                  {/* Layer 1: Alcance acumulado (top ribbon with horizontal blue->cyan->green gradient fill) */}
                  <Area
                    type="monotone"
                    dataKey="alcance"
                    name="Alcance acumulado"
                    stroke="url(#revStrokeMain)"
                    strokeWidth={2.25}
                    strokeLinejoin="round"
                    fill="url(#revFillHorizontal)"
                    dot={renderGlowingDot('alcance')}
                    activeDot={{ r: 7, fill: accentGreen, stroke: isDark ? '#0B0F19' : '#FFFFFF', strokeWidth: 2 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={650}
                  />

                  {/* Layer 2: Alcance com IA ativa */}
                  <Area
                    type="monotone"
                    dataKey="alcanceIa"
                    name="IA ativa"
                    stroke="url(#revStrokeIa)"
                    strokeWidth={1.8}
                    strokeLinejoin="round"
                    fill="url(#revFillSecondary)"
                    dot={renderGlowingDot('ia')}
                    activeDot={{ r: 6, fill: accentGreen, stroke: isDark ? '#0B0F19' : '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={750}
                  />

                  {/* Layer 3: Leads atualmente na etapa */}
                  <Area
                    type="monotone"
                    dataKey="leads"
                    name="Na etapa"
                    stroke={accentCyan}
                    strokeWidth={1.9}
                    strokeLinejoin="round"
                    fill="url(#revFillLeads)"
                    dot={renderGlowingDot('leads')}
                    activeDot={{ r: 6, fill: accentCyan, stroke: isDark ? '#0B0F19' : '#FFFFFF', strokeWidth: 1.5 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={850}
                  />
                </AreaChart>
              </ResponsiveContainer>
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-3 bottom-[34px] h-8 ${fadeOverlayClass}`}
              />
            </div>

            {/* Clean flat stage breakdown pills (includes Perdido) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
              {allStageSummary.map((stage) => (
                <Link
                  key={stage.id}
                  to="/contatos"
                  className="group rounded-xl bg-[var(--crm-surface-2)]/55 hover:bg-[var(--crm-surface-2)] px-3 py-2 transition-colors min-w-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: stage.cor }}
                    />
                    <span className="text-[11.5px] font-medium text-[var(--crm-text-muted)] group-hover:text-[var(--crm-text)] truncate">
                      {stage.nome}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-1 tabular-nums">
                    <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                      {stage.leads}{' '}
                      <span className="text-[11px] font-normal text-[var(--crm-text-muted)]">
                        ({stage.pct}%)
                      </span>
                    </span>
                    <span className="text-[10.5px] font-medium text-[var(--crm-text-subtle)] truncate">
                      {formatBrl(stage.valor)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </FintechCard>
    </motion.div>
  )
}
