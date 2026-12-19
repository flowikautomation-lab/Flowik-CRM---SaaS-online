import { useState, useEffect } from 'react'
import { useTenant } from '@/contexts/TenantContext'
import { supabase, LANDING_URL } from '@/lib/supabase'
import { Gauge, AlertTriangle, CreditCard, ExternalLink } from 'lucide-react'

export function ConsumoPage() {
  const { currentTenant, subscription } = useTenant()
  const [contactsCount, setContactsCount] = useState(0)
  const [aiCreditsUsed, setAiCreditsUsed] = useState(0)

  useEffect(() => {
    if (!currentTenant) return
    supabase
      .from('contacts')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', currentTenant.id)
      .then(({ count }) => setContactsCount(count || 0))

    if (currentTenant.organization_id) {
      ;(supabase as unknown as {
        from: (t: string) => {
          select: (s: string) => {
            eq: (c: string, v: string) => Promise<{ data: Array<{ quantity: number }> | null }>
          }
        }
      })
        .from('ai_usage')
        .select('quantity')
        .eq('organization_id', currentTenant.organization_id)
        .then(({ data }) => {
          const sum = (data || []).reduce((acc, r) => acc + (r.quantity || 0), 0)
          setAiCreditsUsed(sum)
        })
    }
  }, [currentTenant])

  const maxLeads = subscription?.plan_slug === 'business' ? 50000 : subscription?.plan_slug === 'starter' ? 1000 : 10000
  const maxAi = subscription?.plan_slug === 'business' ? 15000 : subscription?.plan_slug === 'starter' ? 500 : 3000

  const meters = [
    { label: 'Leads Processados', used: contactsCount, limit: maxLeads },
    { label: 'Créditos de IA', used: aiCreditsUsed, limit: maxAi },
    { label: 'Segmentos SMS (Twilio)', used: 0, limit: 1000 },
    { label: 'Envios de E-mail (Resend)', used: 0, limit: 5000 },
    { label: 'Minutos de Voz IA (Vapi)', used: 0, limit: 300 },
  ]

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Controle de Consumo &amp; Faturamento
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-white/55">
            Acompanhamento de limites do plano, alertas automáticos (70%, 85% e 100%) e portal de
            assinatura Stripe.
          </p>
        </div>

        <a
          href={`${LANDING_URL}/billing`}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
        >
          <CreditCard className="w-4 h-4" />
          <span>Gerenciar Assinatura &amp; Faturas</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Plan Summary */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB]">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-white/50">Plano Atual</p>
            <p className="text-base font-semibold text-white uppercase">
              {subscription?.plan_name || currentTenant?.plano || 'Active'}
            </p>
          </div>
        </div>
        <div className="text-xs font-mono text-white/60">
          Status:{' '}
          <span className="text-emerald-400 uppercase">{subscription?.status || 'active'}</span>
          {subscription?.current_period_end && (
            <span className="ml-4">
              Renovação: {new Date(subscription.current_period_end).toLocaleDateString('pt-BR')}
            </span>
          )}
        </div>
      </div>

      {/* Usage Meters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {meters.map((m) => {
          const pct = Math.min(100, Math.round((m.used / Math.max(m.limit, 1)) * 100))
          const alertLevel = pct >= 100 ? '100%' : pct >= 85 ? '85%' : pct >= 70 ? '70%' : null
          return (
            <div
              key={m.label}
              className="rounded-2xl border border-white/[0.07] bg-[#111217] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white">{m.label}</span>
                {alertLevel && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <AlertTriangle className="w-3 h-3" />
                    Alerta {alertLevel}
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between text-xs font-mono">
                <span className="text-white">
                  {m.used.toLocaleString('pt-BR')} / {m.limit.toLocaleString('pt-BR')}
                </span>
                <span className="text-[#A4ABB8]">{pct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-white/[0.07] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    pct >= 85 ? 'bg-amber-400' : 'bg-[#2563EB]'
                  }`}
                  style={{ width: `${Math.max(pct, 2)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
