import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Brain,
  Check,
  CheckCircle2,
  Handshake,
  Kanban,
  Lightbulb,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Plug,
  Radio,
  Repeat,
  Share2,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react'

interface TourStep {
  id: string
  target: string
  focusTarget?: string
  centered?: boolean
  route: string
  routeLabel: string
  title: string
  description: string
  tip: string
  mascot: string
  mascotAlt: string
  icon: React.ComponentType<{ className?: string }>
  accent: string
}

export const CRM_TOUR_STEPS: TourStep[] = [
  {
    id: 'dashboard',
    target: 'dashboard',
    focusTarget: 'dashboard-metrics',
    route: '/dashboard',
    routeLabel: 'Dashboard',
    title: 'Bem-vindo ao Flowik CRM!',
    description:
      'Aqui você acompanha o pulso da sua operação: faturamento, conversas do dia e pipeline de leads em tempo real.',
    tip: 'Use os filtros de período no topo (90D, 30D, 7D, 24H) para analisar o desempenho de campanhas.',
    mascot: '/images/flowy/flowy-welcome.png',
    mascotAlt: 'Flowy AI acenando boas-vindas',
    icon: Sparkles,
    accent: '#0066FF',
  },
  {
    id: 'conexoes',
    target: 'integracoes',
    focusTarget: 'integracoes-whatsapp-card',
    route: '/integracoes',
    routeLabel: 'Integrações',
    title: 'Conecte seu WhatsApp',
    description:
      'Clique no card do WhatsApp dentro de Integrações para abrir o painel de conexões, gerar o QR Code, nomear aparelhos e rotear para equipes.',
    tip: 'Você também pode conectar APIs externas (W-API, Z-API e Evolution) direto nesse modal sem sair de Integrações.',
    mascot: '/images/flowy/flowy-integrations.png',
    mascotAlt: 'Flowy AI conectando cabo de integração',
    icon: Zap,
    accent: '#10B981',
  },
  {
    id: 'ofertas',
    target: 'ofertas',
    focusTarget: 'ofertas-actions',
    route: '/ofertas',
    routeLabel: 'Tráfego & Funil',
    title: 'Configure Tráfego & Funil (Meta Ads)',
    description:
      'Sincronize campanhas ativas do Meta Ads com um clique, rastreie de onde vem cada venda ou abandono e crie funis em tempo real.',
    tip: 'O pixel exclusivo do Flowik mapeia públicos e tags automaticamente.',
    mascot: '/images/flowy/flowy-tour.png',
    mascotAlt: 'Flowy AI apontando com ponteiro luminoso',
    icon: Link2,
    accent: '#0EA5E9',
  },
  {
    id: 'ofertas-neural',
    target: 'ofertas',
    focusTarget: 'ofertas-neural',
    route: '/ofertas',
    routeLabel: 'Linha do Tempo Neural',
    title: 'Acompanhe Leads ao Vivo!',
    description:
      'Visualize pessoas navegando na sua página de vendas, VSL e checkout em tempo real. Veja em qual etapa do funil cada lead está.',
    tip: 'Clique em qualquer nó do fluxo para listar os leads ativos naquela etapa exata.',
    mascot: '/images/flowy/flowy-offers.png',
    mascotAlt: 'Flowy AI apresentando funil de ofertas',
    icon: Radio,
    accent: '#06B6D4',
  },
  {
    id: 'inbox',
    target: 'inbox',
    focusTarget: 'inbox-workspace',
    route: '/inbox',
    routeLabel: 'Inbox',
    title: 'Atendimento no Inbox',
    description:
      'Centralize todas as conversas do WhatsApp, Instagram e Facebook. Envie áudios, mídias e acompanhe cada canal identificado.',
    tip: 'Você pode pausar ou retomar a IA de atendimento com apenas um clique no topo da conversa.',
    mascot: '/images/flowy/flowy-assistant.png',
    mascotAlt: 'Flowy AI com headset e tablet',
    icon: MessageSquare,
    accent: '#2563EB',
  },
  {
    id: 'pipeline',
    target: 'pipeline',
    focusTarget: 'pipeline-board',
    route: '/pipeline',
    routeLabel: 'Pipeline',
    title: 'Organize seu Pipeline Kanban',
    description:
      'Arraste oportunidades entre etapas e acompanhe rapidamente quais leads estão quentes, mornos ou frios.',
    tip: 'Todas as movimentações ficam sincronizadas em tempo real para toda a equipe.',
    mascot: '/images/flowy/flowy-leads.png',
    mascotAlt: 'Flowy AI analisando leads',
    icon: Kanban,
    accent: '#F59E0B',
  },
  {
    id: 'agentes',
    target: 'agentes',
    focusTarget: 'agentes-studio',
    route: '/roteadores',
    routeLabel: 'Agentes',
    title: 'Crie e Treine seus Agentes de IA',
    description:
      'Configure agentes de IA autônomos. Insira o material de treinamento da sua empresa e deixe a IA qualificar leads e agendar reuniões 24/7.',
    tip: 'Defina regras e gatilhos para transferir para um humano quando o lead estiver quente.',
    mascot: '/images/flowy/flowy-ai-glasses.png',
    mascotAlt: 'Flowy AI com óculos e tablet de dados',
    icon: Brain,
    accent: '#0066FF',
  },
  {
    id: 'followup',
    target: 'followup',
    focusTarget: 'followup-board',
    route: '/followup',
    routeLabel: 'FollowUp',
    title: 'FollowUp Automático',
    description:
      'Configure cadências inteligentes para recuperar leads sem resposta, frios ou que desmarcaram reuniões.',
    tip: 'Acompanhe na fila tudo o que foi agendado, enviado e respondido automaticamente.',
    mascot: '/images/flowy/flowy-help.png',
    mascotAlt: 'Flowy AI pensando com lâmpada de insight',
    icon: Repeat,
    accent: '#0EA5E9',
  },
  {
    id: 'automacoes-sociais',
    target: 'automacoes-sociais',
    focusTarget: 'social-rules',
    route: '/automacoes-sociais',
    routeLabel: 'Automações Sociais',
    title: 'Automações em Redes e Lives',
    description:
      'Responda comentários em posts, Reels e Lives do Instagram e Facebook, dê boas-vindas a novos seguidores e ative a IA no Direct.',
    tip: 'Todas as mensagens enviadas e recebidas aparecem automaticamente no Inbox com o nome do canal.',
    mascot: '/images/flowy/flowy-tour.png',
    mascotAlt: 'Flowy AI apresentando automações sociais',
    icon: Share2,
    accent: '#E1306C',
  },
  {
    id: 'relatorios',
    target: 'relatorios',
    focusTarget: 'relatorios-bi',
    route: '/relatorios',
    routeLabel: 'Relatórios & BI',
    title: 'Relatórios e BI Comercial',
    description:
      'Analise conversão, desempenho comercial e o ROI gerado pelo Flowik CRM com dados consolidados da sua empresa.',
    tip: 'Exporte o resumo de BI quando precisar compartilhar resultados com sócios ou equipe.',
    mascot: '/images/flowy/flowy-leads.png',
    mascotAlt: 'Flowy AI revisando relatórios',
    icon: BarChart3,
    accent: '#10B981',
  },
  {
    id: 'equipe',
    target: 'equipe',
    focusTarget: 'equipe-board',
    route: '/equipe',
    routeLabel: 'Equipe',
    title: 'Gerencie Equipes e Permissões',
    description:
      'Convide colaboradores, crie equipes personalizadas, defina o que cada perfil pode acessar e distribua leads automaticamente.',
    tip: 'Use a aba Performance para acompanhar entregas e conversões por membro.',
    mascot: '/images/flowy/flowy-welcome.png',
    mascotAlt: 'Flowy AI acolhendo a equipe',
    icon: Users,
    accent: '#2563EB',
  },
  {
    id: 'emails',
    target: 'emails',
    focusTarget: 'emails-hub',
    route: '/emails',
    routeLabel: 'E-mails',
    title: 'E-mail Marketing e Inbox',
    description:
      'Conecte seu domínio próprio, gerencie conversas em threads, dispare campanhas segmentadas e acompanhe resumos diários com IA.',
    tip: 'Leads capturados em formulários ou conversas podem receber e-mails de boas-vindas automaticamente.',
    mascot: '/images/flowy/flowy-assistant.png',
    mascotAlt: 'Flowy AI gerenciando e-mails',
    icon: Mail,
    accent: '#06B6D4',
  },
  {
    id: 'google-meu-negocio',
    target: 'google-meu-negocio',
    focusTarget: 'gmb-hub',
    route: '/google-meu-negocio',
    routeLabel: 'Google Meu Negócio',
    title: 'Gerencie seu Google Meu Negócio com IA',
    description:
      'Conecte sua ficha do Google Meu Negócio (ou crie uma do zero com nosso passo a passo), acompanhe sua nota média e deixe a IA responder avaliações.',
    tip: 'Use o botão Diagnóstico IA para receber recomendações de SEO local baseadas nas suas avaliações reais.',
    mascot: '/images/flowy/flowy-ai-glasses.png',
    mascotAlt: 'Flowy AI analisando reputação no Google Meu Negócio',
    icon: MapPin,
    accent: '#4285F4',
  },
  {
    id: 'integracoes',
    target: 'integracoes',
    focusTarget: 'integracoes-hub',
    route: '/integracoes',
    routeLabel: 'Integrações',
    title: 'Conecte seus Aplicativos',
    description:
      'Integre Google Calendar, Google Sheets, Google Meu Negócio, Instagram, Facebook, E-mail e Webhooks em um só painel.',
    tip: 'Reabra este tour quando quiser pelo menu da sua conta, em “Tour guiado”.',
    mascot: '/images/flowy/flowy-integrations.png',
    mascotAlt: 'Flowy AI conectando aplicativos',
    icon: Plug,
    accent: '#40C4AA',
  },
  {
    id: 'associados',
    target: 'associados',
    focusTarget: 'associados-hub',
    route: '/associados',
    routeLabel: 'Associados',
    title: 'Programa de Associados (20% + 5%)',
    description:
      'Ative seu link exclusivo para ganhar 20% por venda direta, +5% sobre vendas de associados que você indicar em árvore, medalhas e placas oficiais Flowik CRM.',
    tip: 'Assinantes de planos pagos podem ativar o link na hora e acompanhar cliques, comissões e saques via PIX.',
    mascot: '/images/flowy/flowy-success.png',
    mascotAlt: 'Flowy AI comemorando comissões de associado',
    icon: Handshake,
    accent: '#10B981',
  },
  {
    id: 'conclusao',
    target: 'dashboard',
    centered: true,
    route: '/dashboard',
    routeLabel: 'Conclusão',
    title: 'Tudo Pronto para Decolar!',
    description:
      'Você já conhece as principais ferramentas do Flowik CRM para captar, qualificar e converter leads com inteligência.',
    tip: 'Sempre que precisar de ajuda para ajustar agentes, fluxos ou campanhas, chame o Assistente Flowik.',
    mascot: '/images/flowy/flowy-success.png',
    mascotAlt: 'Flowy AI comemorando com confetes',
    icon: CheckCircle2,
    accent: '#10B981',
  },
]

