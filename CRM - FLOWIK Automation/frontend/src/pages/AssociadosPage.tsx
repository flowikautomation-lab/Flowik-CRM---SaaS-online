import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  BadgeDollarSign,
  Check,
  Copy,
  Handshake,
  Link2,
  Loader2,
  MousePointerClick,
  TrendingUp,
  UserPlus,
  Wallet,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'

interface AffiliateData {
  enrolled: boolean
  eligible: boolean
  isSuperAdmin: boolean
  defaultCommissionRateBps?: number
  appOrigin: string
  profile?: {
    id: string
    referralCode: string
    referralLink: string
    commissionRateBps: number
    pixKey: string
    pixKeyType: string | null
    status: string
    totalClicks: number
    createdAt: string
  }
  metrics?: {
    totalClicks: number
    totalSignups: number
    totalConversions: number
    pendingCents: number
    availableCents: number
    paidOutCents: number
  }
  commissions?: Array<{
    id: string
    plan_slug: string | null
    currency: string
    sale_amount_cents: number
    commission_rate_bps: number
    commission_amount_cents: number
    status: string
    available_at: string
    paid_at: string | null
    created_at: string
  }>
  payouts?: Array<{
    id: string
    amount_cents: number
    currency: string
    pix_key: string
    pix_key_type: string
    status: string
    requested_at: string
    paid_at: string | null
    notes: string | null
  }>
}

function formatMoney(cents: number, currency = 'brl'): string {
  const value = (cents || 0) / 100
  const cur = currency.toUpperCase() === 'USD' ? 'USD' : 'BRL'
  return new Intl.NumberFormat(cur === 'USD' ? 'en-US' : 'pt-BR', {
    style: 'currency',
    currency: cur,
  }).format(value)
}

