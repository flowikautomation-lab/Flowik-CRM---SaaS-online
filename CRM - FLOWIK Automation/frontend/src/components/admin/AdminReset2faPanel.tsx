import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, RefreshCw, RotateCcw, Search, ShieldCheck, ShieldOff } from 'lucide-react'
import { toast } from 'sonner'

interface UserMfaRow {
  id: string
  email: string
  nome: string
  has_mfa: boolean
  factors: Array<{
    id: string
    friendly_name: string
    factor_type: string
    status: string
    created_at: string
  }>
}

export function AdminReset2faPanel() {
  const [users, setUsers] = useState<UserMfaRow[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [resettingId, setResettingId] = useState<string | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/users/reset-2fa', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      const data = (await res.json().catch(() => ({}))) as { users?: UserMfaRow[]; error?: string }
      if (!res.ok) throw new Error(data.error || 'Falha ao carregar usuários.')
      setUsers(Array.isArray(data.users) ? data.users : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao listar 2FA.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadUsers()
  }, [loadUsers])

  const handleReset = async (row: UserMfaRow) => {
    if (!window.confirm(`Resetar completamente o Google Authenticator (2FA) de ${row.email}?`)) {
      return
    }
    setResettingId(row.id)
    try {
      const res = await fetch('/api/admin/users/reset-2fa', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: row.id }),
      })
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string }
      if (!res.ok) throw new Error(data.error || 'Erro ao resetar 2FA.')
      toast.success(data.message || '2FA resetado com sucesso.')
      await loadUsers()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao resetar 2FA.')
    } finally {
      setResettingId(null)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) => u.email.toLowerCase().includes(q) || u.nome.toLowerCase().includes(q)
    )
  }, [users, query])

  const activeCount = useMemo(() => users.filter((u) => u.has_mfa).length, [users])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
        <div className="space-y-0.5">
          <h3 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
            <span>Reset de Verificação em Dois Fatores (2FA)</span>
          </h3>
          <p className="text-[12px] text-[var(--crm-text-muted)]">
            Exclusivo para Super ADM. Remove os fatores Google Authenticator caso o usuário perca o celular. {activeCount} conta(s) com 2FA ativo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] px-3 py-2 text-xs font-semibold text-[var(--crm-text)] cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome ou e-mail..."
          className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] text-xs text-[var(--crm-text)]"
        />
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--crm-text-muted)] p-6">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Carregando status de 2FA das contas...</span>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] divide-y divide-[var(--crm-border)] overflow-hidden">
          {filtered.length === 0 ? (
            <p className="p-6 text-xs text-[var(--crm-text-muted)]">Nenhum usuário encontrado.</p>
          ) : (
            filtered.map((row) => (
              <div
                key={row.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--crm-surface-2)]/50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      {row.nome}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold border ${
                        row.has_mfa
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                      }`}
                    >
                      {row.has_mfa ? <ShieldCheck className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
                      {row.has_mfa ? `2FA ativo (${row.factors.length})` : 'Sem 2FA'}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)] truncate">{row.email}</p>
                </div>

                <button
                  type="button"
                  disabled={resettingId === row.id || (!row.has_mfa && row.factors.length === 0)}
                  onClick={() => void handleReset(row)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-45 disabled:cursor-not-allowed px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer transition-colors"
                >
                  {resettingId === row.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>Resetar 2FA</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