interface RectBox {
  top: number
  left: number
  width: number
  height: number
}

type Placement = 'right' | 'left' | 'bottom' | 'top' | 'center'

interface CrmGuidedTourProps {
  open: boolean
  onClose: () => void
  onEnsureSidebarExpanded?: () => void
  onRevealSidebarTarget?: (targetSlug: string | null) => void
}

const SPOTLIGHT_PAD = 8
const POPOVER_WIDTH = 520
const POPOVER_GAP = 18
const VIEWPORT_MARGIN = 18
const DEFAULT_POPOVER_HEIGHT = 340

function rectChanged(a: RectBox | null, b: RectBox | null): boolean {
  if (a === b) return false
  if (!a || !b) return true
  return (
    Math.abs(a.top - b.top) >= 2 ||
    Math.abs(a.left - b.left) >= 2 ||
    Math.abs(a.width - b.width) >= 2 ||
    Math.abs(a.height - b.height) >= 2
  )
}

function findVisibleElement(selector: string, vw: number): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(selector)
  for (const el of Array.from(candidates)) {
    const r = el.getBoundingClientRect()
    if (r.width > 12 && r.height > 12 && r.right > 0 && r.left < vw) {
      return el
    }
  }
  return null
}

export function CrmGuidedTour({
  open,
  onClose,
  onEnsureSidebarExpanded,
  onRevealSidebarTarget,
}: CrmGuidedTourProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<RectBox | null>(null)
  const [popoverSize, setPopoverSize] = useState<{ width: number; height: number }>({
    width: POPOVER_WIDTH,
    height: DEFAULT_POPOVER_HEIGHT,
  })
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 900,
  }))
  const tourRootRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const step = CRM_TOUR_STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === CRM_TOUR_STEPS.length - 1
  const StepIcon = step.icon

  useEffect(() => {
    if (!open) return
    setStepIndex(0)
    onEnsureSidebarExpanded?.()
  }, [open, onEnsureSidebarExpanded])

  // Auto-navigate to the active step's page and visually open parent submenu in the sidebar
  useEffect(() => {
    if (!open) {
      onRevealSidebarTarget?.(null)
      return
    }
    onRevealSidebarTarget?.(step.target)
    if (
      location.pathname !== step.route &&
      !location.pathname.startsWith(`${step.route}/`)
    ) {
      navigate(step.route)
    }
  }, [open, step.route, step.target, location.pathname, navigate, onRevealSidebarTarget])

  const measureTarget = useCallback(() => {
    if (!open || typeof window === 'undefined') {
      setTargetRect((prev) => (prev === null ? prev : null))
      return
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    setViewport((prev) =>
      Math.abs(prev.width - vw) >= 2 || Math.abs(prev.height - vh) >= 2
        ? { width: vw, height: vh }
        : prev
    )

    if (step.centered || vw < 1024) {
      setTargetRect((prev) => (prev === null ? prev : null))
      return
    }

    // Prefer in-page content anchor first, then fall back to sidebar item
    let visibleEl: HTMLElement | null = null
    if (step.focusTarget) {
      visibleEl = findVisibleElement(`[data-tour-focus="${step.focusTarget}"]`, vw)
    }
    if (!visibleEl) {
      visibleEl = findVisibleElement(`[data-tour="${step.target}"]`, vw)
    }

    if (!visibleEl) {
      setTargetRect((prev) => (prev === null ? prev : null))
      return
    }

    const r = visibleEl.getBoundingClientRect()
    // Scroll only if the target is significantly outside the visible viewport
    if (r.top < 0 || r.bottom > vh) {
      visibleEl.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    }
    const rAfter = visibleEl.getBoundingClientRect()
    const top = Math.max(6, rAfter.top - SPOTLIGHT_PAD)
    const left = Math.max(6, rAfter.left - SPOTLIGHT_PAD)
    const maxW = Math.min(vw - left - 6, rAfter.width + SPOTLIGHT_PAD * 2)
    const maxH = Math.min(vh - top - 6, rAfter.height + SPOTLIGHT_PAD * 2)

    if (maxW <= 16 || maxH <= 16) {
      setTargetRect((prev) => (prev === null ? prev : null))
      return
    }

    const nextRect: RectBox = { top, left, width: maxW, height: maxH }
    setTargetRect((prev) => (rectChanged(prev, nextRect) ? nextRect : prev))
  }, [open, step.centered, step.focusTarget, step.target])

  // Measure actual rendered popover size so clamping never clips footer buttons
  useLayoutEffect(() => {
    if (!open || !popoverRef.current) return
    const el = popoverRef.current
    const updateSize = () => {
      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return
      setPopoverSize((prev) =>
        Math.abs(prev.width - r.width) >= 2 || Math.abs(prev.height - r.height) >= 2
          ? { width: Math.round(r.width), height: Math.round(r.height) }
          : prev
      )
    }
    updateSize()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(updateSize)
    ro.observe(el)
    return () => ro.disconnect()
  }, [open, stepIndex])

  useLayoutEffect(() => {
    if (!open) return
    measureTarget()
    let pendingRaf: number | null = null
    const scheduleMeasure = () => {
      if (pendingRaf !== null) return
      pendingRaf = window.requestAnimationFrame(() => {
        pendingRaf = null
        measureTarget()
      })
    }

    const t1 = window.setTimeout(measureTarget, 120)
    const t2 = window.setTimeout(measureTarget, 350)
    const t3 = window.setTimeout(measureTarget, 750)

    // Only react to DOM mutations OUTSIDE the tour overlay itself (prevents render storms)
    const observer = new MutationObserver((records) => {
      const root = tourRootRef.current
      const hasExternal = records.some(
        (rec) => !root || !root.contains(rec.target)
      )
      if (hasExternal) scheduleMeasure()
    })
    observer.observe(document.body, { childList: true, subtree: true })

    window.addEventListener('resize', scheduleMeasure)
    window.addEventListener('scroll', scheduleMeasure, true)
    return () => {
      if (pendingRaf !== null) window.cancelAnimationFrame(pendingRaf)
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      observer.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
      window.removeEventListener('scroll', scheduleMeasure, true)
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

  const useSpotlight = targetRect !== null && viewport.width >= 1024 && !step.centered

  const actualWidth = Math.min(POPOVER_WIDTH, Math.max(280, viewport.width - VIEWPORT_MARGIN * 2))
  const actualHeight = Math.min(
    Math.max(popoverSize.height, 260),
    Math.max(260, viewport.height - VIEWPORT_MARGIN * 2)
  )
  const maxLeft = Math.max(VIEWPORT_MARGIN, viewport.width - actualWidth - VIEWPORT_MARGIN)
  const maxTop = Math.max(VIEWPORT_MARGIN, viewport.height - actualHeight - VIEWPORT_MARGIN)

  let placement: Placement = 'center'
  let popoverLeft = Math.round(Math.max(VIEWPORT_MARGIN, (viewport.width - actualWidth) / 2))
  let popoverTop = Math.round(Math.max(VIEWPORT_MARGIN, (viewport.height - actualHeight) / 2))
  let arrowStyle: React.CSSProperties = {}
  let arrowClasses = ''

  if (useSpotlight && targetRect) {
    const spaceRight = viewport.width - (targetRect.left + targetRect.width)
    const spaceLeft = targetRect.left
    const spaceBottom = viewport.height - (targetRect.top + targetRect.height)
    const spaceTop = targetRect.top

    if (spaceBottom >= actualHeight + POPOVER_GAP + VIEWPORT_MARGIN) {
      placement = 'bottom'
      popoverTop = targetRect.top + targetRect.height + POPOVER_GAP
      popoverLeft = targetRect.left + targetRect.width / 2 - actualWidth / 2
      popoverLeft = Math.max(VIEWPORT_MARGIN, Math.min(maxLeft, popoverLeft))
      popoverTop = Math.max(VIEWPORT_MARGIN, Math.min(maxTop, popoverTop))
      const arrowLeft = Math.max(
        28,
        Math.min(actualWidth - 40, targetRect.left + targetRect.width / 2 - popoverLeft - 7)
      )
      arrowStyle = { left: arrowLeft }
      arrowClasses = '-top-[7px] border-l border-t'
    } else if (spaceTop >= actualHeight + POPOVER_GAP + VIEWPORT_MARGIN) {
      placement = 'top'
      popoverTop = targetRect.top - actualHeight - POPOVER_GAP
      popoverLeft = targetRect.left + targetRect.width / 2 - actualWidth / 2
      popoverLeft = Math.max(VIEWPORT_MARGIN, Math.min(maxLeft, popoverLeft))
      popoverTop = Math.max(VIEWPORT_MARGIN, Math.min(maxTop, popoverTop))
      const arrowLeft = Math.max(
        28,
        Math.min(actualWidth - 40, targetRect.left + targetRect.width / 2 - popoverLeft - 7)
      )
      arrowStyle = { left: arrowLeft }
      arrowClasses = '-bottom-[7px] border-r border-b'
    } else if (spaceRight >= actualWidth + POPOVER_GAP + VIEWPORT_MARGIN) {
      placement = 'right'
      popoverLeft = targetRect.left + targetRect.width + POPOVER_GAP
      const targetCenterY = targetRect.top + targetRect.height / 2
      popoverTop = targetCenterY - actualHeight / 2
      popoverLeft = Math.max(VIEWPORT_MARGIN, Math.min(maxLeft, popoverLeft))
      popoverTop = Math.max(VIEWPORT_MARGIN, Math.min(maxTop, popoverTop))
      const arrowTop = Math.max(
        28,
        Math.min(actualHeight - 40, targetCenterY - popoverTop - 7)
      )
      arrowStyle = { top: arrowTop }
      arrowClasses = '-left-[7px] border-l border-b'
    } else if (spaceLeft >= actualWidth + POPOVER_GAP + VIEWPORT_MARGIN) {
      placement = 'left'
      popoverLeft = targetRect.left - actualWidth - POPOVER_GAP
      const targetCenterY = targetRect.top + targetRect.height / 2
      popoverTop = targetCenterY - actualHeight / 2
      popoverLeft = Math.max(VIEWPORT_MARGIN, Math.min(maxLeft, popoverLeft))
      popoverTop = Math.max(VIEWPORT_MARGIN, Math.min(maxTop, popoverTop))
      const arrowTop = Math.max(
        28,
        Math.min(actualHeight - 40, targetCenterY - popoverTop - 7)
      )
      arrowStyle = { top: arrowTop }
      arrowClasses = '-right-[7px] border-r border-t'
    } else {
      placement = 'center'
    }
  }

  popoverLeft = Math.round(Math.max(VIEWPORT_MARGIN, Math.min(maxLeft, popoverLeft)))
  popoverTop = Math.round(Math.max(VIEWPORT_MARGIN, Math.min(maxTop, popoverTop)))

  const handleNext = () => {
    if (isLast) onClose()
    else setStepIndex((i) => Math.min(CRM_TOUR_STEPS.length - 1, i + 1))
  }

  const handlePrev = () => {
    setStepIndex((i) => Math.max(0, i - 1))
  }

  const showArrow = placement !== 'center' && useSpotlight

  return (
    <div
      ref={tourRootRef}
      className="fixed inset-0 z-[70]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crm-tour-title"
    >
      {/* Dimmed backdrop with smooth cutout around the highlighted in-page element */}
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
                rx="14"
                ry="14"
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

      {/* Soft cyan-blue highlight ring gliding smoothly to each element */}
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
          className="fixed pointer-events-none rounded-[14px]"
          style={{
            boxShadow:
              '0 0 0 2px rgba(255, 255, 255, 0.96), 0 0 0 6px rgba(0, 102, 255, 0.28), 0 0 32px rgba(0, 229, 255, 0.30)',
          }}
        />
      )}

      {/* Clean, borderless-mascot popover card — always strictly clamped inside viewport */}
      <motion.div
        ref={popoverRef}
        initial={false}
        animate={{
          opacity: 1,
          top: popoverTop,
          left: popoverLeft,
        }}
        transition={
          reduceMotion
            ? { duration: 0.14 }
            : { type: 'spring', stiffness: 360, damping: 34 }
        }
        style={{ width: actualWidth }}
        className="fixed max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] text-[var(--crm-text)] shadow-[0_24px_64px_rgba(0,0,0,0.28)]"
      >
        {showArrow && (
          <div
            aria-hidden="true"
            className={`absolute w-3.5 h-3.5 rotate-45 border-[var(--crm-border-strong)] bg-[var(--crm-surface)] ${arrowClasses}`}
            style={arrowStyle}
          />
        )}

        <div className="p-5 sm:p-6 space-y-4">
          {/* Minimal header row: step icon, step counter badge, close button */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-7 h-7 rounded-full bg-[var(--crm-surface-2)] flex items-center justify-center shrink-0"
                style={{ color: step.accent }}
              >
                <StepIcon className="w-4 h-4" />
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

          {/* Loose floating Flowy mascot directly on card surface + fluid copy */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
            <motion.div
              animate={reduceMotion ? undefined : { y: [0, -4, 0] }}
              transition={
                reduceMotion
                  ? undefined
                  : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
              }
              className="w-28 sm:w-36 shrink-0 flex items-center justify-center"
            >
              <img
                key={step.mascot}
                src={step.mascot}
                alt={step.mascotAlt}
                width={144}
                height={144}
                loading="eager"
                decoding="sync"
                onError={(e) => {
                  const img = e.currentTarget
                  if (!img.src.endsWith('/images/flowy/flowy-welcome.png')) {
                    img.src = '/images/flowy/flowy-welcome.png'
                  }
                }}
                className="w-28 sm:w-36 h-auto object-contain shrink-0 select-none block"
              />
            </motion.div>

            <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left pt-1">
              <h2
                id="crm-tour-title"
                className="text-[19px] leading-[25px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]"
              >
                {step.title}
              </h2>

              <p className="text-[13.5px] leading-[21px] text-[var(--crm-text)]/90 flex items-start justify-center sm:justify-start gap-2">
                <StepIcon className="w-4 h-4 shrink-0 mt-1 opacity-85" />
                <span>{step.description}</span>
              </p>

              <p className="text-[12.5px] leading-[19px] text-[var(--crm-text-muted)] flex items-start justify-center sm:justify-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E0B]" />
                <span>
                  <strong className="font-medium text-[var(--crm-text)]">Dica:</strong>{' '}
                  {step.tip}
                </span>
              </p>
            </div>
          </div>

          {/* Progress indicator dots */}
          <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
            {CRM_TOUR_STEPS.map((s, idx) => {
              const active = idx === stepIndex
              const passed = idx < stepIndex
              return (
                <motion.button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  animate={{
                    width: active ? 22 : 7,
                    backgroundColor: active
                      ? '#0066FF'
                      : passed
                      ? '#10B981'
                      : 'var(--crm-border-strong)',
                  }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 420, damping: 32 }
                  }
                  className="h-1.5 rounded-full cursor-pointer"
                  aria-label={`Ir para passo ${idx + 1}: ${s.routeLabel}`}
                />
              )
            })}
          </div>

          {/* Footer controls */}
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
