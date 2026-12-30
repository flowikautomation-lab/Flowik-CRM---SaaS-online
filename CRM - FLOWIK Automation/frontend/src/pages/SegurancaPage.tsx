import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
} from '@/components/ui/fintech'
import {
  setPrivacyMaskEnabled,
  usePrivacyMaskEnabled,
} from '@/components/ui/SensitiveValue'
import {
  Download,
  Eye,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

interface PanelMemberAccess {
  user_id: string
  role: string
  nome: string | null
  email: string | null
  ativo: boolean
  criado_em: string
  last_sign_in_at: string | null
}

interface SessionItem {
  id: string
  device_label: string
  last_activity_at: string
  expires_at: string
  isCurrent?: boolean
}

interface ApiKeyItem {
  id: string
  label: string
  key_prefix: string
  expires_at: string | null
  revoked_at: string | null
}

interface MfaFactorRow {
  id: string
  friendly_name?: string
  status?: string
}

function SegurancaSkeleton({ embedded = false }: { embedded?: boolean }) {
  return (
    <div
      className={embedded ? 'space-y-5 max-w-4xl' : 'p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5'}
      aria-busy="true"
      aria-label="Carregando segurança"
    >
      {!embedded && (
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
      )}
      <SkeletonBlock className="h-28 rounded-2xl" />
      <SkeletonBlock className="h-44 rounded-2xl" />
      <SkeletonBlock className="h-44 rounded-2xl" />
    </div>
  )
}

export function SegurancaSection({ embedded = false }: { embedded?: boolean }) {
  const { user } = useAuth()
  const { currentTenant, currentRole, canManageWorkspace } = useTenant()
  const [loading, setLoading] = useState(true)
  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [mfaFactors, setMfaFactors] = useState<MfaFactorRow[]>([])
  const [mfaModalOpen, setMfaModalOpen] = useState(false)
  const [mfaBusy, setMfaBusy] = useState(false)
  const [enrollData, setEnrollData] = useState<{
    id: string
    qrCode: string
    secret: string
  } | null>(null)
  const [mfaCode, setMfaCode] = useState('')
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([])
  const [panelMembers, setPanelMembers] = useState<PanelMemberAccess[]>([])
  const [newKeyLabel, setNewKeyLabel] = useState('')
  const [createdToken, setCreatedToken] = useState<string | null>(null)
  const [creatingKey, setCreatingKey] = useState(false)
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null)
  const privacyMaskEnabled = usePrivacyMaskEnabled()

  const buildHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const headers: Record<string, string> = {}
      if (includeJson) headers['Content-Type'] = 'application/json'
      if (currentTenant?.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      return headers
    },
    [currentTenant?.organization_id]
  )

  const refreshMfaFactors = useCallback(async () => {
    try {
      const { data } = await supabase.auth.mfa.listFactors()
      const list = (data?.totp || []) as MfaFactorRow[]
      setMfaFactors(list)
      setMfaEnabled(list.some((f) => f.status === 'verified'))
    } catch {
      setMfaFactors([])
      setMfaEnabled(false)
    }
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const headers = buildHeaders(false)
      const [mfaRes, sRes, kRes, memRes] = await Promise.all([
        supabase.auth.mfa.listFactors().catch(() => ({ data: null })),
        fetch('/api/security/sessions', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers,
        }).catch(() => null),
        canManageWorkspace
          ? fetch('/api/security/api-keys', {
              cache: 'no-store',
              credentials: 'same-origin',
              headers,
            }).catch(() => null)
          : Promise.resolve(null),
        currentTenant?.id
          ? supabase.rpc('list_tenant_members', { p_tenant: currentTenant.id })
          : Promise.resolve({ data: null, error: null }),
      ])

      const list = (mfaRes.data?.totp || []) as MfaFactorRow[]
      setMfaFactors(list)
      setMfaEnabled(list.some((f) => f.status === 'verified'))

      if (sRes && sRes.ok) {
        const sJson = (await sRes.json()) as { sessions?: SessionItem[] }
        setSessions(sJson.sessions || [])
      }
      if (kRes && kRes.ok) {
        const kJson = (await kRes.json()) as { keys?: ApiKeyItem[] }
        setApiKeys(kJson.keys || [])
      }
      if (memRes && Array.isArray(memRes.data)) {
        setPanelMembers(memRes.data as unknown as PanelMemberAccess[])
      }
    } finally {
      setLoading(false)
    }
  }, [buildHeaders, canManageWorkspace, currentTenant?.id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleEnrollMfa = async () => {
    setMfaBusy(true)
    try {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Google Authenticator',
      })
      if (error || !data) throw error || new Error('Falha ao iniciar configuração do 2FA.')
      setEnrollData({
        id: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao configurar 2FA.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleVerifyMfa = async () => {
    if (!enrollData || mfaCode.trim().length !== 6) {
      toast.error('Digite os 6 dígitos do aplicativo autenticador.')
      return
    }
    setMfaBusy(true)
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.id,
        code: mfaCode.trim(),
      })
      if (error) throw error
      toast.success('Autenticação em dois fatores ativada!')
      setEnrollData(null)
      setMfaCode('')
      await refreshMfaFactors()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Código inválido.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleUnenrollMfa = async (factorId: string) => {
    if (!window.confirm('Deseja realmente desativar a autenticação em dois fatores da sua conta?')) {
      return
    }
    setMfaBusy(true)
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId })
      if (error) throw error
      toast.success('Autenticação em dois fatores desativada.')
      await refreshMfaFactors()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao desativar 2FA.')
    } finally {
      setMfaBusy(false)
    }
  }

  const handleRevokeSession = async (id: string) => {
    const res = await fetch('/api/security/sessions', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: buildHeaders(true),
      body: JSON.stringify({ sessionId: id }),
    })
    if (!res.ok) {
      toast.error('Não foi possível encerrar a sessão.')
      return
    }
    setSessions((prev) => prev.filter((s) => s.id !== id))
    toast.success('Sessão encerrada.')
  }

  const handleRevokeOtherSessions = async () => {
    const res = await fetch('/api/security/sessions', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: buildHeaders(true),
      body: JSON.stringify({ revokeAll: true }),
    })
    if (!res.ok) {
      toast.error('Não foi possível encerrar as outras sessões.')
      return
    }
    toast.success('Todas as outras sessões foram encerradas.')
    await loadData()
  }

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManageWorkspace || !newKeyLabel.trim()) return
    setCreatingKey(true)
    try {
      const res = await fetch('/api/security/api-keys', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(true),
        body: JSON.stringify({
          label: newKeyLabel.trim(),
          scopes: ['leads:read', 'inbox:read'],
        }),
      })
      const data = (await res.json()) as {
        secretTokenOnce?: string
        token?: string
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar chave.')
      setCreatedToken(data.secretTokenOnce || data.token || null)
      setNewKeyLabel('')
      await loadData()
      toast.success('Chave de API criada. Copie agora, pois ela não será exibida novamente.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar chave.')
    } finally {
      setCreatingKey(false)
    }
  }

  const handleRevokeKey = async (id: string) => {
    if (!canManageWorkspace) return
    const res = await fetch('/api/security/api-keys', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: buildHeaders(true),
      body: JSON.stringify({ keyId: id }),
    })
    if (!res.ok) {
      toast.error('Erro ao revogar chave.')
      return
    }
    toast.success('Chave revogada.')
    await loadData()
  }

  const handleRevokeMemberAccess = async (member: PanelMemberAccess) => {
    if (!currentTenant || !canManageWorkspace) return
    if (!window.confirm(`Remover imediatamente o acesso de ${member.nome || member.email} ao painel?`)) {
      return
    }
    setRevokingUserId(member.user_id)
    try {
      const res = await fetch(
        `/api/team/members?tenant_id=${encodeURIComponent(currentTenant.id)}&user_id=${encodeURIComponent(member.user_id)}`,
        { method: 'DELETE', credentials: 'same-origin' }
      )
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Erro ao retirar acesso.')
      toast.success('Acesso removido e sessões invalidadas.')
      setPanelMembers((prev) => prev.filter((m) => m.user_id !== member.user_id))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao retirar acesso.')
    } finally {
      setRevokingUserId(null)
    }
  }

  if (loading) return <SegurancaSkeleton embedded={embedded} />

  return (
    <div className="space-y-5 max-w-4xl">
      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Você pode gerenciar seu próprio 2FA e sessões ativas. Chaves de API e remoção de membros são restritas a Owner e Admin.</span>
        </div>
      )}

      {/* Proteção de credenciais + MFA (disponível para Owner, Admin e membros da equipe) */}
      <FintechCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text)]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Autenticação em dois fatores (2FA)
              </h2>
              <StatusBadge tone={mfaEnabled ? 'success' : 'warning'}>
                {mfaEnabled ? 'Ativo' : 'Desativado'}
              </StatusBadge>
              <StatusBadge tone="success">AES-256-GCM</StatusBadge>
            </div>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              Ative ou desative o Google Authenticator na sua conta. Todos os membros da equipe também podem configurar seu próprio 2FA.
            </p>
          </div>
        </div>
        <FintechButton
          variant="secondary"
          onClick={() => {
            setEnrollData(null)
            setMfaCode('')
            void refreshMfaFactors()
            setMfaModalOpen(true)
          }}
        >
          Gerenciar 2FA
        </FintechButton>
      </FintechCard>

      {/* Modo Privacidade (dados sensíveis com olhinho) */}
      <FintechCard className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text)] shrink-0">
            <Eye className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Ocultar dados sensíveis (Modo Privacidade)
              </h2>
              <StatusBadge tone={privacyMaskEnabled ? 'success' : 'neutral'}>
                {privacyMaskEnabled ? 'Ativo' : 'Desativado'}
              </StatusBadge>
            </div>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              Quando ativado, telefones, chaves Pix e dados sensíveis ficam mascarados com um ícone de olhinho para revelar sob demanda.
            </p>
          </div>
        </div>
        <ToggleSwitch
          checked={privacyMaskEnabled}
          label="Ocultar dados sensíveis"
          onChange={(next) => {
            setPrivacyMaskEnabled(next)
            toast.success(next ? 'Modo Privacidade ativado.' : 'Dados sensíveis visíveis.')
          }}
        />
      </FintechCard>

      {/* Quem tem acesso ao painel */}
      <FintechCard className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--crm-text-muted)]" />
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Quem tem acesso ao painel ({panelMembers.length})
            </h2>
          </div>
          <span className="text-[12px] text-[var(--crm-text-muted)]">
            Revise antigos colaboradores, sócios ou agências e remova quem não deve mais entrar
          </span>
        </div>
        {panelMembers.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-subtle)]">Nenhum membro encontrado.</p>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {panelMembers.map((m) => {
              const lastDate = m.last_sign_in_at ? new Date(m.last_sign_in_at) : null
              const isStale =
                !lastDate || Date.now() - lastDate.getTime() > 60 * 24 * 60 * 60 * 1000
              const canRevoke =
                canManageWorkspace &&
                m.user_id !== user?.id &&
                (currentRole === 'owner' || m.role !== 'owner')
              return (
                <div key={m.user_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                        {m.nome || m.email || m.user_id.slice(0, 8)}
                        {m.user_id === user?.id ? ' (você)' : ''}
                      </p>
                      <StatusBadge tone={m.ativo ? 'success' : 'danger'}>
                        {m.ativo ? m.role : 'Suspenso'}
                      </StatusBadge>
                      {isStale && m.user_id !== user?.id && (
                        <StatusBadge tone="warning">
                          {lastDate ? 'Inativo >60d' : 'Nunca entrou'}
                        </StatusBadge>
                      )}
                    </div>
                    <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                      {m.email || 'Sem e-mail'} · Último login:{' '}
                      {lastDate
                        ? format(lastDate, 'dd/MM/yyyy HH:mm', { locale: ptBR })
                        : 'Nunca acessou'}
                    </p>
                  </div>
                  {canRevoke && (
                    <FintechButton
                      variant="dangerOutline"
                      size="sm"
                      loading={revokingUserId === m.user_id}
                      onClick={() => void handleRevokeMemberAccess(m)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Retirar acesso</span>
                    </FintechButton>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </FintechCard>

      {/* Sessões ativas */}
      <FintechCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Sessões ativas</h2>
          {sessions.length > 1 && (
            <FintechButton
              variant="dangerOutline"
              size="sm"
              onClick={() => void handleRevokeOtherSessions()}
            >
              Encerrar outras sessões
            </FintechButton>
          )}
        </div>
        {sessions.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-subtle)]">
            Nenhuma sessão adicional registrada.
          </p>
        ) : (
          <div className="divide-y divide-[var(--crm-border)] crm-elastic-scroll">
            {sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                      {s.device_label || 'Navegador web'}
                    </p>
                    {s.isCurrent && <StatusBadge tone="info">Sessão atual</StatusBadge>}
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                    Última atividade:{' '}
                    {format(new Date(s.last_activity_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </p>
                </div>
                {!s.isCurrent && (
                  <FintechButton
                    variant="dangerOutline"
                    size="sm"
                    onClick={() => void handleRevokeSession(s.id)}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Encerrar</span>
                  </FintechButton>
                )}
              </div>
            ))}
          </div>
        )}
      </FintechCard>

      {/* Chaves de API */}
      <FintechCard className="space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-[var(--crm-text-muted)]" />
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Chaves de API</h2>
        </div>

        {canManageWorkspace && (
          <form onSubmit={handleCreateKey} className="flex flex-wrap items-center gap-2.5">
            <input
              required
              value={newKeyLabel}
              onChange={(e) => setNewKeyLabel(e.target.value)}
              placeholder="Identificação da chave (ex.: Integração ERP)"
              className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
            />
            <FintechButton type="submit" variant="contrast" loading={creatingKey} className="h-10">
              <Plus className="w-4 h-4" />
              <span>Criar chave</span>
            </FintechButton>
          </form>
        )}

        {createdToken && (
          <div className="rounded-xl border border-[rgba(64,196,170,0.4)] bg-[rgba(64,196,170,0.1)] p-3 text-[12px] text-[#40C4AA] space-y-1">
            <p className="font-semibold">Copie sua nova chave agora (exibida uma única vez):</p>
            <code className="block break-all text-[var(--crm-text)]">{createdToken}</code>
          </div>
        )}

        {apiKeys.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-subtle)]">Nenhuma chave de API criada.</p>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {apiKeys.map((k) => (
              <div key={k.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-medium text-[var(--crm-text)]">{k.label}</p>
                  <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                    Prefixo: {k.key_prefix}*** {k.revoked_at ? '· Revogada' : ''}
                  </p>
                </div>
                {canManageWorkspace && !k.revoked_at && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeKey(k.id)}
                    aria-label={`Revogar chave ${k.label}`}
                    className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </FintechCard>

      {/* LGPD */}
      <FintechCard className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Privacidade e dados (LGPD)
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Exporte uma cópia dos dados do seu workspace em formato JSON.
          </p>
        </div>
        <a
          href="/api/privacy/export"
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] px-4 py-2 text-[13px] font-semibold text-[var(--crm-text)] transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>Exportar dados</span>
        </a>
      </FintechCard>

      {/* Modal inline de Gerenciamento 2FA (Owner, Admin e Membros da Equipe) */}
      {mfaModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setMfaModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gerenciar autenticação em dois fatores"
            onClick={(e) => e.stopPropagation()}
            className="crm-card-expand w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">
                Gerenciar 2FA (Google Authenticator)
              </h3>
              <button
                type="button"
                onClick={() => setMfaModalOpen(false)}
                aria-label="Fechar"
                className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {enrollData ? (
              <div className="space-y-4">
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Escaneie o QR Code no aplicativo Google Authenticator e informe o código de 6 dígitos.
                </p>
                <div className="flex justify-center bg-white rounded-xl p-3">
                  <img src={enrollData.qrCode} alt="QR Code 2FA" className="w-44 h-44 crm-img-reveal" />
                </div>
                <p className="text-[12px] text-[var(--crm-text-muted)] break-all">
                  Chave manual: <strong className="text-[var(--crm-text)]">{enrollData.secret}</strong>
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-11 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[18px] tracking-[0.3em] text-center text-[var(--crm-text)] tabular-nums"
                />
                <div className="flex justify-end gap-2">
                  <FintechButton variant="secondary" onClick={() => setEnrollData(null)}>
                    Voltar
                  </FintechButton>
                  <FintechButton variant="contrast" loading={mfaBusy} onClick={() => void handleVerifyMfa()}>
                    Ativar 2FA
                  </FintechButton>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {mfaFactors.length > 0 ? (
                  <div className="divide-y divide-[var(--crm-border)]">
                    {mfaFactors.map((f) => (
                      <div key={f.id} className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-[14px] font-medium text-[var(--crm-text)]">
                            {f.friendly_name || 'Google Authenticator'}
                          </p>
                          <p className="text-[12px] text-emerald-600 dark:text-emerald-400">
                            {f.status === 'verified' ? 'Ativo' : 'Pendente'}
                          </p>
                        </div>
                        <FintechButton
                          variant="dangerOutline"
                          size="sm"
                          loading={mfaBusy}
                          onClick={() => void handleUnenrollMfa(f.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Desligar 2FA</span>
                        </FintechButton>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-[var(--crm-text-muted)]">
                    O 2FA está desativado na sua conta. Clique abaixo para conectar seu Google Authenticator. Todos os membros da equipe também podem ativar aqui.
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <FintechButton variant="secondary" onClick={() => setMfaModalOpen(false)}>
                    Fechar
                  </FintechButton>
                  <FintechButton variant="contrast" loading={mfaBusy} onClick={() => void handleEnrollMfa()}>
                    {mfaFactors.length > 0 ? 'Adicionar autenticador' : 'Ativar 2FA'}
                  </FintechButton>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function SegurancaPage() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Segurança"
        subtitle="Autenticação em dois fatores, sessões ativas, chaves de API e privacidade (LGPD)"
      />
      <SegurancaSection />
    </div>
  )
}

export default SegurancaPage
