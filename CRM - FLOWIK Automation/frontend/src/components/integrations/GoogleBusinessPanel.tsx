import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Star,
  Store,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import {
  FintechButton,
  FintechCard,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'

interface GbpProfile {
  id: string
  tenant_id: string
  business_title: string | null
  primary_phone: string | null
  website_url: string | null
  address_text: string | null
  business_hours_text: string | null
  description: string | null
  auto_reply_enabled: boolean
  reply_tone: string
  reply_instructions: string | null
  last_synced_at: string | null
}

interface GbpReview {
  id: string
  external_review_id: string
  reviewer_name: string
  reviewer_photo_url: string | null
  star_rating: number
  comment: string | null
  review_created_at: string | null
  ai_draft_reply: string | null
  reply_text: string | null
  reply_status: 'pending' | 'draft_ready' | 'replied' | 'ignored' | 'failed'
  replied_at: string | null
  error_message: string | null
}

export function GoogleBusinessPanel({
  onClose,
}: {
  onClose: () => void
}) {
  const { currentTenant } = useTenant()
  const orgId = currentTenant?.organization_id
  const tenantId = currentTenant?.id

  const [activeTab, setActiveTab] = useState<'avaliacoes' | 'perfil'>('avaliacoes')
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [connected, setConnected] = useState(false)
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null)
  const [reviews, setReviews] = useState<GbpReview[]>([])
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({})
  const [busyReviewId, setBusyReviewId] = useState<string | null>(null)

  const [businessTitle, setBusinessTitle] = useState('')
  const [primaryPhone, setPrimaryPhone] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [addressText, setAddressText] = useState('')
  const [hoursText, setHoursText] = useState('')
  const [description, setDescription] = useState('')
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false)
  const [replyTone, setReplyTone] = useState('Cordial, humano e profissional')
  const [replyInstructions, setReplyInstructions] = useState('')

  const authHeaders = useCallback(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' }
    if (orgId) h['x-organization-id'] = orgId
    return h
  }, [orgId])

  const loadData = useCallback(async () => {
    if (!orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        credentials: 'same-origin',
        headers: authHeaders(),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as {
        connected: boolean
        connectedEmail: string | null
        profile: GbpProfile | null
        reviews: GbpReview[]
      }
      setConnected(Boolean(data.connected))
      setConnectedEmail(data.connectedEmail)
      setReviews(data.reviews || [])
      if (data.profile) {
        setBusinessTitle(data.profile.business_title || '')
        setPrimaryPhone(data.profile.primary_phone || '')
        setWebsiteUrl(data.profile.website_url || '')
        setAddressText(data.profile.address_text || '')
        setHoursText(data.profile.business_hours_text || '')
        setDescription(data.profile.description || '')
        setAutoReplyEnabled(Boolean(data.profile.auto_reply_enabled))
        setReplyTone(data.profile.reply_tone || 'Cordial, humano e profissional')
        setReplyInstructions(data.profile.reply_instructions || '')
      }
      setDraftEdits((prev) => {
        const next = { ...prev }
        for (const r of data.reviews || []) {
          if (next[r.id] === undefined) {
            next[r.id] = r.reply_text || r.ai_draft_reply || ''
          }
        }
        return next
      })
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao carregar dados do Google Meu Negócio.'
      )
    } finally {
      setLoading(false)
    }
  }, [orgId, authHeaders])

  useEffect(() => {
    void loadData()
  }, [loadData])

  // Realtime updates for incoming reviews
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`gbp-reviews-${tenantId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'google_business_reviews',
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          void loadData()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId, loadData])

  const handleSync = async () => {
    setSyncing(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
      })
      const json = (await res.json()) as {
        ok?: boolean
        reviewsSynced?: number
        autoReplied?: number
        error?: string
      }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Falha ao sincronizar.')
      }
      toast.success(
        `Sincronização concluída: ${json.reviewsSynced || 0} avaliações (${json.autoReplied || 0} respondidas automaticamente).`
      )
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao sincronizar com o Google.')
    } finally {
      setSyncing(false)
    }
  }

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/integrations/google-business', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({
          business_title: businessTitle || null,
          primary_phone: primaryPhone || null,
          website_url: websiteUrl || null,
          address_text: addressText || null,
          business_hours_text: hoursText || null,
          description: description || null,
          auto_reply_enabled: autoReplyEnabled,
          reply_tone: replyTone,
          reply_instructions: replyInstructions || null,
        }),
      })
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(json.error || 'Erro ao salvar configurações.')
      }
      toast.success('Configurações do Google Meu Negócio salvas!')
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateDraft = async (reviewId: string) => {
    setBusyReviewId(reviewId)
    try {
      const res = await fetch('/api/integrations/google-business/reviews/reply', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({ review_id: reviewId, action: 'generate_draft' }),
      })
      const json = (await res.json()) as { ok?: boolean; draft?: string; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao gerar resposta.')
      setDraftEdits((prev) => ({ ...prev, [reviewId]: json.draft || '' }))
      toast.success('Resposta personalizada gerada pela IA!')
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar rascunho.')
    } finally {
      setBusyReviewId(null)
    }
  }

  const handlePublishReply = async (reviewId: string) => {
    const replyText = (draftEdits[reviewId] || '').trim()
    if (!replyText) {
      toast.error('Escreva ou gere uma resposta antes de publicar.')
      return
    }
    setBusyReviewId(reviewId)
    try {
      const res = await fetch('/api/integrations/google-business/reviews/reply', {
        method: 'POST',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({
          review_id: reviewId,
          action: 'publish',
          reply_text: replyText,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao publicar no Google.')
      toast.success('Resposta publicada no Google Meu Negócio!')
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao publicar resposta.')
    } finally {
      setBusyReviewId(null)
    }
  }

  const handleStartOAuth = () => {
    const params = new URLSearchParams({ app: 'google_business' })
    if (tenantId) params.set('tenant_id', tenantId)
    if (orgId) params.set('org_id', orgId)
    window.location.href = `/api/integrations/google/start?${params.toString()}`
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--crm-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1A73E8] text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)] truncate">
                Google Meu Negócio
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                {connected
                  ? `Conectado${connectedEmail ? ` como ${connectedEmail}` : ''}`
                  : 'Conecte sua conta Google para sincronizar perfil e avaliações'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {connected && (
              <FintechButton
                variant="secondary"
                size="sm"
                loading={syncing}
                onClick={() => void handleSync()}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sincronizar
              </FintechButton>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-2 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-6 pt-3">
          <UnderlineTabs
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as 'avaliacoes' | 'perfil')}
            tabs={[
              { id: 'avaliacoes', label: 'Avaliações & IA', count: reviews.length },
              { id: 'perfil', label: 'Perfil & Resposta Automática' },
            ]}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-[var(--crm-text-muted)] gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              Carregando Google Meu Negócio...
            </div>
          ) : !connected ? (
            <FintechCard className="text-center py-10 space-y-3">
              <Store className="w-10 h-10 mx-auto text-[#1A73E8]" />
              <h3 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Conecte seu Google Meu Negócio via OAuth
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)] max-w-md mx-auto">
                Visualize avaliações reais, gerencie informações básicas e deixe o Agente de IA responder clientes citando o nome de cada avaliador.
              </p>
              <FintechButton variant="primary" onClick={handleStartOAuth}>
                Conectar com Google
              </FintechButton>
            </FintechCard>
          ) : activeTab === 'avaliacoes' ? (
            reviews.length === 0 ? (
              <FintechCard className="text-center py-10 space-y-3">
                <Star className="w-9 h-9 mx-auto text-[var(--crm-text-subtle)]" />
                <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Nenhuma avaliação sincronizada ainda
                </h3>
                <p className="text-[13px] text-[var(--crm-text-muted)] max-w-md mx-auto">
                  Clique em &quot;Sincronizar&quot; acima para importar suas avaliações reais direto do Google Business Profile.
                </p>
                <FintechButton variant="primary" size="sm" loading={syncing} onClick={() => void handleSync()}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sincronizar avaliações agora
                </FintechButton>
              </FintechCard>
            ) : (
              <div className="space-y-4">
                {reviews.map((review) => {
                  const busy = busyReviewId === review.id
                  const replied = review.reply_status === 'replied'
                  return (
                    <FintechCard key={review.id} className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                              {review.reviewer_name}
                            </span>
                            <div className="flex items-center gap-0.5 text-amber-400">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${
                                    i < review.star_rating ? 'fill-amber-400' : 'opacity-30'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {review.comment && (
                            <p className="text-[13px] text-[var(--crm-text-muted)] leading-relaxed">
                              &quot;{review.comment}&quot;
                            </p>
                          )}
                        </div>
                        <StatusBadge tone={replied ? 'success' : review.reply_status === 'failed' ? 'danger' : 'warning'}>
                          {replied ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Respondida
                            </span>
                          ) : review.reply_status === 'draft_ready' ? (
                            'Rascunho IA pronto'
                          ) : review.reply_status === 'failed' ? (
                            'Erro ao enviar'
                          ) : (
                            'Pendente'
                          )}
                        </StatusBadge>
                      </div>

                      <textarea
                        rows={3}
                        value={draftEdits[review.id] ?? ''}
                        onChange={(e) =>
                          setDraftEdits((prev) => ({ ...prev, [review.id]: e.target.value }))
                        }
                        placeholder={`Escreva ou gere uma resposta citando ${review.reviewer_name}...`}
                        className="w-full rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                      />

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <FintechButton
                          variant="secondary"
                          size="sm"
                          loading={busy}
                          onClick={() => void handleGenerateDraft(review.id)}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Gerar resposta com IA
                        </FintechButton>
                        <FintechButton
                          variant="primary"
                          size="sm"
                          loading={busy}
                          onClick={() => void handlePublishReply(review.id)}
                        >
                          <Send className="w-3.5 h-3.5" />
                          {replied ? 'Atualizar resposta' : 'Aprovar e enviar no Google'}
                        </FintechButton>
                      </div>
                    </FintechCard>
                  )
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              <FintechCard className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                      Resposta automática com IA
                    </h3>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      Quando ativado, novas avaliações sincronizadas recebem resposta automática citando o nome da pessoa. Quando desativado, o rascunho aguarda sua aprovação manual.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={autoReplyEnabled}
                    onChange={setAutoReplyEnabled}
                    label="Ativar resposta automática de avaliações"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Tom de voz
                    </label>
                    <input
                      type="text"
                      value={replyTone}
                      onChange={(e) => setReplyTone(e.target.value)}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Instruções adicionais (opcional)
                    </label>
                    <input
                      type="text"
                      value={replyInstructions}
                      onChange={(e) => setReplyInstructions(e.target.value)}
                      placeholder="Ex.: Convide para voltar e mencione nossa garantia."
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </div>
              </FintechCard>

              <FintechCard className="space-y-3">
                <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                  Informações básicas da empresa
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={businessTitle}
                    onChange={(e) => setBusinessTitle(e.target.value)}
                    placeholder="Nome da empresa"
                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    value={primaryPhone}
                    onChange={(e) => setPrimaryPhone(e.target.value)}
                    placeholder="Telefone principal"
                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="Site"
                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    value={addressText}
                    onChange={(e) => setAddressText(e.target.value)}
                    placeholder="Endereço"
                    className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descrição da empresa"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
                <div className="flex justify-end">
                  <FintechButton variant="primary" loading={saving} onClick={() => void handleSaveProfile()}>
                    <Save className="w-4 h-4" />
                    Salvar configurações
                  </FintechButton>
                </div>
              </FintechCard>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
