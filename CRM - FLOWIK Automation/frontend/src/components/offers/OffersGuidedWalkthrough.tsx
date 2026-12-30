import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Sparkles,
  Webhook,
  Workflow,
  X,
} from 'lucide-react'

interface OffersGuidedWalkthroughProps {
  open: boolean
  onClose: () => void
  pixelId?: string | null
  pixelName?: string | null
  onJumpToTab?: (tab: 'funil' | 'editor' | 'instalacao') => void
}

const STEPS = [
  {
    id: 'meta-auto',
    title: 'API do Meta Ads e Pixel prontos',
    subtitle: 'Passo 1 de 4',
    image: '/images/flowy/flowy-offers.png',
    imageAlt: 'Flowy AI com funil de ofertas',
    description:
      'Ao conectar sua conta Meta Ads, o Flowik já importa suas campanhas, públicos e detecta automaticamente o Meta Pixel e a Conversions API (CAPI) no servidor.',
    tip: 'Você não precisa colar chaves da API nem IDs do Pixel manualmente.',
    icon: Sparkles,
    tab: 'funil' as const,
  },
  {
    id: 'landing-page',
    title: 'Conecte sua Landing Page',
    subtitle: 'Passo 2 de 4',
    image: '/images/flowy/flowy-integrations.png',
    imageAlt: 'Flowy AI conectando cabo de integração',
    description:
      'Na aba Instalação (Pixel & Webhook), copie o script leve e cole dentro do <head> das suas páginas de vendas, VSL, formulário e obrigado.',
    tip: 'O script já captura UTMs, ad_id, adset_id, campaign_id e fbclid em tempo real.',
    icon: Code2,
    tab: 'instalacao' as const,
  },
  {
    id: 'webhook-gateway',
    title: 'Conecte seu Servidor ou Gateway',
    subtitle: 'Passo 3 de 4',
    image: '/images/flowy/flowy-tour.png',
    imageAlt: 'Flowy AI apontando para a configuração de webhook',
    description:
      'Use a URL do webhook e a chave x-offer-key no seu checkout ou servidor (Hotmart, Kiwify, Stripe, Eduzz, Asaas, Yampi ou n8n) para registrar compras e leads instantaneamente.',
    tip: 'Você pode disparar um evento de teste direto na aba Instalação para validar.',
    icon: Webhook,
    tab: 'instalacao' as const,
  },
  {
    id: 'neural-funnel',
    title: 'Acompanhe tudo ao vivo',
    subtitle: 'Passo 4 de 4',
    image: '/images/flowy/flowy-success.png',
    imageAlt: 'Flowy AI comemorando configuração pronta',
    description:
      'No Funil em Tempo Real você vê visitantes ativos agora, taxas de avanço e drop-off por etapa, além do painel de enriquecimento de cada anúncio do Meta Ads.',
    tip: 'Reabra este passo a passo quando quiser clicando no botão “Passo a passo”.',
    icon: Workflow,
    tab: 'funil' as const,
  },
] as const

export function OffersGuidedWalkthrough({
  open,
  onClose,
  pixelId,
  pixelName,
  onJumpToTab,
}: OffersGuidedWalkthroughProps) {
  const reduceMotion = useReducedMotion()
  const [stepIndex, setStepIndex] = useState(0)

  useEffect(() => {
    if (open) setStepIndex(0)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (stepIndex >= STEPS.length - 1) onClose()
        else setStepIndex((i) => Math.min(STEPS.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault()
        setStepIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, stepIndex, onClose])

  if (!open) return null

  const step = STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === STEPS.length - 1
  const StepIcon = step.icon

  const handleNext = () => {
    if (isLast) {
      onJumpToTab?.(step.tab)
      onClose()
    } else {
      const next = stepIndex + 1
      setStepIndex(next)
      onJumpToTab?.(STEPS[next].tab)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offers-walkthrough-title"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={reduceMotion ? { duration: 0.14 } : { type: 'spring', stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-[0_24px_64px_rgba(0,0,0,0.32)] overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] flex items-center justify-center text-[var(--crm-accent)]">
              <StepIcon className="w-4 h-4" />
            </span>
            <span className="text-[12px] font-semibold text-[var(--crm-text-muted)] tabular-nums">
              Guia rápido de Ofertas · {step.subtitle}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar passo a passo"
            className="w-8 h-8 rounded-lg text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface)] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.id}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: -8 }}
                transition={{ duration: 0.25 }}
                className="shrink-0 w-28 h-28 sm:w-36 sm:h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 flex items-center justify-center p-2"
              >
                <img
                  src={step.image}
                  alt={step.imageAlt}
                  width={144}
                  height={144}
                  className="w-full h-full object-contain select-none"
                />
              </motion.div>
            </AnimatePresence>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${step.id}-copy`}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
                transition={{ duration: 0.22 }}
                className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left"
              >
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-accent)]">
                  Flowy AI diz:
                </span>
                <h2
                  id="offers-walkthrough-title"
                  className="text-[18px] leading-[24px] font-semibold text-[var(--crm-text)]"
                >
                  {step.title}
                </h2>
                <p className="text-[13.5px] leading-[21px] text-[var(--crm-text-muted)]">
                  {step.description}
                </p>
                {step.id === 'meta-auto' && pixelId && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-success)]/35 bg-[var(--crm-success-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--crm-success-text)]">
                    <Check className="w-3.5 h-3.5" />
                    Pixel detectado: {pixelName || 'Meta Pixel'} ({pixelId})
                  </div>
                )}
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/80 px-3.5 py-2.5 text-[12px] leading-[18px] text-[var(--crm-text)]">
                  {step.tip}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center justify-center gap-1.5">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setStepIndex(idx)
                  onJumpToTab?.(s.tab)
                }}
                aria-label={`Ir para passo ${idx + 1}: ${s.title}`}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === stepIndex
                    ? 'w-7 bg-[var(--crm-accent)]'
                    : idx < stepIndex
                      ? 'w-2.5 bg-[var(--crm-success)]'
                      : 'w-2 bg-[var(--crm-border-strong)]'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--crm-border)]">
            <div className="flex items-center gap-3">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                Pular passo a passo
              </button>
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--crm-primary-pill)] hover:opacity-90 px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-pill-fg)] cursor-pointer transition-opacity"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Começar a usar</span>
                </>
              ) : (
                <>
                  <span>Próximo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
