import React, { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  ExternalLink,
  Handshake,
  Loader2,
  Package,
  Paperclip,
  Plus,
  RefreshCw,
  Trophy,
  Upload,
  Wallet,
} from 'lucide-react'

interface AdminPayoutRow {
  id: string
  affiliate_id: string
  affiliate_name: string
  affiliate_code: string
  affiliate_whatsapp: string
  affiliate_document: string
  amount_cents: number
  currency: string
  pix_key: string
  pix_key_type: string
  status: 'requested' | 'processing' | 'paid' | 'rejected'
  requested_at: string
  paid_at: string | null
  notes: string | null
  receipt_url: string | null
  receipt_name: string | null
  receipt_signed_url: string | null
}

interface AdminPlaqueRow {
  id: string
  affiliate_id: string
  affiliate_name: string
  affiliate_code: string
  affiliate_whatsapp: string
  milestone_slug: 'plaque_25' | 'plaque_50' | 'plaque_100'
  recipient_name: string
  shipping_address: string
  status: 'requested' | 'in_production' | 'shipped' | 'delivered'
  tracking_code: string | null
  total_sales: number
  created_at: string
}

interface AdminAffiliateRow {
  id: string
  referral_code: string
  full_name: string | null
  whatsapp: string | null
  shipping_address: string | null
  total_sales: number
  total_commission_cents: number
}

interface AdminAffiliatesResponse {
  payouts: AdminPayoutRow[]
  plaques: AdminPlaqueRow[]
  affiliates: AdminAffiliateRow[]
  summary: {
    totalAffiliates: number
    pendingPayoutsCount: number
    pendingPayoutsCents: number
    openPlaquesCount: number
  }
}

const PLAQUE_LABELS: Record<string, string> = {
  plaque_25: 'Placa Silver (25 vendas)',
  plaque_50: 'Placa Gold (50 vendas)',
  plaque_100: 'Placa Black Diamond (100 vendas)',
}

function formatMoney(cents: number, currency = 'brl'): string {
  return new Intl.NumberFormat(currency.toUpperCase() === 'USD' ? 'en-US' : 'pt-BR', {
    style: 'currency',
    currency: currency.toUpperCase() === 'USD' ? 'USD' : 'BRL',
  }).format((cents || 0) / 100)
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'))
    reader.readAsDataURL(file)
  })
}

