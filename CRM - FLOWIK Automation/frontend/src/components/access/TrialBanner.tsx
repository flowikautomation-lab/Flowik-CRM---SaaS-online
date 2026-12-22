import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, X } from 'lucide-react'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant } from '@/contexts/TenantContext'

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

export function TrialBanner() {
  const { access } = useAccess()
  const { currentTenant } = useTenant()
  const navigate = useNavigate()
  const storageKey = `flowik:trial-banner-dismissed:${currentTenant?.id || 'default'}:${getTodayKey()}`

  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(storageKey) === 'true')
    } catch {
      setDismissed(false)
    }
  }, [storageKey])

  if (!access || access.acesso !== 'trial' || access.is_super_admin || dismissed) {
    return null
  }

  const days = access.dias_restantes ?? 0
  const isLastDay = days <= 1
  const label = isLastDay
    ? 'Último dia do seu trial gratuito — assine para manter tudo liberado.'
    : `Seu trial termina em ${days} dias.`

  const handleDismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(storageKey, 'true')
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div
      role="status"
      className={`shrink-0 px-4 py-2 text-[13px] flex items-center justify-between gap-3 border-b ${
        isLastDay
          ? 'bg-[rgba(255,189,76,0.14)] border-[rgba(255,189,76,0.35)] text-[#FFBD4C]'
          : 'bg-[var(--crm-surface)] border-[var(--crm-border)] text-[var(--crm-text)]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Clock className="w-4 h-4 shrink-0" />
        <span className="truncate font-medium">{label}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/configuracoes?tab=billing')}
          className={`inline-flex items-center justify-center rounded-lg px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer ${
            isLastDay
              ? 'bg-[#FFBD4C] text-[#0D0D12] hover:opacity-90'
              : 'bg-[var(--crm-accent)] text-white hover:bg-[var(--crm-accent-hover)]'
          }`}
        >
          Ver planos
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dispensar aviso de trial hoje"
          className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer transition-opacity"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}
