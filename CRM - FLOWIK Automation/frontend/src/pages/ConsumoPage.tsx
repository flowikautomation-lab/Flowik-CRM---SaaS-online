import { useEffect, useState } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { supabase, LANDING_URL } from '@/lib/supabase'
import {
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import { AlertTriangle, CreditCard, ExternalLink } from 'lucide-react'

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
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-44 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBlock key={i} className="h-[132px] rounded-2xl" />
          ))}
        </div>
        <SkeletonBlock className="lg:col-span-4 h-[180px] rounded-2xl" />
      </div>
    </div>
  )
}

export function ConsumoPage() {
  const { currentTenant, subscription } = useTenant()
  const [loading, setLoading] = useState(true)
  const [contactsCount, setContactsCount] = useState(0)
  const [aiCreditsUsed, setAiCreditsUsed] = useState(0)
  const [whatsappSentCount, setWhatsappSentCount] = useState(0)

  useEffect(() => {
    if (!currentTenant) return
    let active = true
    setLoading(true)

    const aiPromise = currentTenant.organization_id
      ? (
          supabase as unknown as {
            from: (t: string) => {
              select: (s: string) => {
                eq: (c: string, v: string) => Promise<{ data: Array<{ quantity: number }> | null }>
              }
            }
          }
        )
          .from('ai_usage')
          .select('quantity')
          .eq('organization_id', currentTenant.organization_id)
      : Promise.resolve({ data: [] as Array<{ quantity: number }> })

    Promise.all([
      supabase
        .from('contacts')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', currentTenant.id),
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', currentTenant.id)
        .eq('direcao', 'out'),
      aiPromise,
    ]).then(([cRes, mRes, aiRes]) => {
      if (!active) return
      setContactsCount(cRes.count || 0)
      setWhatsappSentCount(mRes.count || 0)
      const sum = (aiRes.data || []).reduce((acc, r) => acc + (r.quantity || 0), 0)
      setAiCreditsUsed(sum)
      setLoading(false)
    })

    return () => {
      active = false
    }
  }, [currentTenant?.id, currentTenant?.organization_id])

  if (loading) {
    return <ConsumoSkeleton />
  }

  const slug = (subscription?.plan_slug || currentTenant?.plano || 'professional').toLowerCase()
  const maxLeads = slug === 'business' ? 50000 : slug === 'starter' || slug === 'start' ? 1000 : 10000
  const maxAi = slug === 'business' ? 15000 : slug === 'starter' || slug === 'start' ? 500 : 3000

  const meters = [
    { label: 'Leads processados', used: contactsCount, limit: maxLeads },
    { label: 'Créditos de IA', used: aiCreditsUsed, limit: maxAi },
    { label: 'Mensagens WhatsApp', used: whatsappSentCount, limit: 5000 },
    { label: 'Envios de e-mail', used: 0, limit: 5000 },
  ]

  const planName = subscription?.plan_name || currentTenant?.plano || 'Professional'
  const statusLabel = subscription?.status === 'active' || !subscription?.status ? 'Ativo' : subscription.status

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Consumo"
        subtitle="Acompanhe os limites do plano atual e o uso do ciclo"
        actions={
          <a
            href={`${LANDING_URL}/billing`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] hover:opacity-90 text-[13px] font-semibold transition-opacity"
          >
            <CreditCard className="w-4 h-4" />
            <span>Gerenciar assinatura</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {meters.map((m) => {
            const pct = Math.min(100, Math.round((m.used / Math.max(m.limit, 1)) * 100))
            const alertLevel = pct >= 100 ? '100%' : pct >= 85 ? '85%' : pct >= 70 ? '70%' : null
            const barColor =
              pct >= 100
                ? 'bg-[var(--crm-danger)]'
                : pct >= 85
                ? 'bg-[var(--crm-warning)]'
                : 'bg-[var(--crm-accent)]'

            return (
              <FintechCard key={m.label} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                    {m.label}
                  </span>
                  {alertLevel && (
                    <StatusBadge tone={pct >= 100 ? 'danger' : 'warning'}>
                      <AlertTriangle className="w-3 h-3" />
                      <span>{alertLevel}</span>
                    </StatusBadge>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                    {m.used.toLocaleString('pt-BR')}
                    <span className="font-normal text-[var(--crm-text-muted)]">
                      {' '}
                      / {m.limit.toLocaleString('pt-BR')}
                    </span>
                  </span>
                  <span className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    {pct}%
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-[var(--crm-surface-3)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.max(pct, m.used > 0 ? 2 : 0)}%` }}
                  />
                </div>
              </FintechCard>
            )
          })}
        </div>

        {/* Cartão lateral "Status da conta" */}
        <FintechCard className="lg:col-span-4 space-y-4">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Status da conta</h2>
          <div className="divide-y divide-[var(--crm-border)] text-[14px]">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[var(--crm-text-muted)]">Plano atual</span>
              <span className="font-semibold text-[var(--crm-text)] capitalize">{planName}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-[var(--crm-text-muted)]">Status</span>
              <StatusBadge tone="success">{statusLabel}</StatusBadge>
            </div>
            {subscription?.current_period_end && (
              <div className="py-2.5 flex items-center justify-between gap-3">
                <span className="text-[var(--crm-text-muted)]">Renovação</span>
                <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                  {new Date(subscription.current_period_end).toLocaleDateString('pt-BR')}
                </span>
              </div>
            )}
          </div>
        </FintechCard>
      </div>
    </div>
  )
}
