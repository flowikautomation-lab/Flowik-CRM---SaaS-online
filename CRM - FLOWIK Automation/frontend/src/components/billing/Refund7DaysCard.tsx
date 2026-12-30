import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import { useTenant } from '@/contexts/TenantContext'

interface RefundEligibility {
  eligible: boolean
  withinWindow: boolean
  daysRemaining: number
  purchasedAt: string | null
  refundDeadlineAt: string | null
  amountCents: number | null
  currency: string
  planSlug: string | null
  alreadyRefunded: boolean
  reason?: string
}

export function Refund7DaysCard({
  canManage,
  isPaid,
  onRefunded,
}: {
  canManage: boolean
  isPaid: boolean
  onRefunded?: () => void
}) {
  const { currentTenant } = useTenant()
  const [data, setData] = useState<RefundEligibility | null>(null)
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submitLockRef = useRef(false)

  const orgHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {}
    if (currentTenant?.organization_id) {
      headers['x-organization-id'] = currentTenant.organization_id
    }
    return headers
  }, [currentTenant?.organization_id])

  const loadEligibility = useCallback(async () => {
    if (!canManage) return
    setLoading(true)
    try {
      const res = await fetch('/api/billing/refund', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: orgHeaders(),
      })
      if (!res.ok) return
      const json = (await res.json()) as RefundEligibility
      setData(json)
    } catch {
      // ignore non-blocking status check failure
    } finally {
      setLoading(false)
    }
  }, [canManage, orgHeaders])

  useEffect(() => {
    if (!modalOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        setModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [modalOpen, submitting])

  useEffect(() => {
    if (canManage && isPaid) {
      void loadEligibility()
    }
  }, [canManage, isPaid, loadEligibility])

  if (!canManage || (!isPaid && !data?.alreadyRefunded)) {
    return null
  }

  const formatMoney = (cents: number | null, currency: string) => {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return null
    try {
      return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: currency || 'BRL',
      }).format(cents / 100)
    } catch {
      return `R$ ${(cents / 100).toFixed(2)}`
    }
  }

  const handleConfirmRefund = async () => {
    if (submitLockRef.current || submitting) return
    submitLockRef.current = true
    setSubmitting(true)
    try {
      const res = await fetch('/api/billing/refund', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', ...orgHeaders() },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        message?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível concluir o reembolso.')
        return
      }
      toast.success(
        json.message || 'Reembolso integral solicitado com sucesso.'
      )
      setModalOpen(false)
      setReason('')
      await loadEligibility()
      onRefunded?.()
    } catch {
      toast.error('Erro de conexão ao solicitar reembolso.')
    } finally {
      setSubmitting(false)
      submitLockRef.current = false
    }
  }

  const amountLabel = data ? formatMoney(data.amountCents, data.currency) : null

  return (
    <>
      <FintechCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Garantia de 7 dias (Reembolso integral)
              </h3>
              {data?.alreadyRefunded ? (
                <StatusBadge tone="info">Reembolso realizado</StatusBadge>
              ) : data?.withinWindow ? (
                <StatusBadge tone="success">
                  {data.daysRemaining === 1
                    ? '1 dia restante'
                    : `${data.daysRemaining} dias restantes`}
                </StatusBadge>
              ) : data && data.purchasedAt && !data.withinWindow ? (
                <StatusBadge tone="neutral">Prazo encerrado</StatusBadge>
              ) : null}
            </div>
            <p className="text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
              {data?.alreadyRefunded
                ? 'O estorno integral desta assinatura já foi processado junto à Stripe.'
                : data?.withinWindow
                  ? data.eligible
                    ? `Conforme o direito de arrependimento (7 dias corridos), você pode solicitar o estorno integral${amountLabel ? ` de ${amountLabel}` : ''} e o cancelamento imediato até ${data.refundDeadlineAt ? new Date(data.refundDeadlineAt).toLocaleDateString('pt-BR') : ''}.`
                    : `Sua assinatura está dentro da garantia de 7 dias corridos (até ${data.refundDeadlineAt ? new Date(data.refundDeadlineAt).toLocaleDateString('pt-BR') : ''}). ${data.reason || ''}`.trim()
                  : data?.reason ||
                    (loading
                      ? 'Verificando elegibilidade no banco de dados...'
                      : 'Você tem direito ao reembolso integral em até 7 dias corridos após a primeira cobrança.')}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          {data?.alreadyRefunded ? (
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Estornado
            </span>
          ) : (
            <FintechButton
              variant="dangerOutline"
              size="sm"
              disabled={!data?.eligible || loading}
              onClick={() => setModalOpen(true)}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Solicitar reembolso (7 dias)</span>
            </FintechButton>
          )}
        </div>
      </FintechCard>

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="refund-7d-title"
            onClick={() => {
              if (!submitting) setModalOpen(false)
            }}
            className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="crm-card-expand w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </span>
                  <div>
                    <h4 id="refund-7d-title" className="text-[16px] font-semibold text-[var(--crm-text)]">
                      Confirmar reembolso integral
                    </h4>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Garantia legal de 7 dias corridos
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  aria-label="Fechar modal de reembolso"
                  className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-[12.5px] leading-relaxed text-[var(--crm-text)]">
                Ao confirmar, sua assinatura será <strong>cancelada imediatamente</strong>, o acesso aos recursos pagos será pausado e o estorno integral
                {amountLabel ? ` (${amountLabel})` : ''} será solicitado na Stripe.
              </div>

              <div className="space-y-1.5">
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Motivo do reembolso (opcional)
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Conte brevemente como podemos melhorar..."
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-2">
                <FintechButton
                  variant="secondary"
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                >
                  Manter assinatura
                </FintechButton>
                <FintechButton
                  variant="dangerOutline"
                  type="button"
                  loading={submitting}
                  onClick={() => void handleConfirmRefund()}
                >
                  Confirmar reembolso
                </FintechButton>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
