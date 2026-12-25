import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Clock, Mail, Target, TrendingUp, Users } from 'lucide-react'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { formatBrl } from '@/lib/dashboard-helpers'

interface WeeklyReportData {
  periodStart: string
  periodEnd: string
  leads: { current: number; previous: number; deltaPct: number }
  responseTime: {
    avgSeconds: number
    avgAiSeconds: number
    avgHumanSeconds: number
    samples: number
  }
  conversion: {
    wonCurrent: number
    wonPrevious: number
    rateCurrentPct: number
    ratePreviousPct: number
    revenueCurrent: number
  }
  daily: Array<{ label: string; leads: number; convertidos: number }>
}

function formatDuration(sec: number): string {
  if (sec <= 0) return 'Sem dados'
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

export function WeeklyReportSection({ tenantId }: { tenantId: string }) {
  const [report, setReport] = useState<WeeklyReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  const loadWeekly = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/reports/weekly?tenant_id=${encodeURIComponent(tenantId)}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('Falha ao carregar relatório semanal.')
      const json = (await res.json()) as { report?: WeeklyReportData }
      setReport(json.report ?? null)
    } catch {
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void loadWeekly()
  }, [loadWeekly])

  const handleSendEmail = async () => {
    setSending(true)
    try {
      const res = await fetch('/api/reports/weekly', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; sentTo?: string }
      if (!res.ok) {
        toast.error(json.error || 'Não foi possível enviar o relatório por e-mail.')
        return
      }
      toast.success(`Relatório semanal enviado para ${json.sentTo || 'seu e-mail'}.`)
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <FintechCard className="p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
        Calculando desempenho dos últimos 7 dias...
      </FintechCard>
    )
  }

  if (!report) {
    return (
      <FintechCard className="p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
        Não foi possível gerar o relatório semanal agora.
      </FintechCard>
    )
  }

  const deltaTone =
    report.leads.deltaPct > 0 ? 'success' : report.leads.deltaPct < 0 ? 'danger' : 'neutral'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Relatório semanal de desempenho
          </h3>
          <p className="text-[12.5px] text-[var(--crm-text-muted)]">
            Comparativo automático dos últimos 7 dias em relação à semana anterior.
          </p>
        </div>
        <FintechButton variant="contrast" loading={sending} onClick={() => void handleSendEmail()}>
          <Mail className="w-4 h-4" />
          <span>Enviar por e-mail</span>
        </FintechButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <FintechCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-[var(--crm-text-muted)]">Leads na semana</span>
            <Users className="w-4 h-4 text-[var(--crm-accent)]" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[28px] font-bold tabular-nums text-[var(--crm-text)]">
              {report.leads.current}
            </span>
            <StatusBadge tone={deltaTone}>
              {report.leads.deltaPct >= 0 ? `+${report.leads.deltaPct}%` : `${report.leads.deltaPct}%`}
            </StatusBadge>
          </div>
          <p className="text-[12px] text-[var(--crm-text-subtle)]">
            Semana anterior: {report.leads.previous} lead(s)
          </p>
        </FintechCard>

        <FintechCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-[var(--crm-text-muted)]">Tempo médio de resposta</span>
            <Clock className="w-4 h-4 text-[var(--crm-sky)]" />
          </div>
          <div className="text-[28px] font-bold tabular-nums text-[var(--crm-text)]">
            {formatDuration(report.responseTime.avgSeconds)}
          </div>
          <p className="text-[12px] text-[var(--crm-text-subtle)]">
            IA: {formatDuration(report.responseTime.avgAiSeconds)} · Humano:{' '}
            {formatDuration(report.responseTime.avgHumanSeconds)}
          </p>
        </FintechCard>

        <FintechCard className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-[var(--crm-text-muted)]">Taxa de conversão</span>
            <Target className="w-4 h-4 text-[var(--crm-success)]" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-[28px] font-bold tabular-nums text-[var(--crm-text)]">
              {report.conversion.rateCurrentPct}%
            </span>
            <span className="text-[12px] text-[var(--crm-success-text)] font-medium">
              {formatBrl(report.conversion.revenueCurrent)}
            </span>
          </div>
          <p className="text-[12px] text-[var(--crm-text-subtle)]">
            {report.conversion.wonCurrent} ganho(s) vs {report.conversion.wonPrevious} na semana anterior
          </p>
        </FintechCard>
      </div>

      <FintechCard className="space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[var(--crm-accent)]" />
          <h4 className="text-[15px] font-semibold text-[var(--crm-text)]">
            Leads e conversões por dia (últimos 7 dias)
          </h4>
        </div>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.daily} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-chart-muted)" vertical={false} opacity={0.4} />
              <XAxis dataKey="label" tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--crm-surface)',
                  border: '1px solid var(--crm-border)',
                  borderRadius: 12,
                  fontSize: 12,
                  color: 'var(--crm-text)',
                }}
              />
              <Bar dataKey="leads" name="Leads" fill="var(--crm-chart-primary)" radius={[6, 6, 0, 0]} />
              <Bar dataKey="convertidos" name="Convertidos" fill="var(--crm-success)" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </FintechCard>
    </div>
  )
}
