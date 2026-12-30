import React, { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  BarChart3,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  Loader2,
  MousePointerClick,
  Pause,
  Play,
  RefreshCw,
  Target,
  X,
} from 'lucide-react'
import { FintechButton, FintechCard, StatusBadge } from '@/components/ui/fintech'
import type { MetaAdCatalogItem } from './types'

interface OfferOption {
  id: string
  nome: string
  dominio: string | null
}

interface SessionAttrRow {
  ad_id: string | null
  converted_at: string | null
  lead_nome: string | null
  lead_telefone: string | null
}

interface MetaAdsManagerTabProps {
  orgId: string
  connected: boolean
  tokenExpired?: boolean
  catalogAds: MetaAdCatalogItem[]
  offers: OfferOption[]
  sessions: SessionAttrRow[]
  syncingAds: boolean
  onSyncAds: () => void
  onRefreshAds: () => void
  onConnectMeta: () => void
}

function formatBrl(v: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)
}

export function MetaAdsManagerTab({
  orgId,
  connected,
  tokenExpired,
  catalogAds,
  offers,
  sessions,
  syncingAds,
  onSyncAds,
  onRefreshAds,
  onConnectMeta,
}: MetaAdsManagerTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'linked'>('all')
  const [busyAdId, setBusyAdId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [editingAd, setEditingAd] = useState<MetaAdCatalogItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'PAUSED'>('ACTIVE')
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [editDestUrl, setEditDestUrl] = useState('')
  const [editOfferId, setEditOfferId] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const attributionByAdId = useMemo(() => {
    const map = new Map<string, { visits: number; leads: number; conversions: number }>()
    for (const s of sessions) {
      if (!s.ad_id) continue
      const key = String(s.ad_id)
      const cur = map.get(key) || { visits: 0, leads: 0, conversions: 0 }
      cur.visits += 1
      if (s.lead_telefone || s.lead_nome) cur.leads += 1
      if (s.converted_at) cur.conversions += 1
      map.set(key, cur)
    }
    return map
  }, [sessions])

  const filteredAds = useMemo(() => {
    return catalogAds.filter((ad) => {
      const st = String(ad.ad_status || '').toUpperCase()
      const linked = Boolean((ad as unknown as { offer_id?: string | null }).offer_id)
      if (statusFilter === 'active') return st === 'ACTIVE'
      if (statusFilter === 'paused') return st !== 'ACTIVE'
      if (statusFilter === 'linked') return linked
      return true
    })
  }, [catalogAds, statusFilter])

  const patchAd = async (
    adId: string,
    payload: {
      adName?: string
      status?: 'ACTIVE' | 'PAUSED'
      creativeTitle?: string | null
      creativeBody?: string | null
      destinationUrl?: string | null
      offerId?: string | null
    }
  ) => {
    if (!orgId) return null
    setBusyAdId(adId)
    try {
      const res = await fetch('/api/integrations/meta-ads', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': orgId,
        },
        body: JSON.stringify({
          action: 'update_ad',
          adId,
          ...payload,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        metaNote?: string
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Falha ao atualizar anúncio.')
        return null
      }
      toast.success(json.metaNote || 'Anúncio atualizado!')
      onRefreshAds()
      return json
    } finally {
      setBusyAdId(null)
    }
  }

  const openEditor = (ad: MetaAdCatalogItem) => {
    const ext = ad as unknown as { offer_id?: string | null }
    setEditingAd(ad)
    setEditName(ad.ad_name || '')
    setEditStatus(String(ad.ad_status || '').toUpperCase() === 'ACTIVE' ? 'ACTIVE' : 'PAUSED')
    setEditTitle(ad.creative_title || '')
    setEditBody(ad.creative_body || '')
    setEditDestUrl(ad.destination_url || '')
    setEditOfferId(ext.offer_id || '')
  }

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingAd) return
    setSavingEdit(true)
    try {
      const res = await patchAd(editingAd.ad_id, {
        adName: editName.trim() || editingAd.ad_name,
        status: editStatus,
        creativeTitle: editTitle.trim() || null,
        creativeBody: editBody.trim() || null,
        destinationUrl: editDestUrl.trim() || null,
        offerId: editOfferId || null,
      })
      if (res) setEditingAd(null)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleCopyTracking = (adId: string, url: string) => {
    navigator.clipboard?.writeText(url)
    setCopiedId(adId)
    toast.success('Link rastreado copiado!')
    window.setTimeout(() => setCopiedId((p) => (p === adId ? null : p)), 1800)
  }

  if (!connected || tokenExpired) {
    return (
      <FintechCard className="p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center mx-auto">
          <BarChart3 className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[var(--crm-text)]">
            {tokenExpired ? 'Reconecte sua conta Meta Ads' : 'Conecte o Meta Ads para puxar seus anúncios'}
          </h3>
          <p className="text-xs text-[var(--crm-text-muted)]">
            Seus anúncios ativos e pausados aparecem aqui em cards para você editar status, copy, link de destino e conectar direto ao funil em tempo real.
          </p>
        </div>
        <FintechButton variant="primary" onClick={onConnectMeta}>
          <ExternalLink className="w-4 h-4" />
          <span>{tokenExpired ? 'Reconectar Meta Ads' : 'Conectar Meta Ads'}</span>
        </FintechButton>
      </FintechCard>
    )
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-4 py-2.5 text-[11.5px] text-[var(--crm-text-muted)] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Aviso Meta Ads:</strong> acessamos métricas e criativos autorizados via Meta Marketing API apenas para exibição e atribuição no seu workspace. Você pode revogar o acesso a qualquer momento em{' '}
          <a href="https://www.facebook.com/settings?tab=business_tools" target="_blank" rel="noopener noreferrer" className="underline hover:text-[var(--crm-text)]">
            Integrações Comerciais da Meta
          </a>.
        </span>
        <a href="/privacy#meta-politicas" target="_blank" rel="noopener noreferrer" className="underline text-[var(--crm-text)] shrink-0">
          Política de Dados Meta
        </a>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `Todos (${catalogAds.length})`],
              [
                'active',
                `Ativos (${catalogAds.filter((a) => String(a.ad_status).toUpperCase() === 'ACTIVE').length})`,
              ],
              [
                'paused',
                `Pausados (${catalogAds.filter((a) => String(a.ad_status).toUpperCase() !== 'ACTIVE').length})`,
              ],
              [
                'linked',
                `Vinculados ao funil (${
                  catalogAds.filter((a) => Boolean((a as unknown as { offer_id?: string | null }).offer_id)).length
                })`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                statusFilter === id
                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                  : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <FintechButton variant="secondary" size="sm" loading={syncingAds} onClick={onSyncAds}>
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Puxar anúncios da Meta</span>
        </FintechButton>
      </div>

      {filteredAds.length === 0 ? (
        <FintechCard className="p-8 text-center space-y-2">
          <Target className="w-8 h-8 mx-auto text-[var(--crm-text-subtle)] opacity-60" />
          <p className="text-[13.5px] font-medium text-[var(--crm-text)]">
            Nenhum anúncio encontrado neste filtro
          </p>
          <p className="text-[12px] text-[var(--crm-text-muted)]">
            Clique em <strong>Puxar anúncios da Meta</strong> para sincronizar seus criativos ativos e pausados.
          </p>
        </FintechCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredAds.map((ad) => {
            const ext = ad as unknown as {
              offer_id?: string | null
              tracking_url?: string | null
              insights?: {
                spend?: number
                impressions?: number
                clicks?: number
                ctr?: number
                cpc?: number
              } | null
            }
            const isActive = String(ad.ad_status || '').toUpperCase() === 'ACTIVE'
            const ins = ext.insights || {}
            const attr = attributionByAdId.get(ad.ad_id) || { visits: 0, leads: 0, conversions: 0 }
            const busy = busyAdId === ad.ad_id
            const linkedOffer = offers.find((o) => o.id === ext.offer_id) || null

            return (
              <FintechCard key={ad.ad_id} className="p-4 flex flex-col gap-3.5">
                {/* Header & Creative Preview */}
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[var(--crm-border)] bg-[var(--crm-surface-2)] shrink-0 flex items-center justify-center">
                    {ad.creative_thumbnail_url ? (
                      <img
                        src={ad.creative_thumbnail_url}
                        alt={ad.ad_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BarChart3 className="w-6 h-6 text-[#1877F2]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge tone={isActive ? 'success' : 'neutral'} dot>
                        {isActive ? 'Ativo' : 'Pausado'}
                      </StatusBadge>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void patchAd(ad.ad_id, { status: isActive ? 'PAUSED' : 'ACTIVE' })
                        }
                        title={isActive ? 'Pausar anúncio' : 'Ativar anúncio'}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:border-[var(--crm-accent)] px-2 py-1 text-[11px] font-medium text-[var(--crm-text)] cursor-pointer disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isActive ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        {isActive ? 'Pausar' : 'Ativar'}
                      </button>
                    </div>
                    <h4 className="text-[13.5px] font-semibold text-[var(--crm-text)] truncate">
                      {ad.ad_name}
                    </h4>
                    <p className="text-[11px] text-[var(--crm-text-muted)] truncate">
                      {[ad.campaign_name, ad.adset_name].filter(Boolean).join(' / ') || `ID: ${ad.ad_id}`}
                    </p>
                  </div>
                </div>

                {/* Copy Preview */}
                {(ad.creative_title || ad.creative_body) && (
                  <div className="rounded-xl bg-[var(--crm-surface-2)]/70 border border-[var(--crm-border)] p-3 space-y-1 text-[12px]">
                    {ad.creative_title && (
                      <p className="font-semibold text-[var(--crm-text)] line-clamp-1">
                        {ad.creative_title}
                      </p>
                    )}
                    {ad.creative_body && (
                      <p className="text-[var(--crm-text-muted)] line-clamp-2">{ad.creative_body}</p>
                    )}
                  </div>
                )}

                {/* Meta Metrics + Live Funnel Attribution */}
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg bg-[var(--crm-surface-2)] py-2 px-1">
                    <p className="text-[10px] text-[var(--crm-text-muted)]">Gasto</p>
                    <p className="text-[11.5px] font-bold tabular-nums text-[var(--crm-text)]">
                      {formatBrl(Number(ins.spend || 0))}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--crm-surface-2)] py-2 px-1">
                    <p className="text-[10px] text-[var(--crm-text-muted)]">Cliques</p>
                    <p className="text-[11.5px] font-bold tabular-nums text-[var(--crm-text)]">
                      {Number(ins.clicks || 0)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--crm-surface-2)] py-2 px-1">
                    <p className="text-[10px] text-[var(--crm-text-muted)]">CTR</p>
                    <p className="text-[11.5px] font-bold tabular-nums text-[var(--crm-text)]">
                      {Number(ins.ctr || 0).toFixed(2)}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--crm-accent-soft)] py-2 px-1">
                    <p className="text-[10px] text-[var(--crm-accent)]">Funil</p>
                    <p className="text-[11.5px] font-bold tabular-nums text-[var(--crm-accent)]">
                      {attr.visits}v / {attr.conversions}c
                    </p>
                  </div>
                </div>

                {/* Real-time Funnel Link Selector */}
                <div className="space-y-1.5 pt-2 border-t border-[var(--crm-border)]">
                  <label className="text-[11px] font-medium text-[var(--crm-text-muted)] flex items-center gap-1">
                    <Link2 className="w-3 h-3" />
                    Conectar ao funil em tempo real
                  </label>
                  <select
                    disabled={busy}
                    value={ext.offer_id || ''}
                    onChange={(e) =>
                      void patchAd(ad.ad_id, { offerId: e.target.value || null })
                    }
                    className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-bg)] px-2.5 text-[12px] text-[var(--crm-text)]"
                  >
                    <option value="">Sem funil vinculado</option>
                    {offers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center gap-2 mt-auto">
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    onClick={() => openEditor(ad)}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Editar anúncio</span>
                  </FintechButton>
                  {(ext.tracking_url || ad.destination_url) && (
                    <FintechButton
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        handleCopyTracking(ad.ad_id, ext.tracking_url || ad.destination_url || '')
                      }
                      title="Copiar URL rastreada com UTMs"
                    >
                      {copiedId === ad.ad_id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </FintechButton>
                  )}
                </div>

                {linkedOffer && (
                  <p className="text-[10.5px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <MousePointerClick className="w-3 h-3" />
                    Rastreando direto em: {linkedOffer.nome}
                  </p>
                )}
              </FintechCard>
            )
          })}
        </div>
      )}

      {/* Edit Ad Modal */}
      {editingAd && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setEditingAd(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSaveEditor(e)}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-[var(--crm-text)]">
                  Editar anúncio Meta Ads
                </h3>
                <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                  ID: {editingAd.ad_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAd(null)}
                className="p-1 text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 space-y-1 block">
                <span className="text-xs font-medium text-[var(--crm-text)]">Nome do anúncio</span>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-xs font-medium text-[var(--crm-text)]">Status</span>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'PAUSED')}
                  className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-2.5 text-xs text-[var(--crm-text)]"
                >
                  <option value="ACTIVE">Ativo</option>
                  <option value="PAUSED">Pausado</option>
                </select>
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-[var(--crm-text)]">Título do criativo</span>
              <input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Ex.: Automatize seu atendimento 24h"
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-[var(--crm-text)]">Texto principal (copy)</span>
              <textarea
                rows={4}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                placeholder="Escreva a copy principal do anúncio..."
                className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] p-3 text-xs text-[var(--crm-text)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-[var(--crm-text)]">URL de destino</span>
              <input
                type="url"
                value={editDestUrl}
                onChange={(e) => setEditDestUrl(e.target.value)}
                placeholder="https://seusite.com/oferta"
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              />
            </label>

            <label className="space-y-1 block">
              <span className="text-xs font-medium text-[var(--crm-text)]">
                Funil / Oferta vinculada (tempo real)
              </span>
              <select
                value={editOfferId}
                onChange={(e) => setEditOfferId(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] px-3 text-xs text-[var(--crm-text)]"
              >
                <option value="">Sem funil vinculado</option>
                {offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--crm-border)]">
              <FintechButton variant="secondary" type="button" onClick={() => setEditingAd(null)}>
                Cancelar
              </FintechButton>
              <FintechButton variant="primary" type="submit" loading={savingEdit}>
                Salvar alterações
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
