import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Bot,
  Camera,
  CheckCircle2,
  ExternalLink,
  Link2,
  MessageCircle,
  MessagesSquare,
  Plug,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import {
  EmptyStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import { IntegrationBrandLogo } from '@/components/integrations/IntegrationBrandLogo'

type RuleType =
  | 'comment_to_dm'
  | 'comment_auto_reply'
  | 'live_keyword_dm'
  | 'new_follower_dm'
  | 'social_inbox_ai'

type Platform = 'instagram' | 'facebook' | 'all'

interface SocialRule {
  id: string
  tenant_id: string
  organization_id: string | null
  nome: string
  plataforma: Platform
  tipo: RuleType
  ativo: boolean
  palavras_chave: string[]
  escopo_posts: 'all' | 'specific'
  post_ids: string[]
  prompt_ia: string | null
  tom_de_voz: string
  mensagem_template: string | null
  link_url: string | null
  link_label: string | null
  mensagens_picadas: boolean
  usar_ia: boolean
  created_at: string
}

interface SocialLog {
  id: string
  plataforma: string
  tipo: string
  author_name: string | null
  trigger_text: string | null
  ai_reply: string | null
  status: string
  error_message: string | null
  created_at: string
}

interface ActiveLiveItem {
  id: string
  title: string | null
  permalink: string | null
  startedAt: string | null
}

interface LiveStatusDTO {
  instagram: { connected: boolean; isLive: boolean; activeLives: ActiveLiveItem[]; error?: string }
  facebook: { connected: boolean; isLive: boolean; activeLives: ActiveLiveItem[]; error?: string }
  checkedAt: string
}

function socialDb() {
  return supabase as unknown as { from: (t: string) => any }
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

const TAB_DESCRIPTIONS: Record<RuleType, { emptyTitle: string; emptyDesc: string; icon: React.ComponentType<{ className?: string }> }> = {
  comment_to_dm: {
    emptyTitle: 'Nenhuma regra de Comentário → Direct',
    emptyDesc: 'Responda palavras-chave em posts e Reels do Instagram ou Facebook enviando Direct automaticamente com link e opção de mensagens picadas.',
    icon: MessageCircle,
  },
  comment_auto_reply: {
    emptyTitle: 'Nenhuma regra de Resposta em Comentários',
    emptyDesc: 'Deixe o Agente de IA responder publicamente aos comentários mantendo o tom da sua marca.',
    icon: MessagesSquare,
  },
  live_keyword_dm: {
    emptyTitle: 'Nenhuma regra para Lives cadastrada',
    emptyDesc: 'O sistema detecta quando seu Instagram ou Facebook está AO VIVO e dispara Direct automático com link para quem comentar uma palavra-chave.',
    icon: Radio,
  },
  new_follower_dm: {
    emptyTitle: 'Nenhuma automação de Novos Seguidores',
    emptyDesc: 'Dê as boas-vindas automaticamente por inbox quando alguém seguir sua conta, com mensagem e link configuráveis.',
    icon: UserPlus,
  },
  social_inbox_ai: {
    emptyTitle: 'Nenhuma regra de IA no Inbox (IG & FB)',
    emptyDesc: 'Ative a IA para responder automaticamente leads no Direct do Instagram e no Messenger do Facebook com link e mensagens picadas.',
    icon: Bot,
  },
}

export function AutomacoesSociaisPage() {
  const { currentTenant } = useTenant()
  const tenantId = currentTenant?.id
  const orgId = currentTenant?.organization_id

  const [loading, setLoading] = useState(true)
  const [igConnected, setIgConnected] = useState(false)
  const [fbConnected, setFbConnected] = useState(false)
  const [networkDivision, setNetworkDivision] = useState<Platform>('instagram')
  const [activeTab, setActiveTab] = useState<RuleType>('comment_to_dm')

  const [rules, setRules] = useState<SocialRule[]>([])
  const [logs, setLogs] = useState<SocialLog[]>([])
  const [liveStatus, setLiveStatus] = useState<LiveStatusDTO | null>(null)
  const [checkingLive, setCheckingLive] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<SocialRule | null>(null)
  const [saving, setSaving] = useState(false)

  // Rule form state
  const [formNome, setFormNome] = useState('')
  const [formPlataforma, setFormPlataforma] = useState<Platform>('instagram')
  const [formPalavras, setFormPalavras] = useState('')
  const [formEscopo, setFormEscopo] = useState<'all' | 'specific'>('all')
  const [formPostIds, setFormPostIds] = useState('')
  const [formPrompt, setFormPrompt] = useState('')
  const [formTom, setFormTom] = useState('Amigável e consultivo')
  const [formTemplate, setFormTemplate] = useState('')
  const [formLinkUrl, setFormLinkUrl] = useState('')
  const [formLinkLabel, setFormLinkLabel] = useState('')
  const [formSplitMessages, setFormSplitMessages] = useState(false)
  const [formUseAi, setFormUseAi] = useState(true)

  const loadLiveStatus = useCallback(async () => {
    if (!orgId) return
    setCheckingLive(true)
    try {
      const res = await fetch('/api/social/live-status', {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'x-organization-id': orgId },
      })
      if (res.ok) {
        const data = (await res.json()) as LiveStatusDTO
        setLiveStatus(data)
      }
    } catch {
      // non-blocking
    } finally {
      setCheckingLive(false)
    }
  }, [orgId])

  const loadAll = useCallback(async () => {
    if (!tenantId || !orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [chRes, rulesRes, logsRes] = await Promise.all([
        fetch('/api/integrations/channels', {
          credentials: 'same-origin',
          headers: { 'x-organization-id': orgId },
        }).then((r) => (r.ok ? r.json() : { channels: [] })),
        socialDb()
          .from('social_automation_rules')
          .select('*')
          .eq('tenant_id', tenantId)
          .neq('tipo', 'birthday_reminder')
          .order('created_at', { ascending: false }),
        socialDb()
          .from('social_automation_logs')
          .select('*')
          .eq('tenant_id', tenantId)
          .neq('tipo', 'birthday_reminder')
          .order('created_at', { ascending: false })
          .limit(30),
      ])

      const chList = (chRes?.channels || []) as Array<{ channel?: string; status?: string }>
      const hasIg = chList.some((c) => c.channel === 'instagram_direct' && c.status === 'connected')
      const hasFb = chList.some((c) => c.channel === 'facebook_messenger' && c.status === 'connected')
      setIgConnected(hasIg)
      setFbConnected(hasFb)
      setRules((rulesRes.data || []) as SocialRule[])
      setLogs((logsRes.data || []) as SocialLog[])
      if (hasIg || hasFb) {
        void loadLiveStatus()
      }
    } catch {
      toast.error('Erro ao carregar automações sociais.')
    } finally {
      setLoading(false)
    }
  }, [tenantId, orgId, loadLiveStatus])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Realtime execution logs
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`social-logs-${tenantId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'social_automation_logs',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          const row = payload.new as SocialLog
          if (row.tipo === 'birthday_reminder') return
          setLogs((prev) => [row, ...prev].slice(0, 30))
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId])

  const divisionRules = rules.filter((r) => r.plataforma === networkDivision)
  const filteredRules = divisionRules.filter((r) => r.tipo === activeTab)
  const divisionLogs = logs.filter((log) => {
    if (networkDivision === 'all') return true
    return String(log.plataforma || '').toLowerCase() === networkDivision
  })
  const effectiveTipo: RuleType = editingRule?.tipo || activeTab
  const needsKeywords =
    effectiveTipo === 'comment_to_dm' ||
    effectiveTipo === 'comment_auto_reply' ||
    effectiveTipo === 'live_keyword_dm'
  const supportsDirectOptions =
    effectiveTipo === 'comment_to_dm' ||
    effectiveTipo === 'live_keyword_dm' ||
    effectiveTipo === 'new_follower_dm' ||
    effectiveTipo === 'social_inbox_ai'

  const openNewRule = () => {
    setEditingRule(null)
    setFormNome('')
    setFormPlataforma(networkDivision)
    setFormPalavras('')
    setFormEscopo('all')
    setFormPostIds('')
    setFormPrompt('')
    setFormTom('Amigável e consultivo')
    setFormTemplate(
      activeTab === 'new_follower_dm'
        ? 'Olá, {nome}! Obrigado por seguir nosso perfil. Separei um material especial para você.'
        : activeTab === 'live_keyword_dm'
          ? 'Olá, {nome}! Vi seu comentário na nossa live e te enviei o link aqui no Direct.'
          : activeTab === 'social_inbox_ai'
            ? 'Olá, {nome}! Que bom falar com você por aqui. Como posso te ajudar hoje?'
            : ''
    )
    setFormLinkUrl('')
    setFormLinkLabel('')
    setFormSplitMessages(false)
    setFormUseAi(true)
    setModalOpen(true)
  }

  const openEditRule = (rule: SocialRule) => {
    setEditingRule(rule)
    setFormNome(rule.nome)
    setFormPlataforma(rule.plataforma)
    setFormPalavras((rule.palavras_chave || []).join(', '))
    setFormEscopo(rule.escopo_posts || 'all')
    setFormPostIds((rule.post_ids || []).join(', '))
    setFormPrompt(rule.prompt_ia || '')
    setFormTom(rule.tom_de_voz || 'Amigável e consultivo')
    setFormTemplate(rule.mensagem_template || '')
    setFormLinkUrl(rule.link_url || '')
    setFormLinkLabel(rule.link_label || '')
    setFormSplitMessages(Boolean(rule.mensagens_picadas))
    setFormUseAi(rule.usar_ia !== false)
    setModalOpen(true)
  }

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId) return
    if (!formNome.trim()) {
      toast.error('Informe o nome da regra.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        tenant_id: tenantId,
        organization_id: orgId || null,
        nome: formNome.trim(),
        plataforma: formPlataforma,
        tipo: effectiveTipo,
        palavras_chave: needsKeywords
          ? formPalavras
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        escopo_posts: needsKeywords ? formEscopo : 'all',
        post_ids:
          needsKeywords && formEscopo === 'specific'
            ? formPostIds
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        prompt_ia: formPrompt.trim() || null,
        tom_de_voz: formTom.trim() || 'Amigável e consultivo',
        mensagem_template: formTemplate.trim() || null,
        link_url: supportsDirectOptions ? formLinkUrl.trim() || null : null,
        link_label: supportsDirectOptions ? formLinkLabel.trim() || null : null,
        mensagens_picadas: supportsDirectOptions ? formSplitMessages : false,
        usar_ia: formUseAi,
      }

      if (editingRule) {
        const { error } = await socialDb()
          .from('social_automation_rules')
          .update(payload)
          .eq('id', editingRule.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
        toast.success('Regra atualizada!')
      } else {
        const { error } = await socialDb()
          .from('social_automation_rules')
          .insert({ ...payload, ativo: true })
        if (error) throw error
        toast.success('Regra criada!')
      }
      setModalOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar regra.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleRule = async (rule: SocialRule, next: boolean) => {
    if (!tenantId) return
    const { error } = await socialDb()
      .from('social_automation_rules')
      .update({ ativo: next })
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao atualizar status da regra.')
      return
    }
    setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, ativo: next } : r)))
  }

  const handleDeleteRule = async (rule: SocialRule) => {
    if (!tenantId) return
    if (!window.confirm(`Excluir a regra "${rule.nome}"?`)) return
    const { error } = await socialDb()
      .from('social_automation_rules')
      .delete()
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao excluir regra.')
      return
    }
    toast.success('Regra excluída.')
    await loadAll()
  }

  if (loading) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
        <PageHeader
          title="Redes Sociais"
          subtitle="Painéis separados para Instagram, Facebook e automações conjuntas"
        />
        <SkeletonBlock className="h-44 rounded-2xl" />
      </div>
    )
  }

  const anySocialConnected = igConnected || fbConnected
  const anyLiveNow = Boolean(liveStatus?.instagram.isLive || liveStatus?.facebook.isLive)
  const tabMeta = TAB_DESCRIPTIONS[activeTab]
  const networkCounts = {
    instagram: rules.filter((r) => r.plataforma === 'instagram').length,
    facebook: rules.filter((r) => r.plataforma === 'facebook').length,
    all: rules.filter((r) => r.plataforma === 'all').length,
  }
  const divisionMeta: Record<Platform, { title: string; subtitle: string; badge: string }> = {
    instagram: {
      title: 'Instagram',
      subtitle: 'Regras exclusivas para Direct, Reels, Posts, Lives e Novos Seguidores.',
      badge: igConnected ? 'Conectado' : 'Desconectado',
    },
    facebook: {
      title: 'Facebook',
      subtitle: 'Regras exclusivas para Messenger, Página, Posts e Lives ao vivo.',
      badge: fbConnected ? 'Conectado' : 'Desconectado',
    },
    all: {
      title: 'Instagram + Facebook',
      subtitle: 'Regras conjuntas que rodam ao mesmo tempo nas duas redes sociais.',
      badge: igConnected && fbConnected ? 'Ambas conectadas' : anySocialConnected ? 'Parcial' : 'Desconectado',
    },
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Redes Sociais"
        subtitle="Gerencie automações separadas para Instagram, Facebook e regras conjuntas para as duas redes em um só lugar."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={igConnected ? 'success' : 'neutral'} dot={igConnected}>
              <Camera className="w-3 h-3" /> Instagram
            </StatusBadge>
            <StatusBadge tone={fbConnected ? 'success' : 'neutral'} dot={fbConnected}>
              <MessagesSquare className="w-3 h-3" /> Facebook
            </StatusBadge>
            <Link to="/inbox">
              <FintechButton variant="secondary" size="sm">
                Ver no Inbox
              </FintechButton>
            </Link>
            <FintechButton variant="primary" size="sm" onClick={openNewRule}>
              <Plus className="w-4 h-4" /> Nova regra
            </FintechButton>
          </div>
        }
      />

      {!anySocialConnected && (
        <EmptyStateCard
          icon={Plug}
          title="Conecte seu Instagram ou Facebook para ativar automações"
          description="Assim que conectar sua conta em Integrações, os webhooks da Meta passarão a acionar suas regras de Comentários, Lives, Novos Seguidores e IA no Inbox automaticamente."
          action={
            <Link to="/integracoes">
              <FintechButton variant="primary">Ir para Integrações</FintechButton>
            </Link>
          }
        />
      )}

      {/* Divisão por Rede Social (Instagram | Facebook | Ambas juntas) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5" role="tablist" aria-label="Divisão por rede social">
        {(['instagram', 'facebook', 'all'] as Platform[]).map((divKey) => {
          const isSelected = networkDivision === divKey
          const meta = divisionMeta[divKey]
          const isConnected =
            divKey === 'instagram' ? igConnected : divKey === 'facebook' ? fbConnected : igConnected && fbConnected
          return (
            <button
              key={divKey}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setNetworkDivision(divKey)}
              className={`text-left rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'border-[#2563EB] bg-[#2563EB]/[0.06] shadow-[0_10px_28px_-14px_rgba(37,99,235,0.45)] ring-1 ring-[#2563EB]/25'
                  : 'border-[var(--crm-border)] bg-[var(--crm-surface)] hover:border-[var(--crm-border-strong)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {divKey === 'instagram' ? (
                    <IntegrationBrandLogo id="instagram_direct" size="sm" />
                  ) : divKey === 'facebook' ? (
                    <IntegrationBrandLogo id="facebook_messenger" size="sm" />
                  ) : (
                    <div className="flex items-center -space-x-2 shrink-0">
                      <IntegrationBrandLogo id="instagram_direct" size="sm" />
                      <IntegrationBrandLogo id="facebook_messenger" size="sm" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold text-[var(--crm-text)] truncate">
                      {meta.title}
                    </p>
                    <p className="text-[11px] font-medium text-[var(--crm-text-muted)]">
                      {networkCounts[divKey]} {networkCounts[divKey] === 1 ? 'regra' : 'regras'}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={isConnected ? 'success' : 'neutral'} dot={isConnected}>
                  {meta.badge}
                </StatusBadge>
              </div>
              <p className="text-[12px] leading-[17.5px] text-[var(--crm-text-muted)]">
                {meta.subtitle}
              </p>
            </button>
          )
        })}
      </div>

      <div data-tour-focus="social-rules">
        <UnderlineTabs
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as RuleType)}
          tabs={[
            {
              id: 'comment_to_dm',
              label: 'Comentário → Direct',
              count: divisionRules.filter((r) => r.tipo === 'comment_to_dm').length,
            },
            {
              id: 'comment_auto_reply',
              label: 'Resposta em Comentários',
              count: divisionRules.filter((r) => r.tipo === 'comment_auto_reply').length,
            },
            {
              id: 'live_keyword_dm',
              label: 'Lives (Palavra-chave)',
              count: divisionRules.filter((r) => r.tipo === 'live_keyword_dm').length,
            },
            {
              id: 'new_follower_dm',
              label: 'Novos Seguidores',
              count: divisionRules.filter((r) => r.tipo === 'new_follower_dm').length,
            },
            {
              id: 'social_inbox_ai',
              label: 'IA no Inbox (IG & FB)',
              count: divisionRules.filter((r) => r.tipo === 'social_inbox_ai').length,
            },
          ]}
        />
      </div>

      {/* Realtime Livestream Detection Bar */}
      {activeTab === 'live_keyword_dm' && (
        <FintechCard
          className={`flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            anyLiveNow ? 'border-[#EF4444]/40 bg-[#EF4444]/5' : ''
          }`}
        >
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  anyLiveNow
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border border-[var(--crm-border)]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${anyLiveNow ? 'bg-white animate-pulse' : 'bg-[var(--crm-text-subtle)]'}`} />
                {anyLiveNow ? 'AO VIVO AGORA' : 'Nenhuma live ativa'}
              </span>
              <span className="text-[13px] font-semibold text-[var(--crm-text)]">
                Detecção de Livestream em tempo real (Instagram e Facebook)
              </span>
            </div>

            {anyLiveNow ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {[...(liveStatus?.instagram.activeLives || []), ...(liveStatus?.facebook.activeLives || [])].map((live) => (
                  <span
                    key={live.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 py-1 text-[12px] text-[var(--crm-text)]"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#EF4444]" />
                    <span className="truncate max-w-[260px]">{live.title || 'Live ativa'}</span>
                    {live.permalink && (
                      <a
                        href={live.permalink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--crm-accent)] hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Assim que seu perfil iniciar uma live no Instagram ou na Página do Facebook, as regras abaixo enviarão Direct automaticamente para quem comentar as palavras-chave. As mensagens enviadas e respondidas ficam visíveis no Inbox.
              </p>
            )}

            {(liveStatus?.instagram.error || liveStatus?.facebook.error) && (
              <p className="text-[11.5px] text-[var(--crm-warning-text)]">
                {liveStatus?.instagram.error || liveStatus?.facebook.error}
              </p>
            )}
          </div>

          <FintechButton
            variant="secondary"
            size="sm"
            loading={checkingLive}
            onClick={() => void loadLiveStatus()}
            className="shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Verificar Live
          </FintechButton>
        </FintechCard>
      )}

      {/* Rules Grid */}
      {filteredRules.length === 0 ? (
        <EmptyStateCard
          icon={tabMeta.icon}
          title={tabMeta.emptyTitle}
          description={tabMeta.emptyDesc}
          action={
            <FintechButton variant="primary" onClick={openNewRule}>
              <Plus className="w-4 h-4" /> Criar regra
            </FintechButton>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRules.map((rule) => (
            <FintechCard key={rule.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                      {rule.nome}
                    </h3>
                    <StatusBadge tone="info">
                      {rule.plataforma === 'all' ? 'IG & FB' : rule.plataforma}
                    </StatusBadge>
                    {rule.mensagens_picadas && (
                      <StatusBadge tone="neutral">Picadas</StatusBadge>
                    )}
                    <StatusBadge tone={rule.usar_ia !== false ? 'success' : 'neutral'}>
                      {rule.usar_ia !== false ? 'Com IA' : 'Texto fixo'}
                    </StatusBadge>
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)] mt-1">
                    Tom: {rule.tom_de_voz}
                    {(rule.tipo === 'comment_to_dm' || rule.tipo === 'comment_auto_reply' || rule.tipo === 'live_keyword_dm') &&
                      ` · ${rule.escopo_posts === 'all' ? 'Todos os posts/lives' : `${rule.post_ids.length} post(s)`}`}
                  </p>
                </div>
                <ToggleSwitch
                  checked={rule.ativo}
                  onChange={(val) => void handleToggleRule(rule, val)}
                  label={`Ativar regra ${rule.nome}`}
                />
              </div>

              {rule.palavras_chave && rule.palavras_chave.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rule.palavras_chave.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[11px] font-mono text-[var(--crm-text)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}

              {rule.mensagem_template && (
                <p className="text-[12px] text-[var(--crm-text)] line-clamp-2 rounded-lg bg-[var(--crm-surface-2)]/60 border border-[var(--crm-border)] px-3 py-2">
                  {rule.mensagem_template}
                </p>
              )}

              {rule.link_url && (
                <p className="text-[12px] text-[var(--crm-accent)] inline-flex items-center gap-1.5 truncate max-w-full">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {rule.link_label ? `${rule.link_label}: ` : ''}
                    {rule.link_url}
                  </span>
                </p>
              )}

              {rule.prompt_ia && (
                <p className="text-[12px] text-[var(--crm-text-muted)] line-clamp-2">
                  Prompt: {rule.prompt_ia}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--crm-border)]">
                <FintechButton variant="secondary" size="sm" onClick={() => openEditRule(rule)}>
                  Editar
                </FintechButton>
                <FintechButton
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => void handleDeleteRule(rule)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </FintechButton>
              </div>
            </FintechCard>
          ))}
        </div>
      )}

      {/* Realtime Execution Logs */}
      <FintechCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--crm-accent)]" />
            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Execuções em tempo real ({divisionLogs.length})
            </h2>
          </div>
          <Link to="/inbox" className="text-[12px] font-medium text-[var(--crm-accent)] hover:underline">
            Abrir conversas no Inbox
          </Link>
        </div>
        {divisionLogs.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-muted)] py-4">
            Nenhuma execução registrada para {divisionMeta[networkDivision].title} ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {divisionLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge
                      tone={log.status === 'sent' ? 'success' : log.status === 'failed' ? 'danger' : 'warning'}
                    >
                      {log.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Enviado
                        </span>
                      ) : log.status === 'failed' ? (
                        'Falhou'
                      ) : (
                        log.status
                      )}
                    </StatusBadge>
                    <span className="font-semibold text-[var(--crm-text)]">
                      {log.author_name || 'Usuário'}
                    </span>
                    <span className="text-[var(--crm-text-subtle)]">{log.plataforma} · {log.tipo}</span>
                  </div>
                  {log.trigger_text && (
                    <p className="text-[var(--crm-text-muted)] truncate">Gatilho: {log.trigger_text}</p>
                  )}
                  {log.ai_reply && (
                    <p className="text-[var(--crm-text)] truncate">IA: {log.ai_reply}</p>
                  )}
                  {log.error_message && (
                    <p className="text-[var(--crm-danger-text)]">{log.error_message}</p>
                  )}
                </div>
                <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums shrink-0">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </FintechCard>

      {/* Rule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="crm-card-expand w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-[var(--crm-text)]">
                {editingRule ? 'Editar regra' : 'Nova regra de automação'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveRule(e)} className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Nome da regra *
                </label>
                <input
                  type="text"
                  required
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder={
                    effectiveTipo === 'live_keyword_dm'
                      ? 'Ex.: Palavra QUERO na Live'
                      : effectiveTipo === 'new_follower_dm'
                        ? 'Ex.: Boas-vindas novos seguidores'
                        : effectiveTipo === 'social_inbox_ai'
                          ? 'Ex.: Atendimento IA Direct & Messenger'
                          : 'Ex.: Comentar QUERO no Reels'
                  }
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Rede
                  </label>
                  <select
                    value={formPlataforma}
                    onChange={(e) => setFormPlataforma(e.target.value as Platform)}
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  >
                    <option value="all">Instagram e Facebook</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>

                {needsKeywords && (
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Escopo
                    </label>
                    <select
                      value={formEscopo}
                      onChange={(e) => setFormEscopo(e.target.value as 'all' | 'specific')}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="all">
                        {effectiveTipo === 'live_keyword_dm' ? 'Todas as lives' : 'Todos os posts'}
                      </option>
                      <option value="specific">IDs específicos</option>
                    </select>
                  </div>
                )}
              </div>

              {needsKeywords && formEscopo === 'specific' && (
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    IDs dos posts ou lives (separados por vírgula)
                  </label>
                  <input
                    type="text"
                    value={formPostIds}
                    onChange={(e) => setFormPostIds(e.target.value)}
                    placeholder="Ex.: 179123456789, 179987654321"
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] font-mono text-[var(--crm-text)]"
                  />
                </div>
              )}

              {needsKeywords && (
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Palavras-chave (separadas por vírgula; vazio = qualquer comentário)
                  </label>
                  <input
                    type="text"
                    value={formPalavras}
                    onChange={(e) => setFormPalavras(e.target.value)}
                    placeholder="Ex.: quero, valor, link, eu quero"
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Mensagem configurável (use {'{nome}'} se desejar)
                </label>
                <textarea
                  rows={3}
                  value={formTemplate}
                  onChange={(e) => setFormTemplate(e.target.value)}
                  placeholder="Separe por linha em branco para enviar em mensagens picadas."
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              {supportsDirectOptions && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        Link para enviar (opcional)
                      </label>
                      <input
                        type="url"
                        value={formLinkUrl}
                        onChange={(e) => setFormLinkUrl(e.target.value)}
                        placeholder="https://seusite.com.br/oferta"
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        Texto antes do link (opcional)
                      </label>
                      <input
                        type="text"
                        value={formLinkLabel}
                        onChange={(e) => setFormLinkLabel(e.target.value)}
                        placeholder="Ex.: Acesse aqui"
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 px-3.5 py-2.5">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                        Mensagens picadas
                      </p>
                      <p className="text-[11px] text-[var(--crm-text-muted)]">
                        Enviar em balões separados no Direct/Messenger
                      </p>
                    </div>
                    <SegmentedControl
                      options={[
                        { value: 'sim' as const, label: 'Sim' },
                        { value: 'nao' as const, label: 'Não' },
                      ]}
                      value={formSplitMessages ? 'sim' : 'nao'}
                      onChange={(v) => setFormSplitMessages(v === 'sim')}
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 px-3.5 py-2.5">
                <div>
                  <p className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                    Personalizar resposta com IA
                  </p>
                  <p className="text-[11px] text-[var(--crm-text-muted)]">
                    Desative para enviar exatamente a mensagem configurada acima
                  </p>
                </div>
                <ToggleSwitch
                  checked={formUseAi}
                  onChange={setFormUseAi}
                  label="Personalizar resposta com IA"
                />
              </div>

              {formUseAi && (
                <>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Tom de voz
                    </label>
                    <input
                      type="text"
                      value={formTom}
                      onChange={(e) => setFormTom(e.target.value)}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Instruções / Prompt da IA (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={formPrompt}
                      onChange={(e) => setFormPrompt(e.target.value)}
                      placeholder="Explique como o agente deve responder e conduzir o cliente."
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <FintechButton variant="secondary" type="button" onClick={() => setModalOpen(false)}>
                  Cancelar
                </FintechButton>
                <FintechButton variant="primary" type="submit" loading={saving}>
                  Salvar regra
                </FintechButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default AutomacoesSociaisPage
