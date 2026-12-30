import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { useTenant } from '@/contexts/TenantContext'
import { useAccess } from '@/contexts/AccessContext'
import { supabase } from '@/lib/supabase'
import {
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import { AlertTriangle, CreditCard } from 'lucide-react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'

interface DayPoint {
  dia: string
  total: number
}

function buildDailySeries(timestamps: Array<string | null | undefined>, days = 14): DayPoint[] {
  const counts = new Map<string, number>()
  const labels: Array<{ key: string; label: string }> = []
  const now = new Date()

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
    counts.set(key, 0)
    labels.push({ key, label })
  }

  for (const raw of timestamps) {
    if (!raw) continue
    const key = String(raw).slice(0, 10)
    if (counts.has(key)) {
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  }

  return labels.map(({ key, label }) => ({ dia: label, total: counts.get(key) || 0 }))
}

function ConsumoSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando consumo">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-44 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          <SkeletonBlock className="h-[248px] rounded-2xl" />
          <SkeletonBlock className="h-[248px] rounded-2xl" />
          <SkeletonBlock className="md:col-span-2 h-[248px] rounded-2xl" />
        </div>
        <SkeletonBlock className="lg:col-span-4 h-[248px] rounded-2xl" />
      </div>
    </div>
  )
}

export function ConsumoPage() {
  const { currentTenant, subscription } = useTenant()
  const { access } = useAccess()
  const prefersReducedMotion = useReducedMotion()
  const [loading, setLoading] = useState(true)
  const [contactsCount, setContactsCount] = useState(0)
  const [contactDates, setContactDates] = useState<string[]>([])
  const [aiCreditsUsed, setAiCreditsUsed] = useState(0)
  const [aiCreditDates, setAiCreditDates] = useState<string[]>([])
  const [whatsappSentCount, setWhatsappSentCount] = useState(0)
  const [whatsappDates, setWhatsappDates] = useState<string[]>([])
  const [assistantUsage, setAssistantUsage] = useState<{
    chars_used: number
    chars_limit: number
    requests_count: number
    resets_at: string
  }>({ chars_used: 0, chars_limit: 500, requests_count: 0, resets_at: '' })

  useEffect(() => {
    if (!currentTenant) return
    let active = true
    setLoading(true)

    const now = new Date()
    const defaultCycleStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()
    const periodStartRaw = (subscription as { current_period_start?: string | null } | null)
      ?.current_period_start
    const cycleStart = periodStartRaw || defaultCycleStart
    const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`

    const aiPromise = currentTenant.organization_id
      ? (
          supabase as unknown as {
            from: (t: string) => {
              select: (s: string) => {
                eq: (c: string, v: string) => {
                  gte: (c2: string, v2: string) => Promise<{
                    data: Array<{ quantity: number; created_at?: string | null }> | null
                  }>
                }
              }
            }
          }
        )
          .from('ai_usage')
          .select('quantity, created_at')
          .eq('organization_id', currentTenant.organization_id)
          .gte('created_at', cycleStart)
      : Promise.resolve({ data: [] as Array<{ quantity: number; created_at?: string | null }> })

    const usageCounterPromise = currentTenant.organization_id
      ? (
          supabase as unknown as {
            from: (t: string) => {
              select: (s: string) => {
                eq: (c: string, v: string) => {
                  order: (c2: string, opts: { ascending: boolean }) => {
                    limit: (n: number) => {
                      maybeSingle: () => Promise<{
                        data: { ai_credits_used?: number | null; leads_used?: number | null } | null
                      }>
                    }
                  }
                }
              }
            }
          }
        )
          .from('usage_counters')
          .select('ai_credits_used, leads_used')
          .eq('organization_id', currentTenant.organization_id)
          .order('period_start', { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null })

    const autoQuotaPromise = (
      supabase as unknown as {
        from: (t: string) => {
          select: (s: string) => {
            eq: (c: string, v: string) => {
              eq: (c2: string, v2: string) => {
                maybeSingle: () => Promise<{
                  data: { leads_processed?: number | null } | null
                }>
              }
            }
          }
        }
      }
    )
      .from('tenant_automation_quotas')
      .select('leads_processed')
      .eq('tenant_id', currentTenant.id)
      .eq('month_key', monthKey)
      .maybeSingle()

    const monthlyAssistantPromise = (
      supabase.rpc as unknown as (
        fn: string,
        args?: Record<string, unknown>
      ) => Promise<{ data: unknown; error: unknown }>
    )('get_ai_monthly_usage', { p_tenant_id: currentTenant.id })

    Promise.all([
      supabase
        .from('contacts')
        .select('id, criado_em')
        .eq('tenant_id', currentTenant.id)
        .gte('criado_em', cycleStart),
      supabase
        .from('messages')
        .select('id, direcao, remetente, criado_em')
        .eq('tenant_id', currentTenant.id)
        .eq('direcao', 'out')
        .gte('criado_em', cycleStart),
      aiPromise,
      usageCounterPromise,
      autoQuotaPromise,
      monthlyAssistantPromise,
    ]).then(([cRes, mRes, aiRes, counterRes, quotaRes, monthlyRes]) => {
      if (!active) return
      const contactsRows = cRes.data || []
      const outboundRows = mRes.data || []
      const aiRows = aiRes.data || []

      const leadsCount = Math.max(
        contactsRows.length,
        Number(counterRes.data?.leads_used || 0),
        Number(quotaRes.data?.leads_processed || 0)
      )
      setContactsCount(leadsCount)
      setContactDates(contactsRows.map((r) => r.criado_em))

      setWhatsappSentCount(outboundRows.length)
      const outboundDates = outboundRows.map((r) => r.criado_em)
      setWhatsappDates(outboundDates)

      const aiUsageSum = aiRows.reduce((acc, r) => acc + (r.quantity || 0), 0)
      const counterCredits = Number(counterRes.data?.ai_credits_used || 0)
      const effectiveAiCredits = Math.max(aiUsageSum, counterCredits, outboundRows.length)
      setAiCreditsUsed(effectiveAiCredits)
      setAiCreditDates(
        outboundRows.length >= aiUsageSum
          ? outboundDates
          : aiRows.map((r) => r.created_at || '')
      )

      if (!monthlyRes.error && monthlyRes.data && typeof monthlyRes.data === 'object') {
        const w = monthlyRes.data as {
          chars_used?: number
          chars_limit?: number
          requests_count?: number
          resets_at?: string
        }
        setAssistantUsage({
          chars_used: Number(w.chars_used || 0),
          chars_limit: Number(w.chars_limit || 500),
          requests_count: Number(w.requests_count || 0),
          resets_at: String(w.resets_at || ''),
        })
      }
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [
    currentTenant?.id,
    currentTenant?.organization_id,
    (subscription as { current_period_start?: string | null } | null)?.current_period_start,
  ])

  const leadsSeries = useMemo(() => buildDailySeries(contactDates, 30), [contactDates])
  const aiSeries = useMemo(() => buildDailySeries(aiCreditDates, 30), [aiCreditDates])
  const whatsappSeries = useMemo(() => buildDailySeries(whatsappDates, 30), [whatsappDates])

  if (loading) {
    return <ConsumoSkeleton />
  }

  const isTrial =
    !access?.is_custom_plan &&
    (access?.acesso === 'trial' ||
      subscription?.status === 'trialing' ||
      subscription?.status === 'trial') &&
    !access?.is_super_admin
  const rawSlug = (access?.plano || subscription?.plan_slug || currentTenant?.plano || 'start').toLowerCase()
  const slug = rawSlug === 'business' ? 'business' : rawSlug === 'professional' ? 'professional' : 'start'
  const cl = access?.custom_limits || null
  const defaultMaxLeads = isTrial ? 50 : slug === 'business' ? 6000 : slug === 'professional' ? 2000 : 500
  const defaultMaxAi = isTrial ? 50 : slug === 'business' ? 15000 : slug === 'professional' ? 3000 : 500
  const defaultMaxWhatsapp = isTrial ? 50 : slug === 'business' ? 15000 : slug === 'professional' ? 5000 : 1000
  const maxLeads =
    typeof cl?.maxLeadsPerMonth === 'number' && cl.maxLeadsPerMonth > 0
      ? cl.maxLeadsPerMonth
      : defaultMaxLeads
  const maxAi =
    typeof cl?.aiCreditsMonthly === 'number' && cl.aiCreditsMonthly > 0
      ? cl.aiCreditsMonthly
      : defaultMaxAi
  const maxWhatsapp =
    typeof cl?.maxWhatsappMessages === 'number' && cl.maxWhatsappMessages > 0
      ? cl.maxWhatsappMessages
      : defaultMaxWhatsapp

  const meters = [
    {
      id: 'leads',
      label: 'Leads processados',
      subtitle: isTrial ? 'Limite do período de teste (3 dias)' : 'Ciclo mensal atual (últimos 30 dias)',
      used: contactsCount,
      limit: maxLeads,
      color: '#2563EB',
      series: leadsSeries,
      wide: false,
    },
    {
      id: 'ai',
      label: 'Créditos de IA',
      subtitle: '1 crédito por mensagem enviada ao lead',
      used: aiCreditsUsed,
      limit: maxAi,
      color: '#40C4AA',
      series: aiSeries,
      wide: false,
    },
    {
      id: 'whatsapp',
      label: 'Mensagens WhatsApp',
      subtitle: isTrial ? 'Limite do período de teste (3 dias)' : 'Envios registrados no ciclo atual',
      used: whatsappSentCount,
      limit: maxWhatsapp,
      color: '#3B82F6',
      series: whatsappSeries,
      wide: false,
    },
    {
      id: 'assistant',
      label: 'Assistente Flowik (mensal)',
      subtitle: isTrial
        ? `Limite do período de teste (3 dias) · ${assistantUsage.requests_count} uso(s)`
        : assistantUsage.resets_at
        ? `Renova em ${new Date(assistantUsage.resets_at).toLocaleDateString('pt-BR')} · ${assistantUsage.requests_count} uso(s)`
        : 'Caracteres usados no mês',
      used: assistantUsage.chars_used,
      limit: isTrial
        ? Math.min(500, Math.max(1, assistantUsage.chars_limit))
        : Math.max(1, assistantUsage.chars_limit),
      color: '#8B5CF6',
      series: leadsSeries.map((pt, i, arr) => ({
        dia: pt.dia,
        total: i === arr.length - 1 ? assistantUsage.chars_used : 0,
      })),
      wide: false,
    },
  ]

  const planName = isTrial
    ? 'Trial Gratuito (3 dias)'
    : subscription?.plan_name || (slug === 'business' ? 'Business' : slug === 'professional' ? 'Professional' : 'Start')
  const statusLabel = isTrial
    ? typeof access?.dias_restantes === 'number'
      ? `Trial (${access.dias_restantes}d restantes)`
      : 'Em teste (3 dias)'
    : subscription?.status === 'active' || !subscription?.status
    ? 'Ativo'
    : subscription.status
  const statusTone = isTrial ? 'warning' : 'success'
  const periodEndIso = isTrial
    ? access?.trial_fim || subscription?.trial_ends_at || subscription?.current_period_end
    : subscription?.current_period_end
  const periodEndLabel = isTrial ? 'Término do teste' : 'Renovação'
  const ease = [0.22, 1, 0.36, 1] as const

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Consumo"
        subtitle="Acompanhe os limites do plano atual e o uso do ciclo"
        actions={
          <Link
            to="/configuracoes?tab=billing"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] hover:opacity-90 text-[13px] font-semibold transition-opacity"
          >
            <CreditCard className="w-4 h-4" />
            <span>Gerenciar assinatura</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {meters.map((m, idx) => {
            const pct = Math.min(100, Math.round((m.used / Math.max(m.limit, 1)) * 100))
            const alertLevel = pct >= 100 ? '100%' : pct >= 85 ? '85%' : pct >= 70 ? '70%' : null
            const barColor =
              pct >= 100
                ? 'bg-[var(--crm-danger)]'
                : pct >= 85
                ? 'bg-[var(--crm-warning)]'
                : ''
            const gradId = `consumo-grad-${m.id}`

            return (
              <motion.div
                key={m.id}
                className={m.wide ? 'md:col-span-2' : ''}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: idx * 0.06, ease }}
              >
                <FintechCard className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="block text-[14px] font-semibold text-[var(--crm-text)]">
                        {m.label}
                      </span>
                      <span className="block text-[12px] text-[var(--crm-text-muted)]">
                        {m.subtitle}
                      </span>
                    </div>
                    {alertLevel && (
                      <StatusBadge tone={pct >= 100 ? 'danger' : 'warning'}>
                        <AlertTriangle className="w-3 h-3" />
                        <span>{alertLevel}</span>
                      </StatusBadge>
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-[18px] font-semibold text-[var(--crm-text)]">
                      {m.used.toLocaleString('pt-BR')}
                      <span className="text-[13px] font-normal text-[var(--crm-text-muted)]">
                        {' '}
                        / {m.limit.toLocaleString('pt-BR')}
                      </span>
                    </span>
                    <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                      {pct}%
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
                    <motion.div
                      className={`h-full rounded-full ${barColor}`}
                      style={barColor ? undefined : { backgroundColor: m.color }}
                      initial={
                        prefersReducedMotion
                          ? { width: `${Math.max(pct, m.used > 0 ? 2 : 0)}%` }
                          : { width: 0 }
                      }
                      animate={{ width: `${Math.max(pct, m.used > 0 ? 2 : 0)}%` }}
                      transition={{ duration: 0.55, delay: 0.12 + idx * 0.06, ease }}
                    />
                  </div>

                  <div className="h-[92px] w-full pt-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={m.series} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                        <defs>
                          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={m.color} stopOpacity={0.28} />
                            <stop offset="100%" stopColor={m.color} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <XAxis
                          dataKey="dia"
                          axisLine={false}
                          tickLine={false}
                          interval="preserveStartEnd"
                          minTickGap={24}
                          tick={{ fill: 'var(--crm-text-subtle)', fontSize: 10 }}
                        />
                        <Tooltip
                          cursor={{ stroke: 'var(--crm-border-strong)', strokeDasharray: '3 3' }}
                          contentStyle={{
                            backgroundColor: 'var(--crm-surface)',
                            border: '1px solid var(--crm-border-strong)',
                            borderRadius: '8px',
                            color: 'var(--crm-text)',
                            fontSize: '12px',
                            padding: '6px 10px',
                          }}
                          formatter={(val) => [Number(val).toLocaleString('pt-BR'), m.label]}
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          stroke={m.color}
                          strokeWidth={2}
                          fill={`url(#${gradId})`}
                          isAnimationActive={!prefersReducedMotion}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </FintechCard>
              </motion.div>
            )
          })}
        </div>

        {/* Cartão lateral "Status da conta" */}
        <motion.div
          className="lg:col-span-4"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, delay: 0.18, ease }}
        >
          <FintechCard className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Status da conta</h2>
            <div className="divide-y divide-[var(--crm-border)] text-[14px]">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--crm-text-muted)]">Plano atual</span>
                <span className="font-semibold text-[var(--crm-text)] capitalize">{planName}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--crm-text-muted)]">Status</span>
                <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
              </div>
              {periodEndIso && (
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[var(--crm-text-muted)]">{periodEndLabel}</span>
                  <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                    {new Date(periodEndIso).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--crm-text-muted)]">Créditos usados</span>
                <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                  {aiCreditsUsed.toLocaleString('pt-BR')} / {maxAi.toLocaleString('pt-BR')}
                </span>
              </div>
            </div>
            <Link
              to="/configuracoes?tab=billing"
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--crm-text)] transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>Abrir Billing nas Configurações</span>
            </Link>
          </FintechCard>
        </motion.div>
      </div>
    </div>
  )
}
