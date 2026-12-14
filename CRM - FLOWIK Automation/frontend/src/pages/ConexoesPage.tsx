import React, { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  Radio,
  QrCode,
  PowerOff,
  RefreshCw,
  Smartphone,
  AlertTriangle,
  X,
  CheckCircle2,
  Loader2,
  KeyRound,
  Plus,
  Trash2,
  ShieldCheck,
  Copy,
  Webhook,
  Plug,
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
  custom: 'Outra API Não Oficial',
}

const STATUS_STYLE: Record<
  Session['status'],
  { label: string; badge: string }
> = {
  STOPPED: {
    label: 'Desconectado',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  STARTING: {
    label: 'Iniciando...',
    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  },
  SCAN_QR_CODE: {
    label: 'Aguardando QR Code',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  WORKING: {
    label: 'Conectado',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  FAILED: {
    label: 'Falha',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  },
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

  // APIs não oficiais — gerenciadas via Edge Function segura (sem expor tokens no navegador)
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

  // ── Carregar APIs não-oficiais mascaradas via Edge Function segura ───────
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
    loadUnofficialApis()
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
    loadSessions()
  }, [currentTenant?.id])

  // Realtime em whatsapp_sessions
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
          loadSessions()
          if (
            payload.eventType === 'UPDATE' &&
            (payload.new as Session).status === 'WORKING'
          ) {
            setActiveQrSession(null)
            setQrModalOpen(false)
            setQrImage(null)
            toast.success('WhatsApp conectado com sucesso!')
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [currentTenant?.id])

  // Polling a cada 5s enquanto houver sessão aguardando QR Code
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

    fetchQr()
    const timer = setInterval(fetchQr, 5000)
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
      toast.success('Sessão iniciada! Escaneie o QR Code na seção abaixo.')
      if (data?.session?.session_name) {
        setActiveQrSession(data.session.session_name)
        setQrModalOpen(true)
      }
      loadSessions()
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'WAHA fora do ar ou Edge Function não configurada.'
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
      loadSessions()
    }
  }

  const handleSaveUnofficialApi = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant) return
    if (!apiForm.nome.trim() || !apiForm.baseUrl.trim() || !apiForm.token.trim()) {
      toast.error('Preencha Nome, URL da API e Token.')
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
    setApiForm({ provider: 'w-api', nome: '', baseUrl: '', instanceId: '', token: '', clientToken: '' })
    setShowApiForm(false)
    toast.success(`${PROVIDER_LABELS[apiForm.provider]} conectada e protegida no servidor!`)
  }

  const toggleUnofficialActive = async (api: SafeApiConfig) => {
    const nextAtivo = !api.ativo
    setUnofficialApis((prev) => prev.map((a) => (a.id === api.id ? { ...a, ativo: nextAtivo } : a)))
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
      setUnofficialApis((prev) => prev.map((a) => (a.id === api.id ? { ...a, ativo: api.ativo } : a)))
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
      loadUnofficialApis()
    } else {
      toast.success('Conexão de API removida.')
    }
  }

  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL || 'https://seu-projeto.supabase.co'}/functions/v1/waha-webhook`

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text)
    toast.success(`${label} copiado!`)
  }

  return (
    <div className="h-full overflow-y-auto p-5 space-y-6">
      {/* Header Corporativo */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight">
            Conexões WhatsApp
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Conecte via QR Code (WAHA) ou utilize credenciais de APIs externas (W-API, Z-API, Evolution)
          </p>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SEÇÃO 1: WAHA — Escanear QR Code
      ══════════════════════════════════════════════════════════════ */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
              Conexão via WAHA (QR Code)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={customWahaUrl}
              onChange={(e) => setCustomWahaUrl(e.target.value)}
              placeholder="URL WAHA opcional (ex: https://waha.seudominio.com)"
              className="w-64 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs text-[#1E232B] dark:text-white focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              onClick={handleConnect}
              disabled={connecting}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
            >
              {connecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <QrCode className="w-3.5 h-3.5" />
              )}
              Gerar QR Code WAHA
            </button>
          </div>
        </div>

        {/* Painel de Leitura do QR Code WAHA diretamente na página */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-5 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-full flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E232B] dark:text-slate-100 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Scanner QR Code WAHA
              </span>
              {activeQrSession && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-[#1D4ED8] dark:text-blue-300">
                  {activeQrSession}
                </span>
              )}
            </div>

            <div className="w-48 h-48 rounded-md bg-[#F8FAFC] dark:bg-[#1E232B] border border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-center p-3">
              {!activeQrSession ? (
                <div className="space-y-2 text-slate-400">
                  <QrCode className="w-10 h-10 mx-auto opacity-40" />
                  <p className="text-[11px] leading-relaxed">
                    Clique em <strong>Gerar QR Code WAHA</strong> para iniciar o pareamento.
                  </p>
                </div>
              ) : qrError ? (
                <div className="space-y-2 px-2">
                  <AlertTriangle className="w-7 h-7 text-amber-500 mx-auto" />
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{qrError}</p>
                </div>
              ) : qrImage ? (
                <img src={qrImage} alt="QR Code WAHA" className="w-full h-full object-contain rounded-lg" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
                  Carregando QR Code...
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Abra o WhatsApp &gt; Dispositivos conectados &gt; Conectar dispositivo e aponte a câmera.
            </p>
          </div>

          {/* Sessões WAHA e Nota */}
          <div className="lg:col-span-2 space-y-4">
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-bold">Nota sobre WAHA Core vs Plus</p>
                <p>
                  O WAHA Core (gratuito) suporta apenas 1 sessão simultânea. Para múltiplos
                  clientes no mesmo servidor, utilize WAHA Plus ou informe uma URL dedicada por
                  instância no campo acima.
                </p>
              </div>
            </div>

            {loading ? (
              <div className="text-xs text-slate-400 p-4">Carregando sessões...</div>
            ) : sessions.length === 0 ? (
              <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 bg-white dark:bg-slate-900">
                <Radio className="w-8 h-8 text-slate-300 mx-auto" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Nenhuma sessão WAHA ativa
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Gere um QR Code acima para vincular um número WhatsApp via WAHA a este workspace.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {sessions.map((sess) => {
                  const st = STATUS_STYLE[sess.status]
                  return (
                    <div
                      key={sess.id}
                      className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center shrink-0">
                            <Smartphone className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {sess.nome_perfil || sess.session_name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {sess.numero || 'Número não pareado'}
                            </p>
                          </div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${st.badge}`}>
                          {st.label}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 font-mono truncate">
                        Sessão: {sess.session_name}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        {sess.status !== 'WORKING' && (
                          <button
                            onClick={() => {
                              setActiveQrSession(sess.session_name)
                              setQrModalOpen(true)
                            }}
                            className="flex-1 py-2 px-3 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" /> Exibir QR
                          </button>
                        )}
                        <button
                          onClick={handleConnect}
                          className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Reiniciar
                        </button>
                        <button
                          onClick={() => handleLogout(sess.session_name)}
                          className="py-2 px-3 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <PowerOff className="w-3.5 h-3.5" /> Desconectar
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════
          SEÇÃO 2: APIs Não Oficiais (W-API, Z-API, Evolution, etc.)
      ══════════════════════════════════════════════════════════════ */}
      <section className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Plug className="w-5 h-5 text-emerald-600" />
              APIs Não Oficiais (W-API, Z-API, Evolution)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Conecte usando suas próprias credenciais de acesso (Instance ID, Token e URL da API)
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowApiForm((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {showApiForm ? 'Fechar Formulário' : 'Conectar API Própria'}
          </button>
        </div>

        {/* Webhook URL helper para colar na W-API / Z-API */}
        <div className="p-3.5 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Webhook className="w-4 h-4 text-[#1D4ED8] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E232B] dark:text-slate-200">
                URL de Webhook para receber mensagens na W-API / Z-API
              </p>
              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                {webhookUrl}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText(webhookUrl, 'Webhook URL')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] hover:bg-slate-50 dark:hover:bg-[#2F3643] text-xs font-semibold cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" /> Copiar URL
          </button>
        </div>

        {/* Formulário de Nova Credencial */}
        {showApiForm && (
          <form
            onSubmit={handleSaveUnofficialApi}
            className="p-5 rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              Credenciais da API Não Oficial
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="w-api">W-API</option>
                  <option value="z-api">Z-API</option>
                  <option value="evolution">Evolution API</option>
                  <option value="custom">Outra API</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nome da Conexão *
                </label>
                <input
                  type="text"
                  required
                  value={apiForm.nome}
                  onChange={(e) => setApiForm((f) => ({ ...f, nome: e.target.value }))}
                  placeholder="Ex: Comercial W-API"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  URL Base / Endpoint da API *
                </label>
                <input
                  type="url"
                  required
                  value={apiForm.baseUrl}
                  onChange={(e) => setApiForm((f) => ({ ...f, baseUrl: e.target.value }))}
                  placeholder={
                    apiForm.provider === 'z-api'
                      ? 'https://api.z-api.io/instances/SUA_INSTANCIA/token/SEU_TOKEN'
                      : 'https://api.w-api.app/v1'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Instance ID
                </label>
                <input
                  type="text"
                  value={apiForm.instanceId}
                  onChange={(e) => setApiForm((f) => ({ ...f, instanceId: e.target.value }))}
                  placeholder="ID da instância no painel do provedor"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Token / API Key *
                </label>
                <input
                  type="password"
                  required
                  value={apiForm.token}
                  onChange={(e) => setApiForm((f) => ({ ...f, token: e.target.value }))}
                  placeholder="Seu token secreto de autenticação"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Client-Token (opcional — Z-API)
                </label>
                <input
                  type="password"
                  value={apiForm.clientToken}
                  onChange={(e) => setApiForm((f) => ({ ...f, clientToken: e.target.value }))}
                  placeholder="Client-Token de segurança (se exigido)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowApiForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
              >
                Salvar e Conectar API
              </button>
            </div>
          </form>
        )}

        {/* Lista de APIs Não Oficiais Salvas */}
        {loadingApis ? (
          <div className="flex items-center justify-center p-8 text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-xs">Carregando APIs...</span>
          </div>
        ) : unofficialApis.length === 0 && !showApiForm ? (
          <div className="p-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2 bg-white dark:bg-slate-900">
            <KeyRound className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Nenhuma API externa configurada
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Clique em "Conectar API Própria" para adicionar suas credenciais da W-API, Z-API ou Evolution API.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {unofficialApis.map((api) => (
              <div
                key={api.id}
                className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      {PROVIDER_LABELS[api.provider]}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5 truncate">
                      {api.nome}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleUnofficialActive(api)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                      api.ativo
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {api.ativo ? 'Ativa' : 'Pausada'}
                  </button>
                </div>

                <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <p className="truncate">
                    <strong>URL:</strong> {api.base_url}
                  </p>
                  {api.instance_id && (
                    <p className="truncate font-mono">
                      <strong>Instance:</strong> {api.instance_id}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="truncate">
                      <strong>Token:</strong> {api.token_masked || '••••'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 shrink-0">
                      <ShieldCheck className="w-3 h-3" /> Protegido
                    </span>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => deleteUnofficialApi(api)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal QR Code (opcional quando clicar em Exibir QR) */}
      {qrModalOpen && activeQrSession && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Parear WhatsApp ({activeQrSession})
              </h3>
              <button
                onClick={() => setQrModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center justify-center p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 min-h-[240px]">
              {qrError ? (
                <div className="text-center space-y-2">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="text-xs text-slate-600 dark:text-slate-300">{qrError}</p>
                </div>
              ) : qrImage ? (
                <img src={qrImage} alt="QR Code WhatsApp" className="w-52 h-52 rounded-lg" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin text-[#1D4ED8]" />
                  Gerando QR Code...
                </div>
              )}
            </div>

            <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-decimal list-inside">
              <li>Abra o WhatsApp no seu celular.</li>
              <li>Toque em <strong>Dispositivos conectados</strong> &gt; <strong>Conectar dispositivo</strong>.</li>
              <li>Aponte a câmera para o QR Code acima (atualiza automaticamente a cada 5s).</li>
            </ol>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#1D4ED8] dark:text-blue-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Aguardando leitura via Realtime...
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
