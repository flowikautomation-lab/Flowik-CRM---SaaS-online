import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  Award,
  BadgeDollarSign,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  GitBranch,
  Handshake,
  Link2,
  Loader2,
  MapPin,
  Medal,
  MousePointerClick,
  Package,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'

interface MedalTier {
  slug: string
  label: string
  minSales: number
  maxSales: number | null
  accent: string
  perk: string
}

interface PlaqueMilestone {
  slug: 'plaque_25' | 'plaque_50' | 'plaque_100'
  title: string
  requiredSales: number
  description: string
}

interface AffiliateData {
  enrolled: boolean
  eligible: boolean
  isSuperAdmin: boolean
  defaultCommissionRateBps?: number
  defaultTier2CommissionRateBps?: number
  termsVersion?: string
  termsText?: string
  medals?: MedalTier[]
  plaques?: PlaqueMilestone[]
  prefill?: {
    fullName: string
    whatsapp: string
    address: string
  }
  appOrigin: string
  profile?: {
    id: string
    referralCode: string
    referralLink: string
    commissionRateBps: number
    tier2CommissionRateBps: number
    fullName: string
    whatsapp: string
    shippingAddress: string
    pixKey: string
    pixKeyType: string | null
    termsAcceptedAt: string | null
    termsVersionAccepted: string | null
    status: string
    totalClicks: number
    createdAt: string
  }
  metrics?: {
    totalClicks: number
    totalSignups: number
    totalConversions: number
    totalSalesForRewards: number
    pendingCents: number
    availableCents: number
    paidOutCents: number
  }
  tree?: {
    subAffiliatesCount: number
    subAffiliates: Array<{
      id: string
      referralCode: string
      status: string
      createdAt: string
    }>
    tier1Sales: number
    tier2Sales: number
    tier1EarningsCents: number
    tier2EarningsCents: number
  }
  gamification?: {
    totalSales: number
    currentMedal: MedalTier | null
    nextMedal: MedalTier | null
    progressPercent: number
    rewardClaims: Array<{
      id: string
      milestone_slug: string
      recipient_name: string
      shipping_address?: string | null
      status: string
      tracking_code: string | null
      created_at: string
    }>
  }
  commissions?: Array<{
    id: string
    plan_slug: string | null
    currency: string
    sale_amount_cents: number
    commission_rate_bps: number
    commission_amount_cents: number
    tier?: number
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
    receipt_url?: string | null
    receipt_name?: string | null
    receipt_signed_url?: string | null
  }>
}

const PLAQUE_STATUS_LABELS: Record<string, string> = {
  requested: 'Solicitada',
  in_production: 'Em produção',
  shipped: 'Enviada',
  delivered: 'Entregue',
}

