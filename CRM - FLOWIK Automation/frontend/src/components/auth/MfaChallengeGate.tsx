import React, { useEffect, useRef, useState } from 'react'
import { LifeBuoy, Loader2, LogOut, Mail, MessageCircle, ShieldCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { FintechButton } from '@/components/ui/fintech'
import { toast } from 'sonner'

const SUPPORT_EMAIL = 'support@flowik.online'
const SUPPORT_WHATSAPP_URL =
  'https://wa.me/5541987850821?text=' +
  encodeURIComponent('Olá, preciso de ajuda para recuperar o acesso ao meu Google Authenticator (2FA) no Flowik CRM.')

/**
 * Full-screen blocking modal displayed whenever an authenticated user has a verified
 * TOTP (Google Authenticator) factor enrolled, but their current session is still aal1.
 * Prevents access to every CRM route until a valid 6-digit TOTP code is confirmed.
 */
export function MfaChallengeGate({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth()
  const [checking, setChecking] = useState(true)
  const [needsMfa, setNeedsMfa] = useState(false)
  const [factorId, setFactorId] = useState<string | null>(null)
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showSupport, setShowSupport] = useState(false)
  const [supportSent, setSupportSent] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [lockedUntil, setLockedUntil] = useState<number>(0)
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    let active = true
    const checkMfaStatus = async () => {
      if (!user) {
        if (active) {
          setNeedsMfa(false)
          setChecking(false)
        }
        return
      }
      try {
        const [{ data: aal }, { data: factors }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ])
        if (!active) return
        const verifiedTotp = (factors?.totp || []).find((f) => f.status === 'verified')
        if (verifiedTotp && aal?.currentLevel !== 'aal2') {
          setFactorId(verifiedTotp.id)
          setNeedsMfa(true)
          window.setTimeout(() => inputRefs.current[0]?.focus(), 80)
        } else {
          setNeedsMfa(false)
          setFactorId(null)
        }
      } catch {
        // If MFA status cannot be fetched due to transient error, fail safe by allowing retry check
        if (active) setNeedsMfa(false)
      } finally {
        if (active) setChecking(false)
      }
    }
    void checkMfaStatus()
    return () => {
      active = false
    }
  }, [user])

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev]
        next[idx] = ''
        return next
      })
      return
    }
    if (cleaned.length > 1) {
      const sliced = cleaned.slice(0, 6).split('')
      setDigits(Array.from({ length: 6 }, (_, i) => sliced[i] || ''))
      inputRefs.current[Math.min(5, sliced.length - 1)]?.focus()
      return
    }
    setDigits((prev) => {
      const next = [...prev]
      next[idx] = cleaned
      return next
    })
    if (idx < 5) inputRefs.current[idx + 1]?.focus()
  }

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    }
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!factorId || submitting) return
    if (lockedUntil > Date.now()) {
      const secs = Math.ceil((lockedUntil - Date.now()) / 1000)
      setErrorMsg(`Muitas tentativas incorretas. Aguarde ${secs}s para tentar novamente.`)
      return
    }
    const code = digits.join('')
    if (code.length !== 6) {
      setErrorMsg('Digite os 6 dígitos do seu Google Authenticator.')
      return
    }

    setSubmitting(true)
    setErrorMsg(null)
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code,
      })
      if (error) {
        const nextAttempts = attempts + 1
        setAttempts(nextAttempts)
        if (nextAttempts >= 5) {
          setLockedUntil(Date.now() + 60_000)
          setAttempts(0)
          setErrorMsg('5 códigos incorretos seguidos. Aguarde 1 minuto antes de tentar novamente.')
        } else {
          setErrorMsg(`Código inválido. Tente novamente (${5 - nextAttempts} tentativas restantes).`)
        }
        setDigits(['', '', '', '', '', ''])
        window.setTimeout(() => inputRefs.current[0]?.focus(), 40)
        return
      }
      setNeedsMfa(false)
      setFactorId(null)
      toast.success('Acesso verificado com sucesso!')
    } catch {
      setErrorMsg('Não foi possível validar o código agora. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestSupport = async () => {
    setShowSupport(true)
    if (supportSent) return
    try {
      await fetch('/api/system-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          source: 'auth',
          severity: 'warning',
          route: window.location.pathname,
          errorCode: 'mfa_recovery_request',
          message: `Solicitação de suporte para recuperação de 2FA (usuário: ${user?.email || 'desconhecido'}).`,
        }),
      })
      setSupportSent(true)
    } catch {
      // Non-blocking
    }
  }

  const handleSignOut = async () => {
    await signOut()
    window.location.replace('/login')
  }

  if (checking) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--crm-bg)] text-[var(--crm-text)]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
          <p className="text-xs text-[var(--crm-text-muted)]">Verificando segurança da sessão...</p>
        </div>
      </div>
    )
  }

  if (!needsMfa) {
    return <>{children}</>
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mfa-gate-title"
      className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB]/10 border border-[#2563EB]/25 flex items-center justify-center text-[#2563EB]">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 id="mfa-gate-title" className="text-[20px] font-semibold text-[var(--crm-text)]">
            Verificação em dois fatores (2FA)
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)] leading-relaxed">
            Abra o <strong className="text-[var(--crm-text)]">Google Authenticator</strong> e informe o código de 6 dígitos para liberar o acesso ao CRM.
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="flex items-center justify-center gap-2">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el
                }}
                type="text"
                inputMode="numeric"
                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                maxLength={6}
                value={digit}
                onChange={(e) => handleDigitChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                aria-label={`Dígito ${idx + 1} de 6`}
                className="w-11 h-13 text-center text-[20px] font-semibold tabular-nums rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] text-[var(--crm-text)] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              />
            ))}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-[12px] text-rose-500 text-center">
              {errorMsg}
            </div>
          )}

          <FintechButton
            type="submit"
            variant="contrast"
            loading={submitting}
            disabled={digits.join('').length !== 6}
            className="w-full h-11"
          >
            Confirmar e acessar CRM
          </FintechButton>
        </form>

        <div className="border-t border-[var(--crm-border)] pt-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => void handleRequestSupport()}
              className="inline-flex items-center gap-1.5 font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              <LifeBuoy className="w-4 h-4" />
              <span>Perdi acesso ao Google Authenticator</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>

          {showSupport && (
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-2.5 text-[12px]">
              <p className="text-[var(--crm-text)] font-medium">
                {supportSent
                  ? 'Nossa equipe foi notificada. Fale diretamente com o suporte para validar sua identidade e redefinir o 2FA:'
                  : 'Para sua segurança, a redefinição do 2FA é feita após validação de identidade pelo nosso suporte:'}
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Recuperação de acesso 2FA - Flowik CRM')}&body=${encodeURIComponent(`Olá, perdi o acesso ao meu Google Authenticator.\nConta: ${user?.email || ''}`)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[var(--crm-text)] font-medium hover:bg-[var(--crm-bg)]"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{SUPPORT_EMAIL}</span>
                </a>
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Suporte via WhatsApp</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
