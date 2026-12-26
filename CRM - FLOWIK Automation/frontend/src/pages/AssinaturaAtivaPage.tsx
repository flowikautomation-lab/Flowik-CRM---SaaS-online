import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  GitBranch,
  Loader2,
  Plug,
  SlidersHorizontal,
} from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'

interface UnlockedModule {
  id: string
  route: string
  title: string
  badge: string
  summary: string
  howToUse: string[]
  icon: React.ComponentType<{ className?: string }>
  accent: string
  glow: string
}

const UNLOCKED_MODULES: UnlockedModule[] = [
  {
    id: 'assistente',
    route: '/assistente',
    title: 'Assistente de IA Flowik',
    badge: 'Copiloto',
    summary:
      'Seu copiloto operacional dentro do CRM para analisar o funil, criar fluxos e editar agentes com aprovação em 1 clique.',
    howToUse: [
      'Peça diagnósticos sobre leads, taxas de conversão ou gargalos do funil.',
      'Solicite alterações em prompts, skills ou fluxos do seu agente.',
      'Revise e clique em Permitir antes que qualquer mudança seja aplicada.',
    ],
    icon: Bot,
    accent: '#60A5FA',
    glow: 'rgba(59, 130, 246, 0.28)',
  },
  {
    id: 'fluxos',
    route: '/fluxos',
    title: 'Fluxos de Automação Visual',
    badge: 'Automação',
    summary:
      'Monte jornadas sem código com gatilhos, condições e follow-ups automáticos para responder e mover leads 24/7.',
    howToUse: [
      'Clique em Novo fluxo e escolha o gatilho de entrada.',
      'Adicione condições por tag, etapa ou temperatura do lead.',
      'Ative o fluxo e acompanhe as execuções em tempo real.',
    ],
    icon: GitBranch,
    accent: '#22D3EE',
    glow: 'rgba(6, 182, 212, 0.26)',
  },
  {
    id: 'funil',
    route: '/funil',
    title: 'Funil de Vendas com IA',
    badge: 'Estratégia',
    summary:
      'Defina o nome e as regras de cada etapa para o agente de IA conduzir leads de frios até quentes com precisão.',
    howToUse: [
      'Crie ou edite as etapas que representam seu processo comercial.',
      'Descreva o objetivo e o critério de avanço de cada fase.',
      'A IA aplica essas instruções automaticamente nas conversas do WhatsApp.',
    ],
    icon: SlidersHorizontal,
    accent: '#40C4AA',
    glow: 'rgba(64, 196, 170, 0.26)',
  },
  {
    id: 'activities',
    route: '/activities',
    title: 'Transbordo Inteligente (Activities)',
    badge: 'Tempo real',
    summary:
      'Quando a IA precisar de ajuda ou não souber responder uma pergunta, surge um card colorido para o time assumir.',
    howToUse: [
      'Fique atento ao selo no menu lateral e às notificações do navegador.',
      'Identifique rapidamente pela cor se é pedido de ajuda ou dúvida aberta.',
      'Assuma a conversa em 1 clique e marque como resolvido ao finalizar.',
    ],
    icon: Activity,
    accent: '#FBBF24',
    glow: 'rgba(245, 158, 11, 0.26)',
  },
  {
    id: 'relatorios',
    route: '/relatorios',
    title: 'Relatórios e Performance',
    badge: 'Métricas',
    summary:
      'Acompanhe conversão, SLA, volume por canal e comparativo de eficiência entre IA e atendimento humano.',
    howToUse: [
      'Filtre o período desejado para acompanhar tendências de receita.',
      'Compare tempo de resposta da IA versus equipe humana.',
      'Use os dados para ajustar objeções, FAQ e metas do funil.',
    ],
    icon: BarChart3,
    accent: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.26)',
  },
  {
    id: 'integracoes',
    route: '/integracoes',
    title: 'Integrações Completas',
    badge: 'Omnichannel',
    summary:
      'Notion, Telegram, Instagram Direct e Facebook Messenger agora estão liberados junto com WhatsApp, Calendar, Sheets e Webhooks.',
    howToUse: [
      'Acesse Integrações e clique em Conectar no aplicativo desejado.',
      'Habilite leitura e envio na aba Integrações do seu Agente de IA.',
      'Sincronize agendamentos e bases de produtos automaticamente.',
    ],
    icon: Plug,
    accent: '#34D399',
    glow: 'rgba(16, 185, 129, 0.26)',
  },
]

const PLAN_NAMES: Record<string, string> = {
  start: 'Start',
  starter: 'Start',
  professional: 'Professional',
  business: 'Business',
}

