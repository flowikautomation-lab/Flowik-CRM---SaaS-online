import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  Award,
  BadgeDollarSign,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  GitBranch,
  Handshake,
  Link2,
  Loader2,
  Medal,
  MousePointerClick,
  ShieldCheck,
  Sparkles,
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
  appOrigin: string
  profile?: {
    id: string
    referralCode: string
    referralLink: string
    commissionRateBps: number
    tier2CommissionRateBps: number
    fullName: string
    whatsapp: string
    instagramOrChannel: string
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

  // Enroll form (with LGPD & full info)
  const [fullName, setFullName] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [instagramOrChannel, setInstagramOrChannel] = useState('')
  const [customCode, setCustomCode] = useState('')
  const [pixKey, setPixKey] = useState('')
  const [pixKeyType, setPixKeyType] = useState<'cpf' | 'cnpj' | 'email' | 'phone' | 'random'>(
    'email'
  )
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Payout form
  const [payoutAmount, setPayoutAmount] = useState('50,00')

  // Plaque claim modal state
  const [claimingPlaque, setClaimingPlaque] = useState<PlaqueMilestone | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [shippingAddress, setShippingAddress] = useState('')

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
      toast.success('Link exclusivo copiado! Qualquer cadastro por ele será atribuído a você.')
      window.setTimeout(() => setCopied(false), 2400)
    } catch {
      toast.error('Não foi possível copiar o link.')
    }
  }

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orgId) return
    if (!termsAccepted) {
      toast.error('Leia e marque o aceite dos Termos do Programa de Associados e LGPD.')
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
          instagramOrChannel: instagramOrChannel.trim(),
          customCode: customCode.trim(),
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
      toast.success('Parabéns! Sua conta de Associado Flowik foi ativada!')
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
          shippingAddress: shippingAddress.trim(),
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Não foi possível solicitar o envio da placa.')
        return
      }
      toast.success(`Resgate da ${claimingPlaque.title} solicitado com sucesso!`)
      setClaimingPlaque(null)
      setShippingAddress('')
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
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      </div>
    )
  }

  const medals = data?.medals || []
  const plaques = data?.plaques || []

  // --- ENROLLMENT VIEW (Eye-catching + Flowy Mascot + 2-tier Tree + Gamification + LGPD Terms) ---
  if (!data?.enrolled) {
    const rate1 = ((data?.defaultCommissionRateBps ?? 2000) / 100).toFixed(0)
    const rate2 = ((data?.defaultTier2CommissionRateBps ?? 500) / 100).toFixed(0)
    return (
      <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
        {/* Hero Card with Flowy Mascot */}
        <div className="relative overflow-hidden rounded-3xl border border-violet-500/25 bg-gradient-to-br from-blue-600/10 via-violet-600/10 to-emerald-500/10 p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                Programa Oficial de Associados Flowik CRM · Adesão Gratuita
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[var(--crm-text)]">
                Ganhe {rate1}% por venda direta + {rate2}% na sua árvore de associados
              </h1>
              <p className="text-sm text-[var(--crm-text-muted)] leading-relaxed max-w-2xl">
                Indique empresas para o Flowik CRM com seu link exclusivo. Além da comissão em
                dinheiro via PIX, você sobe de medalha (Bronze, Prata, Ouro e Diamante) e recebe as{' '}
                <strong className="text-[var(--crm-text)]">Placas Oficiais da Flowik CRM</strong>{' '}
                ao bater 25, 50 e 100 vendas!
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                  <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    Nível 1 · Indicação Direta
                  </p>
                  <p className="text-2xl font-bold text-[var(--crm-text)] mt-0.5">{rate1}%</p>
                  <p className="text-[11px] text-[var(--crm-text-muted)] mt-1">
                    Por cada assinatura paga pelo seu link exclusivo.
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                  <p className="text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                    Nível 2 · Rede em Árvore
                  </p>
                  <p className="text-2xl font-bold text-[var(--crm-text)] mt-0.5">+{rate2}%</p>
                  <p className="text-[11px] text-[var(--crm-text-muted)] mt-1">
                    Quando seu indicado vira Associado e vende o CRM!
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5">
                  <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    Medalhas & Placas
                  </p>
                  <p className="text-2xl font-bold text-[var(--crm-text)] mt-0.5">25 / 50 / 100</p>
                  <p className="text-[11px] text-[var(--crm-text-muted)] mt-1">
                    Placas físicas Silver, Gold e Black Diamond enviadas a você.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col items-center text-center gap-2">
              <img
                src="/images/flowy/flowy-welcome.png"
                alt="Flowy AI explicando o programa de associados"
                className="w-40 h-40 object-contain drop-shadow-[0_14px_28px_rgba(124,58,237,0.28)]"
              />
              <p className="text-xs text-[var(--crm-text-muted)] max-w-[240px]">
                “Oi! Eu sou o <strong className="text-[var(--crm-text)]">Flowy</strong>. Preencha
                seus dados abaixo, aceite os termos da LGPD e eu libero seu link agora mesmo!”
              </p>
            </div>
          </div>
        </div>

        {/* Gamification Preview (Medals & Plaques) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
              <Medal className="w-4 h-4 text-amber-500" />
              Sistema de Medalhas Gamificado
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {medals.map((m) => (
                <div
                  key={m.slug}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--crm-text)]">{m.label}</span>
                    <Award className="w-4 h-4" style={{ color: m.accent }} />
                  </div>
                  <p className="text-[11px] font-semibold" style={{ color: m.accent }}>
                    {m.maxSales ? `${m.minSales} a ${m.maxSales} vendas` : `${m.minSales}+ vendas`}
                  </p>
                  <p className="text-[11px] text-[var(--crm-text-muted)] leading-snug">{m.perk}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
              <Trophy className="w-4 h-4 text-violet-500" />
              Placas Oficiais Flowik CRM
            </h2>
            <div className="space-y-2.5">
              {plaques.map((p) => (
                <div
                  key={p.slug}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold text-[var(--crm-text)]">{p.title}</p>
                    <p className="text-[11px] text-[var(--crm-text-muted)]">{p.description}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 px-2.5 py-1 text-[11px] font-bold">
                    {p.requiredSales} vendas
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Registration & LGPD Terms Form */}
        <form
          onSubmit={handleEnroll}
          className="rounded-3xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 sm:p-7 space-y-5"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-lg font-bold text-[var(--crm-text)]">
                Cadastro de Associado & Termo LGPD
              </h2>
              <p className="text-xs text-[var(--crm-text-muted)]">
                Dados criptografados e protegidos por isolamento multi-tenant (RLS) para repasse
                fiscal via PIX.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 rounded-full">
              <ShieldCheck className="w-3.5 h-3.5" />
              Conformidade LGPD · Lei 13.709/2018
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Instagram / Canal de divulgação
              </span>
              <input
                value={instagramOrChannel}
                onChange={(e) => setInstagramOrChannel(e.target.value)}
                placeholder="@seuinstagram ou site"
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Código do seu link (opcional)
              </span>
              <input
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="EX: FLOWIKMARIA"
                maxLength={24}
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
            </label>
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
                  <option value="phone">Tel</option>
                  <option value="random">Aleat.</option>
                </select>
              </label>
              <label className="col-span-3 block space-y-1.5">
                <span className="text-xs font-medium text-[var(--crm-text)]">Chave PIX</span>
                <input
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Chave PIX"
                  className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 py-2 text-sm text-[var(--crm-text)]"
                />
              </label>
            </div>
          </div>

          {/* Full LGPD & Legal Terms Box */}
          <div className="space-y-3 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--crm-text)]">
              <FileCheck2 className="w-4 h-4 text-[#2563EB]" />
              Termo de Adesão ao Programa de Associados & Conformidade LGPD ({data?.termsVersion})
            </div>
            <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 text-[11.5px] leading-relaxed text-[var(--crm-text-muted)] whitespace-pre-wrap">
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
                <strong>Li, compreendi e aceito integralmente</strong> o Termo de Adesão do Programa
                de Associados Flowik CRM (comissionamento em 2 níveis sobre vendas reais) e o
                tratamento dos meus dados conforme a <strong>LGPD (Lei nº 13.709/2018)</strong>.
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || !data?.eligible || !termsAccepted}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 text-white text-sm font-semibold px-6 py-3 transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Handshake className="w-4 h-4" />
              )}
              Assinar Termo e Ativar minha conta de Associado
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

  // --- ACTIVE ASSOCIATE DASHBOARD ---
  const profile = data.profile!
  const metrics = data.metrics!
  const tree = data.tree!
  const gamification = data.gamification!
  const commissions = data.commissions || []
  const payouts = data.payouts || []
  const rate1Pct = (profile.commissionRateBps / 100).toFixed(0)
  const rate2Pct = (profile.tier2CommissionRateBps / 100).toFixed(0)

  return (
    <div data-tour="associados-hub" className="p-5 sm:p-8 max-w-6xl mx-auto space-y-6">
      {/* Top Banner with Medal Progress & Flowy */}
      <div className="rounded-3xl border border-violet-500/25 bg-gradient-to-br from-blue-600/10 via-violet-600/10 to-emerald-500/10 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src="/images/flowy/flowy-success.png"
            alt="Flowy AI"
            className="w-20 h-20 object-contain shrink-0 hidden sm:block"
          />
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--crm-text)]">Programa de Associados</h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                {rate1Pct}% Direto · +{rate2Pct}% Rede
              </span>
              {gamification.currentMedal && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border"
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
            <p className="text-xs sm:text-sm text-[var(--crm-text-muted)]">
              {gamification.nextMedal
                ? `Você tem ${gamification.totalSales} venda(s) contabilizada(s). Faltam ${Math.max(
                    0,
                    gamification.nextMedal.minSales - gamification.totalSales
                  )} para alcançar ${gamification.nextMedal.label}!`
                : `Nível máximo atingido (${gamification.totalSales} vendas)!`}
            </p>
            <div className="max-w-md pt-1">
              <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#7C3AED] to-[#10B981] transition-all duration-500"
                  style={{ width: `${gamification.progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 flex flex-col gap-2 min-w-[280px]">
          <div className="flex items-center justify-between text-[11px] text-[var(--crm-text-muted)]">
            <span className="flex items-center gap-1 font-semibold">
              <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
              Seu link exclusivo (cookie 60 dias)
            </span>
            <span className="font-mono font-bold text-[var(--crm-text)]">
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
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Cliques', value: String(metrics.totalClicks), icon: MousePointerClick },
          { label: 'Cadastros', value: String(metrics.totalSignups), icon: UserPlus },
          {
            label: 'Vendas (N1 + N2)',
            value: String(metrics.totalSalesForRewards),
            icon: TrendingUp,
          },
          { label: 'Disponível', value: formatMoney(metrics.availableCents), icon: Wallet },
          { label: 'Pendente (14d)', value: formatMoney(metrics.pendingCents), icon: BadgeDollarSign },
          { label: 'Total Pago', value: formatMoney(metrics.paidOutCents), icon: Check },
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

      {/* 2-Level Affiliate Tree */}
      <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-violet-500" />
              Árvore de Associados (2 Níveis: {rate1Pct}% Direto + {rate2Pct}% Rede)
            </h2>
            <p className="text-xs text-[var(--crm-text-muted)]">
              Quando alguém cadastrado pelo seu link ativa o painel de Associado e faz vendas, você
              recebe +{rate2Pct}% automaticamente.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/10 border border-violet-500/25 px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">
            <Users className="w-3.5 h-3.5" />
            {tree.subAffiliatesCount} associado(s) na sua rede
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Nível 1 · Vendas Diretas ({rate1Pct}%)
              </p>
              <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
                {tree.tier1Sales} venda(s) confirmada(s) pelo seu link
              </p>
            </div>
            <p className="text-lg font-bold text-[var(--crm-text)]">
              {formatMoney(tree.tier1EarningsCents)}
            </p>
          </div>
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/[0.05] p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-violet-700 dark:text-violet-300">
                Nível 2 · Rede Indicada (+{rate2Pct}%)
              </p>
              <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
                {tree.tier2Sales} venda(s) gerada(s) pelos seus indicados
              </p>
            </div>
            <p className="text-lg font-bold text-[var(--crm-text)]">
              {formatMoney(tree.tier2EarningsCents)}
            </p>
          </div>
        </div>
      </div>

      {/* Gamification: Medals & Flowik Plaques */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
            <Medal className="w-4 h-4 text-amber-500" />
            Medalhas de Conquista
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {medals.map((m) => {
              const unlocked = gamification.totalSales >= m.minSales
              return (
                <div
                  key={m.slug}
                  className={`rounded-xl border p-3 space-y-1 ${
                    unlocked
                      ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                      : 'border-[var(--crm-border)] bg-[var(--crm-bg)] opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[var(--crm-text)]">{m.label}</span>
                    {unlocked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Award className="w-4 h-4" style={{ color: m.accent }} />
                    )}
                  </div>
                  <p className="text-[11px] font-semibold" style={{ color: m.accent }}>
                    {m.maxSales ? `${m.minSales} a ${m.maxSales} vendas` : `${m.minSales}+ vendas`}
                  </p>
                  <p className="text-[11px] text-[var(--crm-text-muted)] leading-snug">{m.perk}</p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-bold text-[var(--crm-text)] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-violet-500" />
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
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--crm-text)]">{p.title}</p>
                      <p className="text-[11px] text-[var(--crm-text-muted)]">{p.description}</p>
                    </div>
                    {claim ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[10.5px] font-bold capitalize">
                        {claim.status}
                      </span>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => setClaimingPlaque(p)}
                        className="shrink-0 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                      >
                        Resgatar Placa
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-semibold text-[var(--crm-text-muted)]">
                        {gamification.totalSales}/{p.requiredSales}
                      </span>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-violet-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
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
            Saque mínimo de R$ 50,00. Saldo liberado: {formatMoney(metrics.availableCents)}. Termo
            LGPD aceito ({profile.termsVersionAccepted || data.termsVersion}).
          </p>
        </form>
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--crm-text)]">Comissões</h2>
          {commissions.length === 0 ? (
            <p className="text-xs text-[var(--crm-text-muted)] py-6 text-center">
              Nenhuma comissão registrada ainda. Copie e compartilhe seu link exclusivo!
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
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            Number(c.tier ?? 1) === 2
                              ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {Number(c.tier ?? 1) === 2 ? 'Nível 2 · 5%' : 'Nível 1 · 20%'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{c.plan_slug || '-'}</td>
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

      {/* Claim Plaque Modal */}
      {claimingPlaque && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <form
            onSubmit={handleClaimPlaque}
            className="w-full max-w-md rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-[var(--crm-text)]">
              Solicitar envio — {claimingPlaque.title}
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
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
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
