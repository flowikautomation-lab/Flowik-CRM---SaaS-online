import React from 'react'
import { Check, ChevronRight, Loader2 } from 'lucide-react'

export type ButtonVariant = 'primary' | 'contrast' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline'
export type ButtonSize = 'sm' | 'md' | 'lg'

export function FintechButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}) {
  const variantClasses: Record<ButtonVariant, string> = {
    primary: 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent',
    contrast: 'bg-[#F8F9FB] hover:bg-[#DFE1E6] text-[#0D0D12] border border-transparent',
    secondary: 'bg-[#1A1B25] hover:bg-[#272835] text-[#F8F9FB] border border-[#272835] hover:border-[#353849]',
    ghost: 'bg-transparent hover:bg-[#1A1B25] text-[#A4ABB8] hover:text-[#F8F9FB] border border-transparent',
    danger: 'bg-[#DF1C41] hover:bg-[#B91635] text-white border border-transparent',
    dangerOutline: 'bg-transparent hover:bg-[#DF1C41]/10 text-[#ED8296] border border-[#DF1C41]/40',
  }
  const sizeClasses: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2 text-[13px] rounded-lg gap-2',
    lg: 'px-5 py-2.5 text-sm rounded-lg gap-2',
  }

  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  )
}

export function FintechCard({
  children,
  className = '',
  padding = 'p-5',
}: {
  children: React.ReactNode
  className?: string
  padding?: string
}) {
  return (
    <div className={`rounded-2xl border border-[#272835] bg-[#14161F] ${padding} ${className}`}>
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  className = '',
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[#F8F9FB]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[14px] leading-[20px] text-[#A4ABB8]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  )
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  className = '',
}: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (val: T) => void
  className?: string
}) {
  return (
    <div
      className={`inline-flex items-center rounded-lg border border-[#272835] bg-[#1A1B25] p-1 gap-0.5 ${className}`}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[#F8F9FB] text-[#0D0D12] font-semibold'
                : 'text-[#A4ABB8] hover:text-[#F8F9FB]'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}

export function UnderlineTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  className = '',
}: {
  tabs: Array<{ id: T; label: string; count?: number }>
  activeId: T
  onChange: (id: T) => void
  className?: string
}) {
  return (
    <div
      className={`flex items-center gap-6 border-b border-[#272835] overflow-x-auto ${className}`}
      role="tablist"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative pb-3 text-[13px] whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 ${
              active
                ? 'text-[#F8F9FB] font-semibold'
                : 'text-[#A4ABB8] hover:text-[#F8F9FB] font-medium'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums ${
                  active ? 'bg-[#272835] text-[#F8F9FB]' : 'bg-[#1A1B25] text-[#808897]'
                }`}
              >
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#F8F9FB] rounded-full" />
            )}
          </button>
        )
      })}
    </div>
  )
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export function StatusBadge({
  tone = 'neutral',
  children,
  dot = false,
  className = '',
}: {
  tone?: BadgeTone
  children: React.ReactNode
  dot?: boolean
  className?: string
}) {
  const styles: Record<BadgeTone, { wrap: string; dot: string }> = {
    success: {
      wrap: 'bg-[rgba(64,196,170,0.14)] text-[#40C4AA] border-[rgba(64,196,170,0.28)]',
      dot: 'bg-[#40C4AA]',
    },
    warning: {
      wrap: 'bg-[rgba(255,189,76,0.14)] text-[#FFBD4C] border-[rgba(255,189,76,0.28)]',
      dot: 'bg-[#FFBD4C]',
    },
    danger: {
      wrap: 'bg-[rgba(223,28,65,0.14)] text-[#ED8296] border-[rgba(223,28,65,0.30)]',
      dot: 'bg-[#DF1C41]',
    },
    info: {
      wrap: 'bg-[rgba(51,207,255,0.12)] text-[#7EDCF1] border-[rgba(51,207,255,0.28)]',
      dot: 'bg-[#33CFFF]',
    },
    neutral: {
      wrap: 'bg-[#1A1B25] text-[#A4ABB8] border-[#272835]',
      dot: 'bg-[#808897]',
    },
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${styles[tone].wrap} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles[tone].dot}`} />}
      {children}
    </span>
  )
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 ${
        checked
          ? 'bg-[#40C4AA] border-[#40C4AA]'
          : 'bg-[#272835] border-[#353849]'
      }`}
    >
      <span
        className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white transition-transform ${
          checked ? 'translate-x-[20px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  )
}

export function SelectAccountCard({
  selected,
  icon: Icon,
  title,
  description,
  onClick,
}: {
  selected: boolean
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left flex items-center justify-between gap-3.5 rounded-xl border p-4 transition-colors cursor-pointer ${
        selected
          ? 'border-[#F8F9FB] bg-[#1A1B25]'
          : 'border-[#272835] bg-[#14161F] hover:border-[#353849] hover:bg-[#1A1B25]/70'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
            selected
              ? 'border-[#353849] bg-[#272835] text-[#F8F9FB]'
              : 'border-[#272835] bg-[#1A1B25] text-[#A4ABB8]'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[#F8F9FB] leading-snug">{title}</p>
          <p className="text-[12px] text-[#A4ABB8] leading-snug mt-0.5">{description}</p>
        </div>
      </div>

      <span
        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
          selected
            ? 'bg-[#F8F9FB] border-[#F8F9FB] text-[#0D0D12]'
            : 'border-[#353849] bg-transparent'
        }`}
      >
        {selected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
      </span>
    </button>
  )
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-dashed border-[#353849] bg-[#14161F]">
      <div className="w-14 h-14 rounded-xl border border-[#272835] bg-[#1A1B25] flex items-center justify-center text-[#808897] mb-4">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-[18px] font-semibold text-[#F8F9FB]">{title}</h3>
      <p className="mt-1.5 text-[14px] text-[#A4ABB8] max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function OnboardingPillStepper({
  steps,
  currentStep,
}: {
  steps: Array<{ id: number; label: string }>
  currentStep: number
}) {
  return (
    <nav
      aria-label="Progresso do onboarding"
      className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
    >
      {steps.map((s, idx) => {
        const done = s.id < currentStep
        const active = s.id === currentStep
        return (
          <React.Fragment key={s.id}>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#F8F9FB] bg-[#1A1B25] text-[#F8F9FB] font-semibold'
                  : done
                  ? 'border-[#272835] bg-[#14161F] text-[#F8F9FB] font-medium'
                  : 'border-[#272835] bg-transparent text-[#808897]'
              }`}
            >
              {done && (
                <span className="w-4 h-4 rounded-full bg-[#40C4AA] text-[#0D0D12] inline-flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
              <span>
                {s.id}. {s.label}
              </span>
            </span>
            {idx < steps.length - 1 && (
              <ChevronRight className="w-3.5 h-3.5 text-[#353849] shrink-0 hidden sm:inline" />
            )}
          </React.Fragment>
        )
      })}
    </nav>
  )
}

export function scorePasswordStrength(password: string): number {
  if (!password) return 0
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score++
  return Math.min(4, Math.max(1, score))
}

export function PasswordStrengthBar({ password }: { password: string }) {
  const score = scorePasswordStrength(password)
  const activeColor =
    score <= 1 ? 'bg-[#DF1C41]' : score === 2 ? 'bg-[#FFBD4C]' : 'bg-[#40C4AA]'
  const label =
    score === 0
      ? ''
      : score <= 1
      ? 'Senha fraca'
      : score === 2
      ? 'Senha razoável'
      : score === 3
      ? 'Senha boa'
      : 'Senha forte'

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`h-1 rounded-full transition-colors ${
              seg <= score ? activeColor : 'bg-[#272835]'
            }`}
          />
        ))}
      </div>
      {label && (
        <p className="text-[11px] text-[#A4ABB8]">{label}</p>
      )}
    </div>
  )
}
