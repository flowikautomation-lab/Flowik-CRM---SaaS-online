import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  type BadgeTone,
} from '@/components/ui/fintech'
import { WhatsAppQrModal } from '@/components/integrations/WhatsAppQrModal'
import {
  formatConnectedDatePtBr,
  formatMaskedPhoneClient,
  type SafeWhatsAppSession,
  type WhatsAppServerStatus,
} from '@/components/integrations/whatsapp-modal-state'
import {
  AlertTriangle,
  Copy,
  KeyRound,
  MessageCircle,
  Plug,
  QrCode,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Webhook,
} from 'lucide-react'

interface SafeApiConfig {
  id: string
  tenant_id: string
  provider: 'w-api' | 'z-api' | 'evolution' | 'custom'
  nome: string
  base_url: string
  instance_id: string | null
  token_masked: string
  client_token_masked: string
  ativo: boolean
  criado_em: string
  atualizado_em: string
}

interface ManagedPlanLimit {
  maxNumbers: number
  activeNumbers: number
}

type UnofficialProvider = 'w-api' | 'z-api' | 'evolution' | 'custom'

const PROVIDER_LABELS: Record<UnofficialProvider, string> = {
  'w-api': 'W-API',
  'z-api': 'Z-API',
  evolution: 'Evolution API',
  custom: 'API externa',
}

const MANAGED_STATUS_STYLE: Record<WhatsAppServerStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pendente', tone: 'neutral' },
  scan_qr: { label: 'Aguardando QR', tone: 'warning' },
  connecting: { label: 'Conectando', tone: 'info' },
  connected: { label: 'Conectado', tone: 'success' },
  failed: { label: 'Falha', tone: 'danger' },
  disconnected: { label: 'Desconectado', tone: 'neutral' },
}

function ConexoesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando conexões">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-96" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SkeletonBlock className="lg:col-span-5 h-[220px] rounded-2xl" />
        <SkeletonBlock className="lg:col-span-7 h-[220px] rounded-2xl" />
      </div>
    </div>
  )
}

