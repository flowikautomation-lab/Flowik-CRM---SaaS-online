import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTenant } from '@/contexts/TenantContext'
import { supabase } from '@/lib/supabase'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  UnderlineTabs,
} from '@/components/ui/fintech'
import {
  AnimatedMetricValue,
  DashboardSkeleton,
  QualificationGauge,
} from '@/components/dashboard/DashboardWidgets'
import { DashboardExtraInsights } from '@/components/dashboard/DashboardExtraInsights'
import { DashboardQuickOverview } from '@/components/dashboard/DashboardQuickOverview'
import { QuickWinsAndSlaCard, SlaRecoveryRow } from '@/components/dashboard/QuickWinsAndSlaCard'
import {
  classifyLeadQualification,
  computePeriodDelta,
  formatBrl,
  formatConversationTime,
  formatDateRangeLabel,
  toDateInputValue,
  type DashboardContact,
  type LeadTemperature,
  type PeriodPreset,
  type StageMeta,
} from '@/lib/dashboard-helpers'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart2,
  Calendar,
  ChevronRight,
  MessageSquare,
  PieChart as PieChartIcon,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Wallet,
  WifiOff,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

interface DashboardRpcData {
  conversas_hoje: number
  leads_novos: number
  nao_lidas: number
  ia_pausada: number
  agendamentos_proximos: number
  msgs_ia: number
  funil: Array<{ stage_id: string; nome: string; cor: string; total: number }>
  mensagens_por_dia: Array<{ dia: string; recebidas: number; enviadas: number }>
}

type ConversationTab = 'todas' | 'nao_lidas' | 'ia_ativa'

const PERIOD_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 90, label: '90D' },
  { value: 30, label: '30D' },
  { value: 7, label: '7D' },
  { value: 1, label: '24H' },
]

