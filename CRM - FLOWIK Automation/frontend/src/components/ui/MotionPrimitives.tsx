import React from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

export const FLOWIK_EASE_OUT = [0.22, 1, 0.36, 1] as const
export const FLOWIK_SPRING = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.7 }

/**
 * Icon cross-morph with subtle motion blur (e.g. Copy -> Check, unchecked -> checked).
 */
export function MorphIcon({
  morphKey,
  children,
  className = '',
}: {
  morphKey: string | number
  children: React.ReactNode
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  return (
    <span className={`inline-flex items-center justify-center relative ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={morphKey}
          initial={
            reduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.78, filter: 'blur(4px)' }
          }
          animate={
            reduceMotion
              ? { opacity: 1 }
              : { opacity: 1, scale: 1, filter: 'blur(0px)' }
          }
          exit={
            reduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.78, filter: 'blur(4px)' }
          }
          transition={{ duration: reduceMotion ? 0.08 : 0.16, ease: FLOWIK_EASE_OUT }}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/**
 * Horizontal fade-in / fade-out reveal for CRM images.
 */
export function RevealImage({
  className = '',
  src,
  alt,
  loading = 'lazy',
}: {
  className?: string
  src: string
  alt: string
  loading?: 'lazy' | 'eager'
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.img
      src={src}
      alt={alt}
      loading={loading}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -12, filter: 'blur(3px)' }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0, filter: 'blur(0px)' }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 12, filter: 'blur(3px)' }}
      transition={{ duration: reduceMotion ? 0.12 : 0.28, ease: FLOWIK_EASE_OUT }}
      className={className}
    />
  )
}

/**
 * Interactive card that grows smoothly with ease-in-out squash-and-stretch and subtle motion blur.
 */
export function MotionCard({
  children,
  className = '',
  delay = 0,
  onClick,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  onClick?: () => void
}) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.div
      onClick={onClick}
      initial={
        reduceMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 12, scale: 0.97, filter: 'blur(2.5px)' }
      }
      animate={
        reduceMotion
          ? { opacity: 1 }
          : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
      }
      transition={{
        duration: reduceMotion ? 0.12 : 0.28,
        delay: reduceMotion ? 0 : delay,
        ease: FLOWIK_EASE_OUT,
      }}
      whileTap={
        onClick && !reduceMotion
          ? { scaleX: 1.015, scaleY: 0.97, transition: { duration: 0.09 } }
          : undefined
      }
      className={className}
    >
      {children}
    </motion.div>
  )
}

/**
 * Elastic scroll container that gives a crisp rubber-band bounce at list ends.
 */
export function ElasticScrollList({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  return <div className={`crm-elastic-scroll ${className}`}>{children}</div>
}