export function AdminAffiliatesPanel() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AdminAffiliatesResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [subTab, setSubTab] = useState<'payouts' | 'plaques' | 'affiliates'>('payouts')
  const [savingId, setSavingId] = useState<string | null>(null)

  // Per-payout draft state
  const [payoutEdits, setPayoutEdits] = useState<
    Record<
      string,
      {
        status: AdminPayoutRow['status']
        notes: string
        file: File | null
      }
    >
  >({})

  // Per-plaque draft state
  const [plaqueEdits, setPlaqueEdits] = useState<
    Record<
      string,
      {
        status: AdminPlaqueRow['status']
        trackingCode: string
        shippingAddress: string
      }
    >
  >({})

  // Manual plaque creation form for Super Admin
  const [newPlaqueAffiliateId, setNewPlaqueAffiliateId] = useState('')
  const [newPlaqueMilestone, setNewPlaqueMilestone] = useState<
    'plaque_25' | 'plaque_50' | 'plaque_100'
  >('plaque_25')
  const [newPlaqueStatus, setNewPlaqueStatus] = useState<AdminPlaqueRow['status']>('in_production')
  const [newPlaqueTracking, setNewPlaqueTracking] = useState('')
  const [creatingPlaque, setCreatingPlaque] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/affiliates', {
        credentials: 'include',
        cache: 'no-store',
      })
      const json = (await res.json().catch(() => ({}))) as AdminAffiliatesResponse & {
        error?: string
      }
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao carregar dados de associados.')
      }
      setData(json)

      const pMap: typeof payoutEdits = {}
      for (const p of json.payouts || []) {
        pMap[p.id] = {
          status: p.status,
          notes: p.notes || '',
          file: null,
        }
      }
      setPayoutEdits(pMap)

      const plMap: typeof plaqueEdits = {}
      for (const pl of json.plaques || []) {
        plMap[pl.id] = {
          status: pl.status,
          trackingCode: pl.tracking_code || '',
          shippingAddress: pl.shipping_address || '',
        }
      }
      setPlaqueEdits(plMap)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const handleSavePayout = async (payoutId: string) => {
    const edit = payoutEdits[payoutId]
    if (!edit) return
    setSavingId(payoutId)
    try {
      let receiptBase64: string | undefined
      let receiptName: string | undefined
      let receiptMime: string | undefined

      if (edit.file) {
        if (edit.file.size > 5 * 1024 * 1024) {
          toast.error('O comprovante deve ter no máximo 5 MB.')
          return
        }
        receiptBase64 = await readFileAsDataUrl(edit.file)
        receiptName = edit.file.name
        receiptMime = edit.file.type
      }

      const res = await fetch('/api/admin/affiliates', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'payout',
          payoutId,
          status: edit.status,
          notes: edit.notes,
          receiptBase64,
          receiptName,
          receiptMime,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao atualizar saque.')
        return
      }
      toast.success(
        edit.file ? 'Saque atualizado e comprovante anexado!' : 'Status do saque atualizado!'
      )
      await load()
    } finally {
      setSavingId(null)
    }
  }

  const handleSavePlaque = async (claimId: string) => {
    const edit = plaqueEdits[claimId]
    if (!edit) return
    setSavingId(claimId)
    try {
      const res = await fetch('/api/admin/affiliates', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'plaque',
          claimId,
          status: edit.status,
          trackingCode: edit.trackingCode,
          shippingAddress: edit.shippingAddress,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao atualizar placa.')
        return
      }
      toast.success('Status e rastreio da placa atualizados!')
      await load()
    } finally {
      setSavingId(null)
    }
  }

  const handleCreatePlaque = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPlaqueAffiliateId) {
      toast.error('Selecione o associado.')
      return
    }
    setCreatingPlaque(true)
    try {
      const res = await fetch('/api/admin/affiliates', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'plaque',
          affiliateId: newPlaqueAffiliateId,
          milestoneSlug: newPlaqueMilestone,
          status: newPlaqueStatus,
          trackingCode: newPlaqueTracking.trim() || null,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao registrar placa.')
        return
      }
      toast.success('Rastreio de placa registrado!')
      setNewPlaqueTracking('')
      await load()
    } finally {
      setCreatingPlaque(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-[var(--crm-text-muted)] p-6">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Carregando saques e placas de associados...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-300">
        {error}
      </div>
    )
  }

  const summary = data?.summary || {
    totalAffiliates: 0,
    pendingPayoutsCount: 0,
    pendingPayoutsCents: 0,
    openPlaquesCount: 0,
  }
  const payouts = data?.payouts || []
  const plaques = data?.plaques || []
  const affiliates = data?.affiliates || []

  return (
    <div className="space-y-5">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
          <p className="text-[11px] text-[var(--crm-text-muted)] flex items-center gap-1.5">
            <Handshake className="w-3.5 h-3.5 text-[#2563EB]" />
            Associados ativos
          </p>
          <p className="text-xl font-bold text-[var(--crm-text)] mt-1 tabular-nums">
            {summary.totalAffiliates}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
          <p className="text-[11px] text-[var(--crm-text-muted)] flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-500" />
            Saques pendentes
          </p>
          <p className="text-xl font-bold text-[var(--crm-text)] mt-1 tabular-nums">
            {summary.pendingPayoutsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
          <p className="text-[11px] text-[var(--crm-text-muted)]">Volume pendente (PIX)</p>
          <p className="text-xl font-bold text-emerald-500 mt-1 tabular-nums">
            {formatMoney(summary.pendingPayoutsCents)}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
          <p className="text-[11px] text-[var(--crm-text-muted)] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-violet-500" />
            Placas em andamento
          </p>
          <p className="text-xl font-bold text-[var(--crm-text)] mt-1 tabular-nums">
            {summary.openPlaquesCount}
          </p>
        </div>
      </div>

      {/* Subtabs + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('payouts')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              subTab === 'payouts'
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
            }`}
          >
            Solicitações de Saque ({payouts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('plaques')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              subTab === 'plaques'
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
            }`}
          >
            Rastreio de Placas ({plaques.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('affiliates')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer border transition-colors ${
              subTab === 'affiliates'
                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
            }`}
          >
            Associados & Endereços ({affiliates.length})
          </button>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-text)] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Atualizar
        </button>
      </div>

      {subTab === 'payouts' ? (
        payouts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-10 text-center space-y-1.5">
            <Wallet className="w-8 h-8 text-[var(--crm-text-subtle)] mx-auto" />
            <p className="text-sm font-semibold text-[var(--crm-text)]">
              Nenhuma solicitação de saque ainda
            </p>
            <p className="text-xs text-[var(--crm-text-muted)]">
              Quando um associado solicitar saque via PIX, ele aparecerá aqui para aprovação e anexo
              do comprovante.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {payouts.map((p) => {
              const edit = payoutEdits[p.id] || {
                status: p.status,
                notes: p.notes || '',
                file: null,
              }
              return (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--crm-text)]">
                          {p.affiliate_name}
                        </span>
                        <span className="font-mono text-[11px] rounded bg-[var(--crm-surface-2)] px-2 py-0.5 text-[var(--crm-text-muted)]">
                          {p.affiliate_code}
                        </span>
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatMoney(p.amount_cents, p.currency)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--crm-text-muted)]">
                        PIX ({p.pix_key_type}): <strong className="text-[var(--crm-text)]">{p.pix_key}</strong>
                        {p.affiliate_document ? ` · Doc: ${p.affiliate_document}` : ''}
                        {p.affiliate_whatsapp ? ` · WA: ${p.affiliate_whatsapp}` : ''}
                      </p>
                      <p className="text-[11px] text-[var(--crm-text-subtle)]">
                        Solicitado em {new Date(p.requested_at).toLocaleString('pt-BR')}
                        {p.paid_at ? ` · Pago em ${new Date(p.paid_at).toLocaleString('pt-BR')}` : ''}
                      </p>
                    </div>

                    {p.receipt_signed_url && (
                      <a
                        href={p.receipt_signed_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        {p.receipt_name || 'Comprovante anexado'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center pt-1">
                    <select
                      value={edit.status}
                      onChange={(e) =>
                        setPayoutEdits((prev) => ({
                          ...prev,
                          [p.id]: {
                            ...edit,
                            status: e.target.value as AdminPayoutRow['status'],
                          },
                        }))
                      }
                      className="md:col-span-3 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 text-xs text-[var(--crm-text)]"
                    >
                      <option value="requested">Solicitado</option>
                      <option value="processing">Em análise / processamento</option>
                      <option value="paid">Pago</option>
                      <option value="rejected">Recusado</option>
                    </select>

                    <input
                      value={edit.notes}
                      onChange={(e) =>
                        setPayoutEdits((prev) => ({
                          ...prev,
                          [p.id]: { ...edit, notes: e.target.value },
                        }))
                      }
                      placeholder="Observação / ID transação PIX..."
                      className="md:col-span-4 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-xs text-[var(--crm-text)]"
                    />

                    <label className="md:col-span-3 h-9 rounded-lg border border-dashed border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] px-3 flex items-center gap-2 text-xs text-[var(--crm-text-muted)] cursor-pointer hover:text-[var(--crm-text)] overflow-hidden">
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {edit.file ? edit.file.name : 'Anexar comprovante (PDF/IMG)'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null
                          setPayoutEdits((prev) => ({
                            ...prev,
                            [p.id]: { ...edit, file },
                          }))
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      disabled={savingId === p.id}
                      onClick={() => void handleSavePayout(p.id)}
                      className="md:col-span-2 h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {savingId === p.id ? 'Salvando...' : 'Salvar'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Manual Plaque Tracker Creation */}
          <form
            onSubmit={handleCreatePlaque}
            className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
          >
            <h3 className="text-xs font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
              Registrar ou atualizar placa de um associado
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                required
                value={newPlaqueAffiliateId}
                onChange={(e) => setNewPlaqueAffiliateId(e.target.value)}
                className="h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 text-xs text-[var(--crm-text)]"
              >
                <option value="">Selecionar associado...</option>
                {affiliates.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name || a.referral_code} ({a.total_sales} vendas)
                  </option>
                ))}
              </select>

              <select
                value={newPlaqueMilestone}
                onChange={(e) =>
                  setNewPlaqueMilestone(
                    e.target.value as 'plaque_25' | 'plaque_50' | 'plaque_100'
                  )
                }
                className="h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 text-xs text-[var(--crm-text)]"
              >
                <option value="plaque_25">Placa Silver (25 vendas)</option>
                <option value="plaque_50">Placa Gold (50 vendas)</option>
                <option value="plaque_100">Placa Black Diamond (100 vendas)</option>
              </select>

              <select
                value={newPlaqueStatus}
                onChange={(e) => setNewPlaqueStatus(e.target.value as AdminPlaqueRow['status'])}
                className="h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 text-xs text-[var(--crm-text)]"
              >
                <option value="requested">Solicitada</option>
                <option value="in_production">Em produção</option>
                <option value="shipped">Enviada</option>
                <option value="delivered">Entregue</option>
              </select>

              <input
                value={newPlaqueTracking}
                onChange={(e) => setNewPlaqueTracking(e.target.value)}
                placeholder="Código de rastreio (opcional)"
                className="h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-xs text-[var(--crm-text)]"
              />

              <button
                type="submit"
                disabled={creatingPlaque}
                className="h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingPlaque ? 'Salvando...' : 'Registrar placa'}
              </button>
            </div>
          </form>

          {plaques.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-10 text-center space-y-1.5">
              <Package className="w-8 h-8 text-[var(--crm-text-subtle)] mx-auto" />
              <p className="text-sm font-semibold text-[var(--crm-text)]">
                Nenhuma placa registrada ainda
              </p>
              <p className="text-xs text-[var(--crm-text-muted)]">
                Pedidos de placas solicitados por associados ou criados acima aparecem aqui com
                status de produção e código de rastreio.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {plaques.map((pl) => {
                const edit = plaqueEdits[pl.id] || {
                  status: pl.status,
                  trackingCode: pl.tracking_code || '',
                  shippingAddress: pl.shipping_address || '',
                }
                return (
                  <div
                    key={pl.id}
                    className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--crm-text)]">
                            {pl.affiliate_name}
                          </span>
                          <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                            {PLAQUE_LABELS[pl.milestone_slug] || pl.milestone_slug}
                          </span>
                          <span className="text-xs text-[var(--crm-text-muted)]">
                            {pl.total_sales} vendas
                          </span>
                        </div>
                        <p className="text-xs text-[var(--crm-text-muted)] mt-0.5">
                          Destinatário: {pl.recipient_name} · Endereço: {pl.shipping_address}
                        </p>
                      </div>
                      <span className="text-[11px] text-[var(--crm-text-subtle)]">
                        {new Date(pl.created_at).toLocaleDateString('pt-BR')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                      <select
                        value={edit.status}
                        onChange={(e) =>
                          setPlaqueEdits((prev) => ({
                            ...prev,
                            [pl.id]: {
                              ...edit,
                              status: e.target.value as AdminPlaqueRow['status'],
                            },
                          }))
                        }
                        className="md:col-span-3 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 text-xs text-[var(--crm-text)]"
                      >
                        <option value="requested">Solicitada</option>
                        <option value="in_production">Em produção</option>
                        <option value="shipped">Enviada (em trânsito)</option>
                        <option value="delivered">Entregue</option>
                      </select>

                      <input
                        value={edit.trackingCode}
                        onChange={(e) =>
                          setPlaqueEdits((prev) => ({
                            ...prev,
                            [pl.id]: { ...edit, trackingCode: e.target.value },
                          }))
                        }
                        placeholder="Código de rastreio (ex.: BR123456789)"
                        className="md:col-span-4 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-xs font-mono text-[var(--crm-text)]"
                      />

                      <input
                        value={edit.shippingAddress}
                        onChange={(e) =>
                          setPlaqueEdits((prev) => ({
                            ...prev,
                            [pl.id]: { ...edit, shippingAddress: e.target.value },
                          }))
                        }
                        placeholder="Endereço de entrega"
                        className="md:col-span-3 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-xs text-[var(--crm-text)]"
                      />

                      <button
                        type="button"
                        disabled={savingId === pl.id}
                        onClick={() => void handleSavePlaque(pl.id)}
                        className="md:col-span-2 h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {savingId === pl.id ? 'Salvando...' : 'Atualizar'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'affiliates' && (
        <div className="space-y-3">
          {affiliates.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-10 text-center text-xs text-[var(--crm-text-muted)]">
              Nenhum associado cadastrado ainda.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {affiliates.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--crm-text)] truncate">
                        {a.full_name || a.referral_code}
                      </p>
                      <p className="text-[11px] font-mono text-[var(--crm-text-muted)]">
                        Código: {a.referral_code} · WhatsApp: {a.whatsapp || 'Não informado'}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300 tabular-nums">
                      {a.total_sales} vendas
                    </span>
                  </div>

                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3 text-xs space-y-1">
                    <p className="font-semibold text-[var(--crm-text)]">
                      Endereço para envio da placa:
                    </p>
                    <p className="text-[var(--crm-text-muted)] break-words">
                      {a.shipping_address || 'Ainda não preenchido pelo associado.'}
                    </p>
                    {a.shipping_address && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(a.shipping_address || '')
                          toast.success('Endereço copiado!')
                        }}
                        className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Copiar endereço
                      </button>
                    )}
                  </div>

                  <p className="text-[11.5px] text-[var(--crm-text-muted)] tabular-nums">
                    Comissão total gerada:{' '}
                    <strong className="text-[var(--crm-text)]">
                      {formatMoney(a.total_commission_cents)}
                    </strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
