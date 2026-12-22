import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  ExternalLink,
  Kanban,
  LayoutDashboard,
  MessageSquare,
  Plug,
  Radio,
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
}

export const CRM_TOUR_STEPS: TourStep[] = [
  {
    id: 'dashboard',
    target: 'dashboard',
    route: '/dashboard',
    routeLabel: 'Dashboard',
    title: 'Bem-vindo ao Flowik CRM',
    description:
      'Aqui você acompanha em um só lugar o pipeline estimado, atendimentos do dia, qualificação de leads e conversas recentes.',
    tip: 'Use o seletor de período (90D, 30D, 7D, 24H) e o botão Filtrar para analisar sua operação.',
    icon: LayoutDashboard,
  },
  {
    id: 'conexoes',
    target: 'conexoes',
    route: '/conexoes',
    routeLabel: 'Conexões',
    title: 'Conecte seu WhatsApp',
    description:
      'Abra Conexões, clique em “Gerar QR Code” e aponte a câmera do WhatsApp do celular em Configurações > Aparelhos conectados.',
    tip: 'O status sincroniza automaticamente quando seu número conecta ou desconecta.',
    icon: Radio,
  },
  {
    id: 'agentes',
    target: 'agentes',
    route: '/roteadores',
    routeLabel: 'Agentes',
    title: 'Configure seu Agente de IA',
    description:
      'Defina o Prompt de introdução (que dá a identidade da sua empresa ao agente), dados da Empresa, FAQ, Objeções e Produtos.',
    tip: 'Você também ajusta o tempo de espera em segundos e ativa ou desativa “Mensagens picadas” (Sim/Não).',
    icon: Bot,
  },
  {
    id: 'inbox',
    target: 'inbox',
    route: '/inbox',
    routeLabel: 'Inbox',
    title: 'Acompanhe tudo no Inbox',
    description:
      'Veja textos, áudios e fotos recebidos em tempo real, com a foto de perfil do lead. Pause ou retome a IA quando quiser assumir.',
    tip: 'Você também pode gravar e enviar áudios diretamente pelo navegador.',
    icon: MessageSquare,
  },
  {
    id: 'pipeline',
    target: 'pipeline',
    route: '/pipeline',
    routeLabel: 'Pipeline',
    title: 'Organize seu Pipeline e Funil',
    description:
      'Arraste leads entre etapas no quadro Kanban e personalize as regras de cada fase em “Funil” para a IA seguir automaticamente.',
    tip: 'A IA identifica compras e muda a temperatura do lead entre quente, morno e frio.',
    icon: Kanban,
  },
  {
    id: 'integracoes',
    target: 'integracoes',
    route: '/integracoes',
    routeLabel: 'Integrações',
    title: 'Integrações e Transbordos',
    description:
      'Conecte Google Calendar, Sheets e Notion para a IA consultar dados e agendar reuniões. Dúvidas sem resposta viram cards em Activities.',
    tip: 'Você pode rever este passo a passo quando quiser pelo menu da sua conta, em “Tour guiado”.',
    icon: Plug,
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
const POPOVER_WIDTH = 360
const POPOVER_GAP = 18
const VIEWPORT_MARGIN = 16
const ESTIMATED_POPOVER_HEIGHT = 276

export function CrmGuidedTour({
  open,
  onClose,
  onEnsureSidebarExpanded,
}: CrmGuidedTourProps) {
  const navigate = useNavigate()
  const location = useLocation()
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
    const timer = window.setTimeout(measureTarget, 260)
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
  let arrowTop = 28

  if (useSpotlight && targetRect) {
    const targetCenterY = targetRect.top + targetRect.height / 2
    popoverLeft = Math.min(
      viewport.width - POPOVER_WIDTH - VIEWPORT_MARGIN,
      targetRect.left + targetRect.width + POPOVER_GAP
    )
    const rawTop = targetCenterY - 46
    popoverTop = Math.max(
      VIEWPORT_MARGIN,
      Math.min(viewport.height - ESTIMATED_POPOVER_HEIGHT - VIEWPORT_MARGIN, rawTop)
    )
    arrowTop = Math.max(
      24,
      Math.min(ESTIMATED_POPOVER_HEIGHT - 36, targetCenterY - popoverTop - 7)
    )
  }

  const handleOpenRoute = () => {
    navigate(step.route)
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

  const isOnTargetRoute =
    location.pathname === step.route || location.pathname.startsWith(`${step.route}/`)

  return (
    <div
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-tour-title"
    >
      {/* Dimmed backdrop with crisp SVG spotlight cutout */}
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
            fill="rgba(7, 9, 15, 0.72)"
            mask="url(#flowik-crm-tour-mask)"
          />
        </svg>
      ) : (
        <div
          className="fixed inset-0 bg-[rgba(7,9,15,0.72)] backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Highlight ring + corner indicator badge on the active sidebar button */}
      {useSpotlight && targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-[12px] motion-safe:transition-all motion-safe:duration-200"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow:
              '0 0 0 2px rgba(255, 255, 255, 0.96), 0 0 0 6px rgba(37, 99, 235, 0.34), 0 0 28px rgba(37, 99, 235, 0.28)',
          }}
        >
          <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5 items-center justify-center">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--crm-accent)] opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-[var(--crm-accent)] ring-2 ring-white" />
          </span>
        </div>
      )}

      {/* Elevated floating popover card */}
      <div
        className={
          useSpotlight
            ? 'fixed z-[71] motion-safe:transition-all motion-safe:duration-200'
            : 'fixed inset-0 z-[71] flex items-center justify-center p-4 pointer-events-none'
        }
        style={
          useSpotlight
            ? {
                top: popoverTop,
                left: popoverLeft,
                width: POPOVER_WIDTH,
                maxWidth: 'calc(100vw - 2rem)',
              }
            : undefined
        }
      >
        <div
          className="pointer-events-auto relative w-full max-w-[360px] rounded-2xl border border-[#eceff3] bg-[#ffffff] text-[#0d0d12] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.45)] space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Directional caret pointing left toward the highlighted sidebar item */}
          {useSpotlight && (
            <span
              aria-hidden="true"
              className="absolute -left-[7px] w-3.5 h-3.5 rotate-45 bg-[#ffffff] border-l border-b border-[#eceff3]"
              style={{ top: arrowTop }}
            />
          )}

          {/* Header: step counter + close button */}
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 min-w-0">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#2563eb]/10 text-[#2563eb] shrink-0">
                <StepIcon className="w-4 h-4 stroke-[2]" />
              </span>
              <span className="inline-flex items-center rounded-full bg-[#f6f8fa] border border-[#eceff3] px-2.5 py-0.5 text-[11px] font-semibold text-[#525866] tabular-nums">
                Passo {stepIndex + 1} de {CRM_TOUR_STEPS.length}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar tour guiado"
              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#666d80] hover:text-[#0d0d12] hover:bg-[#f6f8fa] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="space-y-2">
            <h2
              id="crm-tour-title"
              className="text-[17px] leading-[23px] font-semibold text-[#0d0d12] tracking-[-0.01em]"
            >
              {step.title}
            </h2>
            <p className="text-[13px] leading-[19px] text-[#525866]">
              {step.description}
            </p>
            {step.tip && (
              <p className="rounded-xl bg-[#f6f8fa] border border-[#eceff3] px-3 py-2 text-[12px] leading-[17px] text-[#525866]">
                {step.tip}
              </p>
            )}
          </div>

          {/* Horizontal step progress indicators */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {CRM_TOUR_STEPS.map((s, idx) => {
              const active = idx === stepIndex
              const done = idx < stepIndex
              return (
                <button
                  key={s.id}
                  type="button"
                  tabIndex={-1}
                  onClick={() => setStepIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    active
                      ? 'w-7 bg-[#2563eb]'
                      : done
                      ? 'w-3 bg-[#40c4aa]'
                      : 'w-2.5 bg-[#dfe1e6] hover:bg-[#c1c7cf]'
                  }`}
                />
              )
            })}
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#eceff3]">
            <div className="flex items-center gap-1">
              {!isFirst ? (
                <button
                  type="button"
                  onClick={handlePrev}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[12px] font-medium text-[#525866] hover:text-[#0d0d12] hover:bg-[#f6f8fa] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Voltar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center h-8 px-2 rounded-lg text-[12px] font-medium text-[#666d80] hover:text-[#0d0d12] transition-colors cursor-pointer"
                >
                  Pular tour
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {!isOnTargetRoute && (
                <button
                  type="button"
                  onClick={handleOpenRoute}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-[#dfe1e6] bg-[#ffffff] hover:bg-[#f6f8fa] text-[12px] font-semibold text-[#0d0d12] transition-colors cursor-pointer"
                >
                  <span>Abrir {step.routeLabel}</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[12px] font-semibold transition-colors cursor-pointer"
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
        </div>
      </div>
    </div>
  )
}
