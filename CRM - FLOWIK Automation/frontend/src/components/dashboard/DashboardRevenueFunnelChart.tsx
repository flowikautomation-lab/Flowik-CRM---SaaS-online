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
  leads: number
  qualificados: number
  quentes: number
  iaAtiva: number
  valor: number
}

function formatStageAxisLabel(name: string): string {
  const clean = name.trim()
  if (clean.length <= 15) return clean
  return `${clean.slice(0, 14)}…`
}

function RevenueTooltip({
  active,
  payload,
  totalLeads,
}: {
  active?: boolean
  payload?: Array<{
    payload: FunnelStageDatum & { pct: number; shortName: string }
  }>
  totalLeads: number
}) {
  if (!active || !payload || payload.length === 0) return null
  const item = payload[0].payload
  return (
    <div className="rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl text-[12px] space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--crm-border)] pb-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: item.cor }}
          />
          {item.nome}
        </span>
        <span className="text-[11px] font-semibold tabular-nums text-[var(--crm-text-muted)]">
          {totalLeads > 0 ? `${item.pct}%` : '0%'}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
          Leads
        </span>
        <span className="font-semibold text-[var(--crm-text)]">{item.leads}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
          Leads quentes
        </span>
        <span className="font-semibold text-[var(--crm-text)]">{item.quentes}</span>
      </div>
      <div className="flex items-center justify-between gap-4 tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#22D3EE]" />
          Valor estimado
        </span>
        <span className="font-semibold text-[var(--crm-text)]">
          {formatBrl(item.valor)}
        </span>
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

  const chartData = useMemo(
    () =>
      stages.map((s) => ({
        ...s,
        shortName: formatStageAxisLabel(s.nome),
        pct: totalLeads > 0 ? Math.round((s.leads / totalLeads) * 100) : 0,
      })),
    [stages, totalLeads]
  )

  const totalQuentes = useMemo(
    () => stages.reduce((sum, s) => sum + s.quentes, 0),
    [stages]
  )

  const maxLeads = useMemo(
    () => Math.max(1, ...stages.map((s) => Math.max(s.leads, s.quentes))),
    [stages]
  )

  const maxValor = useMemo(
    () => Math.max(0, ...stages.map((s) => s.valor)),
    [stages]
  )

  const calloutLabel = useMemo(() => {
    if (totalValue > 0) {
      if (totalValue >= 1000) {
        return `R$ ${(totalValue / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`
      }
      return formatBrl(totalValue)
    }
    const lastStage = chartData[chartData.length - 1]
    return lastStage ? `${lastStage.pct}%` : '0%'
  }, [chartData, totalValue])

  const lastIdx = chartData.length - 1
  const strokeBlue = isDark ? '#4F8BFF' : '#2563EB'
  const strokeCyan = isDark ? '#38BDF8' : '#0891B2'
  const strokeGreen = isDark ? '#6EE75F' : '#16A34A'
  const axisColor = isDark ? '#8B95A7' : '#64748B'
  const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'
  const dotBorder = isDark ? '#11131A' : '#FFFFFF'
  const cardEase = [0.22, 1, 0.36, 1] as const

  const renderEndArrowLabel = (props: {
    x?: number | string
    y?: number | string
    index?: number
  }) => {
    if (props.index !== lastIdx) return null
    const x = Number(props.x ?? 0)
    const y = Number(props.y ?? 0)
    return (
      <g transform={`translate(${x + 10}, ${y})`}>
        <text
          x={0}
          y={4}
          fill={strokeGreen}
          fontSize={12}
          fontWeight={700}
          className="tabular-nums select-none"
        >
          {`→ ${calloutLabel}`}
        </text>
      </g>
    )
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, delay: 0.28, ease: cardEase }}
    >
      <FintechCard className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">
              Distribuição do funil
            </h2>
            <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] tabular-nums">
              {stages.length} {stages.length === 1 ? 'etapa' : 'etapas'} · {totalLeads}{' '}
              {totalLeads === 1 ? 'lead' : 'leads'} · {formatBrl(totalValue)} em oportunidades
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-medium text-[var(--crm-text-muted)] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: strokeBlue }} />
                Leads ({totalLeads})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: strokeGreen }} />
                Quentes ({totalQuentes})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: strokeCyan }} />
                Valor estimado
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
            <div className="relative h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 20, right: 78, left: -10, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="funnelBlueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeBlue} stopOpacity={isDark ? 0.34 : 0.2} />
                      <stop offset="100%" stopColor={strokeBlue} stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="funnelCyanFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeCyan} stopOpacity={isDark ? 0.24 : 0.14} />
                      <stop offset="100%" stopColor={strokeCyan} stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="funnelGreenFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeGreen} stopOpacity={isDark ? 0.24 : 0.14} />
                      <stop offset="100%" stopColor={strokeGreen} stopOpacity={0.01} />
                    </linearGradient>
                    <filter id="funnelLineGlow" x="-10%" y="-20%" width="120%" height="150%">
                      <feGaussianBlur stdDeviation="1.8" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  <CartesianGrid
                    stroke={gridColor}
                    strokeWidth={1}
                    vertical
                    horizontal
                  />

                  <XAxis
                    dataKey="shortName"
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    tick={{ fill: axisColor, fontSize: 11.5 }}
                    dy={10}
                  />

                  <YAxis
                    yAxisId="left"
                    allowDecimals={false}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    domain={[0, Math.ceil(maxLeads * 1.25)]}
                    tick={{ fill: axisColor, fontSize: 11.5 }}
                  />

                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    hide
                    domain={[0, Math.max(100, Math.ceil(maxValor * 1.25))]}
                  />

                  <Tooltip
                    content={<RevenueTooltip totalLeads={totalLeads} />}
                    cursor={{
                      stroke: isDark ? 'rgba(96,165,250,0.4)' : 'rgba(37,99,235,0.28)',
                      strokeWidth: 1,
                    }}
                  />

                  {/* Valor estimado (Cyan straight polygonal line) */}
                  <Area
                    yAxisId="right"
                    type="linear"
                    dataKey="valor"
                    name="Valor estimado"
                    stroke={strokeCyan}
                    strokeWidth={2}
                    strokeLinejoin="miter"
                    fill="url(#funnelCyanFill)"
                    filter={isDark ? 'url(#funnelLineGlow)' : undefined}
                    dot={{ r: 4.5, fill: strokeCyan, stroke: dotBorder, strokeWidth: 2 }}
                    activeDot={{ r: 6.5, fill: strokeCyan, stroke: dotBorder, strokeWidth: 2 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={650}
                  />

                  {/* Leads quentes (Green/Lime straight polygonal line) */}
                  <Area
                    yAxisId="left"
                    type="linear"
                    dataKey="quentes"
                    name="Leads quentes"
                    stroke={strokeGreen}
                    strokeWidth={2}
                    strokeLinejoin="miter"
                    fill="url(#funnelGreenFill)"
                    filter={isDark ? 'url(#funnelLineGlow)' : undefined}
                    dot={{ r: 4.5, fill: strokeGreen, stroke: dotBorder, strokeWidth: 2 }}
                    activeDot={{ r: 6.5, fill: strokeGreen, stroke: dotBorder, strokeWidth: 2 }}
                    label={renderEndArrowLabel}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={750}
                  />

                  {/* Total de leads na etapa (Primary Blue straight polygonal line on top) */}
                  <Area
                    yAxisId="left"
                    type="linear"
                    dataKey="leads"
                    name="Leads"
                    stroke={strokeBlue}
                    strokeWidth={2.5}
                    strokeLinejoin="miter"
                    fill="url(#funnelBlueFill)"
                    filter={isDark ? 'url(#funnelLineGlow)' : undefined}
                    dot={{ r: 5, fill: strokeBlue, stroke: dotBorder, strokeWidth: 2 }}
                    activeDot={{ r: 7, fill: strokeBlue, stroke: dotBorder, strokeWidth: 2 }}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={850}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Compact interactive stage strip preserving exact per-stage breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3 border-t border-[var(--crm-border)]">
              {chartData.map((stage) => (
                <Link
                  key={stage.id}
                  to="/contatos"
                  className="group rounded-xl border border-transparent hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-2)]/70 px-2.5 py-2 transition-colors min-w-0"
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
