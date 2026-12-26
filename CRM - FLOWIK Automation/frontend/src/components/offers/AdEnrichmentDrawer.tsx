import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Info,
  Layers,
  MapPin,
  MousePointerClick,
  Sparkles,
  Tag,
  Target,
  Users,
  X,
} from 'lucide-react'
import { StatusBadge } from '@/components/ui/fintech'
import { formatAdMoney, type MetaAdCatalogItem } from './types'

interface AdEnrichmentDrawerProps {
  ad: MetaAdCatalogItem | null
  currency?: string
  funnelStats: {
    sessions: number
    liveVisitors: number
    conversions: number
  }
  onClose: () => void
}

function PillList({
  items,
  emptyLabel,
  tone = 'neutral',
}: {
  items: string[]
  emptyLabel: string
  tone?: 'neutral' | 'accent'
}) {
  if (!items || items.length === 0) {
    return <p className="text-[12px] text-[var(--crm-text-subtle)]">{emptyLabel}</p>
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${
            tone === 'accent'
              ? 'border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/10 text-[var(--crm-accent)]'
              : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]'
          }`}
        >
          {item}
        </span>
      ))}
    </div>
  )
}

export function AdEnrichmentDrawer({
  ad,
  currency = 'BRL',
  funnelStats,
  onClose,
}: AdEnrichmentDrawerProps) {
  const insights = useMemo(() => {
    if (!ad) return []
    const list: Array<{
      id: string
      area: string
      severity: 'warning' | 'positive' | 'info'
      title: string
      description: string
    }> = []

    const utms = ad.utm_params || {}
    const hasUtms = Boolean(utms.utm_campaign || utms.ad_id || utms.campaign_id)
    const adInsights = ad.insights || {}
    const targeting = ad.targeting || {}

    if (!hasUtms && ad.destination_url) {
      list.push({
        id: 'missing-utms',
        area: 'Rastreamento',
        severity: 'warning',
        title: 'Parâmetros UTM ausentes neste anúncio',
        description:
          'Adicione utm_campaign, campaign_id={{campaign.id}} e ad_id={{ad.id}} na Meta para atribuir cada sessão e venda automaticamente.',
      })
    }

    if ((adInsights.impressions || 0) >= 500 && (adInsights.ctr || 0) < 1.0) {
      list.push({
        id: 'low-ctr',
        area: 'Criativo',
        severity: 'warning',
        title: `CTR abaixo de 1% (${(adInsights.ctr || 0).toFixed(2)}%)`,
        description:
          'Teste um novo gancho visual ou headline diretamente voltada à dor principal deste público.',
      })
    } else if ((adInsights.impressions || 0) >= 500 && (adInsights.ctr || 0) >= 2.0) {
      list.push({
        id: 'high-ctr',
        area: 'Criativo',
        severity: 'positive',
        title: `CTR forte (${(adInsights.ctr || 0).toFixed(2)}%)`,
        description:
          'O anúncio está gerando ótima atração. Vale testar escala gradual ou duplicação para público semelhante (Lookalike).',
      })
    }

    if ((adInsights.clicks || 0) >= 30 && funnelStats.sessions === 0) {
      list.push({
        id: 'clicks-gap',
        area: 'Rastreamento',
        severity: 'warning',
        title: 'Cliques sem sessões no CRM',
        description: `Foram registrados ${adInsights.clicks} cliques na Meta, mas 0 sessões chegaram ao funil. Valide a instalação do Pixel Flowik na página de destino.`,
      })
    }

    if (funnelStats.sessions >= 15 && funnelStats.conversions === 0) {
      list.push({
        id: 'zero-conv',
        area: 'Copy & Oferta',
        severity: 'warning',
        title: 'Tráfego chega sem conversão',
        description: `Com ${funnelStats.sessions} visitantes reais e 0 conversões, revise o alinhamento (message match) entre a promessa do anúncio e o topo da página.`,
      })
    }

    if (
      ad.creative_title &&
      ad.page_meta_tags?.title &&
      !ad.page_meta_tags.title.toLowerCase().includes(ad.creative_title.toLowerCase().slice(0, 12))
    ) {
      list.push({
        id: 'message-match',
        area: 'Copy',
        severity: 'info',
        title: 'Oportunidade de Message Match',
        description: `Título do anúncio ("${ad.creative_title.slice(0, 46)}") difere da tag <title> da página ("${ad.page_meta_tags.title.slice(0, 46)}").`,
      })
    }

    if (
      (targeting.interests?.length || 0) === 0 &&
      (targeting.customAudiences?.length || 0) === 0 &&
      (targeting.lookalikeAudiences?.length || 0) === 0
    ) {
      list.push({
        id: 'broad',
        area: 'Segmentação',
        severity: 'info',
        title: 'Segmentação aberta (Advantage+)',
        description:
          'Sem interesses ou públicos personalizados explícitos. Use uma copy mais específica para filtrar curiosos e atrair compradores.',
      })
    }

    return list
  }, [ad, funnelStats])

  const targeting = ad?.targeting || {}
  const adInsights = ad?.insights || {}
  const utmEntries = Object.entries(ad?.utm_params || {})
  const cpa =
    funnelStats.conversions > 0 && (adInsights.spend || 0) > 0
      ? (adInsights.spend || 0) / funnelStats.conversions
      : null

  return (
    <AnimatePresence>
      {ad && (
        <motion.div
          key="ad-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
        >
          <motion.aside
            key="ad-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhes do anúncio ${ad.ad_name}`}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[560px] h-full bg-[var(--crm-surface)] border-l border-[var(--crm-border)] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--crm-border)] flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusBadge tone={ad.ad_status === 'ACTIVE' ? 'success' : 'neutral'} dot={ad.ad_status === 'ACTIVE'}>
                    {ad.ad_status === 'ACTIVE' ? 'Ativo' : ad.ad_status}
                  </StatusBadge>
                  {funnelStats.liveVisitors > 0 && (
                    <StatusBadge tone="success" dot>
                      {funnelStats.liveVisitors} ao vivo agora
                    </StatusBadge>
                  )}
                </div>
                <h2 className="text-[17px] font-semibold text-[var(--crm-text)] truncate">
                  {ad.ad_name}
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                  {ad.campaign_name} · {ad.adset_name}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar detalhes"
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* Performance Cross-Metric Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">Investimento</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                    {formatAdMoney(adInsights.spend || 0, currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">Cliques / CTR</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                    {(adInsights.clicks || 0).toLocaleString('pt-BR')}{' '}
                    <span className="text-[12px] font-normal text-[var(--crm-text-muted)]">
                      ({(adInsights.ctr || 0).toFixed(2)}%)
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">CPC</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                    {formatAdMoney(adInsights.cpc || 0, currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">Sessões no Funil</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-text)]">
                    {funnelStats.sessions}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">Conversões</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-success-text)]">
                    {funnelStats.conversions}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3">
                  <p className="text-[11px] text-[var(--crm-text-subtle)]">CPA Real</p>
                  <p className="mt-1 text-[16px] font-semibold tabular-nums text-[var(--crm-success-text)]">
                    {cpa !== null ? formatAdMoney(cpa, currency) : '—'}
                  </p>
                </div>
              </div>

              {/* Actionable Optimization Insights */}
              <section className="space-y-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-text-subtle)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Diagnóstico & Otimização
                </h3>
                {insights.length === 0 ? (
                  <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-3.5 text-[12px] text-[var(--crm-text-muted)]">
                    Sem alertas críticos no momento. Assim que o anúncio acumular mais impressões e sessões reais, novos insights aparecerão aqui.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {insights.map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-[12px] ${
                          item.severity === 'warning'
                            ? 'border-[rgba(255,189,76,0.35)] bg-[var(--crm-warning-soft)]'
                            : item.severity === 'positive'
                              ? 'border-[rgba(64,196,170,0.35)] bg-[var(--crm-success-soft)]'
                              : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60'
                        }`}
                      >
                        {item.severity === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 text-[var(--crm-warning)] shrink-0 mt-0.5" />
                        ) : item.severity === 'positive' ? (
                          <CheckCircle2 className="w-4 h-4 text-[var(--crm-success-text)] shrink-0 mt-0.5" />
                        ) : (
                          <Info className="w-4 h-4 text-[var(--crm-accent)] shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[var(--crm-text)]">
                            {item.area} · {item.title}
                          </p>
                          <p className="text-[var(--crm-text-muted)] leading-[18px]">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Audience Targeting */}
              <section className="space-y-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-text-subtle)] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Público-Alvo Segmentado
                </h3>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-4 space-y-3.5">
                  <div className="grid grid-cols-2 gap-3 text-[12px]">
                    <div>
                      <p className="text-[var(--crm-text-subtle)] mb-0.5">Faixa etária</p>
                      <p className="font-semibold text-[var(--crm-text)]">
                        {targeting.ageMin || 18} a {targeting.ageMax || 65}+ anos
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--crm-text-subtle)] mb-0.5">Gênero</p>
                      <p className="font-semibold text-[var(--crm-text)]">
                        {(targeting.genders || ['Todos']).join(', ')}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Localização
                    </p>
                    <PillList items={targeting.locations || []} emptyLabel="Não especificada (ampla)" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                      <Target className="w-3 h-3" /> Interesses
                    </p>
                    <PillList items={targeting.interests || []} emptyLabel="Sem interesses específicos" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                      <MousePointerClick className="w-3 h-3" /> Comportamentos
                    </p>
                    <PillList items={targeting.behaviors || []} emptyLabel="Sem comportamentos específicos" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)]">
                      Públicos Personalizados & Semelhantes (Lookalike)
                    </p>
                    <PillList
                      items={[
                        ...(targeting.lookalikeAudiences || []).map((n) => `Lookalike: ${n}`),
                        ...(targeting.customAudiences || []),
                      ]}
                      emptyLabel="Nenhum público personalizado vinculado"
                      tone="accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" /> Posicionamentos
                    </p>
                    <PillList items={targeting.placements || []} emptyLabel="Advantage+ (automático)" />
                  </div>
                </div>
              </section>

              {/* Creative & Meta Tags */}
              <section className="space-y-3">
                <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[var(--crm-text-subtle)] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Criativo, UTMs & Meta Tags da Página
                </h3>
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-4 space-y-3.5 text-[12px]">
                  <div className="flex items-start gap-3">
                    {ad.creative_thumbnail_url && (
                      <img
                        src={ad.creative_thumbnail_url}
                        alt={ad.ad_name}
                        className="w-16 h-16 rounded-lg object-cover border border-[var(--crm-border)] shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-1">
                      {ad.creative_title && (
                        <p className="font-semibold text-[var(--crm-text)]">{ad.creative_title}</p>
                      )}
                      {ad.creative_cta && (
                        <StatusBadge tone="info">{ad.creative_cta}</StatusBadge>
                      )}
                    </div>
                  </div>
                  {ad.creative_body && (
                    <div>
                      <p className="text-[11px] text-[var(--crm-text-subtle)] mb-0.5">Texto principal</p>
                      <p className="text-[var(--crm-text-muted)] whitespace-pre-wrap leading-[18px]">
                        {ad.creative_body}
                      </p>
                    </div>
                  )}
                  {ad.creative_description && (
                    <div>
                      <p className="text-[11px] text-[var(--crm-text-subtle)] mb-0.5">Descrição</p>
                      <p className="text-[var(--crm-text-muted)]">{ad.creative_description}</p>
                    </div>
                  )}
                  {ad.destination_url && (
                    <div>
                      <p className="text-[11px] text-[var(--crm-text-subtle)] mb-0.5">URL de destino</p>
                      <a
                        href={ad.destination_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--crm-accent)] hover:underline break-all"
                      >
                        {ad.destination_url}
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  )}
                  {(ad.page_meta_tags?.title || ad.page_meta_tags?.description || ad.page_meta_tags?.ogTitle) && (
                    <div className="pt-2 border-t border-[var(--crm-border)] space-y-1.5">
                      <p className="text-[11px] font-semibold text-[var(--crm-text)]">
                        Meta tags lidas da página de destino
                      </p>
                      {ad.page_meta_tags?.title && (
                        <p className="text-[var(--crm-text-muted)]">
                          <span className="font-mono text-[11px]">title:</span> {ad.page_meta_tags.title}
                        </p>
                      )}
                      {ad.page_meta_tags?.description && (
                        <p className="text-[var(--crm-text-muted)]">
                          <span className="font-mono text-[11px]">description:</span>{' '}
                          {ad.page_meta_tags.description}
                        </p>
                      )}
                      {ad.page_meta_tags?.ogTitle && (
                        <p className="text-[var(--crm-text-muted)]">
                          <span className="font-mono text-[11px]">og:title:</span>{' '}
                          {ad.page_meta_tags.ogTitle}
                        </p>
                      )}
                      {ad.page_meta_tags?.keywords && (
                        <p className="text-[var(--crm-text-muted)]">
                          <span className="font-mono text-[11px]">keywords:</span>{' '}
                          {ad.page_meta_tags.keywords}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="pt-2 border-t border-[var(--crm-border)] space-y-1.5">
                    <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] inline-flex items-center gap-1">
                      <Tag className="w-3 h-3" /> UTMs & IDs configurados
                    </p>
                    {utmEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {utmEntries.map(([k, v]) => (
                          <span
                            key={k}
                            className="px-2 py-0.5 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] font-mono text-[11px] text-[var(--crm-text)]"
                          >
                            {k}={v}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[12px] text-[var(--crm-text-subtle)]">
                        Nenhuma UTM detectada neste anúncio.
                      </p>
                    )}
                    <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10px] text-[var(--crm-text-subtle)]">
                      <span>campaign_id: {ad.campaign_id}</span>
                      <span>adset_id: {ad.adset_id}</span>
                      <span>ad_id: {ad.ad_id}</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
