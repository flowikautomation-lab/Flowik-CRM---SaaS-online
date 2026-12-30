import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AgencyHealthPanel } from '@/components/agency/AgencyHealthPanel'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  Calendar,
  Clock,
  DollarSign,
  Download,
  Flame,
  MessageSquare,
  Package,
  RefreshCw,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { useAccess } from '@/contexts/AccessContext'
import type { Tables } from '@/types/database'
import { exportToExcel } from '@/lib/exportExcel'
import { formatBrl } from '@/lib/dashboard-helpers'
import { WeeklyReportSection } from '@/components/reports/WeeklyReportSection'
import { TeamPerformanceTab, type PerfMemberInput } from '@/components/equipe/TeamPerformanceTab'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  UnderlineTabs,
} from '@/components/ui/fintech'

type Contact = Tables<'contacts'>
type Stage = Tables<'pipeline_stages'>
type Message = Tables<'messages'>
type Appointment = Tables<'appointments'>
type Product = Tables<'products'>
type ReportTab = 'visao_geral' | 'equipe' | 'semanal' | 'comercial' | 'atendimento' | 'roi'

const PLAN_MONTHLY_COST_BRL: Record<string, number> = {
  trial: 0,
  start: 150,
  starter: 150,
  professional: 499,
  business: 1100,
}

const TEMP_COLORS: Record<string, string> = {
  quente: '#EF4444',
  morno: '#F59E0B',
  frio: '#3B82F6',
  nao_classificado: '#94A3B8',
}

const TEMP_LABELS: Record<string, string> = {
  quente: 'Quente',
  morno: 'Morno',
  frio: 'Frio',
  nao_classificado: 'Não classificado',
}

const CARD_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

function RelatoriosSkeleton() {
  return (
    <div
      className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5"
      aria-busy="true"
      aria-label="Carregando relatórios"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-56" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <SkeletonBlock className="h-[156px] rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <SkeletonBlock key={i} className="h-[112px] rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SkeletonBlock className="h-[320px] rounded-2xl" />
        <SkeletonBlock className="h-[320px] rounded-2xl" />
      </div>
    </div>
  )
}

function formatPct(value: number): string {
  if (!Number.isFinite(value)) return '0%'
  return `${Math.round(value * 10) / 10}%`
}

