import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Kanban,
  LayoutDashboard,
  MessageSquare,
  Plug,
  Radio,
  Target,
  X,
} from 'lucide-react'

interface TourStep {
  id: string
  target: string
  route: string
  routeLabel: string
  title: string
  description: string
  tip?: string
  icon: React.ComponentType<{ className?: string }>
  accent: string
}

export const CRM_TOUR_STEPS: TourStep[] = [
  {
    id: 'dashboard',
    target: 'dashboard',
    route: '/dashboard',
    routeLabel: 'Dashboard',
    title: 'Bem-vindo ao Flowik CRM',
    description:
      'Acompanhe em um só lugar o pipeline estimado, atendimentos do dia, qualificação de leads e conversas recentes.',
    tip: 'Use os filtros de período (90D, 30D, 7D, 24H) para analisar sua operação.',
    icon: LayoutDashboard,
    accent: '#2563EB',
  },
  {
    id: 'conexoes',
    target: 'conexoes',
    route: '/conexoes',
    routeLabel: 'Conexões',
    title: 'Conecte seu WhatsApp',
    description:
      'Clique em “Gerar QR Code” e aponte a câmera do WhatsApp no celular em Aparelhos conectados.',
    tip: 'O status sincroniza em tempo real quando seu número conecta ou desconecta.',
    icon: Radio,
    accent: '#10B981',
  },
  {
    id: 'agentes',
    target: 'agentes',
    route: '/roteadores',
    routeLabel: 'Agentes',
    title: 'Configure seu Agente de IA',
    description:
      'Defina o prompt de identidade da sua empresa, base de conhecimento, skills, produtos, FAQ, objeções e horários.',
    tip: 'Você também escolhe o tempo de espera e ativa ou desativa mensagens picadas.',
    icon: Bot,
    accent: '#3B82F6',
  },
  {
    id: 'inbox',
    target: 'inbox',
    route: '/inbox',
    routeLabel: 'Inbox',
    title: 'Atendimento no Inbox',
    description:
      'Veja textos, áudios, fotos e a foto de perfil do lead em tempo real. Pause ou retome a IA em um clique.',
    tip: 'Grave e envie áudios diretamente pelo navegador sem sair do CRM.',
    icon: MessageSquare,
    accent: '#06B6D4',
  },
  {
    id: 'pipeline',
    target: 'pipeline',
    route: '/pipeline',
    routeLabel: 'Pipeline',
    title: 'Organize seu Pipeline Kanban',
    description:
      'Arraste leads entre etapas e acompanhe oportunidades quentes, mornas e frias conforme o engajamento.',
    tip: 'As mudanças ficam salvas imediatamente para toda a equipe.',
    icon: Kanban,
    accent: '#F59E0B',
  },
  {
    id: 'ofertas',
    target: 'ofertas',
    route: '/ofertas',
    routeLabel: 'Ofertas',
    title: 'Acompanhe Ofertas e Meta Ads',
    description:
      'Aqui na aba Ofertas, você visualiza seus anúncios ativos do Meta Ads e o funil de vendas em tempo real!',
    tip: 'Clique em qualquer nó do funil para ver os visitantes ao vivo e o anúncio de origem.',
    icon: Target,
    accent: '#0EA5E9',
  },
  {
    id: 'integracoes',
    target: 'integracoes',
    route: '/integracoes',
    routeLabel: 'Integrações',
    title: 'Conecte seus aplicativos',
    description:
      'Integre Google Calendar, Google Sheets, Webhooks e WhatsApp para a IA consultar dados e agendar reuniões.',
    tip: 'Reabra este tour quando quiser pelo menu da sua conta, em “Tour guiado”.',
    icon: Plug,
    accent: '#40C4AA',
  },
]

interface RectBox {
  top: number
  left: number
  width: number
  height: number
}

interface CrmGuidedTourProps {
  open: boolean
  onClose: () => void
  onEnsureSidebarExpanded?: () => void
}

const SPOTLIGHT_PAD = 6
const POPOVER_WIDTH = 460
const POPOVER_GAP = 20
const VIEWPORT_MARGIN = 18
const ESTIMATED_POPOVER_HEIGHT = 340

