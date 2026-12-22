import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Lock } from 'lucide-react'
import { supabase, LANDING_URL } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'

interface PlanRow {
  id: string
  name: string
  slug: string
  description: string
  monthly_price: number | null
  currency: string
  features: unknown
  is_recommended: boolean
}

export function TrialExpiredScreen() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [subscribingSlug, setSubscribingSlug] = useState<string | null>(null)

  useEffect(() => {
    supabase
      .from('plans')
      .select('id, name, slug, description, monthly_price, currency, features, is_recommended')
      .eq('is_active', true)
      .order('ordem', { ascending: true })
      .then(({ data }) => {
        if (data) setPlans(data as PlanRow[])
      })
  }, [])

  const handleSubscribe = async (planSlug: string) => {
    const fallbackUrl = `${LANDING_URL}/crm/configuracoes?tab=billing`
    if (!currentTenant?.organization_id) {
      navigate('/configuracoes?tab=billing')
      return
    }
    setSubscribingSlug(planSlug)
    try {
      const normalized =
        planSlug === 'starter' || planSlug === 'start' ? 'start' : planSlug
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({
          planSlug: normalized,
          billingInterval: 'monthly',
          currency: 'BRL',
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data?.url) {
        toast.error(data?.error || 'Não foi possível abrir o checkout agora.')
        navigate('/configuracoes?tab=billing')
        return
      }
      window.location.href = String(data.url)
    } catch {
      toast.error('Não foi possível abrir o checkout agora. Redirecionando...')
      window.location.href = fallbackUrl
    } finally {
      setSubscribingSlug(null)
    }
  }

  return (
    <div className="p-5 sm:p-8 max-w-5xl mx-auto space-y-6">
      <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-7 sm:p-8 text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-2xl border border-[rgba(255,189,76,0.35)] bg-[rgba(255,189,76,0.12)] flex items-center justify-center text-[#FFBD4C]">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-[24px] leading-[31px] font-semibold text-[var(--crm-text)]">
          Seu período de teste terminou
        </h1>
        <p className="text-[14px] text-[var(--crm-text-muted)] max-w-xl mx-auto">
          Todos os seus contatos, conversas e configurações estão preservados. Escolha um plano
          abaixo para reativar imediatamente o atendimento e liberar todas as páginas.
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => navigate('/configuracoes?tab=billing')}
            className="text-[13px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] underline underline-offset-4 cursor-pointer"
          >
            Gerenciar plano nas Configurações
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const features = Array.isArray(plan.features) ? (plan.features as string[]).slice(0, 5) : []
          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between bg-[var(--crm-surface)] ${
                plan.is_recommended ? 'border-[var(--crm-accent)]' : 'border-[var(--crm-border)]'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">{plan.name}</h2>
                  <p className="text-[12px] text-[var(--crm-text-muted)] mt-1">{plan.description}</p>
                </div>
                {typeof plan.monthly_price === 'number' && (
                  <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                    {plan.currency === 'BRL' ? 'R$' : '$'} {plan.monthly_price}
                    <span className="text-[13px] font-normal text-[var(--crm-text-muted)]"> /mês</span>
                  </p>
                )}
                <ul className="space-y-2 text-[13px] text-[var(--crm-text-muted)]">
                  {features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#40C4AA] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={subscribingSlug !== null}
                onClick={() => handleSubscribe(plan.slug)}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] disabled:opacity-60 py-2.5 px-4 text-[14px] font-semibold text-white transition-colors cursor-pointer"
              >
                <span>{subscribingSlug === plan.slug ? 'Abrindo...' : 'Assinar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
