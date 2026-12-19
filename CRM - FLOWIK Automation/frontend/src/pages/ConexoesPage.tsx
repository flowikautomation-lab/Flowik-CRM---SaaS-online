import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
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
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  MessageCircle,
  Plug,
  PowerOff,
  QrCode,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  Webhook,
  X,
} from 'lucide-react'

type Session = Tables<'whatsapp_sessions'>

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

type UnofficialProvider = 'w-api' | 'z-api' | 'evolution' | 'custom'

const PROVIDER_LABELS: Record<UnofficialProvider, string> = {
  'w-api': 'W-API',
  'z-api': 'Z-API',
  evolution: 'Evolution API',
  custom: 'API externa',
}

const STATUS_STYLE: Record<Session['status'], { label: string; tone: BadgeTone }> = {
  STOPPED: { label: 'Desconectado', tone: 'neutral' },
  STARTING: { label: 'Iniciando', tone: 'info' },
  SCAN_QR_CODE: { label: 'Aguardando QR', tone: 'warning' },
  WORKING: { label: 'Conectado', tone: 'success' },
  FAILED: { label: 'Falha', tone: 'danger' },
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
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-40 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <SkeletonBlock className="lg:col-span-4 h-[340px] rounded-2xl" />
        <div className="lg:col-span-8 space-y-4">
          <SkeletonBlock className="h-[180px] rounded-2xl" />
          <SkeletonBlock className="h-[88px] rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

export function ConexoesPage() {
  const { currentTenant } = useTenant()
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [connecting, setConnecting] = useState(false)
  const [customWahaUrl, setCustomWahaUrl] = useState('')
  const [activeQrSession, setActiveQrSession] = useState<string | null>(null)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [qrImage, setQrImage] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)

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
    if (!currentTenant) return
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
  }, [currentTenant?.id])

  useEffect(() => {
    void loadUnofficialApis()
  }, [loadUnofficialApis])

  const loadSessions = async () => {
    if (!currentTenant) return
    setLoading(true)
    const { data, error } = await supabase
      .from('whatsapp_sessions')
      .select('*')
      .eq('tenant_id', currentTenant.id)
      .order('criado_em', { ascending: false })

    if (!error && data) {
      setSessions(data)
      const pendingQr = data.find((s) => s.status === 'SCAN_QR_CODE')
      if (pendingQr && !activeQrSession) {
        setActiveQrSession(pendingQr.session_name)
      }
    }
    setLoading(false)
  }

  useEffect(() => {
    void loadSessions()
  }, [currentTenant?.id])

  useEffect(() => {
    if (!currentTenant) return
    const channel = supabase
      .channel(`sessions-${currentTenant.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'whatsapp_sessions',
          filter: `tenant_id=eq.${currentTenant.id}`,
        },
        (payload) => {
          void loadSessions()
          if (payload.eventType === 'UPDATE' && (payload.new as Session).status === 'WORKING') {
            setActiveQrSession(null)
            setQrModalOpen(false)
            setQrImage(null)
            toast.success('WhatsApp conectado com sucesso.')
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [currentTenant?.id])

  useEffect(() => {
    if (!activeQrSession || !currentTenant) return

    let active = true
    const fetchQr = async () => {
      const { data, error } = await supabase.functions.invoke('waha-qr', {
        body: { tenant_id: currentTenant.id, session_name: activeQrSession },
      })
      if (!active) return
      if (error || data?.error) {
        setQrError(data?.error || 'QR Code expirado ou WAHA indisponível no momento.')
      } else if (data?.qr) {
        setQrImage(data.qr)
        setQrError(null)
      }
    }

    void fetchQr()
    const timer = setInterval(() => void fetchQr(), 5000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [activeQrSession, currentTenant?.id])

  const handleConnect = async () => {
    if (!currentTenant) return
    setConnecting(true)
    try {
      const { data, error } = await supabase.functions.invoke('waha-connect', {
        body: {
          tenant_id: currentTenant.id,
          ...(customWahaUrl.trim() ? { waha_url: customWahaUrl.trim() } : {}),
        },
      })
      if (error) throw error
      if (data?.error) {
        toast.error(data.error)
        return
      }
      toast.success('Sessão iniciada. Escaneie o QR Code.')
      if (data?.session?.session_name) {
        setActiveQrSession(data.session.session_name)
        setQrModalOpen(true)
      }
      await loadSessions()
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : 'WAHA indisponível ou função não configurada.'
      )
    } finally {
      setConnecting(false)
    }
  }

  const handleLogout = async (sessionName: string) => {
    if (!currentTenant) return
    const { error } = await supabase.functions.invoke('waha-logout', {
      body: { tenant_id: currentTenant.id, session_name: sessionName },
    })
    if (error) {
      toast.error('Erro ao desconectar sessão.')
    } else {
      toast.success('Sessão desconectada.')
      if (activeQrSession === sessionName) {
        setActiveQrSession(null)
        setQrImage(null)
      }
      await loadSessions()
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

  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL || 'https://seu-projeto.supabase.co'}/functions/v1/waha-webhook`

  const copyText = (text: string, label: string) => {
    void navigator.clipboard.writeText(text)
    toast.success(`${label} copiada.`)
  }

  if (loading) {
    return <ConexoesSkeleton />
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Conexões"
        subtitle="Conecte o canal WhatsApp via QR Code (WAHA) ou credenciais de APIs externas"
        actions={
          <>
            <FintechButton variant="secondary" onClick={() => setShowApiForm((v) => !v)}>
              <Plug className="w-4 h-4" />
              <span>{showApiForm ? 'Fechar formulário' : 'Conectar API própria'}</span>
            </FintechButton>
            <FintechButton
              variant="contrast"
              loading={connecting}
              onClick={() => void handleConnect()}
            >
              <QrCode className="w-4 h-4" />
              <span>Gerar QR Code</span>
            </FintechButton>
          </>
        }
      />

      {/* Seção 1: Canal WhatsApp (WAHA) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Canal WhatsApp (WAHA)
          </h2>
          <input
            type="url"
            value={customWahaUrl}
            onChange={(e) => setCustomWahaUrl(e.target.value)}
            placeholder="URL WAHA opcional (https://waha.seudominio.com)"
            className="w-full sm:w-80 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Card de Pareamento QR */}
          <FintechCard className="lg:col-span-4 flex flex-col items-center text-center space-y-4">
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                  WhatsApp QR
                </span>
              </div>
              {activeQrSession ? (
                <StatusBadge tone="warning">Aguardando</StatusBadge>
              ) : (
                <StatusBadge tone="neutral">Inativo</StatusBadge>
              )}
            </div>

            <div className="w-48 h-48 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center p-3">
              {!activeQrSession ? (
                <div className="space-y-2 text-[var(--crm-text-subtle)] px-2">
                  <QrCode className="w-10 h-10 mx-auto opacity-50" />
                  <p className="text-[12px] leading-relaxed">
                    Clique em Gerar QR Code para iniciar o pareamento.
                  </p>
                </div>
              ) : qrError ? (
                <div className="space-y-2 px-2">
                  <AlertTriangle className="w-7 h-7 text-[var(--crm-warning)] mx-auto" />
                  <p className="text-[12px] text-[var(--crm-text-muted)]">{qrError}</p>
                </div>
              ) : qrImage ? (
                <img
                  src={qrImage}
                  alt="QR Code WAHA"
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <div className="space-y-2 text-[12px] text-[var(--crm-text-muted)]">
                  <SkeletonBlock className="w-32 h-32 rounded-lg mx-auto" />
                  <p>Carregando QR Code...</p>
                </div>
              )}
            </div>

            <p className="text-[12px] text-[var(--crm-text-muted)] leading-relaxed">
              No celular, abra WhatsApp, acesse Dispositivos conectados e aponte a câmera.
            </p>
          </FintechCard>

          {/* Sessões WAHA */}
          <div className="lg:col-span-8 space-y-4">
            {sessions.length === 0 ? (
              <EmptyStateCard
                icon={Radio}
                title="Nenhuma sessão WhatsApp ativa"
                description="Gere um QR Code para vincular um número de WhatsApp via WAHA a este workspace."
                action={
                  <FintechButton
                    variant="contrast"
                    loading={connecting}
                    onClick={() => void handleConnect()}
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Gerar QR Code</span>
                  </FintechButton>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sessions.map((sess) => {
                  const st = STATUS_STYLE[sess.status]
                  return (
                    <FintechCard key={sess.id} className="flex flex-col justify-between space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#25D366] text-[#0D0D12] flex items-center justify-center shrink-0">
                            <Smartphone className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                              {sess.nome_perfil || sess.session_name}
                            </p>
                            <p className="text-[13px] text-[var(--crm-text-muted)] truncate tabular-nums">
                              {sess.numero || 'Número não pareado'}
                            </p>
                          </div>
                        </div>
                        <StatusBadge tone={st.tone} dot>
                          {st.label}
                        </StatusBadge>
                      </div>

                      <p className="text-[12px] text-[var(--crm-text-subtle)] truncate">
                        Sessão: {sess.session_name}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--crm-border)]">
                        {sess.status !== 'WORKING' && (
                          <FintechButton
                            variant="contrast"
                            size="sm"
                            onClick={() => {
                              setActiveQrSession(sess.session_name)
                              setQrModalOpen(true)
                            }}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Exibir QR</span>
                          </FintechButton>
                        )}
                        <FintechButton
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleConnect()}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Reiniciar</span>
                        </FintechButton>
                        <FintechButton
                          variant="dangerOutline"
                          size="sm"
                          onClick={() => void handleLogout(sess.session_name)}
                        >
                          <PowerOff className="w-3.5 h-3.5" />
                          <span>Desconectar</span>
                        </FintechButton>
                      </div>
                    </FintechCard>
                  )
                })}
              </div>
            )}

            <FintechCard padding="p-4" className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-[var(--crm-warning)] shrink-0 mt-0.5" />
              <p className="text-[13px] text-[var(--crm-text-muted)] leading-relaxed">
                O WAHA Core suporta 1 sessão simultânea. Para múltiplos números no mesmo servidor,
                use WAHA Plus ou informe uma URL dedicada acima.
              </p>
            </FintechCard>
          </div>
        </div>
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

      {/* Modal QR Code */}
      {qrModalOpen && activeQrSession && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Parear WhatsApp ${activeQrSession}`}
            className="w-full max-w-md bg-[var(--crm-surface)] rounded-2xl border border-[var(--crm-border)] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Parear WhatsApp ({activeQrSession})
              </h2>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Fechar modal"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] min-h-[240px]">
              {qrError ? (
                <div className="text-center space-y-2">
                  <AlertTriangle className="w-8 h-8 text-[var(--crm-warning)] mx-auto" />
                  <p className="text-[13px] text-[var(--crm-text-muted)]">{qrError}</p>
                </div>
              ) : qrImage ? (
                <img src={qrImage} alt="QR Code WhatsApp" className="w-52 h-52 rounded-lg" />
              ) : (
                <SkeletonBlock className="w-52 h-52 rounded-lg" />
              )}
            </div>

            <ol className="text-[13px] text-[var(--crm-text-muted)] space-y-1.5 list-decimal list-inside">
              <li>Abra o WhatsApp no seu celular.</li>
              <li>Toque em Dispositivos conectados e Conectar dispositivo.</li>
              <li>Aponte a câmera para o QR Code acima.</li>
            </ol>

            <div className="flex items-center justify-center gap-1.5 text-[12px] text-[var(--crm-success)] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Aguardando leitura do QR Code</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
