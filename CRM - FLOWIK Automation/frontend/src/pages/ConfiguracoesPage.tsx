import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import { Users, Layers, Plus, Trash2, UserPlus, Info, Building2 } from 'lucide-react'

type Stage = Tables<'pipeline_stages'>
type Member = Tables<'tenant_members'> & { profiles?: { nome: string | null } | null }

const MAX_INVITES = 2

export function ConfiguracoesPage() {
  const { currentTenant, tenants, switchTenant } = useTenant()

  const [stages, setStages] = useState<Stage[]>([])
  const [newStageName, setNewStageName] = useState('')
  const [newStageColor, setNewStageColor] = useState('#6366f1')

  const [members, setMembers] = useState<Member[]>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'agente'>('agente')
  const [inviting, setInviting] = useState(false)

  const loadDetails = async () => {
    if (!currentTenant) return

    const [sRes, mRes] = await Promise.all([
      supabase
        .from('pipeline_stages')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('ordem', { ascending: true }),
      supabase
        .from('tenant_members')
        .select('*')
        .eq('tenant_id', currentTenant.id),
    ])
    if (sRes.data) setStages(sRes.data)
    if (mRes.data) setMembers(mRes.data)
  }

  useEffect(() => {
    loadDetails()
  }, [currentTenant?.id])

  const invitedCount = members.filter((m) => m.role !== 'owner').length
  const reachedInviteLimit = invitedCount >= MAX_INVITES

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !newStageName.trim()) return
    const { error } = await supabase.from('pipeline_stages').insert({
      tenant_id: currentTenant.id,
      nome: newStageName.trim(),
      cor: newStageColor,
      ordem: stages.length + 1,
    })
    if (error) {
      toast.error('Erro ao criar estágio.')
    } else {
      setNewStageName('')
      loadDetails()
      toast.success('Estágio adicionado!')
    }
  }

  const handleDeleteStage = async (id: string) => {
    if (!currentTenant) return
    const { error } = await supabase
      .from('pipeline_stages')
      .delete()
      .eq('id', id)
      .eq('tenant_id', currentTenant.id)
    if (error) toast.error('Erro ao remover estágio.')
    else loadDetails()
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !inviteEmail.trim()) return
    if (reachedInviteLimit) {
      toast.error(`Limite máximo de ${MAX_INVITES} pessoas convidadas atingido.`)
      return
    }
    setInviting(true)
    const { data, error } = await supabase.functions.invoke('invite-member', {
      body: { tenant_id: currentTenant.id, email: inviteEmail.trim(), role: inviteRole },
    })
    setInviting(false)
    if (error || data?.error) {
      toast.error(data?.error || 'Erro ao convidar membro.')
    } else {
      toast.success('Convite enviado!')
      setInviteEmail('')
      loadDetails()
    }
  }

  const handleChangeRole = async (userId: string, role: 'owner' | 'admin' | 'agente') => {
    if (!currentTenant) return
    const { error } = await supabase
      .from('tenant_members')
      .update({ role })
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', userId)
    if (error) toast.error('Erro ao alterar papel.')
    else {
      toast.success('Papel atualizado.')
      loadDetails()
    }
  }

  return (
    <div className="h-full overflow-y-auto p-5 space-y-5 max-w-4xl">
      <div className="pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight">
          Configurações
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Workspace ativo, estágios do funil de vendas e controle de membros da equipe
        </p>
      </div>

      {/* Seletor de Workspace */}
      <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
            Workspace Ativo
          </h2>
        </div>
        <div className="p-4 space-y-2.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selecione qual workspace deseja gerenciar no sistema.
          </p>
          <select
            value={currentTenant?.id || ''}
            onChange={(e) => {
              switchTenant(e.target.value)
              toast.success('Workspace alterado!')
            }}
            className="w-full px-3 py-2 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-sm font-semibold text-[#1E232B] dark:text-white focus:outline-none focus:border-[#1D4ED8] cursor-pointer"
          >
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
            {tenants.length === 0 && (
              <option value="" disabled>
                Nenhum workspace disponível
              </option>
            )}
          </select>
        </div>
      </div>

      {/* Estágios do Funil */}
      <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E232B] dark:text-white">
            Estágios do Funil
          </h2>
        </div>

        <div className="p-4 space-y-3">
          <div className="divide-y divide-slate-100 dark:divide-[#343C4A] border border-[#D8E0EB] dark:border-[#343C4A] rounded-md overflow-hidden">
            {stages.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between px-3 py-2 bg-white dark:bg-[#272D37]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: s.cor }} />
                  <span className="text-xs font-semibold text-[#1E232B] dark:text-slate-100">
                    {s.nome}
                  </span>
                  {s.is_inicial && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-[#1D4ED8] dark:text-blue-300 font-bold uppercase tracking-wider">
                      Inicial
                    </span>
                  )}
                </div>
                {!s.is_inicial && (
                  <button
                    onClick={() => handleDeleteStage(s.id)}
                    className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddStage} className="flex items-center gap-2 pt-1">
            <input
              type="color"
              value={newStageColor}
              onChange={(e) => setNewStageColor(e.target.value)}
              className="w-8 h-8 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] cursor-pointer"
            />
            <input
              type="text"
              value={newStageName}
              onChange={(e) => setNewStageName(e.target.value)}
              placeholder="Nome do novo estágio..."
              className="flex-1 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs text-[#1E232B] dark:text-slate-100 focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Adicionar
            </button>
          </form>
        </div>
      </div>

      {/* Equipe (máximo 2 pessoas convidadas) */}
      <div className="rounded-md bg-white dark:bg-[#272D37] border border-[#D8E0EB] dark:border-[#343C4A] overflow-hidden">
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider flex items-center gap-2 text-[#1E232B] dark:text-white">
            <Users className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" /> Equipe ({members.length})
          </h2>
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded border tabular-nums ${reachedInviteLimit
                ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300'
                : 'bg-blue-50 border-blue-200 text-[#1D4ED8] dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-300'
              }`}
          >
            Convites: {invitedCount}/{MAX_INVITES}
          </span>
        </div>

        <div className="p-4 space-y-4">
          {reachedInviteLimit ? (
            <div className="flex items-center gap-2.5 p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-xs text-amber-800 dark:text-amber-300">
              <Info className="w-4 h-4 shrink-0" />
              <span>
                Limite máximo de <strong>{MAX_INVITES} pessoas convidadas</strong> atingido neste
                workspace.
              </span>
            </div>
          ) : (
            <form onSubmit={handleInvite} className="flex flex-wrap items-center gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="E-mail do colaborador..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs text-[#1E232B] dark:text-slate-100 focus:outline-none focus:border-[#1D4ED8]"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as 'admin' | 'agente')}
                className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs text-[#1E232B] dark:text-slate-100"
              >
                <option value="agente">Agente</option>
                <option value="admin">Admin</option>
              </select>
              <button
                type="submit"
                disabled={inviting}
                className="px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> {inviting ? 'Convidando...' : 'Convidar'}
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-[#343C4A] border border-[#D8E0EB] dark:border-[#343C4A] rounded-md overflow-hidden">
            {members.map((m) => (
              <div key={m.user_id} className="px-3 py-2 flex items-center justify-between text-xs bg-white dark:bg-[#272D37]">
                <span className="font-mono text-slate-600 dark:text-slate-300">{m.user_id}</span>
                <select
                  value={m.role}
                  onChange={(e) =>
                    handleChangeRole(m.user_id, e.target.value as 'owner' | 'admin' | 'agente')
                  }
                  className="px-2 py-1 rounded border border-[#D8E0EB] dark:border-[#343C4A] bg-[#F8FAFC] dark:bg-[#1E232B] text-xs text-[#1E232B] dark:text-slate-100"
                >
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                  <option value="agente">Agente</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
