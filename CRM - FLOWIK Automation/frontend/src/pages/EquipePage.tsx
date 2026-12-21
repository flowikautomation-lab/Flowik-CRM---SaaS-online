import React, { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant, type MemberRole } from '@/contexts/TenantContext'
import { toast } from 'sonner'
import {
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
} from '@/components/ui/fintech'
import { Eye, Trash2, UserCheck, UserPlus } from 'lucide-react'

interface MemberItem {
  user_id: string
  role: MemberRole
  criado_em: string
  nome: string | null
  email: string | null
  avatar_url: string | null
}

const PLAN_MAX_USERS: Record<string, { label: string; maxUsers: number }> = {
  start: { label: 'Start', maxUsers: 3 },
  starter: { label: 'Start', maxUsers: 3 },
  professional: { label: 'Professional', maxUsers: 15 },
  business: { label: 'Business', maxUsers: 50 },
}

function EquipeSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando equipe">
      <div className="space-y-2">
        <SkeletonBlock className="h-[31px] w-32" />
        <SkeletonBlock className="h-[20px] w-80" />
      </div>
      <SkeletonBlock className="h-28 rounded-2xl" />
      <SkeletonBlock className="h-64 rounded-2xl" />
    </div>
  )
}

export function EquipePage() {
  const { user, profile } = useAuth()
  const { currentTenant, currentRole, canManageWorkspace } = useTenant()
  const { access } = useAccess()

  const [members, setMembers] = useState<MemberItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<MemberRole>('agente')
  const [inviting, setInviting] = useState(false)

  const isOwnerOrSuper = Boolean(profile?.is_super_admin || currentRole === 'owner')
  const planKey = (access?.plano || 'starter').toLowerCase()
  const planMeta = PLAN_MAX_USERS[planKey] || PLAN_MAX_USERS.starter
  const seatLimitReached = !profile?.is_super_admin && members.length >= planMeta.maxUsers

  const loadMembers = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const { data, error: rpcErr } = await supabase.rpc('list_tenant_members', {
        p_tenant: currentTenant.id,
      })
      if (rpcErr) throw rpcErr
      setMembers((data || []) as MemberItem[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar membros.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadMembers()
  }, [loadMembers])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !canManageWorkspace || !inviteEmail.trim()) return
    setInviting(true)
    try {
      const { data, error: fnErr } = await supabase.functions.invoke('invite-member', {
        body: {
          tenant_id: currentTenant.id,
          email: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
        },
      })
      if (fnErr) throw fnErr
      const res = data as { ok?: boolean; error?: string; already_registered?: boolean } | null
      if (res?.error) throw new Error(res.error)
      toast.success(
        res?.already_registered
          ? 'Usuário já existente adicionado ao workspace.'
          : 'Convite enviado por e-mail!'
      )
      setInviteEmail('')
      setInviteRole('agente')
      await loadMembers()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o convite.')
    } finally {
      setInviting(false)
    }
  }

  const handleChangeRole = async (member: MemberItem, nextRole: MemberRole) => {
    if (!currentTenant || !canManageWorkspace) return
    if (member.role === 'owner' && !isOwnerOrSuper) {
      toast.error('Somente o owner pode alterar outro owner.')
      return
    }
    const { error: uErr } = await supabase
      .from('tenant_members')
      .update({ role: nextRole })
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', member.user_id)
    if (uErr) {
      toast.error(uErr.message || 'Erro ao alterar papel.')
      return
    }
    setMembers((prev) =>
      prev.map((m) => (m.user_id === member.user_id ? { ...m, role: nextRole } : m))
    )
    toast.success('Papel atualizado.')
  }

  const handleRemove = async (member: MemberItem) => {
    if (!currentTenant || !canManageWorkspace) return
    if (member.user_id === user?.id) {
      toast.error('Você não pode remover a si mesmo.')
      return
    }
    if (member.role === 'owner' && !isOwnerOrSuper) {
      toast.error('Somente o owner pode remover outro owner.')
      return
    }
    const { error: dErr } = await supabase
      .from('tenant_members')
      .delete()
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', member.user_id)
    if (dErr) {
      toast.error(dErr.message || 'Erro ao remover membro.')
      return
    }
    setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id))
    toast.success('Membro removido do workspace.')
  }

  if (loading) return <EquipeSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Equipe"
        subtitle="Convide atendentes, defina papéis e gerencie o acesso ao seu workspace"
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização — somente Owner e Admin podem convidar ou alterar papéis.</span>
        </div>
      )}

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadMembers()} />
      ) : (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Convidar membro
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                  {members.length} de {planMeta.maxUsers} assentos utilizados no plano {planMeta.label}.
                </p>
              </div>
              {seatLimitReached && (
                <StatusBadge tone="warning">Limite do plano atingido</StatusBadge>
              )}
            </div>

            {canManageWorkspace ? (
              <form onSubmit={handleInvite} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="email"
                  required
                  disabled={seatLimitReached}
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="E-mail do colaborador..."
                  className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] disabled:opacity-50"
                />
                <select
                  value={inviteRole}
                  disabled={seatLimitReached}
                  onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                  className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="agente">Agente</option>
                  <option value="admin">Admin</option>
                  {isOwnerOrSuper && <option value="owner">Owner</option>}
                </select>
                <FintechButton
                  type="submit"
                  variant="contrast"
                  loading={inviting}
                  disabled={seatLimitReached}
                  className="h-10"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Convidar</span>
                </FintechButton>
              </form>
            ) : (
              <p className="text-[13px] text-[var(--crm-text-subtle)]">
                Peça a um Owner ou Admin para convidar novos participantes.
              </p>
            )}
          </FintechCard>

          <FintechCard padding="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--crm-border)] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[var(--crm-text-muted)]" />
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Membros ativos ({members.length})
              </h2>
            </div>
            <div className="divide-y divide-[var(--crm-border)]">
              {members.map((m) => {
                const name = m.nome || m.email || m.user_id.slice(0, 8)
                const canEditThis =
                  canManageWorkspace && (isOwnerOrSuper || m.role !== 'owner')
                const canRemoveThis = canEditThis && m.user_id !== user?.id

                return (
                  <div
                    key={m.user_id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {m.avatar_url ? (
                        <img
                          src={m.avatar_url}
                          alt={name}
                          className="w-9 h-9 rounded-full object-cover border border-[var(--crm-border)] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[var(--crm-text)] flex items-center justify-center text-[13px] font-semibold shrink-0">
                          {name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                          {name} {m.user_id === user?.id ? '(você)' : ''}
                        </p>
                        <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                          {m.email || m.user_id} · Desde{' '}
                          {format(new Date(m.criado_em), 'dd/MM/yyyy', { locale: ptBR })}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEditThis ? (
                        <select
                          value={m.role}
                          onChange={(e) => void handleChangeRole(m, e.target.value as MemberRole)}
                          className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                        >
                          {isOwnerOrSuper && <option value="owner">Owner</option>}
                          <option value="admin">Admin</option>
                          <option value="agente">Agente</option>
                        </select>
                      ) : (
                        <StatusBadge tone={m.role === 'owner' ? 'info' : 'neutral'}>
                          {m.role === 'owner' ? 'Owner' : m.role === 'admin' ? 'Admin' : 'Agente'}
                        </StatusBadge>
                      )}

                      {canRemoveThis && (
                        <button
                          type="button"
                          onClick={() => void handleRemove(m)}
                          aria-label={`Remover ${name}`}
                          className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </FintechCard>
        </div>
      )}
    </div>
  )
}

export default EquipePage