export function DashboardPage() {
  const { currentTenant } = useTenant()
  const prefersReducedMotion = useReducedMotion()
  const [periodo, setPeriodo] = useState<PeriodPreset>(30)
  const [customRange, setCustomRange] = useState<{ start: string; end: string } | null>(null)
  const [dateDraft, setDateDraft] = useState<{ start: string; end: string }>(() => {
    const end = new Date()
    const start = new Date(end.getTime() - 30 * 86_400_000)
    return { start: toDateInputValue(start), end: toDateInputValue(end) }
  })
  const [dateOpen, setDateOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const [stageFilter, setStageFilter] = useState<string>('all')
  const [tempFilter, setTempFilter] = useState<'all' | LeadTemperature>('all')

  const [cardTab, setCardTab] = useState<'hoje' | 'pendentes'>('hoje')
  const [convTab, setConvTab] = useState<ConversationTab>('todas')

  const [rpcData, setRpcData] = useState<DashboardRpcData | null>(null)
  const [stages, setStages] = useState<StageMeta[]>([])
  const [contacts, setContacts] = useState<DashboardContact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )

  const dateRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) {
        setDateOpen(false)
      }
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDateOpen(false)
        setFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const effectiveDays = useMemo(() => {
    if (customRange) {
      const startMs = new Date(`${customRange.start}T00:00:00`).getTime()
      const endMs = new Date(`${customRange.end}T23:59:59`).getTime()
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
        return Math.max(1, Math.round((endMs - startMs) / 86_400_000))
      }
    }
    return periodo
  }, [customRange, periodo])

  const rangeDates = useMemo(() => {
    if (customRange) {
      return {
        start: new Date(`${customRange.start}T00:00:00`),
        end: new Date(`${customRange.end}T23:59:59`),
      }
    }
    const end = new Date()
    const start = new Date(end.getTime() - periodo * 86_400_000)
    return { start, end }
  }, [customRange, periodo])

  const loadMetrics = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [rpcRes, stagesRes, contactsRes] = await Promise.all([
        supabase.rpc('dashboard_metrics', {
          p_tenant: currentTenant.id,
          p_dias: effectiveDays,
        }),
        supabase
          .from('pipeline_stages')
          .select('id, nome, cor, ordem, tipo, is_inicial')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('contacts')
          .select(
            'id, nome, telefone, avatar_url, stage_id, valor_estimado, ia_pausada, nao_lidas, tags, ultima_msg_em, ultima_msg_preview, criado_em'
          )
          .eq('tenant_id', currentTenant.id)
          .order('ultima_msg_em', { ascending: false, nullsFirst: false }),
      ])

      if (rpcRes.error) throw rpcRes.error
      if (stagesRes.error) throw stagesRes.error
      if (contactsRes.error) throw contactsRes.error

      setRpcData((rpcRes.data as unknown as DashboardRpcData) || null)
      setStages((stagesRes.data || []) as StageMeta[])
      setContacts((contactsRes.data || []) as DashboardContact[])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do dashboard.'
      )
    } finally {
      setLoading(false)
    }
  }, [currentTenant, effectiveDays])

  useEffect(() => {
    void loadMetrics()
  }, [loadMetrics])

  const stageMap = useMemo(() => {
    const map = new Map<string, StageMeta>()
    stages.forEach((s) => map.set(s.id, s))
    return map
  }, [stages])

  const classifiedContacts = useMemo(
    () =>
      contacts.map((c) => ({
        ...c,
        temperature: classifyLeadQualification(c, stageMap),
      })),
    [contacts, stageMap]
  )

  const filteredContacts = useMemo(() => {
    return classifiedContacts.filter((c) => {
      if (stageFilter !== 'all' && c.stage_id !== stageFilter) return false
      if (tempFilter !== 'all' && c.temperature !== tempFilter) return false
      return true
    })
  }, [classifiedContacts, stageFilter, tempFilter])

  const activeFiltersCount =
    (stageFilter !== 'all' ? 1 : 0) + (tempFilter !== 'all' ? 1 : 0)

  const totalPipelineValue = useMemo(
    () => filteredContacts.reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0),
    [filteredContacts]
  )

  const delta = useMemo(
    () => computePeriodDelta(filteredContacts, effectiveDays),
    [filteredContacts, effectiveDays]
  )

  const qualificationCounts = useMemo(() => {
    let hot = 0
    let warm = 0
    let cold = 0
    for (const c of filteredContacts) {
      if (c.temperature === 'quente') hot++
      else if (c.temperature === 'morno') warm++
      else cold++
    }
    return { hot, warm, cold }
  }, [filteredContacts])

  const stageDistribution = useMemo(() => {
    return stages.map((s) => {
      const inStage = filteredContacts.filter((c) => c.stage_id === s.id)
      return {
        id: s.id,
        nome: s.nome,
        cor: s.cor || '#2563EB',
        leads: inStage.length,
        valor: inStage.reduce((sum, c) => sum + Number(c.valor_estimado || 0), 0),
      }
    })
  }, [stages, filteredContacts])

  const recentConversations = useMemo(() => {
    const base = filteredContacts.filter((c) => {
      if (convTab === 'nao_lidas') return (c.nao_lidas || 0) > 0
      if (convTab === 'ia_ativa') return !c.ia_pausada
      return true
    })
    return base.slice(0, 4)
  }, [filteredContacts, convTab])

  const totalRecebidas = useMemo(
    () => (rpcData?.mensagens_por_dia || []).reduce((s, d) => s + Number(d.recebidas || 0), 0),
    [rpcData]
  )
  const totalEnviadas = useMemo(
    () => (rpcData?.mensagens_por_dia || []).reduce((s, d) => s + Number(d.enviadas || 0), 0),
    [rpcData]
  )
  const chartData = useMemo(
    () =>
      (rpcData?.mensagens_por_dia || []).map((d) => ({
        dia: d.dia.length >= 10 ? `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}` : d.dia,
        Recebidas: Number(d.recebidas || 0),
        Enviadas: Number(d.enviadas || 0),
      })),
    [rpcData]
  )

  const handleSelectPeriod = (next: PeriodPreset) => {
    setPeriodo(next)
    setCustomRange(null)
    const end = new Date()
    const start = new Date(end.getTime() - next * 86_400_000)
    setDateDraft({ start: toDateInputValue(start), end: toDateInputValue(end) })
  }

  const handleApplyDateRange = () => {
    if (dateDraft.start && dateDraft.end && dateDraft.end >= dateDraft.start) {
      setCustomRange({ ...dateDraft })
      setDateOpen(false)
    }
  }

  const handleResetDateRange = () => {
    setCustomRange(null)
    const end = new Date()
    const start = new Date(end.getTime() - periodo * 86_400_000)
    setDateDraft({ start: toDateInputValue(start), end: toDateInputValue(end) })
    setDateOpen(false)
  }

  if (loading && !rpcData) {
    return <DashboardSkeleton />
  }

  if (error && !rpcData) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
        <PageHeader
          title="Dashboard"
          subtitle="Visão geral do atendimento e do funil"
        />
        <FintechCard className="py-16 flex flex-col items-center justify-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] flex items-center justify-center">
            {isOffline ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <AlertCircle className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-1 max-w-md">
            <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
              {isOffline ? 'Sem conexão com a internet' : 'Erro ao carregar o dashboard'}
            </h2>
            <p className="text-[14px] text-[var(--crm-text-muted)]">
              {isOffline
                ? 'Verifique sua rede para atualizar as métricas do atendimento e do funil.'
                : error}
            </p>
          </div>
          <FintechButton variant="contrast" onClick={() => void loadMetrics()}>
            <RefreshCw className="w-4 h-4" />
            <span>Tentar novamente</span>
          </FintechButton>
        </FintechCard>
      </div>
    )
  }

  const periodShortLabel = effectiveDays === 1 ? 'Últimas 24h' : `Últimos ${effectiveDays}d`

  const cardEase = [0.22, 1, 0.36, 1] as const
  const getCardMotion = (delayIndex: number) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.42, delay: delayIndex * 0.055, ease: cardEase },
          whileHover: { y: -2, transition: { duration: 0.18, ease: cardEase } },
        }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      {/* Header matching Figma Financial Dashboard */}
      <PageHeader
        title="Dashboard"
        subtitle="Visão geral do atendimento e do funil"
      />

      <QuickWinsAndSlaCard tenantId={currentTenant?.id} onTemplateApplied={() => void loadMetrics()} />

      {isOffline && (
        <div className="rounded-xl border border-[rgba(255,189,76,0.28)] bg-[var(--crm-warning-soft)] px-4 py-2.5 flex items-center justify-between gap-3 text-[13px] text-[var(--crm-warning)]">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Você está offline. Exibindo os últimos dados carregados.</span>
          </span>
          <button
            type="button"
            onClick={() => void loadMetrics()}
            className="text-[12px] font-semibold underline underline-offset-2 cursor-pointer"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* Period & Date Filter Toolbar matching Figma 12M / 1M / 7D / 24H + Date + Filter */}
      <div
        data-tour-focus="dashboard-metrics"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <SegmentedControl
          value={customRange ? (0 as PeriodPreset) : periodo}
          onChange={handleSelectPeriod}
          options={PERIOD_OPTIONS}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Range Popover */}
          <div ref={dateRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setFilterOpen(false)
                setDateOpen((v) => !v)
              }}
              aria-expanded={dateOpen}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] text-[13px] font-medium text-[var(--crm-text)] tabular-nums transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-[var(--crm-text-muted)]" />
              <span>{formatDateRangeLabel(rangeDates.start, rangeDates.end)}</span>
            </button>

            {dateOpen && (
              <div
                role="dialog"
                aria-label="Selecionar período"
                className="absolute right-0 mt-2 z-30 w-[280px] rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Data inicial
                  </label>
                  <input
                    type="date"
                    value={dateDraft.start}
                    onChange={(e) => setDateDraft((d) => ({ ...d, start: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Data final
                  </label>
                  <input
                    type="date"
                    value={dateDraft.end}
                    onChange={(e) => setDateDraft((d) => ({ ...d, end: e.target.value }))}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <FintechButton variant="ghost" size="sm" onClick={handleResetDateRange}>
                    Redefinir
                  </FintechButton>
                  <FintechButton variant="contrast" size="sm" onClick={handleApplyDateRange}>
                    Aplicar
                  </FintechButton>
                </div>
              </div>
            )}
          </div>

          {/* Filter Popover */}
          <div ref={filterRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setDateOpen(false)
                setFilterOpen((v) => !v)
              }}
              aria-expanded={filterOpen}
              className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] hover:bg-[var(--crm-surface-2)] text-[13px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--crm-text-muted)]" />
              <span>Filtrar</span>
              {activeFiltersCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)]" />
              )}
            </button>

            {filterOpen && (
              <div
                role="dialog"
                aria-label="Filtrar métricas"
                className="absolute right-0 mt-2 z-30 w-[264px] rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
              >
                <div className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Etapa do funil
                  </label>
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)] cursor-pointer"
                  >
                    <option value="all">Todas as etapas</option>
                    {stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Qualificação
                  </label>
                  <select
                    value={tempFilter}
                    onChange={(e) => setTempFilter(e.target.value as 'all' | LeadTemperature)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)] cursor-pointer"
                  >
                    <option value="all">Todas</option>
                    <option value="quente">Quente</option>
                    <option value="morno">Morno</option>
                    <option value="frio">Frio</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <FintechButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStageFilter('all')
                      setTempFilter('all')
                    }}
                  >
                    Limpar filtros
                  </FintechButton>
                  <FintechButton variant="contrast" size="sm" onClick={() => setFilterOpen(false)}>
                    Concluir
                  </FintechButton>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 1: 3 Equal Cards matching My Balance / My Cards / Spending Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Pipeline estimado (My Balance) */}
        <motion.div {...getCardMotion(0)} className="h-full">
        <FintechCard className="flex flex-col justify-between gap-6 h-full">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wallet className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
                <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--crm-text)] truncate">
                  Pipeline estimado
                </h2>
              </div>
              <Link
                to="/contatos"
                className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors shrink-0"
              >
                Ver funil
              </Link>
            </div>

            <div className="space-y-2">
              <p className="text-[32px] leading-[40px] font-semibold tracking-[-0.02em] text-[var(--crm-text)] tabular-nums">
                <AnimatedMetricValue value={totalPipelineValue} format={formatBrl} />
              </p>

              {delta.percentChange !== null ? (
                <p
                  className={`inline-flex items-center gap-1.5 text-[12px] leading-[17px] font-medium tabular-nums ${
                    delta.percentChange >= 0
                      ? 'text-[var(--crm-success)]'
                      : 'text-[var(--crm-danger-text)]'
                  }`}
                >
                  {delta.percentChange >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {delta.percentChange >= 0 ? '+' : ''}
                    {delta.percentChange.toLocaleString('pt-BR')}% no período
                  </span>
                </p>
              ) : (
                <p className="text-[12px] leading-[17px] font-medium text-[var(--crm-success)] tabular-nums">
                  {filteredContacts.length}{' '}
                  {filteredContacts.length === 1 ? 'oportunidade ativa' : 'oportunidades ativas'}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/contatos">
              <FintechButton variant="contrast" className="w-full h-10">
                <ArrowUpRight className="w-4 h-4" />
                <span>Abrir funil</span>
              </FintechButton>
            </Link>
            <Link to="/inbox">
              <FintechButton variant="secondary" className="w-full h-10">
                <ArrowDownLeft className="w-4 h-4" />
                <span>Abrir inbox</span>
              </FintechButton>
            </Link>
          </div>
        </FintechCard>
        </motion.div>

        {/* Card 2: Atendimento (My Cards — flat layout, zero nested box) */}
        <motion.div {...getCardMotion(1)} className="h-full">
        <FintechCard className="flex flex-col justify-between gap-4 h-full">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
              <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--crm-text)] truncate">
                Atendimento
              </h2>
            </div>
            <Link
              to="/inbox"
              className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors shrink-0"
            >
              + Conversas
            </Link>
          </div>

          <SegmentedControl
            value={cardTab}
            onChange={setCardTab}
            className="w-fit"
            options={[
              { value: 'hoje', label: 'Hoje' },
              { value: 'pendentes', label: 'Pendentes' },
            ]}
          />

          <AnimatePresence mode="wait" initial={false}>
          {cardTab === 'hoje' ? (
            <motion.div
              key="atendimento-hoje"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: cardEase }}
              className="grid grid-cols-2 gap-4 pt-1"
            >
              <div>
                <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                  Conversas hoje
                </p>
                <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--crm-text)] tabular-nums mt-1">
                  <AnimatedMetricValue value={rpcData?.conversas_hoje ?? 0} />
                </p>
              </div>
              <div>
                <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                  Respostas da IA
                </p>
                <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--crm-text)] tabular-nums mt-1">
                  <AnimatedMetricValue value={rpcData?.msgs_ia ?? 0} />
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="atendimento-pendentes"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: cardEase }}
              className="grid grid-cols-2 gap-4 pt-1"
            >
              <div>
                <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                  Não lidas
                </p>
                <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--crm-warning)] tabular-nums mt-1">
                  <AnimatedMetricValue value={rpcData?.nao_lidas ?? 0} />
                </p>
              </div>
              <div>
                <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                  Agendamentos
                </p>
                <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--crm-text)] tabular-nums mt-1">
                  <AnimatedMetricValue value={rpcData?.agendamentos_proximos ?? 0} />
                </p>
              </div>
            </motion.div>
          )}
          </AnimatePresence>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--crm-border)] text-[13px] leading-[18px]">
            <span className="text-[var(--crm-text-muted)]">
              {cardTab === 'hoje' ? 'Novos leads no período' : 'Em atendimento humano'}
            </span>
            <span className="font-semibold text-[var(--crm-text)] tabular-nums">
              {cardTab === 'hoje'
                ? (rpcData?.leads_novos ?? 0).toLocaleString('pt-BR')
                : (rpcData?.ia_pausada ?? 0).toLocaleString('pt-BR')}
            </span>
          </div>
        </FintechCard>
        </motion.div>

        {/* Card 3: Qualificação de leads (Spending Summary segmented gauge) */}
        <motion.div {...getCardMotion(2)} className="h-full">
        <FintechCard className="flex flex-col justify-between gap-2 h-full">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <PieChartIcon className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
              <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--crm-text)] truncate">
                Qualificação de leads
              </h2>
            </div>
            <Link
              to="/contatos"
              className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors shrink-0"
            >
              Ver contatos
            </Link>
          </div>

          <QualificationGauge
            hot={qualificationCounts.hot}
            warm={qualificationCounts.warm}
            cold={qualificationCounts.cold}
          />
        </FintechCard>
        </motion.div>
      </div>

      {/* Row 2: 8-col Volume de mensagens + 4-col Conversas recentes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Volume de mensagens (Budget Overview) */}
        <motion.div {...getCardMotion(3)} className="lg:col-span-8">
        <FintechCard className="flex flex-col justify-between gap-5 h-full">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-[var(--crm-text-muted)]" />
              <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--crm-text)]">
                Volume de mensagens
              </h2>
            </div>
            <div className="flex items-center gap-4 text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--crm-accent)]" />
                Recebidas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[var(--crm-success)]" />
                Enviadas
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-8">
            <div>
              <p className="inline-flex items-center gap-1 text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                <span>Recebidas</span>
                <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--crm-accent)]" />
              </p>
              <p className="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--crm-text)] tabular-nums mt-0.5">
                <AnimatedMetricValue value={totalRecebidas} />
              </p>
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                <span>Enviadas</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--crm-success)]" />
              </p>
              <p className="text-[22px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--crm-text)] tabular-nums mt-0.5">
                <AnimatedMetricValue value={totalEnviadas} />
              </p>
            </div>
          </div>

          <div className="h-[250px] w-full">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={6}>
                  <CartesianGrid vertical={false} stroke="var(--crm-border)" />
                  <XAxis
                    dataKey="dia"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: 'var(--crm-text-subtle)', fontSize: 12 }}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--crm-surface-2)' }}
                    contentStyle={{
                      backgroundColor: 'var(--crm-surface)',
                      border: '1px solid var(--crm-border-strong)',
                      borderRadius: '10px',
                      color: 'var(--crm-text)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="Recebidas"
                    fill="var(--crm-accent)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={20}
                  />
                  <Bar
                    dataKey="Enviadas"
                    fill="var(--crm-success)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={20}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center rounded-xl bg-[var(--crm-surface-2)] text-center px-4 gap-1">
                <p className="text-[14px] font-medium text-[var(--crm-text)]">
                  Sem mensagens no período
                </p>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  As mensagens recebidas e enviadas no WhatsApp aparecerão aqui.
                </p>
              </div>
            )}
          </div>
        </FintechCard>
        </motion.div>

        {/* Right: Conversas recentes (Recent Transactions) */}
        <motion.div {...getCardMotion(4)} className="lg:col-span-4">
        <FintechCard className="flex flex-col justify-between gap-4 h-full">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
                <h2 className="text-[14px] leading-[20px] font-semibold text-[var(--crm-text)] truncate">
                  Conversas recentes
                </h2>
              </div>
              <span className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] shrink-0 tabular-nums">
                {periodShortLabel}
              </span>
            </div>

            <UnderlineTabs<ConversationTab>
              activeId={convTab}
              onChange={setConvTab}
              tabs={[
                { id: 'todas', label: 'Todas' },
                { id: 'nao_lidas', label: 'Não lidas' },
                { id: 'ia_ativa', label: 'IA ativa' },
              ]}
            />

            <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={convTab}
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: cardEase }}
            >
            {recentConversations.length === 0 ? (
              <div className="py-10 text-center space-y-1">
                <p className="text-[14px] font-medium text-[var(--crm-text)]">
                  Nenhuma conversa encontrada
                </p>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Ajuste os filtros ou aguarde novas mensagens.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--crm-border)]">
                {recentConversations.map((c) => {
                  const displayName = c.nome || c.telefone || 'Contato'
                  const preview = c.ultima_msg_preview || 'Sem mensagens registradas'
                  const time = formatConversationTime(c.ultima_msg_em)
                  return (
                    <Link
                      key={c.id}
                      to={`/inbox?contato=${encodeURIComponent(c.id)}`}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-[var(--crm-surface-2)]/60 -mx-2 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {c.avatar_url ? (
                          <img
                            src={c.avatar_url}
                            alt={displayName}
                            className="w-9 h-9 rounded-full object-cover shrink-0 border border-[var(--crm-border)]"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text)] flex items-center justify-center text-[13px] font-semibold shrink-0">
                            {displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[13px] leading-[18px] font-semibold text-[var(--crm-text)] truncate">
                            {displayName}
                          </p>
                          <p className="text-[12px] leading-[16px] text-[var(--crm-text-muted)] truncate">
                            {preview}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex flex-col items-end gap-1">
                          {time && (
                            <span className="text-[12px] leading-[16px] text-[var(--crm-text-subtle)] tabular-nums">
                              {time}
                            </span>
                          )}
                          {(c.nao_lidas || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--crm-accent)] text-white text-[11px] leading-[13px] font-semibold tabular-nums">
                              {c.nao_lidas}
                            </span>
                          )}
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)]" />
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
            </motion.div>
            </AnimatePresence>
          </div>

          <Link to="/inbox">
            <FintechButton variant="secondary" className="w-full h-10">
              <span>Ver todas</span>
              <ArrowRight className="w-4 h-4" />
            </FintechButton>
          </Link>
        </FintechCard>
        </motion.div>
      </div>

      {/* Row 3: Distribuição do funil por etapa */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.28, ease: cardEase }}
      >
      <FintechCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">
              Distribuição do funil
            </h2>
            <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)] tabular-nums">
              {stages.length} {stages.length === 1 ? 'etapa' : 'etapas'} · {filteredContacts.length}{' '}
              {filteredContacts.length === 1 ? 'lead' : 'leads'}
            </p>
          </div>
          <Link
            to="/contatos"
            className="text-[13px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors inline-flex items-center gap-1"
          >
            <span>Gerenciar funil</span>
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        {stageDistribution.length === 0 ? (
          <div className="py-8 text-center text-[13px] text-[var(--crm-text-muted)]">
            Nenhuma etapa configurada ainda.
          </div>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {stageDistribution.map((stage) => {
              const pct =
                filteredContacts.length > 0
                  ? Math.round((stage.leads / filteredContacts.length) * 100)
                  : 0
              return (
                <Link
                  key={stage.id}
                  to="/contatos"
                  className="flex flex-col sm:flex-row sm:items-center gap-3 py-3 hover:bg-[var(--crm-surface-2)]/50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-2.5 sm:w-[200px] shrink-0 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: stage.cor }}
                    />
                    <span className="text-[14px] leading-[20px] font-medium text-[var(--crm-text)] truncate">
                      {stage.nome}
                    </span>
                  </div>

                  <div className="flex-1 h-2 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                    <motion.div
                      className="h-full rounded-full"
                      initial={prefersReducedMotion ? { width: `${pct}%` } : { width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6, delay: 0.15, ease: cardEase }}
                      style={{
                        backgroundColor: stage.cor,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-5 sm:w-[240px] shrink-0 text-[13px] tabular-nums">
                    <span className="text-[var(--crm-text-muted)]">
                      {stage.leads} {stage.leads === 1 ? 'lead' : 'leads'} ({pct}%)
                    </span>
                    <span className="font-semibold text-[var(--crm-text)] min-w-[100px] text-right">
                      {formatBrl(stage.valor)}
                    </span>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </FintechCard>
      </motion.div>

      {/* Row 4: Horários de contato vs IA + Leads em risco / desengajados */}
      <DashboardExtraInsights
        tenantId={currentTenant?.id}
        contacts={filteredContacts}
        periodDays={effectiveDays}
      />

      {/* Row 5: SLA & Receita fechada acima dos 4 cards finais */}
      <SlaRecoveryRow tenantId={currentTenant?.id} />

      {/* Row 6: Resumo rápido — Activities, Agenda, Ofertas & Associados */}
      <DashboardQuickOverview
        tenantId={currentTenant?.id}
        organizationId={currentTenant?.organization_id}
      />
    </div>
  )
}
