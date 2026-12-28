import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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
} from '@/components/ui/fintech'
import { Download, Eye, KeyRound, LogOut, Plus, ShieldCheck, Trash2, Users } from 'lucide-react'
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
}

interface ApiKeyItem {
  id: string
  label: string
  key_prefix: string
  expires_at: string | null
  revoked_at: string | null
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
  const navigate = useNavigate()
  const { user } = useAuth()
  const { currentTenant, currentRole, canManageWorkspace } = useTenant()
  const [loading, setLoading] = useState(true)
  const [mfaEnabled, setMfaEnabled] = useState(false)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([])
  const [panelMembers, setPanelMembers] = useState<PanelMemberAccess[]>([])
  const [newKeyLabel, setNewKeyLabel] = useState('')
  const [createdToken, setCreatedToken] = useState<string | null>(null)
  const [creatingKey, setCreatingKey] = useState(false)
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null)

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

      const totpVerified =
        mfaRes.data?.totp?.some((f) => f.status === 'verified') ?? false
      setMfaEnabled(totpVerified)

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
          <span>Modo visualização: criação e revogação de chaves de API são restritas a Owner e Admin.</span>
        </div>
      )}

      {/* Proteção de credenciais + MFA */}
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
              Proteja sua conta com código TOTP via aplicativo autenticador. Tokens de integração são criptografados no servidor.
            </p>
          </div>
        </div>
        <FintechButton variant="secondary" onClick={() => navigate('/usuario')}>
          Gerenciar 2FA
        </FintechButton>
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
        <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Sessões ativas</h2>
        {sessions.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-subtle)]">
            Nenhuma sessão adicional registrada.
          </p>
        ) : (
          <div className="divide-y divide-[var(--crm-border)]">
            {sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                    {s.device_label || 'Navegador web'}
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                    Última atividade:{' '}
                    {format(new Date(s.last_activity_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </p>
                </div>
                <FintechButton
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => void handleRevokeSession(s.id)}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Encerrar</span>
                </FintechButton>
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
