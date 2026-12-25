import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Check,
  Lock,
  ShieldCheck,
  Smartphone,
  Zap,
} from 'lucide-react'
import { LANDING_URL } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'

interface PlanCardConfig {
  slug: 'starter' | 'professional' | 'business'
  name: string
  badge?: string
  recommended?: boolean
  monthlyPriceBrl: number
  tagline: string
  quotaSummary: string
  cta: string
  features: string[]
}

const PLAN_CARDS: PlanCardConfig[] = [
  {
    slug: 'starter',
    name: 'Start',
    monthlyPriceBrl: 150,
    tagline: 'Atendimento com IA 24h no WhatsApp para pequenas equipes fecharem mais rápido.',
    quotaSummary: '2 WhatsApp · 3 usuários · 500 leads/mês · 500 créditos IA',
    cta: 'Ativar plano Start',
    features: [
      'Até 2 números de WhatsApp conectados',
      'Até 3 usuários (gestor + equipe)',
      '500 leads/mês e 500 créditos de IA',
      'Agente de IA 24h (texto, áudio e imagem)',
      'Follow-up automático de 24h e 48h',
      'Google Calendar e Google Sheets integrados',
      'Inbox unificado, Pipeline e Lembretes',
      'Relatório semanal de desempenho',
    ],
  },
  {
    slug: 'professional',
    name: 'Professional',
    badge: 'Mais escolhido',
    recommended: true,
    monthlyPriceBrl: 499,
    tagline: 'Automação comercial completa, roteamento inteligente e escala para times em crescimento.',
    quotaSummary: '7 WhatsApp · 15 usuários · 2.000 leads/mês · 3.000 créditos IA',
    cta: 'Desbloquear Professional',
    features: [
      'Tudo do plano Start incluído',
      'Até 7 números de WhatsApp com roteamento por equipe',
      'Até 15 usuários com permissões por perfil',
      '2.000 leads/mês e 3.000 créditos de IA',
      'Fluxos de automação, Funil personalizável e Follow-up avançado',
      'Assistente IA Flowik + Transbordo inteligente (Activities)',
      'Emissão e envio automático de Nota Fiscal sob aprovação',
      'Relatórios de BI comercial com cálculo de ROI',
      'Suporte prioritário',
    ],
  },
  {
    slug: 'business',
    name: 'Business',
    badge: 'Escala total',
    monthlyPriceBrl: 1100,
    tagline: 'Infraestrutura de alta capacidade para operações comerciais robustas e multi-equipes.',
    quotaSummary: '25 WhatsApp · 50 usuários · 6.000 leads/mês · 15.000 créditos IA',
    cta: 'Escalar com Business',
    features: [
      'Tudo do plano Professional incluído',
      'Até 25 números de WhatsApp conectados',
      'Até 50 usuários e múltiplas equipes com visão gerencial',
      '6.000 leads/mês e 15.000 créditos de IA',
      'Governança avançada, auditoria completa e SLA dedicado',
      'Webhooks ilimitados e arquitetura multi-operação',
      'Onboarding dedicado para o time comercial',
    ],
  },
]

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value)
}

