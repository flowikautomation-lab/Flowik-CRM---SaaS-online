import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Award,
  BadgeDollarSign,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  Flame,
  GitBranch,
  Handshake,
  Link2,
  Loader2,
  MapPin,
  Medal,
  MousePointerClick,
  Package,
  Sparkles,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { PageSkeleton, UnderlineTabs } from '@/components/ui/fintech'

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

type AssociateTab = 'conquistas' | 'financeiro'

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

const MEDAL_VISUALS: Record<string, { borderBottom: string; badgeBg: string; emojiLabel: string }> = {
  bronze: {
    borderBottom: 'border-b-amber-600',
    badgeBg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    emojiLabel: 'Liga Bronze',
  },
  silver: {
    borderBottom: 'border-b-slate-400',
    badgeBg: 'bg-slate-400/15 text-slate-700 dark:text-slate-200',
    emojiLabel: 'Liga Prata',
  },
  gold: {
    borderBottom: 'border-b-yellow-500',
    badgeBg: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300',
    emojiLabel: 'Liga Ouro',
  },
  diamond: {
    borderBottom: 'border-b-sky-500',
    badgeBg: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    emojiLabel: 'Liga Diamante',
  },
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

  const [activeTab, setActiveTab] = useState<AssociateTab>('conquistas')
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
  const [addrCep, setAddrCep] = useState('')
  const [addrStreet, setAddrStreet] = useState('')
  const [addrNumber, setAddrNumber] = useState('')
  const [addrComplement, setAddrComplement] = useState('')
  const [addrDistrict, setAddrDistrict] = useState('')
  const [addrCity, setAddrCity] = useState('')
  const [addrState, setAddrState] = useState('')

  const composeAddress = () => {
    const line1 = [addrStreet.trim(), addrNumber.trim()].filter(Boolean).join(', ')
    const parts = [
      line1,
      addrComplement.trim(),
      addrDistrict.trim(),
      [addrCity.trim(), addrState.trim().toUpperCase()].filter(Boolean).join(' - '),
      addrCep.trim() ? `CEP ${addrCep.trim()}` : '',
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' | ') : shippingAddress.trim()
  }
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
      const composedAddress = composeAddress()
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
          shippingAddress: composedAddress,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar dados.')
        return
      }
      if (composedAddress) setShippingAddress(composedAddress)
      toast.success('Dados de recebimento PIX e endereço da placa salvos!')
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

  // Real chart datasets computed from Supabase data
  const funnelChartData = useMemo(() => {
    const m = data?.metrics
    return [
      { etapa: 'Cliques', total: m?.totalClicks ?? 0, fill: '#2563EB' },
      { etapa: 'Cadastros', total: m?.totalSignups ?? 0, fill: '#7C3AED' },
      { etapa: 'Vendas', total: m?.totalSalesForRewards ?? 0, fill: '#10B981' },
    ]
  }, [data?.metrics])

  const tierDonutData = useMemo(() => {
    const t1 = (data?.tree?.tier1EarningsCents ?? 0) / 100
    const t2 = (data?.tree?.tier2EarningsCents ?? 0) / 100
    if (t1 === 0 && t2 === 0) {
      return [
        { name: 'Nível 1 (20%)', value: 80, color: '#10B981', empty: true },
        { name: 'Nível 2 (+5%)', value: 20, color: '#7C3AED', empty: true },
      ]
    }
    return [
      { name: 'Nível 1 (20%)', value: t1, color: '#10B981', empty: false },
      { name: 'Nível 2 (+5%)', value: t2, color: '#7C3AED', empty: false },
    ]
  }, [data?.tree])

  const commissionsSeries = useMemo(() => {
    const list = data?.commissions || []
    const byDay = new Map<string, number>()
    for (const c of [...list].reverse()) {
      const label = new Date(c.created_at).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      })
      byDay.set(label, (byDay.get(label) || 0) + Number(c.commission_amount_cents || 0) / 100)
    }
    if (byDay.size === 0) {
      return [
        { dia: 'Sem 1', valor: 0 },
        { dia: 'Sem 2', valor: 0 },
        { dia: 'Sem 3', valor: 0 },
        { dia: 'Hoje', valor: 0 },
      ]
    }
    return Array.from(byDay.entries()).map(([dia, valor]) => ({
      dia,
      valor: Number(valor.toFixed(2)),
    }))
  }, [data?.commissions])

  const payoutMixData = useMemo(() => {
    const m = data?.metrics
    return [
      { label: 'Disponível', valor: Number(((m?.availableCents ?? 0) / 100).toFixed(2)), fill: '#10B981' },
      { label: 'Pendente 14d', valor: Number(((m?.pendingCents ?? 0) / 100).toFixed(2)), fill: '#F59E0B' },
      { label: 'Total Pago', valor: Number(((m?.paidOutCents ?? 0) / 100).toFixed(2)), fill: '#2563EB' },
    ]
  }, [data?.metrics])

  // CRM Skeleton loading instead of spinner
  if (loading) {
    return <PageSkeleton />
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

  // --- ENROLLMENT VIEW ---
  if (!data?.enrolled) {
    const rate1 = ((data?.defaultCommissionRateBps ?? 2000) / 100).toFixed(0)
    const rate2 = ((data?.defaultTier2CommissionRateBps ?? 500) / 100).toFixed(0)
    return (
      <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-5xl mx-auto space-y-6">
        <div className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 border-b-[#58CC02] bg-[var(--crm-surface)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#58CC02]/15 text-[#46A302] dark:text-[#7CE02B] px-3 py-1 text-xs font-bold">
              <Flame className="w-3.5 h-3.5" />
              Jornada de Associados Flowik CRM
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--crm-text)]">
              Indique empresas, suba de liga e ganhe {rate1}% + {rate2}%
            </h1>
            <p className="text-sm text-[var(--crm-text-muted)] leading-relaxed">
              Você ganha <strong>{rate1}% do valor de 4 mensalidades</strong> em cada venda confirmada
              pelo seu link (e <strong>+{rate2}%</strong> nas vendas feitas pelos seus indicados,
              também limitado a 4 mensalidades). Não é {rate1}% do valor total anual ou bienal — cada
              comissão é calculada sobre até 4 mensalidades do plano vendido.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
              <span className="rounded-xl border border-[var(--crm-border)] border-b-2 bg-[var(--crm-surface-2)] px-3 py-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                Nível 1: {rate1}% de 4 mensalidades
              </span>
              <span className="rounded-xl border border-[var(--crm-border)] border-b-2 bg-[var(--crm-surface-2)] px-3 py-1.5 font-bold text-violet-600 dark:text-violet-400">
                Nível 2: +{rate2}% rede (4 mensal.)
              </span>
              <span className="rounded-xl border border-[var(--crm-border)] border-b-2 bg-[var(--crm-surface-2)] px-3 py-1.5 font-bold text-amber-600 dark:text-amber-400">
                Placas: 25 · 50 · 100 vendas
              </span>
            </div>
          </div>

          <img
            src="/images/flowy/flowy-welcome.png"
            alt="Flowy AI"
            className="w-44 h-44 sm:w-52 sm:h-52 object-contain shrink-0 self-center md:self-auto drop-shadow-[0_14px_30px_rgba(37,99,235,0.18)]"
          />
        </div>

        {/* Quanto você ganha por venda (20% de 4 mensalidades) */}
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <h2 className="text-sm font-bold text-[var(--crm-text)]">
              Quanto você ganha por venda (20% de 4 mensalidades)
            </h2>
            <span className="text-[11px] text-[var(--crm-text-muted)]">
              Calculado sobre 4 mensalidades, não sobre o valor inteiro da venda anual/bienal
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { plan: 'Start', monthly: 'R$ 825/mês', base: 'R$ 3.300', earn: 'R$ 660' },
              { plan: 'Professional', monthly: 'R$ 2.745/mês', base: 'R$ 10.980', earn: 'R$ 2.196' },
              { plan: 'Business', monthly: 'R$ 6.050/mês', base: 'R$ 24.200', earn: 'R$ 4.840' },
            ].map((item) => (
              <div
                key={item.plan}
                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--crm-text)]">{item.plan}</span>
                  <span className="text-[var(--crm-text-muted)]">{item.monthly}</span>
                </div>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {item.earn}
                </p>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  20% de 4 mensalidades ({item.base})
                </p>
              </div>
            ))}
          </div>
        </div>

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
                className="mt-0.5 rounded accent-[#58CC02] w-4 h-4 cursor-pointer"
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
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#58CC02] hover:bg-[#46A302] border-b-4 border-[#3E8E02] active:translate-y-0.5 disabled:opacity-45 text-white text-sm font-bold px-6 py-2.5 transition-all cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Handshake className="w-4 h-4" />
              )}
              Ativar minha conta de Associado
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

  // --- ACTIVE GAMIFIED ASSOCIATE DASHBOARD (Duolingo-inspired + Dedicated Financial Subpage) ---
  const profile = data.profile!
  const metrics = data.metrics!
  const tree = data.tree!
  const gamification = data.gamification!
  const commissions = data.commissions || []
  const payouts = data.payouts || []
  const rate1Pct = (profile.commissionRateBps / 100).toFixed(0)
  const rate2Pct = (profile.tier2CommissionRateBps / 100).toFixed(0)
  const xpPoints = gamification.totalSales * 100 + metrics.totalSignups * 20 + metrics.totalClicks * 2
  const convRate =
    metrics.totalClicks > 0
      ? Math.round((metrics.totalSalesForRewards / metrics.totalClicks) * 100)
      : 0

  return (
    <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      {/* Gamified Header Banner (Duolingo-inspired tactile XP bar & Flowy) */}
      <div className="rounded-3xl border-2 border-[var(--crm-border)] border-b-4 border-b-[#58CC02] bg-[var(--crm-surface)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src="/images/flowy/flowy-success.png"
            alt="Flowy AI"
            className="w-24 h-24 sm:w-28 sm:h-28 object-contain shrink-0 drop-shadow-[0_12px_24px_rgba(16,185,129,0.2)]"
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[var(--crm-text)]">
                Programa de Associados
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#58CC02]/15 text-[#46A302] dark:text-[#7CE02B] px-2.5 py-0.5 text-[11px] font-bold">
                <Flame className="w-3.5 h-3.5" />
                {xpPoints} XP
              </span>
              <span className="rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--crm-text)]">
                {rate1Pct}% de 4 mensalidades · +{rate2Pct}% Rede
              </span>
            </div>

            <p className="text-xs text-[var(--crm-text-muted)] max-w-xl">
              Você recebe uma porcentagem sobre cada venda: <strong>{rate1Pct}% do valor de 4 mensalidades</strong> (não do valor total anual/bienal) e <strong>+{rate2Pct}%</strong> nas vendas da sua rede.
            </p>

            <p className="text-xs font-medium text-[var(--crm-text-muted)]">
              {gamification.nextMedal
                ? `${gamification.totalSales} venda(s) · faltam ${Math.max(
                    0,
                    gamification.nextMedal.minSales - gamification.totalSales
                  )} para desbloquear ${gamification.nextMedal.label}!`
                : `Liga máxima alcançada (${gamification.totalSales} vendas)!`}
            </p>

            {/* Chunky Duolingo-style XP bar */}
            <div className="max-w-md flex items-center gap-2.5">
              <div className="flex-1 h-3.5 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#58CC02] via-[#2563EB] to-[#8B5CF6] transition-all duration-500"
                  style={{ width: `${Math.max(6, gamification.progressPercent)}%` }}
                />
              </div>
              <span className="text-xs font-bold text-[var(--crm-text)] tabular-nums">
                {gamification.progressPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Shareable Link Box */}
        <div className="rounded-2xl border-2 border-[var(--crm-border)] bg-[var(--crm-bg)] p-3.5 flex flex-col gap-2 min-w-[290px]">
          <div className="flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
            <span className="flex items-center gap-1 font-semibold">
              <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
              Seu link exclusivo
            </span>
            <span className="font-mono font-bold text-[var(--crm-text)]">
              {profile.referralCode}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={profile.referralLink}
              className="flex-1 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1.5 text-xs font-mono text-[var(--crm-text)]"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] border-b-2 border-[#1E40AF] active:translate-y-0.5 text-white px-3.5 py-1.5 text-xs font-bold shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
        </div>
      </div>

      {/* Subpages Tabs: Visão Geral & Conquistas | Financeiro & Saques */}
      <UnderlineTabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as AssociateTab)}
        tabs={[
          { id: 'conquistas', label: 'Visão Geral & Conquistas', count: gamification.totalSales },
          {
            id: 'financeiro',
            label: 'Financeiro & Saques',
            count: commissions.length + payouts.length,
          },
        ]}
      />

      {activeTab === 'conquistas' ? (
        <div className="space-y-5">
          {/* Tactile KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Cliques', value: String(metrics.totalClicks), icon: MousePointerClick, ring: 'border-b-blue-500' },
              { label: 'Cadastros', value: String(metrics.totalSignups), icon: UserPlus, ring: 'border-b-violet-500' },
              { label: 'Vendas (N1+N2)', value: String(metrics.totalSalesForRewards), icon: TrendingUp, ring: 'border-b-[#58CC02]' },
              { label: 'Taxa conv.', value: `${convRate}%`, icon: Sparkles, ring: 'border-b-cyan-500' },
              { label: 'Disponível', value: formatMoney(metrics.availableCents), icon: Wallet, ring: 'border-b-emerald-500' },
              { label: 'Total Pago', value: formatMoney(metrics.paidOutCents), icon: Check, ring: 'border-b-amber-500' },
            ].map((card) => {
              const Icon = card.icon
              return (
                <div
                  key={card.label}
                  className={`rounded-2xl border border-[var(--crm-border)] border-b-4 ${card.ring} bg-[var(--crm-surface)] p-4 space-y-1.5`}
                >
                  <div className="flex items-center justify-between text-[var(--crm-text-muted)]">
                    <span className="text-[11px] font-semibold">{card.label}</span>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-lg font-bold text-[var(--crm-text)] tabular-nums">
                    {card.value}
                  </p>
                </div>
              )
            })}
          </div>

          {/* Quanto você ganha por venda (20% de 4 mensalidades) */}
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-sm font-bold text-[var(--crm-text)]">
                Quanto você ganha por venda (20% de 4 mensalidades)
              </h2>
              <span className="text-[11px] text-[var(--crm-text-muted)]">
                Base limitada a 4 mensalidades — não incide sobre o valor inteiro de contratos anuais/bienais
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { plan: 'Start', monthly: 'R$ 825/mês', base: 'R$ 3.300', earn: 'R$ 660' },
                { plan: 'Professional', monthly: 'R$ 2.745/mês', base: 'R$ 10.980', earn: 'R$ 2.196' },
                { plan: 'Business', monthly: 'R$ 6.050/mês', base: 'R$ 24.200', earn: 'R$ 4.840' },
              ].map((item) => (
                <div
                  key={item.plan}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--crm-text)]">{item.plan}</span>
                    <span className="text-[var(--crm-text-muted)]">{item.monthly}</span>
                  </div>
                  <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {item.earn}
                  </p>
                  <p className="text-[11px] text-[var(--crm-text-muted)]">
                    20% de 4 mensalidades ({item.base})
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Analytics Row: Funnel BarChart + 2-Tier Donut Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[var(--crm-text)]">
                    Funil das suas indicações
                  </h2>
                  <p className="text-xs text-[var(--crm-text-muted)]">
                    Cliques → Cadastros → Assinaturas confirmadas
                  </p>
                </div>
                <span className="text-xs font-bold text-[#2563EB] tabular-nums">
                  {convRate}% conversão
                </span>
              </div>
              <div className="h-[200px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={funnelChartData} barSize={36}>
                    <CartesianGrid vertical={false} stroke="var(--crm-border)" />
                    <XAxis
                      dataKey="etapa"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--crm-text-muted)', fontSize: 12 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      width={32}
                      tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--crm-surface-2)' }}
                      contentStyle={{
                        backgroundColor: 'var(--crm-surface)',
                        border: '1px solid var(--crm-border)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="total" radius={[8, 8, 0, 0]}>
                      {funnelChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-1.5">
                    <GitBranch className="w-4 h-4 text-violet-500" />
                    Ganhos Nível 1 vs Nível 2
                  </h2>
                  <p className="text-xs text-[var(--crm-text-muted)]">
                    {tree.subAffiliatesCount} associado(s) na sua árvore
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 items-center gap-3">
                <div className="h-[160px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={tierDonutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={42}
                        outerRadius={66}
                        paddingAngle={4}
                      >
                        {tierDonutData.map((entry, idx) => (
                          <Cell
                            key={idx}
                            fill={entry.color}
                            opacity={entry.empty ? 0.35 : 1}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val) =>
                          tierDonutData[0]?.empty ? 'Sem vendas ainda' : `R$ ${Number(val).toFixed(2)}`
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-2.5">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">
                      Nível 1 · {rate1Pct}%
                    </p>
                    <p className="text-sm font-bold text-[var(--crm-text)] tabular-nums mt-0.5">
                      {formatMoney(tree.tier1EarningsCents)}
                    </p>
                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                      {tree.tier1Sales} venda(s)
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-2.5">
                    <p className="font-bold text-violet-600 dark:text-violet-400">
                      Nível 2 · +{rate2Pct}%
                    </p>
                    <p className="text-sm font-bold text-[var(--crm-text)] tabular-nums mt-0.5">
                      {formatMoney(tree.tier2EarningsCents)}
                    </p>
                    <p className="text-[11px] text-[var(--crm-text-muted)]">
                      {tree.tier2Sales} venda(s)
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Duolingo-style Medals & Trophy Plaques Path */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
                  <Medal className="w-4 h-4 text-amber-500" />
                  Trilha de Ligas e Medalhas
                </h2>
                <span className="text-[11px] font-bold text-[var(--crm-text-muted)]">
                  {medals.filter((m) => gamification.totalSales >= m.minSales).length}/{medals.length} concluídas
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {medals.map((m) => {
                  const unlocked = gamification.totalSales >= m.minSales
                  const vis = MEDAL_VISUALS[m.slug] || MEDAL_VISUALS.bronze
                  return (
                    <div
                      key={m.slug}
                      className={`rounded-2xl border-2 border-b-4 p-3.5 space-y-1.5 transition-transform hover:-translate-y-0.5 ${
                        unlocked
                          ? `border-emerald-500/40 ${vis.borderBottom} bg-emerald-500/[0.05]`
                          : `border-[var(--crm-border)] ${vis.borderBottom} bg-[var(--crm-bg)]`
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${vis.badgeBg}`}>
                          {vis.emojiLabel}
                        </span>
                        {unlocked ? (
                          <CheckCircle2 className="w-4 h-4 text-[#58CC02]" />
                        ) : (
                          <Award className="w-4 h-4" style={{ color: m.accent }} />
                        )}
                      </div>
                      <p className="text-xs font-bold text-[var(--crm-text)]">{m.label}</p>
                      <p className="text-[11px] font-semibold text-[var(--crm-text-muted)]">
                        {m.maxSales ? `${m.minSales} a ${m.maxSales} vendas` : `${m.minSales}+ vendas`}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#2563EB]" />
                  Placas Físicas Flowik CRM
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('financeiro')}
                  className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Configurar endereço →
                </button>
              </div>
              <div className="space-y-3">
                {plaques.map((p) => {
                  const unlocked = gamification.totalSales >= p.requiredSales
                  const claim = gamification.rewardClaims.find((c) => c.milestone_slug === p.slug)
                  const pct = Math.min(100, Math.round((gamification.totalSales / p.requiredSales) * 100))
                  return (
                    <div
                      key={p.slug}
                      className="rounded-2xl border-2 border-[var(--crm-border)] border-b-4 bg-[var(--crm-bg)] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--crm-text)]">{p.title}</p>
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
                          <span className="shrink-0 rounded-full bg-[#58CC02]/15 text-[#46A302] dark:text-[#7CE02B] px-2.5 py-0.5 text-[11px] font-bold">
                            {PLAQUE_STATUS_LABELS[claim.status] || claim.status}
                          </span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setClaimAddress(profile.shippingAddress || '')
                              setClaimingPlaque(p)
                            }}
                            className="shrink-0 rounded-xl bg-[#58CC02] hover:bg-[#46A302] border-b-2 border-[#3E8E02] text-white px-3 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Resgatar!
                          </button>
                        ) : (
                          <span className="shrink-0 text-xs font-bold text-[var(--crm-text-muted)] tabular-nums">
                            {gamification.totalSales}/{p.requiredSales}
                          </span>
                        )}
                      </div>
                      <div className="h-2.5 rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#58CC02] to-[#2563EB]"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* DEDICATED SUBPAGE: FINANCEIRO & SAQUES (PIX + Withdraw + Commissions + Payouts + Charts) */
        <div className="space-y-5">
          {/* Financial KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-[var(--crm-border)] border-b-4 border-b-violet-500 bg-[var(--crm-surface)] p-4">
              <p className="text-xs font-semibold text-[var(--crm-text-muted)] flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-violet-500" />
                Total ganho (R$)
              </p>
              <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums mt-1">
                {formatMoney(metrics.availableCents + metrics.pendingCents + metrics.paidOutCents)}
              </p>
              <p className="text-[11px] text-[var(--crm-text-muted)] mt-0.5">
                Soma acumulada das vendas
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] border-b-4 border-b-emerald-500 bg-[var(--crm-surface)] p-4">
              <p className="text-xs font-semibold text-[var(--crm-text-muted)] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                Saldo disponível para PIX
              </p>
              <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
                {formatMoney(metrics.availableCents)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] border-b-4 border-b-amber-500 bg-[var(--crm-surface)] p-4">
              <p className="text-xs font-semibold text-[var(--crm-text-muted)] flex items-center gap-1.5">
                <BadgeDollarSign className="w-3.5 h-3.5 text-amber-500" />
                Em garantia (14 dias)
              </p>
              <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums mt-1">
                {formatMoney(metrics.pendingCents)}
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--crm-border)] border-b-4 border-b-blue-500 bg-[var(--crm-surface)] p-4">
              <p className="text-xs font-semibold text-[var(--crm-text-muted)] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2563EB]" />
                Total já sacado
              </p>
              <p className="text-2xl font-bold text-[var(--crm-text)] tabular-nums mt-1">
                {formatMoney(metrics.paidOutCents)}
              </p>
            </div>
          </div>

          {/* Financial Charts Row: Commissions AreaChart + Payout Breakdown BarChart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--crm-text)]">
                  Evolução de comissões (R$)
                </h2>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Histórico acumulado de ganhos confirmados
                </p>
              </div>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={commissionsSeries}>
                    <defs>
                      <linearGradient id="assocAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--crm-border)" />
                    <XAxis
                      dataKey="dia"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--crm-text-muted)', fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={42}
                      tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(val) => [`R$ ${Number(val).toFixed(2)}`, 'Comissão']}
                      contentStyle={{
                        backgroundColor: 'var(--crm-surface)',
                        border: '1px solid var(--crm-border)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="valor"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      fill="url(#assocAreaGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--crm-text)]">
                  Composição do seu saldo (R$)
                </h2>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Disponível vs Pendente vs Total Pago
                </p>
              </div>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={payoutMixData} layout="vertical" barSize={22}>
                    <CartesianGrid horizontal={false} stroke="var(--crm-border)" />
                    <XAxis
                      type="number"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--crm-text-subtle)', fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={86}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: 'var(--crm-text-muted)', fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(val) => [`R$ ${Number(val).toFixed(2)}`, 'Valor']}
                      contentStyle={{
                        backgroundColor: 'var(--crm-surface)',
                        border: '1px solid var(--crm-border)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="valor" radius={[0, 8, 8, 0]}>
                      {payoutMixData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* PIX + Address & Payout Request */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSavePixAndAddress}
              className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
            >
              <h2 className="text-sm font-bold text-[var(--crm-text)]">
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
              <div className="pt-2 border-t border-[var(--crm-border)] space-y-2.5">
                <p className="text-[11.5px] font-semibold text-[var(--crm-text)]">
                  Endereço completo para envio da placa física
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={addrCep}
                    onChange={(e) => setAddrCep(e.target.value)}
                    placeholder="CEP (ex.: 80000-000)"
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                  <input
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="Rua / Avenida"
                    className="sm:col-span-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={addrNumber}
                    onChange={(e) => setAddrNumber(e.target.value)}
                    placeholder="Número"
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                  <input
                    value={addrComplement}
                    onChange={(e) => setAddrComplement(e.target.value)}
                    placeholder="Complemento / Sala"
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                  <input
                    value={addrDistrict}
                    onChange={(e) => setAddrDistrict(e.target.value)}
                    placeholder="Bairro"
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    placeholder="Cidade"
                    className="sm:col-span-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)]"
                  />
                  <input
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value.slice(0, 2).toUpperCase())}
                    placeholder="UF (ex.: PR)"
                    maxLength={2}
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-xs text-[var(--crm-text)] uppercase"
                  />
                </div>
                {shippingAddress && (
                  <p className="text-[11px] text-[var(--crm-text-muted)]">
                    Endereço salvo atual:{' '}
                    <strong className="text-[var(--crm-text)]">{shippingAddress}</strong>
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl border-2 border-[var(--crm-border)] hover:bg-[var(--crm-surface-2)] px-4 py-2 text-xs font-bold text-[var(--crm-text)] cursor-pointer"
              >
                Salvar dados
              </button>
            </form>

            <form
              onSubmit={handleRequestPayout}
              className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3"
            >
              <h2 className="text-sm font-bold text-[var(--crm-text)]">Solicitar saque via PIX</h2>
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
                  className="rounded-xl bg-[#58CC02] hover:bg-[#46A302] border-b-2 border-[#3E8E02] disabled:opacity-45 text-white px-4 py-2 text-xs font-bold cursor-pointer"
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
              <div>
                <h2 className="text-sm font-bold text-[var(--crm-text)]">Comissões</h2>
                <p className="text-[11px] text-[var(--crm-text-muted)]">
                  Porcentagem calculada sobre até 4 mensalidades de cada venda confirmada
                </p>
              </div>
              {commissions.length === 0 ? (
                <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
                  Nenhuma comissão registrada ainda.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[var(--crm-text-muted)] border-b border-[var(--crm-border)]">
                      <tr>
                        <th className="py-2 pr-3">Data</th>
                        <th className="py-2 pr-3">Nível</th>
                        <th className="py-2 pr-3">Plano</th>
                        <th className="py-2 pr-3">Base (4 mensal.)</th>
                        <th className="py-2 pr-3">Você ganhou (R$)</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--crm-border)]">
                      {commissions.map((c) => {
                        const statusPt: Record<string, string> = {
                          pending: 'Em garantia',
                          available: 'Disponível',
                          paid: 'Pago',
                          cancelled: 'Cancelado',
                          canceled: 'Cancelado',
                        }
                        return (
                          <tr key={c.id}>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-[var(--crm-text-muted)] tabular-nums">
                              {c.created_at
                                ? new Date(c.created_at).toLocaleDateString('pt-BR')
                                : '-'}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span className="rounded-full bg-[var(--crm-surface-2)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--crm-text)]">
                                {Number(c.tier ?? 1) === 2 ? 'Nível 2 · 5%' : 'Nível 1 · 20%'}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 capitalize">{c.plan_slug || '-'}</td>
                            <td className="py-2.5 pr-3 tabular-nums text-[var(--crm-text-muted)]">
                              {formatMoney(c.sale_amount_cents, c.currency)}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {formatMoney(c.commission_amount_cents, c.currency)}
                            </td>
                            <td className="py-2.5 whitespace-nowrap">
                              {statusPt[c.status] || c.status}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
              <h2 className="text-sm font-bold text-[var(--crm-text)]">Saques solicitados</h2>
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
        </div>
      )}

      {/* Claim Plaque Modal */}
      {claimingPlaque && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md p-4">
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
                className="rounded-xl bg-[#58CC02] hover:bg-[#46A302] border-b-2 border-[#3E8E02] text-white px-4 py-2 text-xs font-bold cursor-pointer"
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
