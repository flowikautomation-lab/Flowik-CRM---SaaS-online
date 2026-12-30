import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Clock, AlertTriangle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { FintechCard } from '@/components/ui/fintech'
import { useTheme } from '@/contexts/ThemeContext'

interface MessageRow {
  direcao: string | null
  remetente: string | null
  criado_em: string | null
}

interface AppointmentRiskRow {
  status: string | null
}

interface ContactRiskRow {
  id: string
  lead_temperature?: string | null
  comprou?: boolean | null
  ultima_msg_em?: string | null
}

interface RiskBand {
  key: 'esfriaram' | 'desmarcaram' | 'sem_resposta'
  categoria: string
  quantidade: number
  dotColor: string
  gradStart: string
  gradMid: string
  gradEnd: string
}

const HOUR_BUCKETS = [
  { key: '00-06', label: '00h–06h', commercial: false, hours: [0, 1, 2, 3, 4, 5] },
  { key: '06-08', label: '06h–08h', commercial: false, hours: [6, 7] },
  { key: '08-12', label: '08h–12h', commercial: true, hours: [8, 9, 10, 11] },
  { key: '12-14', label: '12h–14h', commercial: true, hours: [12, 13] },
  { key: '14-18', label: '14h–18h', commercial: true, hours: [14, 15, 16, 17] },
  { key: '18-21', label: '18h–21h', commercial: false, hours: [18, 19, 20] },
  { key: '21-00', label: '21h–00h', commercial: false, hours: [21, 22, 23] },
]

// 3D tapered funnel band geometry (viewBox 0 0 320 220)
const BAND_PATHS = [
  {
    d: 'M 42 40 C 42 54, 278 54, 278 40 L 252 92 C 252 103, 68 103, 68 92 Z',
    labelY: 70,
    edgeX: 263,
    clipId: 'funnelBand0',
  },
  {
    d: 'M 68 92 C 68 103, 252 103, 252 92 L 204 146 C 204 154, 116 154, 116 146 Z',
    labelY: 122,
    edgeX: 226,
    clipId: 'funnelBand1',
  },
  {
    d: 'M 116 146 C 116 154, 204 154, 204 146 L 191 198 C 191 205, 129 205, 129 198 Z',
    labelY: 176,
    edgeX: 196,
    clipId: 'funnelBand2',
  },
] as const

const BAND_PALETTES = [
  { dotColor: '#3B82F6', gradStart: '#1D4ED8', gradMid: '#38BDF8', gradEnd: '#4ADE80' },
  { dotColor: '#22D3EE', gradStart: '#2563EB', gradMid: '#22D3EE', gradEnd: '#6EE7B7' },
  { dotColor: '#4ADE80', gradStart: '#0EA5E9', gradMid: '#34D399', gradEnd: '#86EFAC' },
] as const

