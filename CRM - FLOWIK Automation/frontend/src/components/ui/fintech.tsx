import React, { createContext, useContext, useState } from 'react'
import {
  AlertCircle,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Moon,
  RefreshCw,
  Search,
  Sun,
} from 'lucide-react'

export type ButtonVariant = 'primary' | 'contrast' | 'secondary' | 'ghost' | 'danger' | 'dangerOutline'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ShellHeaderActions {
  openSearch: () => void
  toggleNotifications: () => void
  unreadCount?: number
  theme?: 'dark' | 'light'
  toggleTheme?: () => void
}

export const ShellHeaderContext = createContext<ShellHeaderActions | null>(null)

export function useShellHeader() {
  return useContext(ShellHeaderContext)
}

export function FintechButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  onClick,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
}) {
  const [pulsing, setPulsing] = useState(false)
  const variantClasses: Record<ButtonVariant, string> = {
    primary: 'bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] text-white border border-transparent',
    contrast:
      'bg-[var(--crm-primary-pill)] hover:opacity-90 text-[var(--crm-primary-pill-fg)] border border-transparent',
    secondary:
      'bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[var(--crm-text)] border border-[var(--crm-border)] hover:border-[var(--crm-border-strong)]',
    ghost:
      'bg-transparent hover:bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] border border-transparent',
    danger: 'bg-[var(--crm-danger)] hover:brightness-90 text-white border border-transparent',
    dangerOutline:
      'bg-transparent hover:bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] border border-[var(--crm-danger)]/40',
  }
  const sizeClasses: Record<ButtonSize, string> = {
    sm: 'px-3 py-1.5 text-[12px] leading-[17px] rounded-lg gap-1.5',
    md: 'px-4 py-2 text-[13px] leading-[18px] rounded-lg gap-2',
    lg: 'px-5 py-2.5 text-[14px] leading-[20px] rounded-lg gap-2',
  }

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (variant === 'primary' || variant === 'contrast' || props.type === 'submit') {
      setPulsing(false)
      window.requestAnimationFrame(() => setPulsing(true))
      window.setTimeout(() => setPulsing(false), 300)
    }
    onClick?.(e)
  }

  return (
    <button
      disabled={disabled || loading}
      onClick={handleClick}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 active:scale-y-[0.95] active:scale-x-[1.02] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]/40 ${pulsing ? 'crm-btn-pulse' : ''} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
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
    <div
      className={`rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] ${padding} ${className}`}
    >
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  showUtilityIcons = true,
  onSearchClick,
  onNotificationsClick,
  className = '',
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  showUtilityIcons?: boolean
  onSearchClick?: () => void
  onNotificationsClick?: () => void
  className?: string
}) {
  const shellHeader = useShellHeader()
  const handleSearch = onSearchClick ?? shellHeader?.openSearch
  const handleBell = onNotificationsClick ?? shellHeader?.toggleNotifications
  const unreadCount = shellHeader?.unreadCount ?? 0
  const theme = shellHeader?.theme
  const toggleTheme = shellHeader?.toggleTheme

  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-[24px] leading-[31px] font-semibold tracking-[-0.015em] text-[var(--crm-text)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[14px] leading-[20px] font-normal text-[var(--crm-text-muted)]">
            {subtitle}
          </p>
        )}
      </div>
      {(showUtilityIcons || actions) && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {showUtilityIcons && (
            <>
              {toggleTheme && (
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
                  title={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
                  className="hidden lg:inline-flex w-9 h-9 rounded-full items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]/40"
                >
                  {theme === 'light' ? (
                    <Moon className="w-[18px] h-[18px] stroke-[1.75]" />
                  ) : (
                    <Sun className="w-[18px] h-[18px] stroke-[1.75]" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleSearch}
                aria-label="Buscar no CRM"
                title="Buscar no CRM"
                className="hidden lg:inline-flex w-9 h-9 rounded-full items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]/40"
              >
                <Search className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={handleBell}
                aria-label="Notificações"
                title="Notificações"
                className="hidden lg:inline-flex relative w-9 h-9 rounded-full items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface)] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]/40"
              >
                <Bell className="w-[18px] h-[18px] stroke-[1.75]" />
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[var(--crm-danger)]"
                  />
                )}
              </button>
            </>
          )}
          {actions}
        </div>
      )}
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
      className={`inline-flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-1 gap-0.5 ${className}`}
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
            className={`px-3 py-1.5 rounded-md text-[12px] leading-[17px] transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-semibold'
                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] font-medium'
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
      className={`flex items-center gap-6 border-b border-[var(--crm-border)] overflow-x-auto ${className}`}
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
            className={`relative pb-3 text-[14px] leading-[20px] whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 ${
              active
                ? 'text-[var(--crm-text)] font-semibold'
                : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] font-medium'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-md text-[12px] font-medium tabular-nums ${
                  active
                    ? 'bg-[var(--crm-surface-3)] text-[var(--crm-text)]'
                    : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-subtle)]'
                }`}
              >
                {tab.count}
              </span>
            )}
            {active && (
              <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--crm-text)] rounded-full" />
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
      wrap: 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] border-[rgba(40,127,110,0.28)]',
      dot: 'bg-[var(--crm-success)]',
    },
    warning: {
      wrap: 'bg-[var(--crm-warning-soft)] text-[var(--crm-warning-text)] border-[rgba(217,130,24,0.30)]',
      dot: 'bg-[var(--crm-warning)]',
    },
    danger: {
      wrap: 'bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] border-[rgba(223,28,65,0.30)]',
      dot: 'bg-[var(--crm-danger)]',
    },
    info: {
      wrap: 'bg-[var(--crm-sky-soft)] text-[var(--crm-sky-text)] border-[rgba(16,106,151,0.28)]',
      dot: 'bg-[var(--crm-sky)]',
    },
    neutral: {
      wrap: 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]',
      dot: 'bg-[var(--crm-text-subtle)]',
    },
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] leading-[17px] font-medium whitespace-nowrap ${styles[tone].wrap} ${className}`}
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
      className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]/40 ${
        checked
          ? 'bg-[var(--crm-success)] border-[var(--crm-success)]'
          : 'bg-[var(--crm-surface-3)] border-[var(--crm-border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white shadow-xs transition-transform ${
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
          ? 'border-[var(--crm-text)] bg-[var(--crm-surface-2)]'
          : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)] hover:bg-[var(--crm-surface-2)]/70'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
            selected
              ? 'border-[var(--crm-border-strong)] bg-[var(--crm-surface-3)] text-[var(--crm-text)]'
              : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[var(--crm-text)] leading-snug">{title}</p>
          <p className="text-[12px] text-[var(--crm-text-muted)] leading-snug mt-0.5">{description}</p>
        </div>
      </div>

      <span
        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
          selected
            ? 'bg-[var(--crm-primary-pill)] border-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
            : 'border-[var(--crm-border-strong)] bg-transparent'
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
    <div className="flex flex-col items-center justify-center text-center py-16 px-6 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]">
      <div className="w-20 h-14 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-subtle)] mb-5">
        <Icon className="w-6 h-6 stroke-[1.5]" />
      </div>
      <h3 className="text-[18px] leading-[25px] font-semibold text-[var(--crm-text)]">{title}</h3>
      <p className="mt-1.5 text-[14px] leading-[20px] text-[var(--crm-text-muted)] max-w-md">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorStateCard({
  title = 'Não foi possível carregar os dados',
  description = 'Verifique sua conexão e tente novamente em alguns instantes.',
  onRetry,
}: {
  title?: string
  description?: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)]"
    >
      <div className="w-12 h-12 rounded-xl border border-[rgba(223,28,65,0.28)] bg-[var(--crm-danger-soft)] flex items-center justify-center text-[var(--crm-danger-text)] mb-4">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="text-[16px] leading-[22px] font-semibold text-[var(--crm-text)]">{title}</h3>
      <p className="mt-1.5 text-[14px] leading-[20px] text-[var(--crm-text-muted)] max-w-md">
        {description}
      </p>
      {onRetry && (
        <div className="mt-5">
          <FintechButton variant="secondary" onClick={onRetry}>
            <RefreshCw className="w-4 h-4" />
            <span>Tentar novamente</span>
          </FintechButton>
        </div>
      )}
    </div>
  )
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  showingCount,
  onPageChange,
}: {
  page: number
  totalPages: number
  totalItems: number
  showingCount: number
  onPageChange: (next: number) => void
}) {
  const safeTotal = Math.max(1, totalPages)
  const pages: Array<number | 'ellipsis'> = []
  if (safeTotal <= 5) {
    for (let i = 1; i <= safeTotal; i++) pages.push(i)
  } else {
    pages.push(1)
    if (page > 3) pages.push('ellipsis')
    const start = Math.max(2, page - 1)
    const end = Math.min(safeTotal - 1, page + 1)
    for (let i = start; i <= end; i++) pages.push(i)
    if (page < safeTotal - 2) pages.push('ellipsis')
    pages.push(safeTotal)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--crm-border)] bg-[var(--crm-surface)]">
      <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
        Página {page} de {safeTotal}
        <span className="ml-2 text-[var(--crm-text-subtle)]">
          ({showingCount} de {totalItems})
        </span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          aria-label="Página anterior"
          className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:border-[var(--crm-border-strong)] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pages.map((p, idx) =>
          p === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-[13px] text-[var(--crm-text-subtle)]">
              ...
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`min-w-[32px] h-8 px-2 rounded-lg text-[13px] font-medium tabular-nums transition-colors cursor-pointer ${
                p === page
                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-semibold'
                  : 'border border-transparent text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)]'
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          disabled={page >= safeTotal}
          onClick={() => onPageChange(Math.min(safeTotal, page + 1))}
          aria-label="Próxima página"
          className="w-8 h-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:border-[var(--crm-border-strong)] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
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
                  ? 'border-[var(--crm-text)] bg-[var(--crm-surface-2)] text-[var(--crm-text)] font-semibold'
                  : done
                  ? 'border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] font-medium'
                  : 'border-[var(--crm-border)] bg-transparent text-[var(--crm-text-subtle)]'
              }`}
            >
              {done && (
                <span className="w-4 h-4 rounded-full bg-[var(--crm-success)] text-[#0D0D12] inline-flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
              <span>
                {s.id}. {s.label}
              </span>
            </span>
            {idx < steps.length - 1 && (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--crm-border-strong)] shrink-0 hidden sm:inline" />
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
    score <= 1 ? 'bg-[var(--crm-danger)]' : score === 2 ? 'bg-[var(--crm-warning)]' : 'bg-[var(--crm-success)]'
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
              seg <= score ? activeColor : 'bg-[var(--crm-surface-3)]'
            }`}
          />
        ))}
      </div>
      {label && <p className="text-[12px] text-[var(--crm-text-muted)]">{label}</p>}
    </div>
  )
}

/* ============================================================================
   Geometric Skeleton Primitives (strict geometry match, reduced-motion safe)
   ============================================================================ */

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`crm-skeleton rounded-lg ${className}`} />
}

export function PageSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando conteúdo">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-48" />
          <SkeletonBlock className="h-[20px] w-72" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SkeletonBlock className="h-[240px] rounded-2xl" />
        <SkeletonBlock className="h-[240px] rounded-2xl" />
        <SkeletonBlock className="h-[240px] rounded-2xl" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SkeletonBlock className="lg:col-span-8 h-[320px] rounded-2xl" />
        <SkeletonBlock className="lg:col-span-4 h-[320px] rounded-2xl" />
      </div>
    </div>
  )
}

export function ShellSkeleton() {
  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[var(--crm-bg)] text-[var(--crm-text)]"
      aria-busy="true"
      aria-label="Carregando workspace"
    >
      <aside className="hidden lg:flex w-[240px] shrink-0 flex-col border-r border-[var(--crm-border)] bg-[var(--crm-sidebar)] p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-1 h-9">
            <SkeletonBlock className="h-6 w-8 rounded-md" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-16" />
              <SkeletonBlock className="h-2.5 w-9" />
            </div>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <SkeletonBlock className="h-3 w-16 mx-2" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
            </div>
            <div className="space-y-2">
              <SkeletonBlock className="h-3 w-20 mx-2" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
              <SkeletonBlock className="h-10 w-full rounded-[10px]" />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <SkeletonBlock className="h-[118px] w-full rounded-xl" />
          <div className="flex items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-2.5">
              <SkeletonBlock className="h-9 w-9 rounded-full" />
              <div className="space-y-1.5">
                <SkeletonBlock className="h-3 w-20" />
                <SkeletonBlock className="h-2.5 w-28" />
              </div>
            </div>
            <SkeletonBlock className="h-7 w-7 rounded-full" />
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 overflow-hidden bg-[var(--crm-bg)]">
        <PageSkeleton />
      </main>
    </div>
  )
}
