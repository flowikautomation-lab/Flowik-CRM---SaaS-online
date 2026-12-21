import { useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Lock } from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'

export function LockedPageGate({ slug }: { slug: string }) {
  const { getPageMeta } = useAccess()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const meta = getPageMeta(slug)

  const title = meta?.titulo_bloqueio || meta?.nome || 'Recurso dos planos pagos'
  const description =
    meta?.descricao ||
    'Desbloqueie esta página e todos os módulos avançados de automação e gestão fazendo upgrade.'
  const benefits = Array.isArray(meta?.beneficios) && meta.beneficios.length > 0
    ? meta.beneficios
    : [
        'Acesso completo a todos os módulos do Flowik CRM',
        'Automação avançada e relatórios em tempo real',
        'Sem perda dos dados já criados no período de teste',
      ]

  return (
    <div className="relative p-5 sm:p-8 max-w-[1200px] mx-auto min-h-[calc(100vh-80px)] flex items-center justify-center overflow-hidden">
      {/* Blurred illustrative skeleton preview behind the gate */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-5 sm:inset-8 grid grid-cols-1 md:grid-cols-3 gap-4 opacity-30 blur-[3px]"
      >
        <div className="md:col-span-3 h-14 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-36 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="md:col-span-2 h-64 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
        <div className="h-64 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]" />
      </div>

      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0.15 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[540px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-7 sm:p-8 space-y-6 text-center"
      >
        <motion.div
          animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
          transition={
            reduceMotion
              ? undefined
              : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
          }
          className="mx-auto w-14 h-14 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text)]"
        >
          <Lock className="w-6 h-6 stroke-[1.75]" />
        </motion.div>

        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1 text-[12px] font-medium text-[var(--crm-text-muted)]">
            Disponível nos planos pagos
          </span>
          <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
            {title}
          </h1>
          <p className="text-[14px] leading-[21px] text-[var(--crm-text-muted)]">
            {description}
          </p>
        </div>

        <ul className="text-left rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] divide-y divide-[var(--crm-border)]">
          {benefits.map((item) => (
            <li key={item} className="flex items-start gap-3 px-4 py-3 text-[13px] text-[var(--crm-text)]">
              <Check className="w-4 h-4 text-[#40C4AA] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => navigate('/billing')}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors cursor-pointer"
          >
            <span>Ver planos</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-border)] px-5 py-2.5 text-[14px] font-medium text-[var(--crm-text)] transition-colors cursor-pointer"
          >
            Voltar ao Dashboard
          </button>
        </div>
      </motion.div>
    </div>
  )
}