export function CrmGuidedTour({
  open,
  onClose,
  onEnsureSidebarExpanded,
}: CrmGuidedTourProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<RectBox | null>(null)
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }))

  const step = CRM_TOUR_STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === CRM_TOUR_STEPS.length - 1
  const StepIcon = step.icon

  // Reset to step 0 and make sure desktop sidebar is expanded whenever the tour opens
  useEffect(() => {
    if (!open) return
    setStepIndex(0)
    onEnsureSidebarExpanded?.()
  }, [open, onEnsureSidebarExpanded])

  // Auto-navigate to the active step's page so the user learns live inside each screen
  useEffect(() => {
    if (!open) return
    const targetRoute = step.route
    if (
      location.pathname !== targetRoute &&
      !location.pathname.startsWith(`${targetRoute}/`)
    ) {
      navigate(targetRoute)
    }
  }, [open, step.route, location.pathname, navigate])

  const measureTarget = useCallback(() => {
    if (!open || typeof window === 'undefined') {
      setTargetRect(null)
      return
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    setViewport({ width: vw, height: vh })

    if (vw < 1024) {
      setTargetRect(null)
      return
    }

    const candidates = document.querySelectorAll<HTMLElement>(
      `[data-tour="${step.target}"]`
    )
    let visibleEl: HTMLElement | null = null
    for (const el of Array.from(candidates)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0 && r.left >= -4 && r.right <= vw) {
        visibleEl = el
        break
      }
    }

    if (!visibleEl) {
      setTargetRect(null)
      return
    }

    visibleEl.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    const r = visibleEl.getBoundingClientRect()
    setTargetRect({
      top: Math.max(4, r.top - SPOTLIGHT_PAD),
      left: Math.max(4, r.left - SPOTLIGHT_PAD),
      width: r.width + SPOTLIGHT_PAD * 2,
      height: r.height + SPOTLIGHT_PAD * 2,
    })
  }, [open, step.target])

  useLayoutEffect(() => {
    if (!open) return
    measureTarget()
    const raf = window.requestAnimationFrame(measureTarget)
    const timer = window.setTimeout(measureTarget, 220)
    window.addEventListener('resize', measureTarget)
    window.addEventListener('scroll', measureTarget, true)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      window.removeEventListener('resize', measureTarget)
      window.removeEventListener('scroll', measureTarget, true)
    }
  }, [open, measureTarget, location.pathname, stepIndex])

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (isLast) onClose()
        else setStepIndex((i) => Math.min(CRM_TOUR_STEPS.length - 1, i + 1))
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault()
        setStepIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, isFirst, isLast, onClose])

  if (!open) return null

  const useSpotlight = targetRect !== null && viewport.width >= 1024

  let popoverTop = 0
  let popoverLeft = 0
  let arrowTop = 30

  if (useSpotlight && targetRect) {
    const targetCenterY = targetRect.top + targetRect.height / 2
    popoverLeft = Math.min(
      viewport.width - POPOVER_WIDTH - VIEWPORT_MARGIN,
      targetRect.left + targetRect.width + POPOVER_GAP
    )
    const rawTop = targetCenterY - 52
    popoverTop = Math.max(
      VIEWPORT_MARGIN,
      Math.min(viewport.height - ESTIMATED_POPOVER_HEIGHT - VIEWPORT_MARGIN, rawTop)
    )
    arrowTop = Math.max(
      26,
      Math.min(ESTIMATED_POPOVER_HEIGHT - 36, targetCenterY - popoverTop - 7)
    )
  }

  const handleNext = () => {
    if (isLast) {
      onClose()
    } else {
      setStepIndex((i) => Math.min(CRM_TOUR_STEPS.length - 1, i + 1))
    }
  }

  const handlePrev = () => {
    setStepIndex((i) => Math.max(0, i - 1))
  }

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-tour-title"
    >
      {/* Subtle dimmed overlay so the live page underneath remains clearly legible */}
      {useSpotlight && targetRect ? (
        <svg
          className="fixed inset-0 w-full h-full pointer-events-auto"
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          onClick={onClose}
        >
          <defs>
            <mask id="flowik-crm-tour-mask">
              <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx="12"
                ry="12"
                fill="black"
              />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={viewport.width}
            height={viewport.height}
            fill="rgba(7, 9, 15, 0.56)"
            mask="url(#flowik-crm-tour-mask)"
          />
        </svg>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-[rgba(7,9,15,0.56)] backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Spring-animated spotlight ring smoothly gliding between sidebar items */}
      {useSpotlight && targetRect && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 360, damping: 32 }
          }
          className="fixed pointer-events-none rounded-[12px]"
          style={{
            boxShadow:
              '0 0 0 2px rgba(255, 255, 255, 0.96), 0 0 0 6px rgba(37, 99, 235, 0.34), 0 0 28px rgba(37, 99, 235, 0.28)',
          }}
        >
          <span
            className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-[#2563EB] ring-2 ring-white"
            aria-hidden="true"
          />
        </motion.div>
      )}

      {/* Crisp spacious Framer Motion Popover Card */}
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        animate={
          useSpotlight
            ? { opacity: 1, scale: 1, y: 0, top: popoverTop, left: popoverLeft }
            : { opacity: 1, scale: 1, y: 0 }
        }
        transition={
          reduceMotion
            ? { duration: 0.14 }
            : { type: 'spring', stiffness: 340, damping: 30 }
        }
        className={
          useSpotlight
            ? 'fixed w-[min(460px,calc(100vw-24px))] rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] backdrop-blur-xl text-[var(--crm-text)] shadow-[0_24px_64px_rgba(0,0,0,0.28)]'
            : 'fixed bottom-5 left-1/2 -translate-x-1/2 w-[min(460px,calc(100vw-24px))] rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] backdrop-blur-xl text-[var(--crm-text)] shadow-[0_24px_64px_rgba(0,0,0,0.28)]'
        }
      >
        {/* Pointer arrow toward active sidebar item */}
        {useSpotlight && (
          <div
            aria-hidden="true"
            className="absolute -left-[7px] w-3.5 h-3.5 rotate-45 border-l border-b border-[var(--crm-border-strong)] bg-[var(--crm-surface)]"
            style={{ top: arrowTop }}
          />
        )}

        <div className="p-5 sm:p-6 space-y-4">
          {/* Top header bar with step badge & close button */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-7 h-7 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center shrink-0"
                style={{ color: step.accent }}
              >
                <StepIcon className="w-3.5 h-3.5" />
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--crm-text-muted)] whitespace-nowrap tabular-nums">
                Passo {stepIndex + 1} de {CRM_TOUR_STEPS.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar tour guiado"
              className="w-8 h-8 rounded-lg text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Flowy AI Avatar + Speech Bubble */}
          <div className="flex items-start gap-3.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={isLast ? 'flowy-tour-done' : 'flowy-tour-active'}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: -6 }}
                transition={{ duration: 0.25 }}
                className="shrink-0 w-20 h-20 sm:w-28 sm:h-28 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 flex items-center justify-center p-1.5 transition-all duration-300"
              >
                <img
                  src={isLast ? '/images/flowy/flowy-success.png' : '/images/flowy/flowy-tour.png'}
                  alt={isLast ? 'Flowy AI comemorando fim do tour' : 'Flowy AI guiando o tour'}
                  width={112}
                  height={112}
                  className="w-full h-full object-contain select-none transition-all duration-300"
                />
              </motion.div>
            </AnimatePresence>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step.id}
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -10 }}
                transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 min-w-0 space-y-2"
              >
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-accent)]">
                  Flowy AI diz:
                </span>
                <h2
                  id="crm-tour-title"
                  className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--crm-text)]"
                >
                  {isLast ? 'Tour concluído!' : step.title}
                </h2>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/80 px-3.5 py-2.5 text-[13px] leading-[19.5px] text-[var(--crm-text)] transition-all duration-300">
                  {isLast
                    ? 'Pronto! Você já conhece o básico. Se precisar de mim, basta clicar no Assistente Flowik!'
                    : `👉 ${step.description}`}
                </div>
                {!isLast && step.tip && (
                  <p className="text-[11.5px] leading-[17px] text-[var(--crm-text-muted)]">
                    {step.tip}
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Animated progress dots */}
          <div className="flex items-center gap-1.5 pt-0.5" aria-hidden="true">
            {CRM_TOUR_STEPS.map((s, idx) => {
              const active = idx === stepIndex
              const passed = idx < stepIndex
              return (
                <motion.button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  animate={{
                    width: active ? 24 : 8,
                    backgroundColor: active
                      ? 'var(--crm-accent)'
                      : passed
                      ? 'var(--crm-success)'
                      : 'var(--crm-border-strong)',
                  }}
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                  className="h-1.5 rounded-full cursor-pointer"
                  aria-label={`Ir para passo ${idx + 1}: ${s.routeLabel}`}
                />
              )
            })}
          </div>

          {/* Spacious, single-line footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--crm-border)]">
            <div className="flex items-center gap-3">
              {!isFirst && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-[12.5px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Pular Tour
              </button>
            </div>

            <motion.button
              type="button"
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.97 }}
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--crm-primary-pill)] hover:opacity-90 px-4 py-2 text-[13px] font-semibold text-[var(--crm-primary-pill-fg)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Concluir Tour</span>
                </>
              ) : (
                <>
                  <span>
                    Próximo (Passo {stepIndex + 1} de {CRM_TOUR_STEPS.length})
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
