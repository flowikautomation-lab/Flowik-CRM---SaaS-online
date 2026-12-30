import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Check,
  Loader2,
  Repeat,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'

type MiniVisualType = 'assistant' | 'followup' | 'funnel' | 'social' | 'activities' | 'bi'

interface UnlockedModule {
  id: string
  route: string
  title: string
  badge: string
  summary: string
  metricLabel: string
  metricValue: string
  howToUse: string[]
  icon: React.ComponentType<{ className?: string }>
  accent: string
  softBg: string
  visual: MiniVisualType
}

const UNLOCKED_MODULES: UnlockedModule[] = [
  {
    id: 'assistente',
    route: '/assistente',
    title: 'Assistente Flowy AI',
    badge: 'Copiloto IA',
    summary:
      'Converse por texto ou voz com o copiloto multi-tenant para diagnosticar o funil e ajustar agentes com aprovação em 1 clique.',
    metricLabel: 'Ações assistidas',
    metricValue: '100% sob aprovação',
    howToUse: [
      'Peça análises rápidas de atendimento, gargalos e taxa de qualificação.',
      'Solicite ajustes em prompts, skills ou horários de atuação da IA.',
      'Revise cada proposta e confirme antes de aplicar no workspace.',
    ],
    icon: Bot,
    accent: '#2563EB',
    softBg: 'rgba(37, 99, 235, 0.10)',
    visual: 'assistant',
  },
  {
    id: 'followup',
    route: '/followup',
    title: 'FollowUp 24h & 48h',
    badge: 'Retenção IA',
    summary:
      'Recupere automaticamente leads que esfriaram com sequências de 24h e 48h adaptadas ao histórico real da conversa.',
    metricLabel: 'Janela automática',
    metricValue: '24h e 48h ativos',
    howToUse: [
      'Defina o tom de abordagem para o primeiro e segundo lembrete.',
      'Acompanhe a fila de contatos elegíveis e respostas recuperadas.',
      'Pause ou retome o envio automático a qualquer momento por lead.',
    ],
    icon: Repeat,
    accent: '#0EA5E9',
    softBg: 'rgba(14, 165, 233, 0.10)',
    visual: 'followup',
  },
  {
    id: 'ofertas',
    route: '/trafego-funil',
    title: 'Tráfego & Funil',
    badge: 'Atribuição',
    summary:
      'Acompanhe cliques de anúncios, UTMs e presença ao vivo no site com linhas conectadas mostrando onde cada visitante avança.',
    metricLabel: 'Monitoramento',
    metricValue: 'Tempo real via WebSocket',
    howToUse: [
      'Conecte sua conta Meta Ads para importar campanhas e anúncios ativos.',
      'Visualize o avanço e o abandono entre cada etapa configurada.',
      'Ative o contato automático da IA ao capturar formulários válidos.',
    ],
    icon: Target,
    accent: '#6366F1',
    softBg: 'rgba(99, 102, 241, 0.10)',
    visual: 'funnel',
  },
  {
    id: 'redes-sociais',
    route: '/automacoes-sociais',
    title: 'Redes Sociais (IG & FB)',
    badge: 'Multicanal',
    summary:
      'Transforme comentários, Lives e novos seguidores em conversas no Direct e Messenger usando automações separadas por rede.',
    metricLabel: 'Painéis dedicados',
    metricValue: 'Instagram, Facebook e Juntas',
    howToUse: [
      'Crie regras exclusivas para Instagram, Facebook ou ambas juntas.',
      'Configure palavras-chave para Posts, Reels e transmissões ao vivo.',
      'Responda e acompanhe todo o histórico unificado direto no Inbox.',
    ],
    icon: Share2,
    accent: '#8B5CF6',
    softBg: 'rgba(139, 92, 246, 0.10)',
    visual: 'social',
  },
  {
    id: 'activities',
    route: '/activities',
    title: 'Activities',
    badge: 'Transbordo',
    summary:
      'Fila priorizada sempre que um lead pede atendimento humano, negociação especial ou confirmação sensível.',
    metricLabel: 'Prioridade',
    metricValue: 'Alertas sonoros e visuais',
    howToUse: [
      'Receba notificações em tempo real assim que a IA acionar a equipe.',
      'Veja o contexto da dúvida e o motivo do encaminhamento no card.',
      'Assuma a conversa em 1 clique e marque como resolvido ao concluir.',
    ],
    icon: Activity,
    accent: '#F59E0B',
    softBg: 'rgba(245, 158, 11, 0.12)',
    visual: 'activities',
  },
  {
    id: 'relatorios',
    route: '/relatorios',
    title: 'Relatórios & BI Comercial',
    badge: 'ROI & Equipe',
    summary:
      'Painel completo de inteligência comercial com ROI do Flowik CRM, horários de pico e performance individual do time.',
    metricLabel: 'Indicadores',
    metricValue: 'Semanal e comparativo',
    howToUse: [
      'Acompanhe o retorno financeiro gerado pelo atendimento automatizado.',
      'Compare atendimentos em horário comercial e fora do expediente.',
      'Analise a entrega e conversão de cada membro da equipe.',
    ],
    icon: BarChart3,
    accent: '#10B981',
    softBg: 'rgba(16, 185, 129, 0.10)',
    visual: 'bi',
  },
]