function ConversionRiskFunnel({
  items,
  isDark,
}: {
  items: RiskBand[]
  isDark: boolean
}) {
  const prefersReducedMotion = useReducedMotion()
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)

  const totalRisk = useMemo(
    () => items.reduce((sum, item) => sum + item.quantidade, 0),
    [items]
  )

  const activeItem = useMemo(
    () => items.find((i) => i.key === hoveredKey) || null,
    [items, hoveredKey]
  )

  const activePct = activeItem && totalRisk > 0
    ? Math.round((activeItem.quantidade / totalRisk) * 100)
    : 0

  return (
    <div className="relative flex flex-col items-center justify-center py-1">
      <div className="relative w-full max-w-[340px] h-[220px] mx-auto">
        <motion.svg
          viewBox="0 0 320 220"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label="Funil de leads em risco e desengajados"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scaleY: 0.9, y: 8 }}
          animate={{ opacity: 1, scaleY: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <defs>
            {/* Top mouth inner recess */}
            <linearGradient id="funnelMouthInner" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isDark ? '#1E3A8A' : '#93C5FD'} stopOpacity="0.95" />
              <stop offset="52%" stopColor={isDark ? '#64748B' : '#CBD5E1'} stopOpacity="0.88" />
              <stop offset="100%" stopColor={isDark ? '#15803D' : '#86EFAC'} stopOpacity="0.92" />
            </linearGradient>

            {/* Specular highlight curve */}
            <linearGradient id="funnelGloss" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.06" />
              <stop offset="28%" stopColor="#FFFFFF" stopOpacity={isDark ? '0.22' : '0.32'} />
              <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.02" />
              <stop offset="85%" stopColor="#000000" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
            </linearGradient>

            {/* Soft drop glow beneath stem */}
            <radialGradient id="funnelFloorGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity={isDark ? '0.28' : '0.22'} />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>

            {items.map((band, idx) => (
              <linearGradient
                key={band.key}
                id={`funnelBandGrad-${idx}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor={band.gradStart} />
                <stop offset="50%" stopColor={band.gradMid} />
                <stop offset="100%" stopColor={band.gradEnd} />
              </linearGradient>
            ))}
          </defs>

          {/* Subtle ambient base glow */}
          <ellipse cx="160" cy="204" rx="56" ry="9" fill="url(#funnelFloorGlow)" />

          {/* Stacked 3D funnel bands */}
          {items.map((band, idx) => {
            const geom = BAND_PATHS[idx]
            const isDimmed = hoveredKey !== null && hoveredKey !== band.key
            const isActive = hoveredKey === band.key
            return (
              <g
                key={band.key}
                className="cursor-pointer transition-opacity duration-200"
                style={{ opacity: isDimmed ? 0.52 : 1 }}
                onMouseEnter={() => setHoveredKey(band.key)}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setHoveredKey(band.key)}
                onBlur={() => setHoveredKey(null)}
                tabIndex={0}
                role="button"
                aria-label={`${band.categoria}: ${band.quantidade} leads`}
              >
                <path
                  d={geom.d}
                  fill={`url(#funnelBandGrad-${idx})`}
                  stroke={isActive ? '#FFFFFF' : 'rgba(255,255,255,0.16)'}
                  strokeWidth={isActive ? 1.4 : 0.7}
                />
                {/* Vertical light sheen over each segment */}
                <path d={geom.d} fill="url(#funnelGloss)" className="pointer-events-none" />
                {/* Band divider seam */}
                {idx > 0 && (
                  <ellipse
                    cx="160"
                    cy={idx === 1 ? 92 : 146}
                    rx={idx === 1 ? 92 : 44}
                    ry={idx === 1 ? 8 : 5.5}
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="0.7"
                    className="pointer-events-none"
                  />
                )}
                {/* Crisp numeric count inside each band */}
                <text
                  x="160"
                  y={geom.labelY + 4}
                  textAnchor="middle"
                  className="pointer-events-none select-none tabular-nums"
                  fill="#FFFFFF"
                  fontSize={idx === 2 ? '13' : '15'}
                  fontWeight="700"
                  style={{ textShadow: '0 1px 4px rgba(15,23,42,0.45)' }}
                >
                  {band.quantidade}
                </text>
              </g>
            )
          })}

          {/* Bottom cap ellipse for clean 3D finish */}
          <ellipse
            cx="160"
            cy="198"
            rx="31"
            ry="6"
            fill="url(#funnelBandGrad-2)"
            opacity="0.92"
            className="pointer-events-none"
          />

          {/* Top elliptical mouth opening */}
          <ellipse
            cx="160"
            cy="40"
            rx="118"
            ry="15"
            fill="url(#funnelMouthInner)"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth="1"
            className="pointer-events-none"
          />
        </motion.svg>

        {/* Interactive hover tooltip */}
        {activeItem && (
          <div className="pointer-events-none absolute right-0 top-1 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)]/95 backdrop-blur-md px-3 py-2 shadow-lg text-[11.5px] space-y-0.5 min-w-[148px]">
            <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--crm-text)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeItem.dotColor }}
              />
              {activeItem.categoria}
            </p>
            <p className="text-[var(--crm-text-muted)] tabular-nums">
              <strong className="text-[var(--crm-text)]">{activeItem.quantidade}</strong>{' '}
              {activeItem.quantidade === 1 ? 'lead' : 'leads'} ({activePct}%)
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export function DashboardExtraInsights({
  tenantId,
  contacts,
  periodDays,
}: {
  tenantId: string | null | undefined
  contacts: ContactRiskRow[]
  periodDays: number
}) {
  const { theme } = useTheme()
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [canceledMeetings, setCanceledMeetings] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!tenantId) return
    let active = true
    setLoading(true)
    const sinceIso = new Date(Date.now() - Math.max(1, periodDays) * 86_400_000).toISOString()

    void Promise.all([
      supabase
        .from('messages')
        .select('direcao, remetente, criado_em')
        .eq('tenant_id', tenantId)
        .gte('criado_em', sinceIso)
        .limit(1500),
      supabase
        .from('appointments')
        .select('status')
        .eq('tenant_id', tenantId)
        .eq('status', 'cancelado')
        .gte('inicio', sinceIso),
    ])
      .then(([msgRes, apptRes]) => {
        if (!active) return
        setMessages(((msgRes.data || []) as MessageRow[]))
        setCanceledMeetings(((apptRes.data || []) as AppointmentRiskRow[]).length)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [tenantId, periodDays])

  const { hourlyData, summaryCommercial } = useMemo(() => {
    const bucketCounts = HOUR_BUCKETS.map((b) => ({
      faixa: b.label,
      commercial: b.commercial,
      Clientes: 0,
      IA: 0,
    }))
    let clienteComercial = 0
    let clienteFora = 0
    let iaComercial = 0
    let iaFora = 0

    for (const msg of messages) {
      if (!msg.criado_em) continue
      const dt = new Date(msg.criado_em)
      if (Number.isNaN(dt.getTime())) continue
      const hr = dt.getHours()
      const idx = HOUR_BUCKETS.findIndex((b) => b.hours.includes(hr))
      if (idx === -1) continue
      const isCommercial = HOUR_BUCKETS[idx].commercial
      if (msg.direcao === 'in') {
        bucketCounts[idx].Clientes += 1
        if (isCommercial) clienteComercial += 1
        else clienteFora += 1
      } else if (msg.remetente === 'ia') {
        bucketCounts[idx].IA += 1
        if (isCommercial) iaComercial += 1
        else iaFora += 1
      }
    }

    return {
      hourlyData: bucketCounts,
      summaryCommercial: { clienteComercial, clienteFora, iaComercial, iaFora },
    }
  }, [messages])

  const riskData = useMemo<RiskBand[]>(() => {
    const cutoff48h = Date.now() - 48 * 60 * 60_000
    let frios = 0
    let semResposta = 0
    for (const c of contacts) {
      if (c.comprou) continue
      const temp = (c.lead_temperature || '').toLowerCase()
      if (temp === 'frio') frios += 1
      if (c.ultima_msg_em) {
        const ts = new Date(c.ultima_msg_em).getTime()
        if (!Number.isNaN(ts) && ts < cutoff48h) semResposta += 1
      }
    }

    const raw: Array<{
      key: RiskBand['key']
      categoria: string
      quantidade: number
    }> = [
      { key: 'sem_resposta', categoria: 'Pararam de responder', quantidade: semResposta },
      { key: 'esfriaram', categoria: 'Esfriaram', quantidade: frios },
      { key: 'desmarcaram', categoria: 'Desmarcaram reunião', quantidade: canceledMeetings },
    ]

    // Sort descending so widest funnel band naturally represents the largest group
    raw.sort((a, b) => b.quantidade - a.quantidade)

    return raw.map((item, idx) => ({
      ...item,
      ...BAND_PALETTES[idx],
    }))
  }, [contacts, canceledMeetings])

  const isDark = theme === 'dark'
  const axisColor = isDark ? '#94A3B8' : '#64748B'
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'
  const tooltipBg = isDark ? '#14161F' : '#FFFFFF'
  const tooltipBorder = isDark ? '#272835' : '#DFE1E6'

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Chart 1: Horários de maior interesse & IA comercial vs fora do expediente */}
      <FintechCard className="xl:col-span-7 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--crm-accent)]" />
              <span>Horários de contato e atendimentos da IA</span>
            </h2>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Comparativo entre horário comercial (08h às 18h) e fora do expediente
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
            <span className="px-2.5 py-1 rounded-full bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] font-semibold">
              Comercial: {summaryCommercial.clienteComercial} leads / {summaryCommercial.iaComercial} IA
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text-muted)] font-semibold">
              Fora do expediente: {summaryCommercial.clienteFora} leads / {summaryCommercial.iaFora} IA
            </span>
          </div>
        </div>

        <div className="h-[260px] w-full">
          {loading ? (
            <div className="h-full w-full rounded-xl crm-skeleton" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hourlyData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="faixa" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Clientes" name="Mensagens de clientes" fill="#2563EB" radius={[6, 6, 0, 0]} />
                <Bar dataKey="IA" name="Atendimentos da IA" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </FintechCard>

      {/* Chart 2: 3D Conversion Funnel for Leads em risco e desengajados */}
      <FintechCard className="xl:col-span-5 flex flex-col justify-between gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[var(--crm-warning)]" />
              <span>Leads em risco e desengajados</span>
            </h2>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Oportunidades para acionar imediatamente pela página FollowUp
            </p>
          </div>
          <Link
            to="/followup"
            className="text-[11.5px] font-medium text-[var(--crm-accent)] hover:underline shrink-0"
          >
            Recuperar
          </Link>
        </div>

        <div className="min-h-[220px] flex items-center justify-center">
          {loading ? (
            <div className="h-[220px] w-full rounded-xl crm-skeleton" />
          ) : (
            <ConversionRiskFunnel items={riskData} isDark={isDark} />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[var(--crm-border)] text-center">
          {riskData.map((item) => (
            <Link
              key={item.key}
              to="/followup"
              className="rounded-lg py-1.5 px-1 hover:bg-[var(--crm-surface-2)]/70 transition-colors space-y-0.5"
            >
              <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)] leading-none">
                {item.quantidade}
              </p>
              <p className="inline-flex items-center justify-center gap-1 text-[10.5px] text-[var(--crm-text-muted)] leading-tight">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.dotColor }}
                />
                <span className="truncate">{item.categoria}</span>
              </p>
            </Link>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}
