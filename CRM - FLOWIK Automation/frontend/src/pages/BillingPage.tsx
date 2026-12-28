import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import { AlertTriangle, Check, CreditCard, ExternalLink, Eye } from 'lucide-react'
import { Refund7DaysCard } from '@/components/billing/Refund7DaysCard'

interface PlanItem {
  id: string
  slug: string
  name: string
  description: string | null
  monthly_price: number | null
  currency: string
  ordem: number
  limits: Record<string, unknown> | null
}

type BillingInterval = 'monthly' | 'annual' | 'biennial'

function BillingSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando billing">
      <div className="space-y-2">
        <SkeletonBlock className="h-[31px] w-32" />
        <SkeletonBlock className="h-[20px] w-80" />
      </div>
      <SkeletonBlock className="h-32 rounded-2xl" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <SkeletonBlock key={i} className="h-72 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

function formatPrice(centsOrUnits: number | null | undefined): string {
  if (typeof centsOrUnits !== 'number' || !Number.isFinite(centsOrUnits)) return 'Sob consulta'
  const value = centsOrUnits > 5000 ? centsOrUnits / 100 : centsOrUnits
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value)
}

export function BillingPage() {
  const { currentTenant, canManageWorkspace } = useTenant()
  const { access, refetchAccess } = useAccess()
  const [plans, setPlans] = useState<PlanItem[]>([])
  const [loading, setLoading] = useState(true)
  const [interval, setInterval] = useState<BillingInterval>('annual')
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const [portalLoading, setPortalLoading] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { data } = await supabase
          .from('plans')
          .select('id, slug, name, description, monthly_price, currency, ordem, limits')
          .eq('is_active', true)
          .order('ordem', { ascending: true })
        if (active) setPlans((data || []) as unknown as PlanItem[])
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const handleCheckout = async (planSlug: string) => {
    if (!currentTenant || !canManageWorkspace) return
    setCheckoutPlan(planSlug)
    try {
      const { data, error } = await supabase.functions.invoke('billing-checkout', {
        body: {
          tenant_id: currentTenant.id,
          plan_slug: planSlug,
          billing_interval: interval,
        },
      })
      if (error) throw error
      const res = data as { checkoutUrl?: string; error?: string } | null
      if (res?.error) throw new Error(res.error)
      if (!res?.checkoutUrl) throw new Error('URL de checkout indisponível.')
      window.location.assign(res.checkoutUrl)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao iniciar checkout.')
    } finally {
      setCheckoutPlan(null)
    }
  }

  const handlePortal = async () => {
    if (!canManageWorkspace) return
    setPortalLoading(true)
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST' })
      const data = (await res.json()) as { url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error || 'Portal indisponível.')
      window.location.assign(data.url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao abrir portal de faturas.')
    } finally {
      setPortalLoading(false)
    }
  }

  if (loading) return <BillingSkeleton />

  const isTrial = access?.acesso === 'trial'
  const isPaid = access?.acesso === 'pago'
  const isBlocked = access?.acesso === 'bloqueado'
  const daysLeft = access?.dias_restantes ?? 0

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Billing"
        subtitle="Acompanhe seu plano atual, período de teste, renovação e faturas"
        actions={
          canManageWorkspace && isPaid ? (
            <FintechButton
              variant="secondary"
              loading={portalLoading}
              onClick={() => void handlePortal()}
            >
              <ExternalLink className="w-4 h-4" />
              <span>Gerenciar faturas</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização: apenas Owner e Admin podem assinar ou alterar o plano.</span>
        </div>
      )}

      {/* Status atual */}
      <FintechCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text)]">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  {isTrial
                    ? 'Período de teste gratuito'
                    : isPaid
                    ? `Plano ${access?.plano || 'Ativo'}`
                    : 'Assinatura encerrada'}
                </h2>
                <StatusBadge
                  tone={isPaid ? 'success' : isTrial ? 'warning' : 'danger'}
                >
                  {isPaid ? 'Ativo' : isTrial ? 'Trial' : 'Expirado'}
                </StatusBadge>
              </div>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                {isTrial && access?.trial_fim
                  ? `Termina em ${daysLeft <= 1 ? 'menos de 1 dia' : `${daysLeft} dias`} (${format(new Date(access.trial_fim), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}).`
                  : isPaid && access?.valido_ate
                  ? `Próxima renovação em ${format(new Date(access.valido_ate), 'dd/MM/yyyy', { locale: ptBR })}.`
                  : isBlocked
                  ? 'Seus dados estão preservados. Assine um plano para reativar todos os recursos.'
                  : 'Status sincronizado em tempo real com o servidor.'}
              </p>
            </div>
          </div>

          <SegmentedControl
            options={[
              { value: 'monthly' as const, label: 'Mensal' },
              { value: 'annual' as const, label: 'Anual' },
              { value: 'biennial' as const, label: '24 meses' },
            ]}
            value={interval}
            onChange={setInterval}
          />
        </div>

        {isTrial && (
          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#40C4AA] transition-all"
                style={{
                  width: `${Math.min(100, Math.max(10, Math.round(((3 - Math.min(3, daysLeft)) / 3) * 100)))}%`,
                }}
              />
            </div>
          </div>
        )}

        {access?.cancelar_no_fim && access?.valido_ate && (
          <div className="rounded-xl border border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-warning)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Cancelamento agendado para{' '}
              {format(new Date(access.valido_ate), 'dd/MM/yyyy', { locale: ptBR })}. Você mantém acesso total até lá.
            </span>
          </div>
        )}
      </FintechCard>

      <Refund7DaysCard
        canManage={canManageWorkspace}
        isPaid={isPaid}
        onRefunded={() => {
          void refetchAccess()
        }}
      />

      {/* Cards de planos */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((plan) => {
          const isCurrent = isPaid && (access?.plano || '').toLowerCase() === plan.slug.toLowerCase()
          const baseMonthly = typeof plan.monthly_price === 'number' ? plan.monthly_price : null
          const price =
            baseMonthly == null
              ? null
              : interval === 'annual'
              ? Math.round(baseMonthly * 0.85)
              : interval === 'biennial'
              ? Math.round(baseMonthly * 0.75)
              : baseMonthly
          const maxLeads = Number(plan.limits?.maxLeads ?? 0)
          const maxUsers = Number(plan.limits?.maxUsers ?? 0)

          return (
            <FintechCard key={plan.id} className="flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">{plan.name}</h3>
                  {isCurrent && <StatusBadge tone="success">Atual</StatusBadge>}
                </div>
                <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                  {formatPrice(price)}
                  <span className="text-[13px] font-normal text-[var(--crm-text-muted)]"> /mês</span>
                </p>
                {plan.description && (
                  <p className="text-[13px] text-[var(--crm-text-muted)]">{plan.description}</p>
                )}
                <ul className="space-y-2 pt-2 text-[13px] text-[var(--crm-text)]">
                  <li className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                    <span>Todas as páginas do CRM desbloqueadas</span>
                  </li>
                  {maxLeads > 0 && (
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                      <span>Até {maxLeads.toLocaleString('pt-BR')} leads/mês</span>
                    </li>
                  )}
                  {maxUsers > 0 && (
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                      <span>Até {maxUsers} usuários</span>
                    </li>
                  )}
                </ul>
              </div>

              <FintechButton
                variant={plan.slug === 'professional' ? 'primary' : 'contrast'}
                disabled={!canManageWorkspace || isCurrent}
                loading={checkoutPlan === plan.slug}
                onClick={() => void handleCheckout(plan.slug)}
                className="w-full"
              >
                {isCurrent ? 'Plano ativo' : isPaid ? 'Mudar plano' : 'Assinar'}
              </FintechButton>
            </FintechCard>
          )
        })}
      </div>
    </div>
  )
}

export default BillingPage
