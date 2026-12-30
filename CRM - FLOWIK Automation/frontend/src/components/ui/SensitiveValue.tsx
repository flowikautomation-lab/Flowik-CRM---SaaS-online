import { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export const PRIVACY_MASK_KEY = 'flowik:mask-sensitive-data'
export const PRIVACY_MASK_EVENT = 'flowik:privacy-mask-changed'

export function readPrivacyMaskEnabled(): boolean {
  try {
    const raw = localStorage.getItem(PRIVACY_MASK_KEY)
    if (raw === null) return true
    return raw === '1'
  } catch {
    return true
  }
}

export function setPrivacyMaskEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(PRIVACY_MASK_KEY, enabled ? '1' : '0')
    window.dispatchEvent(new CustomEvent<boolean>(PRIVACY_MASK_EVENT, { detail: enabled }))
  } catch {
    // ignore storage errors
  }
}

export function usePrivacyMaskEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(readPrivacyMaskEnabled)
  useEffect(() => {
    const onChange = (e: Event) => {
      const val = (e as CustomEvent<boolean>).detail
      setEnabled(Boolean(val))
    }
    window.addEventListener(PRIVACY_MASK_EVENT, onChange)
    return () => window.removeEventListener(PRIVACY_MASK_EVENT, onChange)
  }, [])
  return enabled
}

export function maskText(value: string): string {
  const clean = value.trim()
  if (clean.length <= 4) return '••••'
  return '••••••••'
}

export function SensitiveValue({
  value,
  className = '',
  alwaysShowToggle = true,
}: {
  value: string | null | undefined
  className?: string
  alwaysShowToggle?: boolean
}) {
  const maskEnabled = usePrivacyMaskEnabled()
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    if (!maskEnabled) setRevealed(true)
    else setRevealed(false)
  }, [maskEnabled])

  const text = String(value || '')
  if (!text) return null

  const hidden = maskEnabled && !revealed

  return (
    <span className={`inline-flex items-center gap-1.5 min-w-0 ${className}`}>
      <span className="truncate">{hidden ? maskText(text) : text}</span>
      {maskEnabled && alwaysShowToggle && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setRevealed((r) => !r)
          }}
          title={revealed ? 'Ocultar dado sensível' : 'Mostrar dado sensível'}
          aria-label={revealed ? 'Ocultar dado sensível' : 'Mostrar dado sensível'}
          className="p-0.5 rounded hover:bg-[var(--crm-surface-3)] text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer shrink-0"
        >
          {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
        </button>
      )}
    </span>
  )
}
