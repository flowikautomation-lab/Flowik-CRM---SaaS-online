import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, FintechCard, SkeletonBlock, StatusBadge } from '@/components/ui/fintech'

interface SystemErrorLog {
  id: string
  source: string
  severity: 'warning' | 'error' | 'critical'
  route: string | null
  tenant_id: string | null
  user_id: string | null
  error_code: string | null
  message: string
  stack_excerpt: string | null
  metadata: Record<string, unknown> | null
  resolved_at: string | null
  created_at: string
}

interface N8nErrorLog {
  id: string
  tenant_id: string | null
  workflow_id: string
  workflow_name: string | null
  execution_id: string | null
  last_node: string | null
  error_message: string
  created_at: string
}

export function AdminSystemErrorsPanel({
  onUnresolvedCountChange,
}: {
  onUnresolvedCountChange?: (count: number) => void
}) {
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<'open' | 'all'>('open')
  const [sourceFilter, setSourceFilter] = useState('')
  const [systemLogs, setSystemLogs] = useState<SystemErrorLog[]>([])
  const [n8nLogs, setN8nLogs] = useState<N8nErrorLog[]>([])
  const [unresolvedCount, setUnresolvedCount] = useState(0)
  const [resolving, setResolving] = useState<string | null>(null)

  const loadLogs = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ status: statusFilter })
      if (sourceFilter) qs.set('source', sourceFilter)
      const res = await fetch(`/api/admin/system-errors?${qs.toString()}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = (await res.json().catch(() => ({}))) as {
        unresolvedCount?: number
        systemLogs?: SystemErrorLog[]
        n8nLogs?: N8nErrorLog[]
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar logs.')
      setSystemLogs(Array.isArray(data.systemLogs) ? data.systemLogs : [])
      setN8nLogs(Array.isArray(data.n8nLogs) ? data.n8nLogs : [])
      const count = Number(data.unresolvedCount ?? 0)
      setUnresolvedCount(count)
      onUnresolvedCountChange?.(count)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar logs.')
    } finally {
      setLoading(false)
    }
  }, [onUnresolvedCountChange, sourceFilter, statusFilter])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  const handleResolve = async (id?: string) => {
    setResolving(id || 'all')
    try {
      const res = await fetch('/api/admin/system-errors', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : { resolveAll: true }),
      })
      if (!res.ok) throw new Error('Falha ao atualizar log.')
      toast.success(id ? 'Erro marcado como resolvido.' : 'Todos os alertas marcados como resolvidos.')
      await loadLogs()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao resolver alerta.')
    } finally {
      setResolving(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldAlert className="w-5 h-5 text-rose-500" />
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Erros & Alertas do Sistema ({unresolvedCount} abertos)
            </h2>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Notificações centralizadas de falhas em APIs, frontend, autenticação, cobrança, 2FA e automações n8n.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'open' | 'all')}
            className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-xs text-[var(--crm-text)]"
          >
            <option value="open">Apenas abertos</option>
            <option value="all">Todos os registros</option>
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-xs text-[var(--crm-text)]"
          >
            <option value="">Todas as origens</option>
            <option value="frontend">Frontend CRM</option>
            <option value="api">API Next.js</option>
            <option value="auth">Autenticação / 2FA</option>
            <option value="billing">Cobrança / Stripe</option>
            <option value="integration">Integrações</option>
            <option value="edge_function">Edge Functions</option>
          </select>

          <FintechButton variant="secondary" size="sm" onClick={() => void loadLogs()}>
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </FintechButton>

          {unresolvedCount > 0 && (
            <FintechButton
              variant="contrast"
              size="sm"
              loading={resolving === 'all'}
              onClick={() => void handleResolve(undefined)}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Resolver todos</span>
            </FintechButton>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonBlock className="h-24 w-full rounded-2xl" />
          <SkeletonBlock className="h-24 w-full rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-5">
          <FintechCard padding="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--crm-border)] flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                Logs da aplicação e segurança ({systemLogs.length})
              </h3>
            </div>
            {systemLogs.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                Nenhum erro encontrado neste filtro. Tudo operando normalmente.
              </div>
            ) : (
              <div className="divide-y divide-[var(--crm-border)]">
                {systemLogs.map((log) => (
                  <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          tone={
                            log.resolved_at
                              ? 'success'
                              : log.severity === 'critical'
                              ? 'danger'
                              : log.severity === 'warning'
                              ? 'warning'
                              : 'danger'
                          }
                        >
                          {log.resolved_at ? 'Resolvido' : log.severity}
                        </StatusBadge>
                        <span className="px-2 py-0.5 rounded-md bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[11px] font-mono text-[var(--crm-text-muted)]">
                          {log.source}
                        </span>
                        {log.route && (
                          <span className="text-[11px] font-mono text-[var(--crm-text-subtle)] truncate max-w-[260px]">
                            {log.route}
                          </span>
                        )}
                        <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums">
                          {format(new Date(log.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
                        </span>
                      </div>
                      <p className="text-[13px] text-[var(--crm-text)] break-words font-medium">
                        {log.message}
                      </p>
                      {log.stack_excerpt && (
                        <pre className="mt-1.5 max-h-28 overflow-auto rounded-lg bg-[var(--crm-bg)] border border-[var(--crm-border)] p-2.5 text-[10.5px] font-mono text-[var(--crm-text-muted)] whitespace-pre-wrap break-all">
                          {log.stack_excerpt}
                        </pre>
                      )}
                    </div>
                    {!log.resolved_at && (
                      <FintechButton
                        variant="secondary"
                        size="sm"
                        loading={resolving === log.id}
                        onClick={() => void handleResolve(log.id)}
                        className="shrink-0"
                      >
                        Marcar resolvido
                      </FintechButton>
                    )}
                  </div>
                ))}
              </div>
            )}
          </FintechCard>

          <FintechCard padding="p-0 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--crm-border)] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                Falhas recentes de automação n8n ({n8nLogs.length})
              </h3>
            </div>
            {n8nLogs.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                Nenhuma falha registrada no n8n.
              </div>
            ) : (
              <div className="divide-y divide-[var(--crm-border)]">
                {n8nLogs.map((n) => (
                  <div key={n.id} className="p-4 space-y-1 text-[12.5px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--crm-text)]">
                        {n.workflow_name || n.workflow_id}
                        {n.last_node ? ` · nó: ${n.last_node}` : ''}
                      </span>
                      <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums">
                        {format(new Date(n.created_at), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
                      </span>
                    </div>
                    <p className="text-[var(--crm-text-muted)] break-words">{n.error_message}</p>
                  </div>
                ))}
              </div>
            )}
          </FintechCard>
        </div>
      )}
    </div>
  )
}