export function ConexoesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { profile } = useAuth()
  const { currentTenant, canManageWorkspace } = useTenant()
  const isManager = Boolean(profile?.is_super_admin || canManageWorkspace)
  const [sessions, setSessions] = useState<SafeWhatsAppSession[]>([])
  const [teams, setTeams] = useState<Array<{ id: string; nome: string }>>([])
  const [planLimit, setPlanLimit] = useState<ManagedPlanLimit | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [qrForceNew, setQrForceNew] = useState(false)
  const [newDeviceName, setNewDeviceName] = useState('')
  const [newDeviceTeamId, setNewDeviceTeamId] = useState('')
  const [editingNames, setEditingNames] = useState<Record<string, string>>({})
  const [savingMetaId, setSavingMetaId] = useState<string | null>(null)
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null)

  const [unofficialApis, setUnofficialApis] = useState<SafeApiConfig[]>([])
  const [loadingApis, setLoadingApis] = useState(false)
  const [showApiForm, setShowApiForm] = useState(false)
  const [apiForm, setApiForm] = useState<{
    provider: UnofficialProvider
    nome: string
    baseUrl: string
    instanceId: string
    token: string
    clientToken: string
  }>({
    provider: 'w-api',
    nome: '',
    baseUrl: '',
    instanceId: '',
    token: '',
    clientToken: '',
  })

  const loadUnofficialApis = useCallback(async () => {
    if (!currentTenant || !isManager) return
    setLoadingApis(true)
    const { data, error } = await supabase.functions.invoke('whatsapp-api-config', {
      body: { action: 'list', tenant_id: currentTenant.id },
    })
    if (!error && Array.isArray(data?.configs)) {
      setUnofficialApis(data.configs as SafeApiConfig[])
    } else {
      setUnofficialApis([])
    }
    setLoadingApis(false)
  }, [currentTenant?.id, isManager])

  useEffect(() => {
    if (!currentTenant?.id || !isManager) return
    void supabase
      .from('teams')
      .select('id, nome')
      .eq('tenant_id', currentTenant.id)
      .order('nome', { ascending: true })
      .then(({ data }) => {
        if (Array.isArray(data)) setTeams(data)
      })
  }, [currentTenant?.id, isManager])

  useEffect(() => {
    void loadUnofficialApis()
  }, [loadUnofficialApis])

  const loadManagedWhatsApp = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!currentTenant?.organization_id) {
        setLoading(false)
        return
      }
      if (!opts?.silent) {
        setLoading(true)
      }
      setLoadError(null)
      try {
        const endpoint = isManager
          ? '/api/integrations/whatsapp/status?sync=1'
          : '/api/integrations/whatsapp/member'
        const res = await fetch(endpoint, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: {
            'x-organization-id': currentTenant.organization_id,
          },
        })
        if (!res.ok) {
          throw new Error(`Não foi possível carregar o status do WhatsApp (HTTP ${res.status}).`)
        }
        const data = (await res.json()) as {
          sessions?: SafeWhatsAppSession[]
          planLimit?: ManagedPlanLimit
        }
        const list = Array.isArray(data.sessions) ? data.sessions : []
        setSessions(list)
        setEditingNames((prev) => {
          const next = { ...prev }
          for (const s of list) {
            if (next[s.id] === undefined) next[s.id] = s.displayName || ''
          }
          return next
        })
        setPlanLimit(data.planLimit ?? null)
      } catch (err) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o status do WhatsApp agora.'
        )
      } finally {
        if (!opts?.silent) {
          setLoading(false)
        }
      }
    },
    [currentTenant?.organization_id, isManager]
  )

  const handleSaveSessionMeta = async (
    sessionId: string,
    patch: { displayName?: string; assignedTeamId?: string | null }
  ) => {
    if (!currentTenant?.organization_id) return
    setSavingMetaId(sessionId)
    try {
      const res = await fetch('/api/integrations/whatsapp/session', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ sessionId, ...patch }),
      })
      if (!res.ok) {
        toast.error('Erro ao atualizar nome ou equipe da conexão.')
        return
      }
      toast.success('Conexão atualizada.')
      await loadManagedWhatsApp({ silent: true })
    } finally {
      setSavingMetaId(null)
    }
  }

  useEffect(() => {
    void loadManagedWhatsApp()
  }, [loadManagedWhatsApp])

  // Realtime updates scoped strictly to the active workspace/tenant
  useEffect(() => {
    const filterCol = currentTenant?.organization_id ? 'workspace_id' : currentTenant?.id ? 'tenant_id' : null
    const filterVal = currentTenant?.organization_id || currentTenant?.id || null
    if (!filterCol || !filterVal) return

    const channel = supabase
      .channel(`conexoes-wa-${filterVal}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'whatsapp_sessions',
          filter: `${filterCol}=eq.${filterVal}`,
        },
        () => {
          void loadManagedWhatsApp({ silent: true })
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.organization_id, currentTenant?.id, loadManagedWhatsApp])

  const handleDisconnectSession = async (sessionId: string) => {
    if (!currentTenant?.organization_id || disconnectingId) return
    setDisconnectingId(sessionId)
    try {
      const res = await fetch('/api/integrations/whatsapp/disconnect', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-organization-id': currentTenant.organization_id,
        },
        body: JSON.stringify({ sessionId }),
      })
      if (!res.ok) {
        toast.error('Não foi possível desconectar este número agora.')
        return
      }
      toast.success('Número desconectado e sessão removida do WAHA.')
      await loadManagedWhatsApp({ silent: true })
    } catch {
      toast.error('Erro de conexão ao desconectar.')
    } finally {
      setDisconnectingId(null)
    }
  }

  const handleSaveUnofficialApi = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant) return
    if (!apiForm.nome.trim() || !apiForm.baseUrl.trim() || !apiForm.token.trim()) {
      toast.error('Preencha nome, URL da API e token.')
      return
    }
    const { data, error } = await supabase.functions.invoke('whatsapp-api-config', {
      body: {
        action: 'create',
        tenant_id: currentTenant.id,
        provider: apiForm.provider,
        nome: apiForm.nome.trim(),
        base_url: apiForm.baseUrl.trim(),
        instance_id: apiForm.instanceId.trim(),
        token: apiForm.token.trim(),
        client_token: apiForm.clientToken.trim(),
      },
    })
    if (error || !data?.config) {
      toast.error(data?.error || 'Erro ao salvar credencial.')
      return
    }
    setUnofficialApis((prev) => [data.config as SafeApiConfig, ...prev])
    setApiForm({
      provider: 'w-api',
      nome: '',
      baseUrl: '',
      instanceId: '',
      token: '',
      clientToken: '',
    })
    setShowApiForm(false)
    toast.success(`${PROVIDER_LABELS[apiForm.provider]} conectada no servidor.`)
  }

  const toggleUnofficialActive = async (api: SafeApiConfig) => {
    const nextAtivo = !api.ativo
    setUnofficialApis((prev) =>
      prev.map((a) => (a.id === api.id ? { ...a, ativo: nextAtivo } : a))
    )
    const { data, error } = await supabase.functions.invoke('whatsapp-api-config', {
      body: {
        action: 'toggle',
        tenant_id: api.tenant_id,
        id: api.id,
        ativo: nextAtivo,
      },
    })
    if (error || !data?.config) {
      toast.error('Erro ao atualizar status.')
      setUnofficialApis((prev) =>
        prev.map((a) => (a.id === api.id ? { ...a, ativo: api.ativo } : a))
      )
    }
  }

  const deleteUnofficialApi = async (api: SafeApiConfig) => {
    setUnofficialApis((prev) => prev.filter((a) => a.id !== api.id))
    const { data, error } = await supabase.functions.invoke('whatsapp-api-config', {
      body: {
        action: 'delete',
        tenant_id: api.tenant_id,
        id: api.id,
      },
    })
    if (error || !data?.ok) {
      toast.error('Erro ao remover conexão.')
      await loadUnofficialApis()
    } else {
      toast.success('Conexão removida.')
    }
  }

  const webhookUrl = import.meta.env.VITE_SUPABASE_URL
    ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/waha-webhook`
    : `${window.location.origin}/api/webhooks/waha`

  const copyText = (text: string, label: string) => {
    void navigator.clipboard.writeText(text)
    toast.success(`${label} copiada.`)
  }

  const activeSessions = sessions.filter(
    (s) => s.status === 'connected' || s.status === 'connecting'
  )
  const connectedCount = sessions.filter((s) => s.status === 'connected').length
  const primarySession = activeSessions[0] ?? null
  const primaryStatus: WhatsAppServerStatus = primarySession?.status ?? 'disconnected'
  const primaryBadge = MANAGED_STATUS_STYLE[primaryStatus]
  const isConnected = primaryStatus === 'connected'
  const primaryPhone =
    primarySession?.phoneMasked || formatMaskedPhoneClient(primarySession?.phoneLast4)

  if (loading) {
    return <ConexoesSkeleton />
  }

  // Restricted member view: show ONLY phone number and device name delegated to this member
  if (!isManager) {
    return (
      <div className={embedded ? 'space-y-5' : 'p-5 sm:p-7 max-w-[1040px] mx-auto space-y-6'}>
        {embedded ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              Aparelhos e números de WhatsApp delegados a você
            </p>
            {planLimit && activeSessions.length < planLimit.maxNumbers && (
              <FintechButton
                variant="contrast"
                onClick={() => {
                  setQrForceNew(true)
                  setQrModalOpen(true)
                }}
              >
                <QrCode className="w-4 h-4" />
                <span>Conectar meu WhatsApp</span>
              </FintechButton>
            )}
          </div>
        ) : (
          <PageHeader
            title="Conexões"
            subtitle="Aparelhos e números de WhatsApp delegados a você"
            actions={
              planLimit && activeSessions.length < planLimit.maxNumbers ? (
                <FintechButton
                  variant="contrast"
                  onClick={() => {
                    setQrForceNew(true)
                    setQrModalOpen(true)
                  }}
                >
                  <QrCode className="w-4 h-4" />
                  <span>Conectar meu WhatsApp</span>
                </FintechButton>
              ) : undefined
            }
          />
        )}

        {loadError ? (
          <FintechCard className="p-6 text-center text-[13px] text-[var(--crm-danger-text)]">
            {loadError}
          </FintechCard>
        ) : sessions.length === 0 ? (
          <EmptyStateCard
            icon={Smartphone}
            title="Nenhum número delegado a você"
            description="Quando o gestor delegar um aparelho WhatsApp para você ou sua equipe, o nome e o telefone aparecerão aqui."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sessions.map((sess) => {
              const phone = sess.phoneMasked || formatMaskedPhoneClient(sess.phoneLast4)
              return (
                <FintechCard key={sess.id} className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                      {sess.displayName || 'Aparelho WhatsApp'}
                    </p>
                    <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums truncate">
                      {phone || 'Aguardando pareamento'}
                    </p>
                  </div>
                </FintechCard>
              )
            })}
          </div>
        )}

        <WhatsAppQrModal
          open={qrModalOpen}
          onClose={() => {
            setQrModalOpen(false)
            setQrForceNew(false)
          }}
          canManage={true}
          memberMode={true}
          displayName={newDeviceName || 'Meu WhatsApp'}
          workspaceId={currentTenant?.organization_id ?? null}
          tenantId={currentTenant?.id ?? null}
          isStaff={false}
          onStatusChanged={() => {
            void loadManagedWhatsApp({ silent: true })
          }}
        />
      </div>
    )
  }

  return (
    <div className={embedded ? 'space-y-6' : 'p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6'}>
      {embedded ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <FintechButton variant="secondary" onClick={() => setShowApiForm((v) => !v)}>
            <Plug className="w-4 h-4" />
            <span>{showApiForm ? 'Fechar formulário' : 'Conectar API própria'}</span>
          </FintechButton>
          <FintechButton
            variant="contrast"
            onClick={() => {
              setQrForceNew(Boolean(planLimit && activeSessions.length > 0 && activeSessions.length < planLimit.maxNumbers))
              setQrModalOpen(true)
            }}
          >
            <QrCode className="w-4 h-4" />
            <span>
              {planLimit && activeSessions.length > 0 && activeSessions.length < planLimit.maxNumbers
                ? 'Adicionar novo número'
                : isConnected
                  ? 'Gerenciar conexão'
                  : 'Gerar QR Code'}
            </span>
          </FintechButton>
        </div>
      ) : (
        <PageHeader
          title="Conexões"
          subtitle="Conecte o canal WhatsApp via QR Code, nomeie aparelhos e roteie para equipes"
          actions={
            <>
              <FintechButton variant="secondary" onClick={() => setShowApiForm((v) => !v)}>
                <Plug className="w-4 h-4" />
                <span>{showApiForm ? 'Fechar formulário' : 'Conectar API própria'}</span>
              </FintechButton>
              <FintechButton
                variant="contrast"
                onClick={() => {
                  setQrForceNew(Boolean(planLimit && activeSessions.length > 0 && activeSessions.length < planLimit.maxNumbers))
                  setQrModalOpen(true)
                }}
              >
                <QrCode className="w-4 h-4" />
                <span>
                  {planLimit && activeSessions.length > 0 && activeSessions.length < planLimit.maxNumbers
                    ? 'Adicionar novo número'
                    : isConnected
                      ? 'Gerenciar conexão'
                      : 'Gerar QR Code'}
                </span>
              </FintechButton>
            </>
          }
        />
      )}

      {/* Seção 1: Canal WhatsApp gerenciado */}
      <section data-tour-focus="conexoes-channels" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Canal WhatsApp
          </h2>
          {planLimit && (
            <span className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
              {connectedCount} de {planLimit.maxNumbers} números ativos
            </span>
          )}
        </div>

        {loadError ? (
          <FintechCard className="flex flex-col items-center justify-center text-center py-10 space-y-4">
            <div className="w-11 h-11 rounded-full bg-[var(--crm-danger-soft)] text-[var(--crm-danger-text)] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Erro ao carregar conexões do WhatsApp
              </h3>
              <p className="text-[13px] text-[var(--crm-text-muted)]">{loadError}</p>
            </div>
            <FintechButton variant="contrast" onClick={() => void loadManagedWhatsApp()}>
              <RefreshCw className="w-4 h-4" />
              <span>Tentar novamente</span>
            </FintechButton>
          </FintechCard>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Cartão principal do canal WhatsApp */}
            <FintechCard className="lg:col-span-5 flex flex-col justify-between space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                      WhatsApp
                    </h3>
                    <p className="text-[13px] text-[var(--crm-text-muted)] truncate tabular-nums">
                      {primaryPhone || 'Nenhum número vinculado'}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={primaryBadge.tone} dot>
                  {primaryBadge.label}
                </StatusBadge>
              </div>

              {primarySession?.connectedAt && isConnected && (
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Conectado em {formatConnectedDatePtBr(primarySession.connectedAt)}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--crm-border)]">
                <FintechButton variant="contrast" onClick={() => setQrModalOpen(true)}>
                  <QrCode className="w-4 h-4" />
                  <span>{isConnected ? 'Gerenciar conexão' : 'Conectar WhatsApp'}</span>
                </FintechButton>
                <FintechButton
                  variant="secondary"
                  onClick={() => void loadManagedWhatsApp({ silent: false })}
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Atualizar status</span>
                </FintechButton>
              </div>
            </FintechCard>

            {/* Lista de sessões ou estado vazio */}
            <div className="lg:col-span-7">
              {activeSessions.length === 0 ? (
                <EmptyStateCard
                  icon={Radio}
                  title="Nenhuma conexão WhatsApp ativa"
                  description="Clique em Conectar WhatsApp para aceitar os termos e escanear o QR Code com seu celular."
                  action={
                    <FintechButton variant="contrast" onClick={() => setQrModalOpen(true)}>
                      <QrCode className="w-4 h-4" />
                      <span>Gerar QR Code</span>
                    </FintechButton>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {activeSessions.map((sess) => {
                    const st = MANAGED_STATUS_STYLE[sess.status]
                    const phone = sess.phoneMasked || formatMaskedPhoneClient(sess.phoneLast4)
                    return (
                      <FintechCard key={sess.id} className="space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
                              <Smartphone className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                                {sess.displayName || 'Aparelho WhatsApp'}
                              </p>
                              <p className="text-[13px] text-[var(--crm-text-muted)] truncate tabular-nums">
                                {phone || 'Número em pareamento'}
                                {sess.assignedTeamName ? ` · Equipe: ${sess.assignedTeamName}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <StatusBadge tone={st.tone} dot>
                              {st.label}
                            </StatusBadge>
                            <FintechButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setQrForceNew(false)
                                setQrModalOpen(true)
                              }}
                            >
                              {sess.status === 'connected' ? 'Gerenciar' : 'Exibir QR'}
                            </FintechButton>
                            <FintechButton
                              variant="ghost"
                              size="sm"
                              loading={disconnectingId === sess.id}
                              onClick={() => void handleDisconnectSession(sess.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5 text-[var(--crm-danger-text)]" />
                              <span className="text-[var(--crm-danger-text)]">Desconectar</span>
                            </FintechButton>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-[var(--crm-border)] items-center">
                          <input
                            type="text"
                            placeholder="Nome do aparelho (ex: Comercial Principal)"
                            value={editingNames[sess.id] ?? sess.displayName ?? ''}
                            onChange={(e) =>
                              setEditingNames((prev) => ({ ...prev, [sess.id]: e.target.value }))
                            }
                            className="sm:col-span-5 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                          />
                          <select
                            value={sess.assignedTeamId || ''}
                            onChange={(e) =>
                              void handleSaveSessionMeta(sess.id, {
                                assignedTeamId: e.target.value || null,
                              })
                            }
                            className="sm:col-span-5 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                          >
                            <option value="">Roteamento padrão (workspace inteiro)</option>
                            {teams.map((t) => (
                              <option key={t.id} value={t.id}>
                                Rotear para equipe: {t.nome}
                              </option>
                            ))}
                          </select>
                          <FintechButton
                            variant="secondary"
                            size="sm"
                            loading={savingMetaId === sess.id}
                            className="sm:col-span-2"
                            onClick={() =>
                              void handleSaveSessionMeta(sess.id, {
                                displayName: (editingNames[sess.id] ?? '').trim() || undefined,
                              })
                            }
                          >
                            Salvar
                          </FintechButton>
                        </div>
                      </FintechCard>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Seção 2: APIs WhatsApp externas */}
      <section className="space-y-4 pt-2 border-t border-[var(--crm-border)]">
        <div className="space-y-1">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            APIs externas (W-API, Z-API e Evolution)
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Conecte usando suas próprias credenciais de instância e token.
          </p>
        </div>

        <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text-muted)] shrink-0">
              <Webhook className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[var(--crm-text)]">
                URL de webhook para receber mensagens
              </p>
              <p className="text-[12px] text-[var(--crm-text-muted)] truncate">{webhookUrl}</p>
            </div>
          </div>
          <FintechButton
            variant="secondary"
            size="sm"
            onClick={() => copyText(webhookUrl, 'URL de webhook')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar URL</span>
          </FintechButton>
        </FintechCard>

        {showApiForm && (
          <FintechCard>
            <form onSubmit={(e) => void handleSaveUnofficialApi(e)} className="space-y-4">
              <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Credenciais da API externa
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Provedor
                  </label>
                  <select
                    value={apiForm.provider}
                    onChange={(e) =>
                      setApiForm((f) => ({
                        ...f,
                        provider: e.target.value as UnofficialProvider,
                      }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    <option value="w-api">W-API</option>
                    <option value="z-api">Z-API</option>
                    <option value="evolution">Evolution API</option>
                    <option value="custom">Outra API</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Nome da conexão
                  </label>
                  <input
                    type="text"
                    required
                    value={apiForm.nome}
                    onChange={(e) => setApiForm((f) => ({ ...f, nome: e.target.value }))}
                    placeholder="Ex: Comercial W-API"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    URL base da API
                  </label>
                  <input
                    type="url"
                    required
                    value={apiForm.baseUrl}
                    onChange={(e) => setApiForm((f) => ({ ...f, baseUrl: e.target.value }))}
                    placeholder={
                      apiForm.provider === 'z-api'
                        ? 'https://api.z-api.io/instances/INSTANCIA/token/TOKEN'
                        : 'https://api.w-api.app/v1'
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Instance ID
                  </label>
                  <input
                    type="text"
                    value={apiForm.instanceId}
                    onChange={(e) => setApiForm((f) => ({ ...f, instanceId: e.target.value }))}
                    placeholder="ID da instância no provedor"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Token ou API Key
                  </label>
                  <input
                    type="password"
                    required
                    value={apiForm.token}
                    onChange={(e) => setApiForm((f) => ({ ...f, token: e.target.value }))}
                    placeholder="Token de autenticação"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Client-Token (opcional)
                  </label>
                  <input
                    type="password"
                    value={apiForm.clientToken}
                    onChange={(e) => setApiForm((f) => ({ ...f, clientToken: e.target.value }))}
                    placeholder="Exigido apenas em alguns provedores"
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <FintechButton
                  variant="secondary"
                  type="button"
                  onClick={() => setShowApiForm(false)}
                >
                  Cancelar
                </FintechButton>
                <FintechButton variant="contrast" type="submit">
                  Salvar conexão
                </FintechButton>
              </div>
            </form>
          </FintechCard>
        )}

        {loadingApis ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-[168px] rounded-2xl" />
            ))}
          </div>
        ) : unofficialApis.length === 0 && !showApiForm ? (
          <EmptyStateCard
            icon={KeyRound}
            title="Nenhuma API externa configurada"
            description="Adicione credenciais da W-API, Z-API ou Evolution API para conectar números externos."
            action={
              <FintechButton variant="secondary" onClick={() => setShowApiForm(true)}>
                <Plug className="w-4 h-4" />
                <span>Conectar API própria</span>
              </FintechButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {unofficialApis.map((api) => (
              <FintechCard key={api.id} className="flex flex-col justify-between space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone="success">
                        {PROVIDER_LABELS[api.provider]}
                      </StatusBadge>
                      <span className="inline-flex items-center gap-1 text-[12px] text-[var(--crm-text-subtle)]">
                        <ShieldCheck className="w-3.5 h-3.5 text-[var(--crm-success)]" />
                        Protegido
                      </span>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                      {api.nome}
                    </h3>
                  </div>
                  <ToggleSwitch
                    checked={api.ativo}
                    onChange={() => void toggleUnofficialActive(api)}
                    label={`Ativar ou pausar ${api.nome}`}
                  />
                </div>

                <div className="space-y-1 text-[12px] text-[var(--crm-text-muted)]">
                  <p className="truncate">URL: {api.base_url}</p>
                  {api.instance_id && <p className="truncate">Instância: {api.instance_id}</p>}
                  <p className="truncate">Token: {api.token_masked || '••••'}</p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--crm-border)]">
                  <StatusBadge tone={api.ativo ? 'success' : 'neutral'}>
                    {api.ativo ? 'Ativa' : 'Pausada'}
                  </StatusBadge>
                  <button
                    type="button"
                    onClick={() => void deleteUnofficialApi(api)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--crm-danger-text)] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                </div>
              </FintechCard>
            ))}
          </div>
        )}
      </section>

      <WhatsAppQrModal
        open={qrModalOpen}
        onClose={() => {
          setQrModalOpen(false)
          setQrForceNew(false)
          setNewDeviceName('')
          setNewDeviceTeamId('')
        }}
        canManage={true}
        forceNew={qrForceNew}
        displayName={newDeviceName || undefined}
        assignedTeamId={newDeviceTeamId || null}
        workspaceId={currentTenant?.organization_id ?? null}
        tenantId={currentTenant?.id ?? null}
        isStaff={Boolean(profile?.is_super_admin)}
        onStatusChanged={() => {
          void loadManagedWhatsApp({ silent: true })
        }}
      />
    </div>
  )
}