const PAYOUT_STATUS_LABELS: Record<string, string> = {
  requested: 'Solicitado',
  processing: 'Em análise',
  paid: 'Pago',
  rejected: 'Recusado',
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

  // Registration form
  const [fullName, setFullName] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [editingPrefilledWa, setEditingPrefilledWa] = useState(false)
  const [shippingAddress, setShippingAddress] = useState('')
  const [pixKey, setPixKey] = useState('')
  const [pixKeyType, setPixKeyType] = useState<'cpf' | 'cnpj' | 'email' | 'phone' | 'random'>(
    'email'
  )
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('50,00')

  // Plaque claim modal
  const [claimingPlaque, setClaimingPlaque] = useState<PlaqueMilestone | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [claimAddress, setClaimAddress] = useState('')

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

      if (json.prefill) {
        if (json.prefill.fullName) setFullName((prev) => prev || json.prefill!.fullName)
        if (json.prefill.whatsapp) setWhatsapp((prev) => prev || json.prefill!.whatsapp)
        if (json.prefill.address) setShippingAddress((prev) => prev || json.prefill!.address)
      }
      if (json.profile?.pixKey) setPixKey(json.profile.pixKey)
      if (json.profile?.shippingAddress) {
        setShippingAddress(json.profile.shippingAddress)
        setClaimAddress((prev) => prev || json.profile!.shippingAddress)
      }
      if (json.profile?.fullName) setRecipientName((prev) => prev || json.profile!.fullName)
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
      toast.success('Link exclusivo copiado!')
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      toast.error('Não foi possível copiar o link.')
    }
  }

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    if (!termsAccepted) {
      toast.error('Leia e marque o aceite do Termo de Adesão para continuar.')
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
          action: 'enroll',
          fullName: fullName.trim(),
          documentNumber: documentNumber.trim(),
          whatsapp: whatsapp.trim(),
          shippingAddress: shippingAddress.trim(),
          pixKey: pixKey.trim(),
          pixKeyType: pixKey.trim() ? pixKeyType : undefined,
          termsAccepted: true,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao ativar conta de associado.')
        return
      }
      toast.success('Conta de Associado Flowik ativada!')
      await loadData()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSavePixAndAddress = async (e: React.FormEvent) => {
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
          shippingAddress: shippingAddress.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar dados.')
        return
      }
      toast.success('Dados de recebimento e envio salvos!')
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

  const handleClaimPlaque = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId || !claimingPlaque) return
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
          action: 'claim_reward',
          milestoneSlug: claimingPlaque.slug,
          recipientName: recipientName.trim(),
          shippingAddress: claimAddress.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível solicitar o envio da placa.')
        return
      }
      toast.success(`Envio da ${claimingPlaque.title} solicitado!`)
      setClaimingPlaque(null)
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
      <div className="p-6 sm:p-8 max-w-4xl mx-auto">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      </div>
    )
  }

  const medals = data?.medals || []
  const plaques = data?.plaques || []
  const hasPrefilledWa = Boolean(data?.prefill?.whatsapp && !editingPrefilledWa)

  // --- CLEAN ENROLLMENT VIEW ---
  if (!data?.enrolled) {
    const rate1 = ((data?.defaultCommissionRateBps ?? 2000) / 100).toFixed(0)
    const rate2 = ((data?.defaultTier2CommissionRateBps ?? 500) / 100).toFixed(0)
    return (
      <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-5xl mx-auto space-y-6">
        {/* Clean Header */}
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
              <Handshake className="w-4 h-4" />
              Programa de Associados Flowik CRM
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--crm-text)]">
              Indique empresas e receba {rate1}% direto + {rate2}% na sua rede
            </h1>
            <p className="text-sm text-[var(--crm-text-muted)] leading-relaxed">
              Seu link exclusivo é criado automaticamente com o nome da sua conta. Acompanhe
              ganhos em tempo real, saque via PIX e conquiste as placas oficiais ao bater 25, 50 e
              100 vendas.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[var(--crm-text-muted)]">
              <span className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 font-medium text-[var(--crm-text)]">
                Nível 1: {rate1}% venda direta
              </span>
              <span className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 font-medium text-[var(--crm-text)]">
                Nível 2: +{rate2}% rede indicada
              </span>
              <span className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 font-medium text-[var(--crm-text)]">
                Placas: 25, 50 e 100 vendas
              </span>
            </div>
          </div>

          <img
            src="/images/flowy/flowy-welcome.png"
            alt="Flowy AI"
            className="w-28 h-28 object-contain shrink-0 self-center md:self-auto"
          />
        </div>

        {/* Registration Form — clean, zero LGPD headers outside the Terms box */}
        <form
          onSubmit={handleEnroll}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--crm-text)]">
              Cadastro de Associado
            </h2>
            <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
              Preencha seus dados para liberar seu link exclusivo, receber saques via PIX e receber
              suas placas no endereço informado.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">Nome completo *</span>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome completo"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">CPF ou CNPJ *</span>
              <input
                required
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                placeholder="000.000.000-00"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>

            {hasPrefilledWa ? (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--crm-text)]">WhatsApp</span>
                <div className="flex items-center justify-between rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-sm text-[var(--crm-text)]">
                  <span>{whatsapp}</span>
                  <button
                    type="button"
                    onClick={() => setEditingPrefilledWa(true)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Alterar
                  </button>
                </div>
              </div>
            ) : (
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--crm-text)]">WhatsApp *</span>
                <input
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(41) 99999-9999"
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </label>
            )}

            <div className="grid grid-cols-5 gap-2">
              <label className="col-span-2 block space-y-1.5">
                <span className="text-xs font-medium text-[var(--crm-text)]">Tipo PIX</span>
                <select
                  value={pixKeyType}
                  onChange={(e) =>
                    setPixKeyType(e.target.value as 'cpf' | 'cnpj' | 'email' | 'phone' | 'random')
                  }
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-2.5 py-2 text-sm text-[var(--crm-text)]"
                >
                  <option value="email">E-mail</option>
                  <option value="cpf">CPF</option>
                  <option value="cnpj">CNPJ</option>
                  <option value="phone">Telefone</option>
                  <option value="random">Aleatória</option>
                </select>
              </label>
              <label className="col-span-3 block space-y-1.5">
                <span className="text-xs font-medium text-[var(--crm-text)]">Chave PIX</span>
                <input
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Chave para saques"
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
                />
              </label>
            </div>

            <label className="sm:col-span-2 block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--crm-text-muted)]" />
                Endereço completo (para envio das placas oficiais) *
              </span>
              <input
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Rua, número, complemento, bairro, cidade/UF e CEP"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>
          </div>

          {/* Terms Box */}
          <div className="space-y-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--crm-text)]">
              <FileCheck2 className="w-4 h-4 text-[#2563EB]" />
              Termo de Adesão ao Programa de Associados ({data?.termsVersion})
            </div>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 text-[11.5px] leading-relaxed text-[var(--crm-text-muted)] whitespace-pre-wrap">
              {data?.termsText}
            </div>
            <label className="flex items-start gap-2.5 text-xs text-[var(--crm-text)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 rounded accent-[#2563EB] w-4 h-4 cursor-pointer"
              />
              <span>
                Li e aceito integralmente o <strong>Termo de Adesão</strong> do Programa de
                Associados Flowik CRM.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !data?.eligible || !termsAccepted}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-sm font-semibold px-5 py-2.5 transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Handshake className="w-4 h-4" />
              )}
              Ativar conta de Associado
            </button>
            {!data?.eligible && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Disponível para assinantes de planos pagos ou administradores.
              </p>
            )}
          </div>
        </form>
      </div>
    )
  }

  // --- CLEAN ACTIVE ASSOCIATE DASHBOARD ---
  const profile = data.profile!
  const metrics = data.metrics!
  const tree = data.tree!
  const gamification = data.gamification!
  const commissions = data.commissions || []
  const payouts = data.payouts || []
  const rate1Pct = (profile.commissionRateBps / 100).toFixed(0)
  const rate2Pct = (profile.tier2CommissionRateBps / 100).toFixed(0)

  return (
    <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-5">
      {/* Clean Top Bar */}
      <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold text-[var(--crm-text)]">Programa de Associados</h1>
            <span className="rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]">
              {rate1Pct}% Direto · +{rate2Pct}% Rede
            </span>
            {gamification.currentMedal && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border"
                style={{
                  color: gamification.currentMedal.accent,
                  borderColor: `${gamification.currentMedal.accent}55`,
                }}
              >
                <Award className="w-3.5 h-3.5" />
                {gamification.currentMedal.label}
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--crm-text-muted)]">
            {gamification.nextMedal
              ? `${gamification.totalSales} venda(s) confirmada(s) · faltam ${Math.max(
                  0,
                  gamification.nextMedal.minSales - gamification.totalSales
                )} para ${gamification.nextMedal.label}`
              : `Nível máximo atingido (${gamification.totalSales} vendas)`}
          </p>
          <div className="max-w-sm pt-1">
            <div className="h-1.5 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all duration-500"
                style={{ width: `${gamification.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 min-w-[290px]">
          <div className="flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
            <span className="flex items-center gap-1 font-medium">
              <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
              Seu link exclusivo
            </span>
            <span className="font-mono font-semibold text-[var(--crm-text)]">
              {profile.referralCode}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={profile.referralLink}
              className="flex-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-bg)] px-2.5 py-1.5 text-xs font-mono text-[var(--crm-text)]"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1.5 text-xs font-semibold shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Cliques', value: String(metrics.totalClicks), icon: MousePointerClick },
          { label: 'Cadastros', value: String(metrics.totalSignups), icon: UserPlus },
          { label: 'Vendas (N1 + N2)', value: String(metrics.totalSalesForRewards), icon: TrendingUp },
          { label: 'Disponível', value: formatMoney(metrics.availableCents), icon: Wallet },
          { label: 'Pendente (14d)', value: formatMoney(metrics.pendingCents), icon: BadgeDollarSign },
          { label: 'Total Pago', value: formatMoney(metrics.paidOutCents), icon: Check },
        ].map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
                <span className="text-[11px] font-medium">{card.label}</span>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <p className="text-lg font-semibold text-[var(--crm-text)] tabular-nums">
                {card.value}
              </p>
            </div>
          )
        })}
      </div>

      {/* 2-Level Affiliate Tree */}
      <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#2563EB]" />
            Rede de Associados (2 Níveis)
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--crm-text-muted)]">
            <Users className="w-3.5 h-3.5" />
            {tree.subAffiliatesCount} associado(s) indicado(s)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--crm-text)]">
                Nível 1 · Indicações Diretas ({rate1Pct}%)
              </p>
              <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
                {tree.tier1Sales} venda(s) confirmada(s)
              </p>
            </div>
            <p className="text-base font-semibold text-[var(--crm-text)] tabular-nums">
              {formatMoney(tree.tier1EarningsCents)}
            </p>
          </div>
          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--crm-text)]">
                Nível 2 · Rede Indicada (+{rate2Pct}%)
              </p>
              <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
                {tree.tier2Sales} venda(s) da sua rede
              </p>
            </div>
            <p className="text-base font-semibold text-[var(--crm-text)] tabular-nums">
              {formatMoney(tree.tier2EarningsCents)}
            </p>
          </div>
        </div>
      </div>

      {/* Medals & Plaques */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <Medal className="w-4 h-4 text-amber-500" />
            Medalhas
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {medals.map((m) => {
              const unlocked = gamification.totalSales >= m.minSales
              return (
                <div
                  key={m.slug}
                  className={`rounded-xl border p-3 space-y-1 ${
                    unlocked
                      ? 'border-emerald-500/35 bg-emerald-500/[0.04]'
                      : 'border-[var(--crm-border)] bg-[var(--crm-bg)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--crm-text)]">{m.label}</span>
                    {unlocked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Award className="w-4 h-4" style={{ color: m.accent }} />
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                    {m.maxSales ? `${m.minSales} a ${m.maxSales} vendas` : `${m.minSales}+ vendas`}
                  </p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#2563EB]" />
            Placas Físicas Flowik CRM
          </h2>
          <div className="space-y-2.5">
            {plaques.map((p) => {
              const unlocked = gamification.totalSales >= p.requiredSales
              const claim = gamification.rewardClaims.find((c) => c.milestone_slug === p.slug)
              const pct = Math.min(100, Math.round((gamification.totalSales / p.requiredSales) * 100))
              return (
                <div
                  key={p.slug}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--crm-text)]">{p.title}</p>
                      {claim?.tracking_code ? (
                        <p className="text-[11px] text-[#2563EB] font-mono mt-0.5 flex items-center gap-1">
                          <Package className="w-3 h-3" />
                          Rastreio: {claim.tracking_code}
                        </p>
                      ) : (
                        <p className="text-[11px] text-[var(--crm-text-muted)] truncate">
                          {p.description}
                        </p>
                      )}
                    </div>
                    {claim ? (
                      <span className="shrink-0 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]">
                        {PLAQUE_STATUS_LABELS[claim.status] || claim.status}
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setClaimAddress(profile.shippingAddress || '')
                          setClaimingPlaque(p)
                        }}
                        className="shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        Resgatar
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--crm-text-muted)] tabular-nums">
                        {gamification.totalSales}/{p.requiredSales}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* PIX + Address & Payout Request */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSavePixAndAddress}
          className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">
            Dados de recebimento PIX e envio de placas
          </h2>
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
          <input
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            placeholder="Endereço completo para envio das placas"
            className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl border border-[var(--crm-border)] hover:bg-[var(--crm-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--crm-text)] cursor-pointer"
          >
            Salvar dados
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

      {/* Commissions & Payouts Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Comissões</h2>
          {commissions.length === 0 ? (
            <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
              Nenhuma comissão registrada ainda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[var(--crm-text-muted)] border-b border-[var(--crm-border)]">
                  <tr>
                    <th className="py-2 pr-3">Nível</th>
                    <th className="py-2 pr-3">Plano</th>
                    <th className="py-2 pr-3">Comissão</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--crm-border)]">
                  {commissions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3">
                        <span className="rounded-full bg-[var(--crm-surface-2)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-text)]">
                          {Number(c.tier ?? 1) === 2 ? 'Nível 2 · 5%' : 'Nível 1 · 20%'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{c.plan_slug || '-'}</td>
                      <td className="py-2.5 pr-3 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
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
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Comprovante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--crm-border)]">
                  {payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-semibold tabular-nums">
                        {formatMoney(p.amount_cents, p.currency)}
                      </td>
                      <td className="py-2.5 pr-3">
                        {PAYOUT_STATUS_LABELS[p.status] || p.status}
                      </td>
                      <td className="py-2.5">
                        {p.receipt_signed_url ? (
                          <a
                            href={p.receipt_signed_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                          >
                            Ver comprovante
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[var(--crm-text-subtle)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Claim Plaque Modal */}
      {claimingPlaque && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <form
            onSubmit={handleClaimPlaque}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-semibold text-[var(--crm-text)]">
              Solicitar envio | {claimingPlaque.title}
            </h3>
            <p className="text-xs text-[var(--crm-text-muted)]">{claimingPlaque.description}</p>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--crm-text)]">Nome do destinatário *</span>
              <input
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Endereço completo com CEP *
              </span>
              <textarea
                required
                rows={3}
                value={claimAddress}
                onChange={(e) => setClaimAddress(e.target.value)}
                placeholder="Rua, número, complemento, bairro, cidade/UF e CEP"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
              />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setClaimingPlaque(null)}
                className="rounded-xl px-3.5 py-2 text-xs text-[var(--crm-text-muted)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Confirmar envio
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
