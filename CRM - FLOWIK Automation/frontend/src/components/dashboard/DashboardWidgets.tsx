import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { FintechCard, SkeletonBlock } from '@/components/ui/fintech'

const GAUGE_TICKS = 28

/**
 * Lightweight requestAnimationFrame counter for Dashboard KPIs.
 * Respects `prefers-reduced-motion` by displaying the final value immediately.
 */
export function AnimatedMetricValue({
  value,
  format,
  className = '',
}: {
  value: number
  format?: (n: number) => string
  className?: string
}) {
  const reduced = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const prevRef = useRef(value)

  useEffect(() => {
    if (reduced) {
      setDisplay(value)
      prevRef.current = value
      return
    }
    const start = prevRef.current
    const diff = value - start
    if (diff === 0) return

    const duration = 520
    const startedAt = performance.now()
    let raf = 0

    const tick = (now: number) => {
      const elapsed = now - startedAt
      const progress = Math.min(1, elapsed / duration)
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = start + diff * eased
      setDisplay(progress < 1 ? current : value)
      if (progress < 1) {
        raf = requestAnimationFrame(tick)
      } else {
        prevRef.current = value
      }
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])

  const formatted = format ? format(display) : Math.round(display).toLocaleString('pt-BR')
  return <span className={className}>{formatted}</span>
}

export function QualificationGauge({
  hot,
  warm,
  cold,
}: {
  hot: number
  warm: number
  cold: number
}) {
  const reduced = useReducedMotion()
  const total = hot + warm + cold

  let hotTicks = 0
  let warmTicks = 0
  let coldTicks = 0

  if (total > 0) {
    hotTicks = Math.round((hot / total) * GAUGE_TICKS)
    warmTicks = Math.round((warm / total) * GAUGE_TICKS)
    coldTicks = Math.round((cold / total) * GAUGE_TICKS)

    // Ensure non-zero categories get at least 1 tick and total sums cleanly to GAUGE_TICKS
    if (hot > 0 && hotTicks === 0) hotTicks = 1
    if (warm > 0 && warmTicks === 0) warmTicks = 1
    if (cold > 0 && coldTicks === 0) coldTicks = 1

    let diff = hotTicks + warmTicks + coldTicks - GAUGE_TICKS
    while (diff > 0) {
      if (coldTicks >= warmTicks && coldTicks >= hotTicks && coldTicks > 1) coldTicks--
      else if (warmTicks >= hotTicks && warmTicks > 1) warmTicks--
      else if (hotTicks > 1) hotTicks--
      else break
      diff--
    }
    while (diff < 0) {
      if (hot >= warm && hot >= cold) hotTicks++
      else if (warm >= cold) warmTicks++
      else coldTicks++
      diff++
    }
  }

  const cx = 130
  const cy = 122
  const innerR = 76
  const outerR = 104

  const ticks = Array.from({ length: GAUGE_TICKS }, (_, i) => {
    // Spread from 180deg (left) to 0deg (right)
    const angleDeg = 180 - (i / (GAUGE_TICKS - 1)) * 180
    const rad = (angleDeg * Math.PI) / 180
    const x1 = cx + innerR * Math.cos(rad)
    const y1 = cy - innerR * Math.sin(rad)
    const x2 = cx + outerR * Math.cos(rad)
    const y2 = cy - outerR * Math.sin(rad)

    let color = 'var(--crm-surface-3)'
    if (total > 0) {
      if (i < hotTicks) color = 'var(--crm-success)'
      else if (i < hotTicks + warmTicks) color = 'var(--crm-warning)'
      else color = 'var(--crm-text-subtle)'
    }

    return { i, x1, y1, x2, y2, color }
  })

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-full max-w-[260px] aspect-[260/134]">
        <svg
          viewBox="0 0 260 134"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`Qualificação de leads: ${hot} quentes, ${warm} mornos, ${cold} frios`}
        >
          {ticks.map((t) => (
            <motion.line
              key={t.i}
              x1={t.x1.toFixed(2)}
              y1={t.y1.toFixed(2)}
              x2={t.x2.toFixed(2)}
              y2={t.y2.toFixed(2)}
              stroke={t.color}
              strokeWidth={5.2}
              strokeLinecap="round"
              initial={reduced ? { opacity: 1 } : { opacity: 0, scaleY: 0.4 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : {
                      duration: 0.35,
                      delay: t.i * 0.015,
                      ease: [0.22, 1, 0.36, 1],
                    }
              }
              style={{ transformOrigin: `${t.x1.toFixed(1)}px ${t.y1.toFixed(1)}px` }}
            />
          ))}
        </svg>

        <div className="absolute inset-x-0 bottom-1.5 text-center pointer-events-none">
          <p className="text-[12px] leading-[16px] text-[var(--crm-text-muted)]">Total de leads</p>
          <p className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-[var(--crm-text)] tabular-nums">
            <AnimatedMetricValue value={total} />
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] leading-[17px]">
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[var(--crm-success)] shrink-0" />
          <span>Quente</span>
          <span className="font-semibold text-[var(--crm-text)] tabular-nums">{hot}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[var(--crm-warning)] shrink-0" />
          <span>Morno</span>
          <span className="font-semibold text-[var(--crm-text)] tabular-nums">{warm}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)]">
          <span className="w-2 h-2 rounded-full bg-[var(--crm-text-subtle)] shrink-0" />
          <span>Frio</span>
          <span className="font-semibold text-[var(--crm-text)] tabular-nums">{cold}</span>
        </span>
      </div>
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div
      className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5"
      aria-busy="true"
      aria-label="Carregando dashboard"
    >
      {/* Header skeleton */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-64" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
        </div>
      </div>

      {/* Period & filter toolbar skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SkeletonBlock className="h-9 w-[220px] rounded-lg" />
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-9 w-[176px] rounded-lg" />
          <SkeletonBlock className="h-9 w-[92px] rounded-lg" />
        </div>
      </div>

      {/* Row 1: 3 equal cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Pipeline estimado */}
        <FintechCard className="h-[236px] flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-3.5 w-16" />
            </div>
            <div className="space-y-2.5">
              <SkeletonBlock className="h-10 w-48" />
              <SkeletonBlock className="h-4 w-36" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <SkeletonBlock className="h-9 w-full rounded-lg" />
            <SkeletonBlock className="h-9 w-full rounded-lg" />
          </div>
        </FintechCard>

        {/* Atendimento */}
        <FintechCard className="h-[236px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-3.5 w-20" />
          </div>
          <SkeletonBlock className="h-8 w-[156px] rounded-lg" />
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="h-8 w-14" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="h-8 w-14" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2.5 border-t border-[var(--crm-border)]">
            <SkeletonBlock className="h-3 w-28" />
            <SkeletonBlock className="h-3 w-8" />
          </div>
        </FintechCard>

        {/* Qualificação de leads */}
        <FintechCard className="h-[236px] flex flex-col justify-between items-center">
          <div className="w-full flex items-center justify-between">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
          <SkeletonBlock className="h-[118px] w-[220px] rounded-t-full" />
          <div className="flex items-center gap-4">
            <SkeletonBlock className="h-3.5 w-14" />
            <SkeletonBlock className="h-3.5 w-14" />
            <SkeletonBlock className="h-3.5 w-12" />
          </div>
        </FintechCard>
      </div>

      {/* Row 2: 8-col bar chart + 4-col recent conversations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <FintechCard className="lg:col-span-8 h-[388px] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-40" />
            <SkeletonBlock className="h-4 w-36" />
          </div>
          <div className="flex gap-8">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="h-7 w-16" />
            </div>
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="h-7 w-16" />
            </div>
          </div>
          <div className="h-[210px] flex items-end justify-around gap-4 pt-4">
            {[55, 80, 48, 92, 68, 76].map((h, idx) => (
              <div key={idx} className="flex items-end gap-1.5 h-full">
                <div className="crm-skeleton w-5 rounded-t-md" style={{ height: `${h}%` }} />
                <div className="crm-skeleton w-5 rounded-t-md" style={{ height: `${Math.max(25, h - 14)}%` }} />
              </div>
            ))}
          </div>
        </FintechCard>

        <FintechCard className="lg:col-span-4 h-[388px] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3.5 w-16" />
          </div>
          <div className="flex gap-4 border-b border-[var(--crm-border)] pb-2.5">
            <SkeletonBlock className="h-4 w-12" />
            <SkeletonBlock className="h-4 w-16" />
            <SkeletonBlock className="h-4 w-14" />
          </div>
          <div className="flex-1 space-y-3">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-3 min-w-0">
                  <SkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
                  <div className="space-y-1.5">
                    <SkeletonBlock className="h-3.5 w-24" />
                    <SkeletonBlock className="h-3 w-32" />
                  </div>
                </div>
                <SkeletonBlock className="h-3 w-10 shrink-0" />
              </div>
            ))}
          </div>
          <SkeletonBlock className="h-9 w-full rounded-lg" />
        </FintechCard>
      </div>

      {/* Row 3: Distribuição do funil */}
      <FintechCard className="h-[208px] flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-40" />
          <SkeletonBlock className="h-3.5 w-24" />
        </div>
        <div className="space-y-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-4">
              <SkeletonBlock className="h-4 w-32" />
              <SkeletonBlock className="h-2 flex-1 rounded-full" />
              <SkeletonBlock className="h-4 w-24" />
            </div>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}
