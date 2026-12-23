import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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

const HOUR_BUCKETS = [
  { key: '00-06', label: '00h–06h', commercial: false, hours: [0, 1, 2, 3, 4, 5] },
  { key: '06-08', label: '06h–08h', commercial: false, hours: [6, 7] },
  { key: '08-12', label: '08h–12h', commercial: true, hours: [8, 9, 10, 11] },
  { key: '12-14', label: '12h–14h', commercial: true, hours: [12, 13] },
  { key: '14-18', label: '14h–18h', commercial: true, hours: [14, 15, 16, 17] },
  { key: '18-21', label: '18h–21h', commercial: false, hours: [18, 19, 20] },
  { key: '21-00', label: '21h–00h', commercial: false, hours: [21, 22, 23] },
]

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

  const riskData = useMemo(() => {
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
    return [
      { categoria: 'Esfriaram', quantidade: frios, color: '#3B82F6' },
      { categoria: 'Desmarcaram reunião', quantidade: canceledMeetings, color: '#F43F5E' },
      { categoria: 'Pararam de responder', quantidade: semResposta, color: '#F59E0B' },
    ]
  }, [contacts, canceledMeetings])

  const axisColor = theme === 'dark' ? '#94A3B8' : '#64748B'
  const gridColor = theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)'
  const tooltipBg = theme === 'dark' ? '#14161F' : '#FFFFFF'
  const tooltipBorder = theme === 'dark' ? '#272835' : '#DFE1E6'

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

      {/* Chart 2: Leads que esfriaram, desmarcaram reunião ou pararam de responder */}
      <FintechCard className="xl:col-span-5 space-y-4">
        <div className="space-y-0.5">
          <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--crm-warning)]" />
            <span>Leads em risco e desengajados</span>
          </h2>
          <p className="text-[12px] text-[var(--crm-text-muted)]">
            Oportunidades para acionar imediatamente pela página FollowUp
          </p>
        </div>

        <div className="h-[260px] w-full">
          {loading ? (
            <div className="h-full w-full rounded-xl crm-skeleton" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="categoria" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="quantidade" name="Leads" radius={[8, 8, 0, 0]}>
                  {riskData.map((entry) => (
                    <Cell key={entry.categoria} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[var(--crm-border)] text-center">
          {riskData.map((item) => (
            <div key={item.categoria} className="space-y-0.5">
              <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)]">{item.quantidade}</p>
              <p className="text-[10.5px] text-[var(--crm-text-muted)] leading-tight">{item.categoria}</p>
            </div>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}
