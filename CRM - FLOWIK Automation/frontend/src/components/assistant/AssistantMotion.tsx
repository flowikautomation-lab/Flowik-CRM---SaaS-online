import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

export const THINKING_PHASES = [
  'Pensando...',
  'Analisando seu CRM...',
  'Otimizando...',
  'Automatizando...',
  'Digitando...',
] as const

export function AssistantThinkingIndicator({
  mascotSrc = '/images/flowy/flowy-help.png',
}: {
  mascotSrc?: string
}) {
  const prefersReduced = useReducedMotion()
  const [phaseIdx, setPhaseIdx] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % THINKING_PHASES.length)
    }, 1600)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-center gap-3.5"
      role="status"
      aria-live="polite"
    >
      <div className="relative shrink-0 w-11 h-11 rounded-full bg-[var(--crm-surface)] border border-[var(--crm-border-strong)] flex items-center justify-center p-0.5 transition-all duration-300">
        {!prefersReduced && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border border-[var(--crm-accent)]"
            animate={{ scale: [1, 1.38], opacity: [0.55, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
          />
        )}
        <motion.img
          src={mascotSrc}
          alt="Flowy AI respondendo"
          width={44}
          height={44}
          animate={prefersReduced ? undefined : { y: [0, -2.5, 0], rotate: [-2, 2, -2] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="w-full h-full object-contain select-none rounded-full"
        />
      </div>

      <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)]">
        <div className="h-5 flex items-center overflow-hidden min-w-[148px]">
          <AnimatePresence mode="wait">
            <motion.span
              key={THINKING_PHASES[phaseIdx]}
              initial={prefersReduced ? false : { opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -7 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="text-[13px] font-medium text-[var(--crm-text-muted)] whitespace-nowrap"
            >
              {THINKING_PHASES[phaseIdx]}
            </motion.span>
          </AnimatePresence>
        </div>

        <span className="inline-flex items-center gap-1" aria-hidden="true">
          {[0, 1, 2].map((dot) =>
            prefersReduced ? (
              <span key={dot} className="w-1.5 h-1.5 rounded-full bg-[var(--crm-accent)] opacity-70" />
            ) : (
              <motion.span
                key={dot}
                className="w-1.5 h-1.5 rounded-full bg-[var(--crm-accent)]"
                animate={{ y: [0, -3.5, 0], opacity: [0.35, 1, 0.35] }}
                transition={{
                  duration: 0.9,
                  repeat: Infinity,
                  delay: dot * 0.16,
                  ease: 'easeInOut',
                }}
              />
            )
          )}
        </span>
      </div>
    </motion.div>
  )
}

export function AnimatedAssistantMessage({
  text,
  animate,
  renderFormatted,
}: {
  text: string
  animate: boolean
  renderFormatted: (chunk: string) => ReactNode
}) {
  const prefersReduced = useReducedMotion()
  const blocks = useMemo(() => {
    const normalized = text.replace(/\r\n/g, '\n')
    const rawLines = normalized.split('\n')
    const grouped: string[] = []
    let buffer: string[] = []
    for (const line of rawLines) {
      if (!line.trim()) {
        if (buffer.length > 0) {
          grouped.push(buffer.join('\n'))
          buffer = []
        }
      } else {
        buffer.push(line)
      }
    }
    if (buffer.length > 0) grouped.push(buffer.join('\n'))
    return grouped.length > 0 ? grouped : [text]
  }, [text])

  if (!animate || prefersReduced) {
    return <>{renderFormatted(text)}</>
  }

  return (
    <div className="space-y-2.5">
      {blocks.map((block, idx) => (
        <motion.div
          key={`${idx}-${block.slice(0, 16)}`}
          initial={{ opacity: 0, y: -6, clipPath: 'inset(0 0 100% 0)' }}
          animate={{ opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)' }}
          transition={{
            duration: 0.34,
            delay: Math.min(idx * 0.12, 0.84),
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {renderFormatted(block)}
        </motion.div>
      ))}
    </div>
  )
}
