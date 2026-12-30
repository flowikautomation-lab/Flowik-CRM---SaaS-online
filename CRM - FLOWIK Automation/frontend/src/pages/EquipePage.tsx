import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant, type MemberRole } from '@/contexts/TenantContext'
import { NAVIGATION_ITEMS } from '@/config/navigation'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import {
  Copy,
  Edit2,
  Eye,
  GitBranch,
  Mail,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'

import { TeamPerformanceTab } from '@/components/equipe/TeamPerformanceTab'

type EquipeTab = 'membros' | 'equipes' | 'distribuicao' | 'performance'

interface MemberItem {
  user_id: string
  role: MemberRole
  criado_em: string
  nome: string | null
  email: string | null
  avatar_url: string | null
  allowed_pages: string[] | null
  recebe_leads: boolean
  ativo: boolean
  team_ids: string[]
  cargo?: string | null
  especialidade?: string | null
  descricao_atendimento?: string | null
  palavras_chave?: string[] | null
  aceita_relotacao?: boolean
  last_sign_in_at?: string | null
  email_confirmed_at?: string | null
}

interface TeamItem {
  id: string
  tenant_id: string
  nome: string
  cor: string
  missao: string | null
  visao: string | null
  valores: string | null
  descricao: string | null
  distribuicao_ativa: boolean
  ultimo_indice_roleta: number
}

interface InviteItem {
  id: string
  email: string
  role: MemberRole
  status: string
  invited_name: string | null
  team_ids: string[]
  allowed_pages: string[] | null
  expires_at: string | null
  created_at: string
}

const PLAN_MAX_USERS: Record<string, { label: string; maxUsers: number }> = {
  start: { label: 'Start', maxUsers: 3 },
  starter: { label: 'Start', maxUsers: 3 },
  professional: { label: 'Professional', maxUsers: 15 },
  business: { label: 'Business', maxUsers: 50 },
}

const TEAM_COLORS = [
  '#2563EB',
  '#40C4AA',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#EF4444',
  '#06B6D4',
  '#22C55E',
]

const PERMISSION_PAGES = NAVIGATION_ITEMS.filter((i) => !i.superAdminOnly)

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

  const [tab, setTab] = useState<EquipeTab>('performance')
  const [members, setMembers] = useState<MemberItem[]>([])
  const [teams, setTeams] = useState<TeamItem[]>([])
  const [invites, setInvites] = useState<InviteItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Invite form
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<MemberRole>('agente')
  const [inviteTeams, setInviteTeams] = useState<string[]>([])
  const [inviteAllPages, setInviteAllPages] = useState(true)
  const [inviteAllowedPages, setInviteAllowedPages] = useState<string[]>(
    PERMISSION_PAGES.map((p) => p.slug)
  )
  const [inviting, setInviting] = useState(false)
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null)

  // Edit member modal
  const [editingMember, setEditingMember] = useState<MemberItem | null>(null)
  const [memberAllPages, setMemberAllPages] = useState(true)
  const [savingMember, setSavingMember] = useState(false)

  // Create / edit team modal
  const [editingTeam, setEditingTeam] = useState<Partial<TeamItem> | null>(null)
  const [savingTeam, setSavingTeam] = useState(false)

  const isOwnerOrSuper = Boolean(profile?.is_super_admin || currentRole === 'owner')
  const isTrial = access?.acesso === 'trial' && !profile?.is_super_admin
  const TRIAL_MAX_INVITES = 2
  const planKey = (access?.plano || 'starter').toLowerCase()
  const planMeta = PLAN_MAX_USERS[planKey] || PLAN_MAX_USERS.starter
  const nonOwnerMembersCount = members.filter((m) => m.role !== 'owner').length
  const pendingInvitesCount = invites.filter((i) => i.status === 'pending').length
  const trialInvitesUsed = nonOwnerMembersCount + pendingInvitesCount
  const seatLimitReached = isTrial
    ? trialInvitesUsed >= TRIAL_MAX_INVITES
    : !profile?.is_super_admin && members.length + pendingInvitesCount >= planMeta.maxUsers

  const loadAll = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      const [mRes, tRes] = await Promise.all([
        supabase.rpc('list_tenant_members', { p_tenant: currentTenant.id }),
        supabase
          .from('teams')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('criado_em', { ascending: true }),
      ])
      if (mRes.error) throw mRes.error
      if (tRes.error) throw tRes.error
      setMembers((mRes.data || []) as unknown as MemberItem[])
      setTeams((tRes.data || []) as unknown as TeamItem[])

      if (canManageWorkspace) {
        const invRes = await fetch(`/api/team/invite?tenant_id=${encodeURIComponent(currentTenant.id)}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        })
        if (invRes.ok) {
          const invData = (await invRes.json()) as { invites?: InviteItem[] }
          setInvites((invData.invites || []).filter((i) => i.status === 'pending'))
        }
      } else {
        setInvites([])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar equipe.')
    } finally {
      setLoading(false)
    }
  }, [canManageWorkspace, currentTenant])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !canManageWorkspace || !inviteEmail.trim()) return
    setInviting(true)
    setLastInviteUrl(null)
    try {
      const res = await fetch('/api/team/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          tenant_id: currentTenant.id,
          email: inviteEmail.trim().toLowerCase(),
          invited_name: inviteName.trim() || undefined,
          role: inviteRole,
          team_ids: inviteTeams,
          allowed_pages: inviteAllPages ? null : inviteAllowedPages,
        }),
      })
      const data = (await res.json()) as {
        ok?: boolean
        error?: string
        inviteUrl?: string
        emailDelivered?: boolean
        emailError?: string | null
      }
      if (!res.ok) throw new Error(data.error || 'Erro ao enviar convite.')
      if (data.inviteUrl) setLastInviteUrl(data.inviteUrl)
      toast.success(
        data.emailDelivered
          ? 'Convite enviado por e-mail via Resend!'
          : 'Convite criado! Copie o link abaixo (e-mail Resend não configurado).'
      )
      setInviteEmail('')
      setInviteName('')
      setInviteRole('agente')
      setInviteTeams([])
      setInviteAllPages(true)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível enviar o convite.')
    } finally {
      setInviting(false)
    }
  }

  const handleRevokeInvite = async (inviteId: string) => {
    if (!currentTenant) return
    const res = await fetch(
      `/api/team/invite?id=${encodeURIComponent(inviteId)}&tenant_id=${encodeURIComponent(currentTenant.id)}`,
      { method: 'DELETE', credentials: 'same-origin' }
    )
    if (res.ok) {
      toast.success('Convite revogado.')
      setInvites((prev) => prev.filter((i) => i.id !== inviteId))
    } else {
      toast.error('Erro ao revogar convite.')
    }
  }

  const openEditMember = (m: MemberItem) => {
    setEditingMember({ ...m, team_ids: [...(m.team_ids || [])] })
    setMemberAllPages(m.allowed_pages === null)
  }

  const handleSaveMember = async () => {
    if (!currentTenant || !editingMember) return
    setSavingMember(true)
    try {
      const res = await fetch('/api/team/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          tenant_id: currentTenant.id,
          user_id: editingMember.user_id,
          role: editingMember.role,
          allowed_pages: memberAllPages ? null : editingMember.allowed_pages || [],
          recebe_leads: editingMember.recebe_leads,
          ativo: editingMember.ativo,
          team_ids: editingMember.team_ids || [],
          cargo: editingMember.cargo ?? null,
          especialidade: editingMember.especialidade ?? null,
          descricao_atendimento: editingMember.descricao_atendimento ?? null,
          palavras_chave: editingMember.palavras_chave ?? [],
          aceita_relotacao: editingMember.aceita_relotacao !== false,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar membro.')
      toast.success('Permissões e equipes atualizadas.')
      setEditingMember(null)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar membro.')
    } finally {
      setSavingMember(false)
    }
  }

  const handleRemove = async (member: MemberItem) => {
    if (!currentTenant || !canManageWorkspace) return
    if (member.user_id === user?.id) {
      toast.error('Você não pode remover seu próprio acesso.')
      return
    }
    const res = await fetch(
      `/api/team/members?tenant_id=${encodeURIComponent(currentTenant.id)}&user_id=${encodeURIComponent(member.user_id)}`,
      { method: 'DELETE', credentials: 'same-origin' }
    )
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) {
      toast.error(data.error || 'Erro ao retirar acesso.')
      return
    }
    setMembers((prev) => prev.filter((m) => m.user_id !== member.user_id))
    toast.success('Acesso removido e dispositivos de extensão revogados.')
  }

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !editingTeam?.nome?.trim()) return
    setSavingTeam(true)
    try {
      const payload = {
        tenant_id: currentTenant.id,
        nome: editingTeam.nome.trim(),
        cor: editingTeam.cor || '#2563EB',
        missao: editingTeam.missao?.trim() || null,
        visao: editingTeam.visao?.trim() || null,
        valores: editingTeam.valores?.trim() || null,
        descricao: editingTeam.descricao?.trim() || null,
        distribuicao_ativa: editingTeam.distribuicao_ativa ?? true,
      }
      if (editingTeam.id) {
        const { error: uErr } = await supabase
          .from('teams')
          .update(payload)
          .eq('id', editingTeam.id)
          .eq('tenant_id', currentTenant.id)
        if (uErr) throw uErr
        toast.success('Equipe atualizada.')
      } else {
        const { error: iErr } = await supabase.from('teams').insert(payload)
        if (iErr) throw iErr
        toast.success('Equipe criada!')
      }
      setEditingTeam(null)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar equipe.')
    } finally {
      setSavingTeam(false)
    }
  }

  const handleDeleteTeam = async (teamId: string) => {
    if (!currentTenant) return
    const { error: dErr } = await supabase
      .from('teams')
      .delete()
      .eq('id', teamId)
      .eq('tenant_id', currentTenant.id)
    if (dErr) {
      toast.error('Erro ao excluir equipe.')
    } else {
      toast.success('Equipe removida.')
      await loadAll()
    }
  }

  const handleToggleTeamMember = async (teamId: string, userId: string, inTeam: boolean) => {
    if (!currentTenant) return
    if (inTeam) {
      await supabase
        .from('team_members')
        .delete()
        .eq('team_id', teamId)
        .eq('user_id', userId)
        .eq('tenant_id', currentTenant.id)
    } else {
      await supabase.from('team_members').insert({
        team_id: teamId,
        tenant_id: currentTenant.id,
        user_id: userId,
        recebe_leads: true,
      })
    }
    await loadAll()
  }

  useEffect(() => {
    if (!canManageWorkspace && tab === 'performance') {
      setTab('membros')
    }
  }, [canManageWorkspace, tab])

  if (loading) return <EquipeSkeleton />

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Equipe"
        subtitle="Convide colaboradores via e-mail, crie equipes personalizadas, defina permissões e divida leads do WhatsApp"
        actions={
          canManageWorkspace ? (
            <FintechButton
              variant="contrast"
              onClick={() =>
                setEditingTeam({
                  nome: '',
                  cor: TEAM_COLORS[teams.length % TEAM_COLORS.length],
                  distribuicao_ativa: true,
                })
              }
            >
              <Plus className="w-4 h-4" />
              <span>Nova equipe</span>
            </FintechButton>
          ) : undefined
        }
      />

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização: somente Owner e Admin gerenciam convites, permissões e equipes.</span>
        </div>
      )}

      <div data-tour-focus="equipe-board">
        <UnderlineTabs<EquipeTab>
          activeId={tab}
          onChange={setTab}
          tabs={[
            ...(canManageWorkspace
              ? [{ id: 'performance' as const, label: 'Performance & Gestor' }]
              : []),
            { id: 'membros', label: 'Membros e Convites', count: members.length },
            { id: 'equipes', label: 'Equipes', count: teams.length },
            { id: 'distribuicao', label: 'Distribuição de Leads' },
          ]}
        />
      </div>

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadAll()} />
      ) : tab === 'membros' ? (
        <div className="space-y-5 max-w-5xl">
          {canManageWorkspace && (
            <FintechCard className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                    Convidar colaborador
                  </h2>
                  <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                    {isTrial
                      ? `Plano Trial: ${trialInvitesUsed} de ${TRIAL_MAX_INVITES} convites utilizados. Assine um plano para liberar mais usuários.`
                      : `${members.length} de ${planMeta.maxUsers} assentos utilizados no plano ${planMeta.label}. Você paga a assinatura pela empresa.`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isTrial && <StatusBadge tone="info">Plano Trial: até 2 convites</StatusBadge>}
                  {seatLimitReached && <StatusBadge tone="warning">Limite atingido</StatusBadge>}
                </div>
              </div>

              {isTrial && seatLimitReached && (
                <div className="rounded-xl border border-[rgba(255,189,76,0.35)] bg-[var(--crm-warning-soft)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--crm-warning)]">
                  <span>
                    Você atingiu o limite de 2 convites do período de teste gratuito. Assine um plano para adicionar mais membros.
                  </span>
                  <a
                    href="/crm/configuracoes?tab=billing"
                    className="font-semibold underline underline-offset-2 whitespace-nowrap"
                  >
                    Ver planos
                  </a>
                </div>
              )}

              <form onSubmit={handleInvite} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    disabled={seatLimitReached}
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="E-mail do colaborador *"
                    className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                  <input
                    type="text"
                    disabled={seatLimitReached}
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="Nome (opcional)"
                    className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  />
                  <select
                    value={inviteRole}
                    disabled={seatLimitReached}
                    onChange={(e) => setInviteRole(e.target.value as MemberRole)}
                    className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                  >
                    <option value="agente">Agente (personalizável)</option>
                    <option value="admin">Administrador</option>
                    {isOwnerOrSuper && <option value="owner">Owner</option>}
                  </select>
                </div>

                {teams.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                      Equipes do convidado
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {teams.map((t) => {
                        const selected = inviteTeams.includes(t.id)
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              setInviteTeams((prev) =>
                                selected ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                              )
                            }
                            className={`h-8 px-3 rounded-full text-[12px] font-medium border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              selected
                                ? 'border-[var(--crm-border-strong)] bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)]'
                                : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: t.cor }}
                            />
                            <span>{t.nome}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {inviteRole === 'agente' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Páginas visíveis no CRM
                      </p>
                      <label className="flex items-center gap-2 text-[12px] text-[var(--crm-text)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inviteAllPages}
                          onChange={(e) => setInviteAllPages(e.target.checked)}
                          className="accent-[var(--crm-accent)]"
                        />
                        <span>Liberar todas as páginas</span>
                      </label>
                    </div>
                    {!inviteAllPages && (
                      <div className="flex flex-wrap gap-2">
                        {PERMISSION_PAGES.map((p) => {
                          const checked = inviteAllowedPages.includes(p.slug)
                          return (
                            <label
                              key={p.slug}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] text-[var(--crm-text)] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setInviteAllowedPages((prev) =>
                                    e.target.checked
                                      ? [...prev, p.slug]
                                      : prev.filter((s) => s !== p.slug)
                                  )
                                }
                                className="accent-[var(--crm-accent)]"
                              />
                              <span>{p.label}</span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[12px] text-[var(--crm-text-subtle)]">
                    O convidado recebe e-mail personalizado via Resend, já com seu e-mail salvo, para criar a senha e confirmar por código.
                  </p>
                  <FintechButton
                    type="submit"
                    variant="contrast"
                    loading={inviting}
                    disabled={seatLimitReached}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Enviar convite</span>
                  </FintechButton>
                </div>
              </form>

              {lastInviteUrl && (
                <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={lastInviteUrl}
                    className="flex-1 min-w-[200px] bg-transparent text-[12px] text-[var(--crm-text-muted)] focus:outline-none"
                  />
                  <FintechButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard.writeText(lastInviteUrl)
                      toast.success('Link de convite copiado!')
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar link</span>
                  </FintechButton>
                </div>
              )}
            </FintechCard>
          )}

          {invites.length > 0 && (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--crm-border)] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[var(--crm-text-muted)]" />
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Convites pendentes ({invites.length})
                </h2>
              </div>
              <div className="divide-y divide-[var(--crm-border)]">
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-[14px] font-medium text-[var(--crm-text)]">
                        {inv.email}
                      </p>
                      <p className="text-[12px] text-[var(--crm-text-muted)]">
                        Papel: {inv.role} · Enviado em{' '}
                        {format(new Date(inv.created_at), 'dd/MM/yyyy', { locale: ptBR })}
                      </p>
                    </div>
                    <FintechButton
                      size="sm"
                      variant="dangerOutline"
                      onClick={() => void handleRevokeInvite(inv.id)}
                    >
                      Revogar convite
                    </FintechButton>
                  </div>
                ))}
              </div>
            </FintechCard>
          )}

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
                const canEditThis = canManageWorkspace && (isOwnerOrSuper || m.role !== 'owner')
                const canRemoveThis = canEditThis && m.user_id !== user?.id
                return (
                  <div
                    key={m.user_id}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                          {name}
                          {m.user_id === user?.id ? ' (você)' : ''}
                        </span>
                        <StatusBadge tone={m.ativo ? 'success' : 'danger'}>
                          {m.ativo ? m.role : 'Suspenso'}
                        </StatusBadge>
                        {m.recebe_leads && m.ativo && (
                          <StatusBadge tone="info">Recebe leads</StatusBadge>
                        )}
                      </div>
                      <p className="text-[12px] text-[var(--crm-text-muted)] truncate tabular-nums">
                        {m.email || 'Sem e-mail'} · Desde{' '}
                        {format(new Date(m.criado_em), 'dd/MM/yyyy', { locale: ptBR })} · Último acesso:{' '}
                        {m.last_sign_in_at
                          ? format(new Date(m.last_sign_in_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })
                          : 'Nunca acessou'}
                      </p>
                      {(m.team_ids || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {m.team_ids.map((tid) => {
                            const tm = teamMap.get(tid)
                            if (!tm) return null
                            return (
                              <span
                                key={tid}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[11px] text-[var(--crm-text)]"
                              >
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: tm.cor }}
                                />
                                {tm.nome}
                              </span>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {canEditThis && (
                        <FintechButton
                          size="sm"
                          variant="secondary"
                          onClick={() => openEditMember(m)}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Permissões</span>
                        </FintechButton>
                      )}
                      {canRemoveThis && (
                        <FintechButton
                          size="sm"
                          variant="dangerOutline"
                          onClick={() => void handleRemove(m)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Retirar acesso</span>
                        </FintechButton>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </FintechCard>
        </div>
      ) : tab === 'equipes' ? (
        <div className="space-y-5">
          {teams.length === 0 ? (
            <EmptyStateCard
              icon={Users}
              title="Nenhuma equipe criada ainda"
              description="Crie equipes com cor, missão, visão e valores para organizar colaboradores e dividir os leads do WhatsApp."
              action={
                canManageWorkspace ? (
                  <FintechButton
                    variant="contrast"
                    onClick={() =>
                      setEditingTeam({ nome: '', cor: TEAM_COLORS[0], distribuicao_ativa: true })
                    }
                  >
                    <Plus className="w-4 h-4" />
                    <span>Criar primeira equipe</span>
                  </FintechButton>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {teams.map((team) => {
                const teamMembers = members.filter((m) => (m.team_ids || []).includes(team.id))
                return (
                  <FintechCard key={team.id} className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: team.cor }}
                        />
                        <div className="min-w-0">
                          <h3 className="text-[16px] font-semibold text-[var(--crm-text)] truncate">
                            {team.nome}
                          </h3>
                          {team.descricao && (
                            <p className="text-[12px] text-[var(--crm-text-muted)] line-clamp-2">
                              {team.descricao}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <StatusBadge tone={team.distribuicao_ativa ? 'success' : 'neutral'}>
                          {team.distribuicao_ativa ? 'Roleta ativa' : 'Pausada'}
                        </StatusBadge>
                        {canManageWorkspace && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingTeam(team)}
                              aria-label={`Editar equipe ${team.nome}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTeam(team.id)}
                              aria-label={`Excluir equipe ${team.nome}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {(team.missao || team.visao || team.valores) && (
                      <div className="grid grid-cols-1 gap-2 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] p-3.5 text-[12px]">
                        {team.missao && (
                          <p>
                            <strong className="text-[var(--crm-text)]">Missão:</strong>{' '}
                            <span className="text-[var(--crm-text-muted)]">{team.missao}</span>
                          </p>
                        )}
                        {team.visao && (
                          <p>
                            <strong className="text-[var(--crm-text)]">Visão:</strong>{' '}
                            <span className="text-[var(--crm-text-muted)]">{team.visao}</span>
                          </p>
                        )}
                        {team.valores && (
                          <p>
                            <strong className="text-[var(--crm-text)]">Valores:</strong>{' '}
                            <span className="text-[var(--crm-text-muted)]">{team.valores}</span>
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 pt-1 border-t border-[var(--crm-border)]">
                      <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Membros ({teamMembers.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {members.map((m) => {
                          const inTeam = (m.team_ids || []).includes(team.id)
                          const label = m.nome || m.email || 'Membro'
                          return (
                            <button
                              key={m.user_id}
                              type="button"
                              disabled={!canManageWorkspace}
                              onClick={() => void handleToggleTeamMember(team.id, m.user_id, inTeam)}
                              className={`h-8 px-3 rounded-full text-[12px] border transition-colors cursor-pointer disabled:opacity-60 ${
                                inTeam
                                  ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent font-medium'
                                  : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                              }`}
                            >
                              {inTeam ? '✓ ' : '+ '}
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </FintechCard>
                )
              })}
            </div>
          )}
        </div>
      ) : tab === 'performance' ? (
        <TeamPerformanceTab tenantId={currentTenant?.id} members={members} />
      ) : (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex items-start gap-3">
              <GitBranch className="w-5 h-5 text-[var(--crm-accent)] mt-0.5 shrink-0" />
              <div className="space-y-1">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Divisão automática de leads do WhatsApp (Round-Robin)
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Cada novo contato que chega pelo WhatsApp é distribuído automaticamente em rotação justa entre os colaboradores ativos com <strong>Recebe leads</strong> ativado dentro das equipes com roleta ativa.
                </p>
              </div>
            </div>
            <div className="divide-y divide-[var(--crm-border)] pt-2">
              {members.map((m) => (
                <div key={m.user_id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[14px] font-medium text-[var(--crm-text)]">
                      {m.nome || m.email}
                    </p>
                    <p className="text-[12px] text-[var(--crm-text-muted)]">
                      {(m.team_ids || [])
                        .map((id) => teamMap.get(id)?.nome)
                        .filter(Boolean)
                        .join(', ') || 'Sem equipe específica (roleta geral)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                    <span>{m.recebe_leads && m.ativo ? 'Recebendo leads' : 'Pausado'}</span>
                    <ToggleSwitch
                      checked={Boolean(m.recebe_leads && m.ativo)}
                      disabled={!canManageWorkspace || !m.ativo}
                      label={`Receber leads: ${m.nome || m.email}`}
                      onChange={async (checked) => {
                        if (!currentTenant) return
                        await fetch('/api/team/members', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          credentials: 'same-origin',
                          body: JSON.stringify({
                            tenant_id: currentTenant.id,
                            user_id: m.user_id,
                            recebe_leads: checked,
                          }),
                        })
                        await loadAll()
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </FintechCard>
        </div>
      )}

      {/* Edit Member Permissions Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setEditingMember(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
                Permissões de {editingMember.nome || editingMember.email}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Papel</label>
                <select
                  value={editingMember.role}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, role: e.target.value as MemberRole })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                >
                  <option value="agente">Agente</option>
                  <option value="admin">Admin</option>
                  {isOwnerOrSuper && <option value="owner">Owner</option>}
                </select>
              </div>
              <div className="space-y-2 pt-6">
                <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingMember.ativo}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, ativo: e.target.checked })
                    }
                    className="accent-[var(--crm-success)]"
                  />
                  <span>Acesso ativo</span>
                </label>
                <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingMember.recebe_leads}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, recebe_leads: e.target.checked })
                    }
                    className="accent-[var(--crm-accent)]"
                  />
                  <span>Recebe leads do WhatsApp</span>
                </label>
              </div>
            </div>

            {/* Smart dynamic routing profile */}
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                    Relotação dinâmica pela IA
                  </p>
                  <p className="text-[11.5px] text-[var(--crm-text-muted)]">
                    Se o cliente pedir por este nome ou especialidade, o agente transfere direto para o inbox dele.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[var(--crm-text)] cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={editingMember.aceita_relotacao !== false}
                    onChange={(e) =>
                      setEditingMember({ ...editingMember, aceita_relotacao: e.target.checked })
                    }
                    className="accent-[var(--crm-success)]"
                  />
                  <span>Sim</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editingMember.cargo || ''}
                  onChange={(e) => setEditingMember({ ...editingMember, cargo: e.target.value })}
                  placeholder="Cargo (ex.: Especialista, Médico, Closer)"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12.5px] text-[var(--crm-text)]"
                />
                <input
                  type="text"
                  value={editingMember.especialidade || ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, especialidade: e.target.value })
                  }
                  placeholder="Especialidade (ex.: Rinoplastia, Implantes)"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12.5px] text-[var(--crm-text)]"
                />
              </div>

              <input
                type="text"
                value={(editingMember.palavras_chave || []).join(', ')}
                onChange={(e) =>
                  setEditingMember({
                    ...editingMember,
                    palavras_chave: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="Palavras-chave separadas por vírgula (ex.: rinoplastia, nariz, cirurgia)"
                className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12.5px] text-[var(--crm-text)]"
              />

              <textarea
                rows={2}
                value={editingMember.descricao_atendimento || ''}
                onChange={(e) =>
                  setEditingMember({
                    ...editingMember,
                    descricao_atendimento: e.target.value,
                  })
                }
                placeholder="Detalhes extras de atendimento para orientar a IA na transferência..."
                className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12px] text-[var(--crm-text)] resize-none"
              />
            </div>

            {editingMember.role === 'agente' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    Páginas permitidas
                  </p>
                  <label className="flex items-center gap-2 text-[12px] text-[var(--crm-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberAllPages}
                      onChange={(e) => {
                        setMemberAllPages(e.target.checked)
                        if (!e.target.checked && editingMember.allowed_pages === null) {
                          setEditingMember({
                            ...editingMember,
                            allowed_pages: PERMISSION_PAGES.map((p) => p.slug),
                          })
                        }
                      }}
                      className="accent-[var(--crm-accent)]"
                    />
                    <span>Todas</span>
                  </label>
                </div>
                {!memberAllPages && (
                  <div className="flex flex-wrap gap-2">
                    {PERMISSION_PAGES.map((p) => {
                      const list = editingMember.allowed_pages || []
                      const checked = list.includes(p.slug)
                      return (
                        <label
                          key={p.slug}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] text-[var(--crm-text)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...list, p.slug]
                                : list.filter((s) => s !== p.slug)
                              setEditingMember({ ...editingMember, allowed_pages: next })
                            }}
                            className="accent-[var(--crm-accent)]"
                          />
                          <span>{p.label}</span>
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--crm-border)]">
              <FintechButton variant="secondary" onClick={() => setEditingMember(null)}>
                Cancelar
              </FintechButton>
              <FintechButton variant="contrast" loading={savingMember} onClick={() => void handleSaveMember()}>
                Salvar permissões
              </FintechButton>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Team Modal */}
      {editingTeam && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setEditingTeam(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveTeam}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-[var(--crm-text)]">
                {editingTeam.id ? 'Editar equipe' : 'Nova equipe'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTeam(null)}
                className="p-1 text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Nome da equipe *</label>
              <input
                type="text"
                required
                value={editingTeam.nome || ''}
                onChange={(e) => setEditingTeam({ ...editingTeam, nome: e.target.value })}
                placeholder="Ex: Comercial Interno"
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Cor da equipe</label>
              <div className="flex flex-wrap items-center gap-2">
                {TEAM_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditingTeam({ ...editingTeam, cor: c })}
                    className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                      editingTeam.cor === c ? 'border-[var(--crm-text)]' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Descrição</label>
              <input
                type="text"
                value={editingTeam.descricao || ''}
                onChange={(e) => setEditingTeam({ ...editingTeam, descricao: e.target.value })}
                placeholder="Qual o foco desta equipe?"
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Missão</label>
              <textarea
                rows={2}
                value={editingTeam.missao || ''}
                onChange={(e) => setEditingTeam({ ...editingTeam, missao: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Visão</label>
              <textarea
                rows={2}
                value={editingTeam.visao || ''}
                onChange={(e) => setEditingTeam({ ...editingTeam, visao: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Valores</label>
              <textarea
                rows={2}
                value={editingTeam.valores || ''}
                onChange={(e) => setEditingTeam({ ...editingTeam, valores: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] resize-none"
              />
            </div>

            <label className="flex items-center gap-2 text-[13px] text-[var(--crm-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={editingTeam.distribuicao_ativa ?? true}
                onChange={(e) =>
                  setEditingTeam({ ...editingTeam, distribuicao_ativa: e.target.checked })
                }
                className="accent-[var(--crm-success)]"
              />
              <span>Incluir na distribuição automática de leads do WhatsApp</span>
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--crm-border)]">
              <FintechButton type="button" variant="secondary" onClick={() => setEditingTeam(null)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" loading={savingTeam}>
                Salvar equipe
              </FintechButton>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default EquipePage