export function RelatoriosPage() {
  const { currentTenant, subscription } = useTenant()
  const { access } = useAccess()
  const reduceMotion = useReducedMotion()

  const [tab, setTab] = useState<ReportTab>('visao_geral')
  const [periodo, setPeriodo] = useState<number>(30)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [contacts, setContacts] = useState<Contact[]>([])
  const [stages, setStages] = useState<Stage[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [teamMembers, setTeamMembers] = useState<PerfMemberInput[]>([])

  const loadReportsData = async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const since =
        periodo > 0
          ? new Date(Date.now() - periodo * 24 * 60 * 60 * 1000).toISOString()
          : '1970-01-01T00:00:00.000Z'

      const [cRes, sRes, mRes, aRes, pRes] = await Promise.all([
        supabase
          .from('contacts')
          .select('id, tenant_id, nome, telefone, empresa, canal, stage_id, valor_estimado, custo, lead_temperature, comprou, tags, ultima_msg_em, assigned_user_id, criado_em')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: false }),
        supabase
          .from('pipeline_stages')
          .select('id, tenant_id, nome, cor, ordem')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('messages')
          .select('id, contact_id, direcao, remetente, tipo, criado_em, enviada_em')
          .eq('tenant_id', currentTenant.id)
          .gte('criado_em', since),
        supabase
          .from('appointments')
          .select('id, contact_id, titulo, inicio, fim, status, origem')
          .eq('tenant_id', currentTenant.id)
          .gte('inicio', since),
        supabase
          .from('products')
          .select('id, nome, preco, ativo')
          .eq('tenant_id', currentTenant.id),
      ])

      if (cRes.error) throw cRes.error
      if (sRes.error) throw sRes.error
      if (mRes.error) throw mRes.error
      if (aRes.error) throw aRes.error
      if (pRes.error) throw pRes.error

      setContacts((cRes.data || []) as unknown as Contact[])
      setStages((sRes.data || []) as unknown as Stage[])
      setMessages((mRes.data || []) as unknown as Message[])
      setAppointments((aRes.data || []) as unknown as Appointment[])
      setProducts((pRes.data || []) as unknown as Product[])

      // Fetch real workspace members for the Team Performance section
      try {
        const { data: rpcMembers } = await (
          supabase.rpc as unknown as (
            fn: string,
            args: Record<string, unknown>
          ) => Promise<{ data: PerfMemberInput[] | null }>
        )('list_tenant_members', { p_tenant: currentTenant.id })
        if (Array.isArray(rpcMembers) && rpcMembers.length > 0) {
          setTeamMembers(rpcMembers)
        } else {
          const { data: rawMembers } = await supabase
            .from('tenant_members')
            .select('user_id, role, ativo')
            .eq('tenant_id', currentTenant.id)
          setTeamMembers(
            (rawMembers || []).map((m) => ({
              user_id: m.user_id,
              nome: 'Membro',
              email: null,
              role: m.role,
              ativo: m.ativo !== false,
            }))
          )
        }
      } catch {
        setTeamMembers([])
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar relatórios.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReportsData()
  }, [currentTenant?.id, periodo])

  const filteredContacts = useMemo(() => {
    if (periodo === 0) return contacts
    const cutoff = Date.now() - periodo * 24 * 60 * 60 * 1000
    return contacts.filter((c) => new Date(c.criado_em).getTime() >= cutoff)
  }, [contacts, periodo])

  const wonStageIds = useMemo(
    () => new Set(stages.filter((s) => s.tipo === 'ganho').map((s) => s.id)),
    [stages]
  )

  const lostStageIds = useMemo(
    () => new Set(stages.filter((s) => s.tipo === 'perdido').map((s) => s.id)),
    [stages]
  )

  const bi = useMemo(() => {
    const wonContacts = filteredContacts.filter(
      (c) => Boolean((c as Contact & { comprou?: boolean }).comprou) || (c.stage_id ? wonStageIds.has(c.stage_id) : false)
    )
    const lostContacts = filteredContacts.filter((c) =>
      c.stage_id ? lostStageIds.has(c.stage_id) : false
    )
    const openContacts = filteredContacts.filter(
      (c) => !wonContacts.includes(c) && !lostContacts.includes(c)
    )

    const revenueWon = wonContacts.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
    const pipelineOpen = openContacts.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
    const totalValue = filteredContacts.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
    const ticketMedio =
      wonContacts.length > 0
        ? revenueWon / wonContacts.length
        : filteredContacts.length > 0
        ? totalValue / filteredContacts.length
        : 0

    const conversionRate =
      filteredContacts.length > 0 ? (wonContacts.length / filteredContacts.length) * 100 : 0

    const msgsIn = messages.filter((m) => m.direcao === 'in')
    const msgsOut = messages.filter((m) => m.direcao === 'out')
    const msgsIA = msgsOut.filter((m) => m.remetente === 'ia')
    const msgsHuman = msgsOut.filter((m) => m.remetente !== 'ia')

    const aiAutomationRate = msgsOut.length > 0 ? (msgsIA.length / msgsOut.length) * 100 : 0

    // Operational time savings: ~2.5 min per AI outbound message
    const hoursSaved = (msgsIA.length * 2.5) / 60
    const timeSavingsValue = hoursSaved * 45 // R$ 45/h benchmark operacional

    // Flowik CRM investment in the selected period
    const isTrial = access?.acesso === 'trial' || subscription?.status === 'trialing'
    const rawSlug = (access?.plano || subscription?.plan_slug || currentTenant?.plano || 'start')
      .toLowerCase()
    const monthlyPlanCost = isTrial ? 0 : (PLAN_MONTHLY_COST_BRL[rawSlug] ?? 499)
    const periodMonths = periodo === 0 ? Math.max(1, 3) : Math.max(periodo / 30, 0.25)
    const flowikCost = monthlyPlanCost * periodMonths

    const totalBenefit = revenueWon + timeSavingsValue
    const netReturn = totalBenefit - flowikCost
    const roiPercent = flowikCost > 0 ? (netReturn / flowikCost) * 100 : totalBenefit > 0 ? 999 : 0
    const revenueMultiplier = flowikCost > 0 ? totalBenefit / flowikCost : 0
    const costPerLead =
      flowikCost > 0 && filteredContacts.length > 0 ? flowikCost / filteredContacts.length : 0

    const apptsActive = appointments.filter((a) => a.status !== 'cancelado')
    const apptsCanceled = appointments.filter((a) => a.status === 'cancelado')
    const apptsIA = appointments.filter((a) => a.origem === 'ia')
    const apptsHuman = appointments.filter((a) => a.origem !== 'ia')

    return {
      totalLeads: filteredContacts.length,
      wonCount: wonContacts.length,
      lostCount: lostContacts.length,
      openCount: openContacts.length,
      revenueWon,
      pipelineOpen,
      totalValue,
      ticketMedio,
      conversionRate,
      msgsIn: msgsIn.length,
      msgsOut: msgsOut.length,
      msgsIA: msgsIA.length,
      msgsHuman: msgsHuman.length,
      aiAutomationRate,
      hoursSaved,
      timeSavingsValue,
      isTrial,
      planLabel: isTrial ? 'Trial Gratuito' : rawSlug.replace(/^./, (c) => c.toUpperCase()),
      monthlyPlanCost,
      flowikCost,
      totalBenefit,
      netReturn,
      roiPercent,
      revenueMultiplier,
      costPerLead,
      apptsTotal: appointments.length,
      apptsActive: apptsActive.length,
      apptsCanceled: apptsCanceled.length,
      apptsIA: apptsIA.length,
      apptsHuman: apptsHuman.length,
    }
  }, [filteredContacts, wonStageIds, lostStageIds, messages, appointments, access, subscription, currentTenant, periodo])

  const stageBreakdown = useMemo(() => {
    const total = Math.max(filteredContacts.length, 1)
    return stages.map((st) => {
      const items = filteredContacts.filter((c) => c.stage_id === st.id)
      const valorTotal = items.reduce((acc, c) => acc + (Number(c.valor_estimado) || 0), 0)
      return {
        stage: st,
        name: st.nome,
        quantidade: items.length,
        valorTotal,
        ticketMedio: items.length > 0 ? valorTotal / items.length : 0,
        pct: (items.length / total) * 100,
      }
    })
  }, [stages, filteredContacts])

  const temperatureData = useMemo(() => {
    const counts: Record<string, number> = {
      quente: 0,
      morno: 0,
      frio: 0,
      nao_classificado: 0,
    }
    for (const c of filteredContacts) {
      const key = (c.lead_temperature || 'nao_classificado').toLowerCase()
      counts[key in counts ? key : 'nao_classificado'] += 1
    }
    return Object.entries(counts)
      .filter(([, value]) => value > 0)
      .map(([key, value]) => ({
        key,
        name: TEMP_LABELS[key] || key,
        value,
        color: TEMP_COLORS[key] || '#94A3B8',
      }))
  }, [filteredContacts])

  const timelineData = useMemo(() => {
    const days = periodo === 0 ? 30 : Math.min(periodo, 30)
    const buckets = new Map<string, { data: string; leads: number; receita: number; mensagens: number }>()
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86_400_000)
      const isoKey = d.toISOString().slice(0, 10)
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
      buckets.set(isoKey, { data: label, leads: 0, receita: 0, mensagens: 0 })
    }
    for (const c of filteredContacts) {
      const key = (c.criado_em || '').slice(0, 10)
      const entry = buckets.get(key)
      if (!entry) continue
      entry.leads += 1
      entry.receita += Number(c.valor_estimado) || 0
    }
    for (const m of messages) {
      const key = (m.criado_em || '').slice(0, 10)
      const entry = buckets.get(key)
      if (entry) entry.mensagens += 1
    }
    return Array.from(buckets.values())
  }, [filteredContacts, messages, periodo])

  const hourlyData = useMemo(() => {
    const buckets = [
      { label: '00–06h', hours: [0, 1, 2, 3, 4, 5], clientes: 0, ia: 0 },
      { label: '06–09h', hours: [6, 7, 8], clientes: 0, ia: 0 },
      { label: '09–12h', hours: [9, 10, 11], clientes: 0, ia: 0 },
      { label: '12–15h', hours: [12, 13, 14], clientes: 0, ia: 0 },
      { label: '15–18h', hours: [15, 16, 17], clientes: 0, ia: 0 },
      { label: '18–21h', hours: [18, 19, 20], clientes: 0, ia: 0 },
      { label: '21–00h', hours: [21, 22, 23], clientes: 0, ia: 0 },
    ]
    for (const m of messages) {
      const dt = new Date(m.criado_em)
      if (Number.isNaN(dt.getTime())) continue
      const h = dt.getHours()
      const idx = buckets.findIndex((b) => b.hours.includes(h))
      if (idx === -1) continue
      if (m.direcao === 'in') buckets[idx].clientes += 1
      else if (m.remetente === 'ia') buckets[idx].ia += 1
    }
    return buckets
  }, [messages])

  const aiVsHumanData = useMemo(
    () => [
      { metric: 'Mensagens enviadas', IA: bi.msgsIA, Equipe: bi.msgsHuman },
      { metric: 'Reuniões agendadas', IA: bi.apptsIA, Equipe: bi.apptsHuman },
    ],
    [bi]
  )

  const handleExportBi = () => {
    try {
      const headers = ['Indicador', 'Valor']
      const rows: Array<Array<string | number>> = [
        ['Receita ganha (R$)', bi.revenueWon],
        ['Pipeline em aberto (R$)', bi.pipelineOpen],
        ['Total de leads no período', bi.totalLeads],
        ['Taxa de conversão (%)', Number(bi.conversionRate.toFixed(2))],
        ['Ticket médio (R$)', Number(bi.ticketMedio.toFixed(2))],
        ['Mensagens automatizadas pela IA', bi.msgsIA],
        ['Horas economizadas pela IA', Number(bi.hoursSaved.toFixed(1))],
        ['Economia operacional estimada (R$)', Number(bi.timeSavingsValue.toFixed(2))],
        ['Investimento Flowik no período (R$)', Number(bi.flowikCost.toFixed(2))],
        ['ROI líquido (%)', bi.isTrial ? 'Trial gratuito' : Number(bi.roiPercent.toFixed(1))],
      ]
      exportToExcel(`flowik-bi-relatorio-${periodo}d`, 'BI Comercial', headers, rows)
      toast.success('Relatório BI exportado com sucesso!')
    } catch {
      toast.error('Não foi possível exportar o relatório agora.')
    }
  }

  if (loading && contacts.length === 0 && messages.length === 0) {
    return <RelatoriosSkeleton />
  }

  if (loadError) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
        <PageHeader title="Relatórios & BI" subtitle="Inteligência comercial e retorno sobre investimento" />
        <ErrorStateCard description={loadError} onRetry={() => void loadReportsData()} />
      </div>
    )
  }

  const tooltipStyle = {
    backgroundColor: 'var(--crm-surface)',
    border: '1px solid var(--crm-border)',
    borderRadius: 12,
    fontSize: 12,
    color: 'var(--crm-text)',
  }

  const kpiCards = [
    {
      label: 'Receita ganha',
      value: formatBrl(bi.revenueWon),
      sub: `${bi.wonCount} negócio(s) fechado(s)`,
      icon: DollarSign,
      tone: 'text-[var(--crm-success)]',
    },
    {
      label: 'Pipeline em aberto',
      value: formatBrl(bi.pipelineOpen),
      sub: `${bi.openCount} oportunidade(s) ativa(s)`,
      icon: Wallet,
      tone: 'text-[var(--crm-accent)]',
    },
    {
      label: 'Taxa de conversão',
      value: formatPct(bi.conversionRate),
      sub: `Ticket médio ${formatBrl(bi.ticketMedio)}`,
      icon: Target,
      tone: 'text-[var(--crm-warning)]',
    },
    {
      label: 'Automação pela IA',
      value: formatPct(bi.aiAutomationRate),
      sub: `${bi.msgsIA} msg(s) · ${bi.hoursSaved.toFixed(1)}h poupadas`,
      icon: Bot,
      tone: 'text-[var(--crm-sky)]',
    },
  ]

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Relatórios & BI"
        subtitle="Inteligência comercial completa da sua empresa e ROI real com o Flowik CRM"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              value={String(periodo)}
              onChange={(v) => setPeriodo(Number(v))}
              options={[
                { value: '7', label: '7d' },
                { value: '30', label: '30d' },
                { value: '90', label: '90d' },
                { value: '0', label: 'Tudo' },
              ]}
            />
            <FintechButton variant="secondary" onClick={() => void loadReportsData()}>
              <RefreshCw className="w-4 h-4" />
              <span>Atualizar</span>
            </FintechButton>
            <FintechButton variant="contrast" onClick={handleExportBi}>
              <Download className="w-4 h-4" />
              <span>Exportar BI</span>
            </FintechButton>
          </div>
        }
      />

      {/* Executive ROI Hero Card */}
      <motion.section data-tour-focus="relatorios-bi"
        initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: CARD_EASE }}
        className="rounded-3xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 sm:p-7 shadow-sm relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }}
        />
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="success">ROI Flowik CRM</StatusBadge>
              <span className="text-[12px] text-[var(--crm-text-muted)]">
                Plano atual: <strong className="text-[var(--crm-text)]">{bi.planLabel}</strong>
              </span>
            </div>
            <h2 className="text-[24px] sm:text-[30px] font-bold tracking-tight text-[var(--crm-text)] leading-tight">
              {bi.isTrial
                ? `${formatBrl(bi.totalBenefit)} em valor gerado durante o Trial gratuito`
                : bi.roiPercent >= 0
                ? `${Math.round(bi.roiPercent).toLocaleString('pt-BR')}% de retorno sobre o investimento`
                : `Retorno em construção: ${formatBrl(bi.totalBenefit)} gerados`}
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[var(--crm-text-muted)] max-w-2xl">
              Calculado automaticamente somando negócios fechados ({formatBrl(bi.revenueWon)}) e economia operacional da IA ({bi.hoursSaved.toFixed(1)}h poupadas ≈ {formatBrl(bi.timeSavingsValue)}) frente ao custo proporcional do seu plano ({formatBrl(bi.flowikCost)}).
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4">
              <p className="text-[11.5px] text-[var(--crm-text-muted)]">Multiplicador</p>
              <p className="text-[22px] font-bold tabular-nums text-[var(--crm-success-text)] mt-1">
                {bi.isTrial ? 'Gratuito' : `${bi.revenueMultiplier.toFixed(1)}x`}
              </p>
              <p className="text-[11px] text-[var(--crm-text-subtle)] mt-0.5">retorno / assinatura</p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4">
              <p className="text-[11.5px] text-[var(--crm-text-muted)]">Tempo economizado</p>
              <p className="text-[22px] font-bold tabular-nums text-[var(--crm-text)] mt-1">
                {bi.hoursSaved.toFixed(1)}h
              </p>
              <p className="text-[11px] text-[var(--crm-text-subtle)] mt-0.5">pela IA no período</p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4">
              <p className="text-[11.5px] text-[var(--crm-text-muted)]">Resultado líquido</p>
              <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)] mt-1">
                {formatBrl(bi.netReturn)}
              </p>
              <p className="text-[11px] text-[var(--crm-text-subtle)] mt-0.5">receita + economia</p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-4">
              <p className="text-[11.5px] text-[var(--crm-text-muted)]">Custo por lead</p>
              <p className="text-[18px] font-bold tabular-nums text-[var(--crm-text)] mt-1">
                {bi.isTrial ? 'R$ 0' : formatBrl(bi.costPerLead)}
              </p>
              <p className="text-[11px] text-[var(--crm-text-subtle)] mt-0.5">{bi.totalLeads} leads</p>
            </div>
          </div>
        </div>
      </motion.section>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((kpi, idx) => {
          const Icon = kpi.icon
          return (
            <motion.div
              key={kpi.label}
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: reduceMotion ? 0 : idx * 0.06, ease: CARD_EASE }}
            >
              <FintechCard className="p-5 space-y-2.5 h-full">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-[var(--crm-text-muted)]">
                    {kpi.label}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center">
                    <Icon className={`w-4 h-4 ${kpi.tone}`} />
                  </div>
                </div>
                <p className="text-[24px] font-bold tabular-nums text-[var(--crm-text)] leading-none">
                  {kpi.value}
                </p>
                <p className="text-[12px] text-[var(--crm-text-subtle)] flex items-center gap-1">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                  <span>{kpi.sub}</span>
                </p>
              </FintechCard>
            </motion.div>
          )
        })}
      </div>

      {/* Tabs */}
      <UnderlineTabs<ReportTab>
        activeId={tab}
        onChange={setTab}
        tabs={[
          { id: 'visao_geral', label: 'Visão Geral & BI' },
          { id: 'equipe', label: 'Performance da Equipe', count: teamMembers.length },
          { id: 'semanal', label: 'Relatório Semanal' },
          { id: 'comercial', label: 'Funil & Conversão' },
          { id: 'atendimento', label: 'Atendimento & IA' },
          { id: 'roi', label: 'Financeiro & ROI' },
        ]}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: 0.24, ease: CARD_EASE }}
          className="space-y-5"
        >
          {tab === 'equipe' && currentTenant?.id && (
            <TeamPerformanceTab tenantId={currentTenant.id} members={teamMembers} />
          )}

          {tab === 'semanal' && currentTenant?.id && (
            <WeeklyReportSection tenantId={currentTenant.id} />
          )}

          {tab === 'visao_geral' && (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <FintechCard className="xl:col-span-8 space-y-4">
                  <div>
                    <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-[var(--crm-accent)]" />
                      <span>Evolução de leads e volume comercial</span>
                    </h3>
                    <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                      Captação diária de leads e mensagens movimentadas no período
                    </p>
                  </div>
                  <div className="h-[290px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="biLeadsGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--crm-accent)" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="var(--crm-accent)" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="biMsgsGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--crm-success)" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="var(--crm-success)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-chart-muted)" vertical={false} opacity={0.45} />
                        <XAxis dataKey="data" tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Area type="monotone" dataKey="leads" name="Novos leads" stroke="var(--crm-accent)" fill="url(#biLeadsGrad)" strokeWidth={2.2} />
                        <Area type="monotone" dataKey="mensagens" name="Mensagens" stroke="var(--crm-success)" fill="url(#biMsgsGrad)" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </FintechCard>

                <FintechCard className="xl:col-span-4 space-y-4">
                  <div>
                    <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                      <Flame className="w-4 h-4 text-[var(--crm-danger)]" />
                      <span>Qualificação dos leads</span>
                    </h3>
                    <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                      Distribuição real por temperatura
                    </p>
                  </div>
                  {temperatureData.length === 0 ? (
                    <div className="h-[260px] flex items-center justify-center text-[13px] text-[var(--crm-text-muted)]">
                      Sem leads no período selecionado.
                    </div>
                  ) : (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={temperatureData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={56}
                            outerRadius={88}
                            paddingAngle={3}
                          >
                            {temperatureData.map((entry) => (
                              <Cell key={entry.key} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={tooltipStyle} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </FintechCard>
              </div>
            </>
          )}

          {tab === 'comercial' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FintechCard className="lg:col-span-7 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[var(--crm-accent)]" />
                  <span>Leads e receita por etapa do funil</span>
                </h3>
                {stageBreakdown.length === 0 ? (
                  <EmptyStateCard
                    icon={BarChart3}
                    title="Sem etapas configuradas"
                    description="Configure as etapas do funil para acompanhar a conversão comercial."
                  />
                ) : (
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stageBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-chart-muted)" vertical={false} opacity={0.45} />
                        <XAxis dataKey="name" tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="quantidade" name="Leads" fill="var(--crm-chart-primary)" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </FintechCard>

              <FintechCard className="lg:col-span-5 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Detalhamento por etapa
                </h3>
                <div className="space-y-3.5">
                  {stageBreakdown.map((item) => (
                    <div key={item.stage.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-medium text-[var(--crm-text)] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: item.stage.cor || '#2563EB' }}
                          />
                          {item.name}
                        </span>
                        <span className="tabular-nums text-[var(--crm-text-muted)]">
                          {item.quantidade} ({formatPct(item.pct)}) · <strong className="text-[var(--crm-text)]">{formatBrl(item.valorTotal)}</strong>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                        <motion.div
                          initial={reduceMotion ? { width: `${item.pct}%` } : { width: 0 }}
                          animate={{ width: `${item.pct}%` }}
                          transition={{ duration: 0.55, ease: CARD_EASE }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: item.stage.cor || '#2563EB' }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </FintechCard>
            </div>
          )}

          {tab === 'atendimento' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FintechCard className="lg:col-span-7 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--crm-accent)]" />
                  <span>Volume por horário (clientes vs IA)</span>
                </h3>
                <div className="h-[290px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlyData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-chart-muted)" vertical={false} opacity={0.45} />
                      <XAxis dataKey="label" tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="clientes" name="Mensagens recebidas" fill="var(--crm-chart-primary)" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="ia" name="Respostas da IA" fill="var(--crm-success)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </FintechCard>

              <FintechCard className="lg:col-span-5 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--crm-success)]" />
                  <span>Eficiência IA vs Equipe humana</span>
                </h3>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={aiVsHumanData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--crm-chart-muted)" vertical={false} opacity={0.45} />
                      <XAxis dataKey="metric" tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="IA" fill="var(--crm-success)" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Equipe" fill="var(--crm-chart-muted)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--crm-border)] text-[12.5px]">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[var(--crm-accent)]" />
                    <span>{bi.msgsIn} recebidas</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[var(--crm-warning)]" />
                    <span>{bi.apptsActive} reunião(ões) ativa(s)</span>
                  </div>
                </div>
              </FintechCard>
            </div>
          )}

          {tab === 'roi' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <FintechCard className="lg:col-span-6 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Composição do retorno financeiro
                </h3>
                <div className="space-y-3 text-[13.5px]">
                  <div className="flex items-center justify-between py-2 border-b border-[var(--crm-border)]">
                    <span className="text-[var(--crm-text-muted)]">Receita de negócios fechados</span>
                    <strong className="tabular-nums text-[var(--crm-success-text)]">{formatBrl(bi.revenueWon)}</strong>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[var(--crm-border)]">
                    <span className="text-[var(--crm-text-muted)]">Economia operacional da IA ({bi.hoursSaved.toFixed(1)}h × R$ 45/h)</span>
                    <strong className="tabular-nums text-[var(--crm-text)]">{formatBrl(bi.timeSavingsValue)}</strong>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[var(--crm-border)]">
                    <span className="text-[var(--crm-text-muted)]">Investimento Flowik ({bi.planLabel})</span>
                    <strong className="tabular-nums text-[var(--crm-danger-text)]">- {formatBrl(bi.flowikCost)}</strong>
                  </div>
                  <div className="flex items-center justify-between pt-2 text-[15px]">
                    <span className="font-semibold text-[var(--crm-text)]">Saldo líquido gerado</span>
                    <strong className="tabular-nums text-[var(--crm-success-text)]">{formatBrl(bi.netReturn)}</strong>
                  </div>
                </div>
                <p className="text-[11.5px] text-[var(--crm-text-subtle)]">
                  * Estimativa operacional baseada em 2,5 minutos economizados por mensagem enviada automaticamente pelo agente de IA.
                </p>
              </FintechCard>

              <FintechCard className="lg:col-span-6 space-y-4">
                <h3 className="text-[16px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[var(--crm-accent)]" />
                  <span>Catálogo ativo ({products.length})</span>
                </h3>
                {products.length === 0 ? (
                  <p className="text-[13px] text-[var(--crm-text-muted)] py-6">
                    Cadastre produtos na aba Produtos do Agente de IA para cruzar ofertas e receita.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--crm-border)] max-h-[260px] overflow-y-auto">
                    {products.slice(0, 12).map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-[13px]">
                        <div className="min-w-0">
                          <p className="font-medium text-[var(--crm-text)] truncate">{p.nome}</p>
                          <p className="text-[11.5px] text-[var(--crm-text-muted)]">{p.categoria || 'Geral'}</p>
                        </div>
                        <span className="font-semibold tabular-nums text-[var(--crm-text)] shrink-0">
                          {p.preco != null ? formatBrl(Number(p.preco)) : 'Sob consulta'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </FintechCard>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="pt-6 border-t border-[var(--crm-border)]">
        <AgencyHealthPanel tenantId={currentTenant?.id} />
      </div>
    </div>
  )
}