export function AssociadosPage() {
  const { currentTenant } = useTenant()
  const orgId = currentTenant?.organization_id || ''

  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AffiliateData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // Enroll form
  const [customCode, setCustomCode] = useState('')
  const [pixKey, setPixKey] = useState('')
  const [pixKeyType, setPixKeyType] = useState<'cpf' | 'cnpj' | 'email' | 'phone' | 'random'>(
    'email'
  )
  const [submitting, setSubmitting] = useState(false)

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('50,00')

  const loadData = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/affiliates', {
        credentials: 'include',
        headers: { 'x-organization-id': orgId },
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => ({}))) as AffiliateData & { error?: string }
      if (!res.ok) {
        setError(json.error || 'Não foi possível carregar os dados de Associados.')
        return
      }
      setData(json)
      if (json.profile?.pixKey) setPixKey(json.profile.pixKey)
      if (
        json.profile?.pixKeyType &&
        ['cpf', 'cnpj', 'email', 'phone', 'random'].includes(json.profile.pixKeyType)
      ) {
        setPixKeyType(json.profile.pixKeyType as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random')
      }
    } catch {
      setError('Erro de conexão ao carregar o painel de Associados.')
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleCopy = async () => {
    const link = data?.profile?.referralLink
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast.success('Link de associado copiado!')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Não foi possível copiar o link.')
    }
  }

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/affiliates', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({
          action: 'enroll',
          customCode: customCode.trim() || undefined,
          pixKey: pixKey.trim() || undefined,
          pixKeyType: pixKey.trim() ? pixKeyType : undefined,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao ativar conta de associado.')
        return
      }
      toast.success('Conta de Associado ativada com sucesso!')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSavePix = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/affiliates', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({
          action: 'update_pix',
          pixKey: pixKey.trim(),
          pixKeyType,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar chave PIX.')
        return
      }
      toast.success('Chave PIX atualizada!')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    const numeric = Number(payoutAmount.replace(/\./g, '').replace(',', '.'))
    const amountCents = Math.round(numeric * 100)
    if (!Number.isFinite(amountCents) || amountCents < 5000) {
      toast.error('O saque mínimo é de R$ 50,00.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/affiliates', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({
          action: 'request_payout',
          amountCents,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível solicitar o saque.')
        return
      }
      toast.success('Solicitação de saque registrada!')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 sm:p-8 flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--crm-accent)]" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-6 sm:p-8 max-w-3xl mx-auto">
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      </div>
    )
  }

  if (!data?.enrolled) {
    const ratePercent = ((data?.defaultCommissionRateBps ?? 2000) / 100).toFixed(0)
    return (
      <div className="p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <Handshake className="w-3.5 h-3.5" />
            Programa de Associados Flowik
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--crm-text)]">
            Ganhe {ratePercent}% por cada venda fechada
          </h1>
          <p className="text-sm text-[var(--crm-text-muted)]">
            Ative seu link exclusivo de associado, acompanhe cliques e conversões em tempo real e
            receba suas comissões via PIX.
          </p>
        </div>

        <form
          onSubmit={handleEnroll}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Código personalizado (opcional)
              </span>
              <input
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="EX: FLOWIKMARIA"
                maxLength={24}
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">Tipo de chave PIX</span>
              <select
                value={pixKeyType}
                onChange={(e) =>
                  setPixKeyType(e.target.value as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random')
                }
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              >
                <option value="email">E-mail</option>
                <option value="cpf">CPF</option>
                <option value="cnpj">CNPJ</option>
                <option value="phone">Telefone</option>
                <option value="random">Chave aleatória</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--crm-text)]">
              Chave PIX para recebimento (opcional agora)
            </span>
            <input
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="Informe sua chave PIX"
              className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
            />
          </label>
          <button
            type="submit"
            disabled={submitting || !data?.eligible}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Ativar minha conta de Associado
          </button>
          {!data?.eligible && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Disponível apenas para assinantes de planos pagos ou administradores.
            </p>
          )}
        </form>
      </div>
    )
  }

  const profile = data.profile!
  const metrics = data.metrics!
  const commissions = data.commissions || []
  const payouts = data.payouts || []
  const ratePct = (profile.commissionRateBps / 100).toFixed(0)

  return (
    <div className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crm-text)] flex items-center gap-2">
            <Handshake className="w-6 h-6 text-emerald-500" />
            Programa de Associados
          </h1>
          <p className="text-xs sm:text-sm text-[var(--crm-text-muted)] mt-1">
            Sua taxa atual é de <strong>{ratePct}%</strong> por venda confirmada via Stripe.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 self-start">
          Código: {profile.referralCode}
        </span>
      </div>

      {/* Referral Link Card */}
      <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] flex items-center justify-center shrink-0">
            <Link2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
              Seu link exclusivo (cookie de 60 dias)
            </p>
            <p className="text-xs sm:text-sm font-mono text-[var(--crm-text)] truncate">
              {profile.referralLink}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2.5 text-xs font-semibold shrink-0 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copiado!' : 'Copiar link'}
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Cliques', value: String(metrics.totalClicks), icon: MousePointerClick },
          { label: 'Cadastros', value: String(metrics.totalSignups), icon: UserPlus },
          { label: 'Vendas', value: String(metrics.totalConversions), icon: TrendingUp },
          {
            label: 'Disponível',
            value: formatMoney(metrics.availableCents),
            icon: Wallet,
          },
          {
            label: 'Pendente (14d)',
            value: formatMoney(metrics.pendingCents),
            icon: BadgeDollarSign,
          },
          {
            label: 'Total Pago',
            value: formatMoney(metrics.paidOutCents),
            icon: Check,
          },
        ].map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
                <span className="text-[11px] font-medium">{card.label}</span>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <p className="text-lg font-bold text-[var(--crm-text)]">{card.value}</p>
            </div>
          )
        })}
      </div>

      {/* PIX + Payout Request */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSavePix}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Dados de recebimento PIX</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <select
              value={pixKeyType}
              onChange={(e) =>
                setPixKeyType(e.target.value as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random')
              }
              className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
            >
              <option value="email">E-mail</option>
              <option value="cpf">CPF</option>
              <option value="cnpj">CNPJ</option>
              <option value="phone">Telefone</option>
              <option value="random">Aleatória</option>
            </select>
            <input
              required
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="Sua chave PIX"
              className="sm:col-span-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl border border-[var(--crm-border)] hover:bg-[var(--crm-surface-hover)] px-4 py-2 text-xs font-semibold text-[var(--crm-text)] cursor-pointer"
          >
            Salvar chave PIX
          </button>
        </form>

        <form
          onSubmit={handleRequestPayout}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Solicitar saque via PIX</h2>
          <div className="flex items-center gap-2.5">
            <input
              value={payoutAmount}
              onChange={(e) => setPayoutAmount(e.target.value)}
              placeholder="50,00"
              className="flex-1 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
            />
            <button
              type="submit"
              disabled={submitting || metrics.availableCents < 5000}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Solicitar saque
            </button>
          </div>
          <p className="text-[11px] text-[var(--crm-text-muted)]">
            Saque mínimo de R$ 50,00. Saldo liberado: {formatMoney(metrics.availableCents)}.
          </p>
        </form>
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Comissões</h2>
          {commissions.length === 0 ? (
            <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
              Nenhuma comissão registrada ainda. Compartilhe seu link exclusivo!
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--crm-text-muted)] border-b border-[var(--crm-border)]">
                  <tr>
                    <th className="py-2 pr-3">Plano</th>
                    <th className="py-2 pr-3">Venda</th>
                    <th className="py-2 pr-3">Comissão</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--crm-border)]">
                  {commissions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 capitalize">{c.plan_slug || '-'}</td>
                      <td className="py-2.5 pr-3">
                        {formatMoney(c.sale_amount_cents, c.currency)}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(c.commission_amount_cents, c.currency)}
                      </td>
                      <td className="py-2.5 capitalize">{c.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Saques solicitados</h2>
          {payouts.length === 0 ? (
            <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
              Nenhum saque solicitado até o momento.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--crm-text-muted)] border-b border-[var(--crm-border)]">
                  <tr>
                    <th className="py-2 pr-3">Valor</th>
                    <th className="py-2 pr-3">PIX</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--crm-border)]">
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold">
                        {formatMoney(p.amount_cents, p.currency)}
                      </td>
                      <td className="py-2.5 pr-3 truncate max-w-[160px]">{p.pix_key}</td>
                      <td className="py-2.5 capitalize">{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