const PLAN_NAMES: Record<string, string> = {
  start: 'Start',
  starter: 'Starter',
  professional: 'Professional',
  business: 'Business',
}

const PLAN_HIGHLIGHTS: Record<string, string[]> = {
  Starter: ['Até 2 números WhatsApp', 'Até 3 usuários', 'FollowUp 24h e 48h', 'IA 24/7 multicanal'],
  Start: ['Até 2 números WhatsApp', 'Até 3 usuários', 'FollowUp 24h e 48h', 'IA 24/7 multicanal'],
  Professional: ['Até 7 números WhatsApp', 'Até 15 usuários', 'BI Comercial e ROI', 'Redes Sociais + Ofertas'],
  Business: ['Até 25 números WhatsApp', 'Até 50 usuários', 'Escala multi-equipes', 'Prioridade e limites amplos'],
}

function ModuleMiniChart({ type, accent, reduceMotion }: { type: MiniVisualType; accent: string; reduceMotion: boolean }) {
  if (type === 'assistant') {
    const heights = [38, 62, 50, 84, 72, 95]
    return (
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 flex items-end justify-between gap-2 h-[78px]">
        <div className="flex flex-col justify-between h-full text-[10px] text-[var(--crm-text-subtle)] pr-1">
          <span>IA</span>
          <span>1x</span>
        </div>
        <div className="flex items-end gap-1.5 flex-1 h-full">
          {heights.map((h, i) => (
            <motion.div
              key={i}
              initial={reduceMotion ? { height: `${h}%` } : { height: '14%' }}
              whileInView={{ height: `${h}%` }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.55, delay: 0.06 * i, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 rounded-t-md"
              style={{
                background: i === heights.length - 1 ? accent : `${accent}55`,
              }}
            />
          ))}
        </div>
      </div>
    )
  }

  if (type === 'followup') {
    const stages = [
      { label: '0h', pct: 100 },
      { label: '24h', pct: 74 },
      { label: '48h', pct: 52 },
    ]
    return (
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 h-[78px] flex flex-col justify-center gap-2">
        {stages.map((stage, i) => (
          <div key={stage.label} className="flex items-center gap-2.5 text-[10.5px]">
            <span className="w-7 font-medium text-[var(--crm-text-muted)] tabular-nums">{stage.label}</span>
            <div className="flex-1 h-2 rounded-full bg-[var(--crm-border)] overflow-hidden">
              <motion.div
                initial={reduceMotion ? { width: `${stage.pct}%` } : { width: 0 }}
                whileInView={{ width: `${stage.pct}%` }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.65, delay: 0.1 * i, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full"
                style={{ background: accent, opacity: 1 - i * 0.22 }}
              />
            </div>
            <span className="w-8 text-right text-[var(--crm-text-muted)] tabular-nums">{stage.pct}%</span>
          </div>
        ))}
      </div>
    )
  }

  if (type === 'funnel') {
    return (
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 h-[78px] flex flex-col justify-center gap-1.5">
        <div className="flex items-center gap-1.5">
          {['Anúncio', 'Página', 'Form', 'Compra'].map((label, i) => (
            <div key={label} className="flex items-center flex-1 gap-1.5 min-w-0">
              <motion.div
                initial={reduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.4, delay: i * 0.08 }}
                className="flex-1 rounded-lg border px-1.5 py-2 text-center text-[10px] font-medium truncate"
                style={{
                  borderColor: `${accent}${i === 3 ? '80' : '40'}`,
                  background: i === 3 ? `${accent}20` : 'var(--crm-surface)',
                  color: i === 3 ? accent : 'var(--crm-text)',
                }}
              >
                {label}
              </motion.div>
              {i < 3 && <span className="w-2 h-[2px] rounded-full shrink-0" style={{ background: `${accent}88` }} />}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (type === 'social') {
    const channels = [
      { label: 'Instagram', pct: 82, color: '#E1306C' },
      { label: 'Facebook', pct: 64, color: '#1877F2' },
    ]
    return (
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 h-[78px] flex flex-col justify-center gap-2.5">
        {channels.map((ch, i) => (
          <div key={ch.label} className="flex items-center gap-2.5 text-[11px]">
            <span className="w-16 font-medium text-[var(--crm-text)]">{ch.label}</span>
            <div className="flex-1 h-2.5 rounded-full bg-[var(--crm-border)] overflow-hidden">
              <motion.div
                initial={reduceMotion ? { width: `${ch.pct}%` } : { width: 0 }}
                whileInView={{ width: `${ch.pct}%` }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.65, delay: 0.1 * i, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full"
                style={{ background: ch.color }}
              />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (type === 'activities') {
    const bars = [
      { label: 'IA', value: 78, color: '#2563EB' },
      { label: 'Time', value: 42, color: accent },
    ]
    return (
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 h-[78px] flex flex-col justify-center gap-2.5">
        {bars.map((item, i) => (
          <div key={item.label} className="flex items-center gap-2.5 text-[11px]">
            <span className="w-10 text-[var(--crm-text-muted)] font-medium">{item.label}</span>
            <div className="flex-1 h-2.5 rounded-full bg-[var(--crm-border)] overflow-hidden">
              <motion.div
                initial={reduceMotion ? { width: `${item.value}%` } : { width: 0 }}
                whileInView={{ width: `${item.value}%` }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.6, delay: i * 0.12 }}
                className="h-full rounded-full"
                style={{ background: item.color }}
              />
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 p-3 h-[78px] flex items-center">
      <svg viewBox="0 0 220 52" className="w-full h-12 overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="biSparkFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 44 L36 36 L74 39 L112 24 L150 27 L186 14 L220 8 L220 52 L0 52 Z"
          fill="url(#biSparkFill)"
        />
        <motion.path
          d="M0 44 L36 36 L74 39 L112 24 L150 27 L186 14 L220 8"
          fill="none"
          stroke={accent}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduceMotion ? { pathLength: 1 } : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        <circle cx="220" cy="8" r="3.5" fill={accent} />
      </svg>
    </div>
  )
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
  const paymentIntentId = searchParams.get('payment_intent')
  const planHint = searchParams.get('plan')
  const txKey = paymentIntentId || subscriptionId || sessionId || ''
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
        url.searchParams.delete('payment_intent')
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
        const endpoint =
          subscriptionId || paymentIntentId
            ? '/api/billing/confirm-subscription'
            : '/api/billing/confirm-checkout'
        const payload = paymentIntentId
          ? { paymentIntentId }
          : subscriptionId
          ? { subscriptionId }
          : { sessionId }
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
  const displayPlanName = (confirmedPlanName || fallbackPlan).trim()
  const highlights = PLAN_HIGHLIGHTS[displayPlanName] || PLAN_HIGHLIGHTS.Professional

  return (
    <div className="relative min-h-[calc(100vh-56px)] overflow-x-clip px-5 sm:px-8 py-8 sm:py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-80"
        style={{
          background:
            'radial-gradient(ellipse 58% 55% at 50% 0%, rgba(37,99,235,0.14) 0%, rgba(124,58,237,0.08) 42%, transparent 74%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1120px] space-y-10">
        {/* Hero Celebration Card with Flowy Mascot */}
        <motion.section
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduceMotion ? 0.15 : 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-[28px] border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-[0_24px_70px_-24px_rgba(15,23,42,0.18)]"
        >
          <div
            aria-hidden="true"
            className="h-1.5 w-full"
            style={{
              background: 'linear-gradient(90deg, #2563EB 0%, #6366F1 50%, #10B981 100%)',
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-7 sm:p-10 lg:p-12">
            {/* Mascot floating freely without rigid box */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-56 h-56 rounded-full blur-3xl opacity-55"
                style={{
                  background:
                    'radial-gradient(circle, rgba(37,99,235,0.32) 0%, rgba(16,185,129,0.22) 55%, transparent 75%)',
                }}
              />
              {confirming ? (
                <div className="relative flex flex-col items-center gap-3 py-12">
                  <Loader2 className="w-10 h-10 text-[#2563EB] animate-spin" />
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Liberando os módulos do seu plano...
                  </p>
                </div>
              ) : (
                <motion.img
                  src="/images/flowy/flowy-success.png"
                  alt="Flowy AI comemorando a ativação do seu plano"
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.88, y: 12 }}
                  animate={
                    reduceMotion
                      ? { opacity: 1, scale: 1, y: 0 }
                      : { opacity: 1, scale: 1, y: [0, -8, 0] }
                  }
                  transition={
                    reduceMotion
                      ? { duration: 0.2 }
                      : {
                          opacity: { duration: 0.45 },
                          scale: { type: 'spring', stiffness: 260, damping: 20 },
                          y: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
                        }
                  }
                  className="relative w-52 sm:w-64 h-auto object-contain select-none drop-shadow-[0_22px_32px_rgba(37,99,235,0.22)]"
                />
              )}
            </div>

            {/* Celebration Copy & Actions */}
            <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {confirming
                    ? 'Confirmando pagamento com a Stripe...'
                    : `Flowik ${displayPlanName} ativo`}
                </span>
              </div>

              <div className="space-y-3">
                <h1 className="text-[28px] sm:text-[38px] leading-[1.15] font-semibold tracking-[-0.025em] text-[var(--crm-text)]">
                  Obrigado por escolher o{' '}
                  <span className="bg-gradient-to-r from-[#2563EB] to-[#6366F1] bg-clip-text text-transparent">
                    Flowik {displayPlanName}
                  </span>
                  !
                </h1>
                <p className="text-[15px] leading-[24px] text-[var(--crm-text-muted)] max-w-xl mx-auto lg:mx-0">
                  Tudo pronto por aqui. O Flowy já liberou todas as páginas do seu plano no menu lateral para você escalar atendimento, qualificação e vendas 24h por dia.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-1">
                {highlights.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)]"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>{item}</span>
                  </span>
                ))}
              </div>

              {confirmError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-[13px] text-amber-700 dark:text-amber-300">
                  {confirmError}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-2">
                <motion.button
                  type="button"
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => navigate('/dashboard')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_10px_28px_-8px_rgba(37,99,235,0.55)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Ir para o Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={reduceMotion ? undefined : { y: -1 }}
                  whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                  onClick={() => navigate('/assistente')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] px-5 py-3 text-[14px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Bot className="w-4 h-4 text-[#2563EB]" />
                  <span>Conversar com o Flowy</span>
                </motion.button>
              </div>

              <div className="flex items-center justify-center lg:justify-start gap-2 text-[12px] text-[var(--crm-text-subtle)] pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Garantia de 7 dias corridos disponível em Configurações, aba Billing.</span>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Scroll-Animated Overview of Newly Unlocked Pages */}
        <section className="space-y-6">
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 px-1"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#2563EB]">
                <Zap className="w-3.5 h-3.5" />
                <span>Recursos liberados agora</span>
              </div>
              <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-[var(--crm-text)]">
                Conheça suas novas páginas desbloqueadas
              </h2>
              <p className="text-[13.5px] text-[var(--crm-text-muted)]">
                Role a página para explorar o visual, os ganhos e abrir cada módulo em 1 clique.
              </p>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {UNLOCKED_MODULES.map((mod, idx) => {
              const Icon = mod.icon
              return (
                <motion.article
                  key={mod.id}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.18 }}
                  transition={{
                    duration: reduceMotion ? 0.15 : 0.48,
                    delay: reduceMotion ? 0 : (idx % 3) * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={reduceMotion ? undefined : { y: -4 }}
                  className="group rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 flex flex-col justify-between gap-4 transition-all hover:border-[var(--crm-border-strong)] hover:shadow-[0_18px_40px_-20px_rgba(15,23,42,0.18)]"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[var(--crm-border)]"
                          style={{ background: mod.softBg, color: mod.accent }}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[15.5px] font-semibold text-[var(--crm-text)] truncate">
                            {mod.title}
                          </h3>
                          <span className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                            {mod.badge}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-[13px] leading-[19.5px] text-[var(--crm-text-muted)]">
                      {mod.summary}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--crm-text-subtle)]">{mod.metricLabel}</span>
                        <span className="font-semibold text-[var(--crm-text)]">{mod.metricValue}</span>
                      </div>
                      <ModuleMiniChart type={mod.visual} accent={mod.accent} reduceMotion={Boolean(reduceMotion)} />
                    </div>

                    <ul className="space-y-1.5 pt-1">
                      {mod.howToUse.map((tip) => (
                        <li
                          key={tip}
                          className="flex items-start gap-2 text-[12px] leading-[17.5px] text-[var(--crm-text)]"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: mod.accent }} />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(mod.route)}
                    className="w-full inline-flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] group-hover:bg-[var(--crm-border)]/70 px-4 py-2.5 text-[12.5px] font-semibold text-[var(--crm-text)] transition-colors cursor-pointer"
                  >
                    <span>Explorar {mod.title}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                </motion.article>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