export function TrialExpiredScreen() {
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual'>('annual')
  const [subscribingSlug, setSubscribingSlug] = useState<string | null>(null)

  const priceMultiplier = useMemo(
    () => (billingInterval === 'annual' ? 0.85 : 1),
    [billingInterval]
  )

  const handleSubscribe = async (planSlug: 'starter' | 'professional' | 'business') => {
    const fallbackUrl = `${LANDING_URL}/crm/configuracoes?tab=billing`
    if (!currentTenant?.organization_id) {
      navigate('/configuracoes?tab=billing')
      return
    }
    setSubscribingSlug(planSlug)
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({
          planSlug,
          billingInterval,
          currency: 'brl',
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        checkoutUrl?: string
        url?: string
        error?: string
      }
      const targetUrl = data.checkoutUrl || data.url
      if (!res.ok || !targetUrl) {
        toast.error(data?.error || 'Não foi possível abrir o checkout agora.')
        navigate('/configuracoes?tab=billing')
        return
      }
      window.location.assign(String(targetUrl))
    } catch {
      toast.error('Não foi possível abrir o checkout agora. Redirecionando...')
      window.location.assign(fallbackUrl)
    } finally {
      setSubscribingSlug(null)
    }
  }

  return (
    <div className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-3xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-7 sm:p-9 text-center space-y-4 shadow-sm"
      >
        <div className="mx-auto w-12 h-12 rounded-2xl border border-[var(--crm-warning)]/35 bg-[var(--crm-warning-soft)] flex items-center justify-center text-[var(--crm-warning-text)]">
          <Lock className="w-5 h-5" />
        </div>

        <div className="space-y-2 max-w-2xl mx-auto">
          <h1 className="text-[26px] sm:text-[30px] leading-tight font-bold tracking-tight text-[var(--crm-text)]">
            Seu período de teste terminou
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--crm-text-muted)]">
            Todos os seus contatos, conversas, agentes e configurações estão 100% preservados.
            Escolha um plano abaixo para reativar imediatamente o atendimento e liberar todas as
            funcionalidades do CRM.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3.5 py-2 text-[12px] text-[var(--crm-text-muted)]">
          <Smartphone className="w-3.5 h-3.5 text-[var(--crm-warning-text)] shrink-0" />
          <span>
            Por segurança, sua sessão de WhatsApp foi desconectada ao final do teste e pode ser
            reconectada assim que o plano for ativado.
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <div className="inline-flex items-center rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-1">
            <button
              type="button"
              onClick={() => setBillingInterval('monthly')}
              className={`px-4 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors cursor-pointer ${
                billingInterval === 'monthly'
                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                  : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setBillingInterval('annual')}
              className={`px-4 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                billingInterval === 'annual'
                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                  : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
              }`}
            >
              <span>Anual</span>
              <span className="rounded-full bg-[var(--crm-success-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--crm-success-text)]">
                -15%
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate('/configuracoes?tab=billing')}
            className="text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] underline underline-offset-4 cursor-pointer"
          >
            Ver detalhes nas Configurações
          </button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {PLAN_CARDS.map((plan, idx) => {
          const displayedPrice = Math.round(plan.monthlyPriceBrl * priceMultiplier)
          const isBusy = subscribingSlug === plan.slug
          return (
            <motion.div
              key={plan.slug}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className={`rounded-3xl border p-6 flex flex-col justify-between bg-[var(--crm-surface)] transition-shadow ${
                plan.recommended
                  ? 'border-[#2563EB] ring-1 ring-[#2563EB]/30 shadow-[0_20px_50px_rgba(37,99,235,0.14)]'
                  : 'border-[var(--crm-border)] shadow-xs'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[19px] font-bold tracking-tight text-[var(--crm-text)]">
                    {plan.name}
                  </h2>
                  {plan.badge && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        plan.recommended
                          ? 'bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] border border-[var(--crm-accent)]/30'
                          : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border border-[var(--crm-border)]'
                      }`}
                    >
                      {plan.recommended && <Zap className="w-3 h-3" />}
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[34px] font-bold text-[var(--crm-text)] tabular-nums leading-none">
                      {formatBrl(displayedPrice)}
                    </span>
                    <span className="text-[13px] text-[var(--crm-text-muted)]">/mês</span>
                  </div>
                  <p className="text-[11.5px] mt-1.5 font-medium text-[var(--crm-success-text)]">
                    {billingInterval === 'annual'
                      ? `Economia de ${formatBrl((plan.monthlyPriceBrl - displayedPrice) * 12)}/ano no plano anual`
                      : 'Sem fidelidade, cancele quando quiser'}
                  </p>
                </div>

                <p className="text-[13px] leading-relaxed text-[var(--crm-text-muted)]">
                  {plan.tagline}
                </p>

                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[11.5px] font-medium text-[var(--crm-text)]">
                  {plan.quotaSummary}
                </div>

                <ul className="space-y-2.5 pt-1 text-[13px] leading-snug text-[var(--crm-text)]">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          plan.recommended ? 'text-[#2563EB]' : 'text-[var(--crm-success)]'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={subscribingSlug !== null}
                onClick={() => void handleSubscribe(plan.slug)}
                className={`mt-7 w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-[14px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  plan.recommended
                    ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    : 'bg-[var(--crm-primary-pill)] hover:opacity-90 text-[var(--crm-primary-pill-fg)]'
                }`}
              >
                <span>{isBusy ? 'Abrindo checkout...' : plan.cta}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-5 text-[12px] text-[var(--crm-text-muted)] pt-1">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[var(--crm-success)]" />
          Pagamento seguro via Stripe
        </span>
        <span>Ativação imediata após confirmação</span>
        <span>Seus dados permanecem isolados e seguros</span>
      </div>
    </div>
  )
}