export function AssinaturaAtivaPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const reduceMotion = useReducedMotion()
  const { access, refetchAccess } = useAccess()
  const { refreshProfile } = useAuth()
  const { refreshTenants } = useTenant()

  const sessionId = searchParams.get('session_id')
  const subscriptionId = searchParams.get('subscription_id')
  const planHint = searchParams.get('plan')
  const txKey = subscriptionId || sessionId || ''
  const confirmStartedRef = useRef(false)
  const [confirming, setConfirming] = useState(() => {
    if (!txKey) return false
    try {
      return window.sessionStorage.getItem(`flowik:confirmed-tx:${txKey}`) !== '1'
    } catch {
      return true
    }
  })
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirmedPlanName, setConfirmedPlanName] = useState<string | null>(
    planHint ? PLAN_NAMES[planHint.toLowerCase()] || null : null
  )
  const [expandedId, setExpandedId] = useState<string>('assistente')

  useEffect(() => {
    let active = true
    if (!txKey) {
      setConfirming(false)
      return
    }

    const storageKey = `flowik:confirmed-tx:${txKey}`
    try {
      if (window.sessionStorage.getItem(storageKey) === '1') {
        setConfirming(false)
        return
      }
    } catch {
      // ignore storage errors
    }

    if (confirmStartedRef.current) return
    confirmStartedRef.current = true

    const stripTxFromUrl = () => {
      try {
        const url = new URL(window.location.href)
        url.searchParams.delete('session_id')
        url.searchParams.delete('subscription_id')
        const nextSearch = url.searchParams.toString()
        window.history.replaceState({}, '', `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}`)
      } catch {
        // ignore URL cleanup errors
      }
    }

    const runConfirm = async () => {
      setConfirming(true)
      setConfirmError(null)
      try {
        const endpoint = subscriptionId
          ? '/api/billing/confirm-subscription'
          : '/api/billing/confirm-checkout'
        const payload = subscriptionId ? { subscriptionId } : { sessionId }
        const res = await fetch(endpoint, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean
          planName?: string
          error?: string
        }
        if (!active) return
        if (!res.ok) {
          setConfirmError(
            data.error ||
              'Recebemos seu retorno da Stripe. Se algum módulo ainda estiver bloqueado, aguarde alguns segundos e atualize a página.'
          )
        } else {
          try {
            window.sessionStorage.setItem(storageKey, '1')
          } catch {
            // ignore storage errors
          }
          if (data.planName) {
            setConfirmedPlanName(data.planName)
          }
          stripTxFromUrl()
        }
        await Promise.all([
          refetchAccess(),
          refreshProfile(),
          refreshTenants({ silent: true }),
        ])
      } catch {
        if (active) {
          setConfirmError(
            'Não foi possível confirmar automaticamente agora. Verifique sua conexão e recarregue em instantes.'
          )
        }
      } finally {
        if (active) setConfirming(false)
      }
    }

    void runConfirm()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txKey])

  const fallbackPlan = PLAN_NAMES[(access?.plano || 'professional').toLowerCase()] || 'Professional'
  const displayPlanName = confirmedPlanName || fallbackPlan

  return (
    <div className="relative min-h-[calc(100vh-56px)] overflow-hidden px-5 sm:px-8 py-8 sm:py-12">
      {/* Subtle atmospheric glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 55% 40% at 50% 0%, rgba(64,196,170,0.14) 0%, transparent 65%), radial-gradient(ellipse 40% 35% at 85% 30%, rgba(37,99,235,0.10) 0%, transparent 65%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1040px] space-y-8">
        {/* Hero Celebration Header */}
        <motion.section
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0.15 : 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-3xl border border-white/12 bg-[var(--crm-surface)]/90 backdrop-blur-xl p-7 sm:p-10 text-center space-y-5 shadow-[0_24px_70px_rgba(0,0,0,0.32)]"
        >
          {/* Glossy animated confirmation medallion */}
          <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
            <motion.div
              aria-hidden="true"
              animate={
                reduceMotion
                  ? undefined
                  : { scale: [0.92, 1.16, 0.92], opacity: [0.45, 0.85, 0.45] }
              }
              transition={
                reduceMotion
                  ? undefined
                  : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
              }
              className="absolute inset-0 rounded-3xl blur-xl"
              style={{ background: 'rgba(64, 196, 170, 0.42)' }}
            />
            <motion.div
              initial={reduceMotion ? { opacity: 0 } : { scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="relative w-16 h-16 rounded-2xl border border-[#40C4AA]/40 flex items-center justify-center overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.28)]"
              style={{
                background:
                  'linear-gradient(155deg, rgba(22, 46, 48, 0.95) 0%, rgba(12, 16, 23, 0.98) 100%)',
              }}
            >
              {confirming ? (
                <Loader2 className="w-7 h-7 text-[#40C4AA] animate-spin" />
              ) : (
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <motion.path
                    d="M5 12.5L9.8 17.2L19 7.5"
                    stroke="#40C4AA"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={reduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.12 }}
                  />
                </svg>
              )}
            </motion.div>
          </div>

          <div className="space-y-2.5 max-w-2xl mx-auto">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#40C4AA]/35 bg-[rgba(64,196,170,0.12)] px-3.5 py-1 text-[12px] font-medium text-[#40C4AA]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#40C4AA]" />
              {confirming
                ? 'Ativando sua assinatura e desbloqueando módulos...'
                : 'Plano ativo e recursos desbloqueados'}
            </span>
            <h1 className="text-[28px] sm:text-[34px] leading-[36px] sm:leading-[42px] font-semibold tracking-[-0.02em] text-[var(--crm-text)]">
              Obrigado por assinar o Flowik {displayPlanName.trim()}!
            </h1>
            <p className="text-[14.5px] sm:text-[15.5px] leading-[23px] text-[var(--crm-text-muted)]">
              Sua assinatura foi confirmada com sucesso. Todas as páginas do seu plano já estão liberadas no menu lateral para você escalar atendimento e vendas com IA.
            </p>
          </div>

          {confirmError && (
            <div className="mx-auto max-w-xl rounded-xl border border-[rgba(255,189,76,0.35)] bg-[var(--crm-warning-soft)] px-4 py-2.5 text-[13px] text-[var(--crm-warning)]">
              {confirmError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <motion.button
              type="button"
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              onClick={() => navigate('/dashboard')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#F8F9FB] hover:bg-[#DFE1E6] px-5 py-2.5 text-[14px] font-semibold text-[#0B0C10] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Ir para o Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>
            <motion.button
              type="button"
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.98 }}
              onClick={() => navigate('/assistente')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] px-5 py-2.5 text-[14px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bot className="w-4 h-4 text-[#60A5FA]" />
              <span>Abrir Assistente de IA</span>
            </motion.button>
          </div>
        </motion.section>

        {/* Interactive Guide to Newly Unlocked Pages */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--crm-text)]">
                Conheça suas novas páginas desbloqueadas
              </h2>
              <p className="text-[13.5px] text-[var(--crm-text-muted)] mt-0.5">
                Clique em qualquer módulo para ver um passo a passo rápido de como aproveitar ao máximo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {UNLOCKED_MODULES.map((mod, idx) => {
              const Icon = mod.icon
              const isOpen = expandedId === mod.id
              return (
                <motion.div
                  key={mod.id}
                  layout={!reduceMotion}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: reduceMotion ? 0.14 : 0.34,
                    delay: reduceMotion ? 0 : idx * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden transition-colors hover:border-[var(--crm-border-strong)]"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? '' : mod.id)}
                    aria-expanded={isOpen}
                    className="w-full p-5 text-left flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className="relative w-11 h-11 rounded-xl border border-white/10 bg-[var(--crm-surface-2)] flex items-center justify-center shrink-0"
                        style={{
                          color: mod.accent,
                          boxShadow: `0 8px 22px ${mod.glow}`,
                        }}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[15.5px] font-semibold text-[var(--crm-text)]">
                            {mod.title}
                          </h3>
                          <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--crm-text-muted)]">
                            {mod.badge}
                          </span>
                        </div>
                        <p className="text-[13px] leading-[19px] text-[var(--crm-text-muted)]">
                          {mod.summary}
                        </p>
                      </div>
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 text-[var(--crm-text-subtle)] shrink-0 mt-1 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="content"
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: reduceMotion ? 0.12 : 0.24, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 pb-5 pt-1 space-y-4 border-t border-[var(--crm-border)]/70">
                          <ul className="space-y-2 pt-3">
                            {mod.howToUse.map((tip) => (
                              <li
                                key={tip}
                                className="flex items-start gap-2.5 text-[12.5px] leading-[18px] text-[var(--crm-text)]"
                              >
                                <Check className="w-3.5 h-3.5 text-[#40C4AA] shrink-0 mt-0.5" />
                                <span>{tip}</span>
                              </li>
                            ))}
                          </ul>

                          <button
                            type="button"
                            onClick={() => navigate(mod.route)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] border border-[var(--crm-border)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Abrir {mod.title}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
