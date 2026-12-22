import { useCallback, useEffect, useMemo, useState } from 'react'
import { format, subDays, subHours } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  EmptyStateCard,
  ErrorStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  PaginationBar,
  SkeletonBlock,
  StatusBadge,
  type BadgeTone,
} from '@/components/ui/fintech'
import { ChevronDown, ChevronUp, Download, Eye, FileSearch, Search } from 'lucide-react'

type AuditRow = Tables<'audit_logs'>

const ACTION_TONES: Record<string, BadgeTone> = {
  INSERT: 'success',
  UPDATE: 'info',
  DELETE: 'danger',
  INVITE: 'warning',
}

function AuditoriaSkeleton({ embedded = false }: { embedded?: boolean }) {
  return (
    <div
      className={embedded ? 'space-y-5' : 'p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5'}
      aria-busy="true"
      aria-label="Carregando auditoria"
    >
      {!embedded && (
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <SkeletonBlock className="h-[31px] w-36" />
            <SkeletonBlock className="h-[20px] w-80" />
          </div>
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      )}
      <SkeletonBlock className="h-16 rounded-2xl" />
      <SkeletonBlock className="h-80 rounded-2xl" />
    </div>
  )
}

export function AuditoriaSection({ embedded = false }: { embedded?: boolean }) {
  const { currentTenant, canManageWorkspace } = useTenant()
  const [logs, setLogs] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [tableFilter, setTableFilter] = useState('all')
  const [period, setPeriod] = useState<'24h' | '7d' | '30d' | 'all'>('30d')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const pageSize = 20

  const loadLogs = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    setError(null)
    try {
      let query = supabase
        .from('audit_logs')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('criado_em', { ascending: false })
        .limit(500)

      if (period === '24h') {
        query = query.gte('criado_em', subHours(new Date(), 24).toISOString())
      } else if (period === '7d') {
        query = query.gte('criado_em', subDays(new Date(), 7).toISOString())
      } else if (period === '30d') {
        query = query.gte('criado_em', subDays(new Date(), 30).toISOString())
      }

      const { data, error: qErr } = await query
      if (qErr) throw qErr
      setLogs(data || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar auditoria.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant, period])

  useEffect(() => {
    void loadLogs()
  }, [loadLogs])

  const tables = useMemo(
    () => Array.from(new Set(logs.map((l) => l.tabela))).sort(),
    [logs]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((l) => {
      if (actionFilter !== 'all' && l.acao !== actionFilter) return false
      if (tableFilter !== 'all' && l.tabela !== tableFilter) return false
      if (!q) return true
      return (
        (l.user_email || '').toLowerCase().includes(q) ||
        l.tabela.toLowerCase().includes(q) ||
        (l.registro_id || '').toLowerCase().includes(q)
      )
    })
  }, [logs, actionFilter, tableFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize)

  useEffect(() => {
    setPage(1)
  }, [search, actionFilter, tableFilter, period])

  const handleExportCsv = () => {
    if (!canManageWorkspace) return
    const header = ['data', 'usuario', 'acao', 'tabela', 'registro_id', 'detalhes']
    const rows = filtered.map((l) => [
      l.criado_em,
      l.user_email || l.user_id || 'sistema',
      l.acao,
      l.tabela,
      l.registro_id || '',
      JSON.stringify(l.detalhes).replace(/"/g, '""'),
    ])
    const csv = [header.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `auditoria-flowik-${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Logs exportados em CSV.')
  }

  if (loading) return <AuditoriaSkeleton embedded={embedded} />

  return (
    <div className="space-y-5">
      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Trilha de auditoria
            </h2>
            <p className="text-[13px] text-[var(--crm-text-muted)]">
              Histórico imutável de quem alterou o quê e quando no seu workspace.
            </p>
          </div>
          {canManageWorkspace && (
            <FintechButton
              variant="secondary"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
            >
              <Download className="w-4 h-4" />
              <span>Exportar CSV</span>
            </FintechButton>
          )}
        </div>
      )}

      {!canManageWorkspace && (
        <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
          <Eye className="w-4 h-4 shrink-0" />
          <span>Modo visualização — exportação de logs restrita a Owner e Admin.</span>
        </div>
      )}

      {error ? (
        <ErrorStateCard description={error} onRetry={() => void loadLogs()} />
      ) : (
        <>
          <FintechCard padding="p-4" className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por usuário, módulo ou ID..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            >
              <option value="all">Todas as ações</option>
              <option value="INSERT">INSERT</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="INVITE">INVITE</option>
            </select>
            <select
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            >
              <option value="all">Todos os módulos</option>
              {tables.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as '24h' | '7d' | '30d' | 'all')}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
            >
              <option value="24h">Últimas 24h</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
              <option value="all">Todo o período</option>
            </select>
          </FintechCard>

          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={FileSearch}
              title="Nenhum evento registrado"
              description="Alterações em leads, pipeline, produtos, agentes, equipe, fluxos e horários serão registradas automaticamente aqui."
            />
          ) : (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="divide-y divide-[var(--crm-border)]">
                {paginated.map((log) => {
                  const isOpen = expandedId === log.id
                  return (
                    <div key={log.id} className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : log.id)}
                        className="w-full flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <StatusBadge tone={ACTION_TONES[log.acao] || 'neutral'}>
                            {log.acao}
                          </StatusBadge>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                              {log.tabela}
                              {log.registro_id ? ` · ${log.registro_id.slice(0, 8)}` : ''}
                            </p>
                            <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                              {log.user_email || log.user_id || 'Sistema'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-subtle)] tabular-nums">
                          <span>
                            {format(new Date(log.criado_em), 'dd/MM/yyyy HH:mm:ss', { locale: ptBR })}
                          </span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <pre className="mt-3 p-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-bg)] text-[12px] text-[var(--crm-text-muted)] overflow-x-auto">
                          {JSON.stringify(log.detalhes, null, 2)}
                        </pre>
                      )}
                    </div>
                  )
                })}
              </div>
              {totalPages > 1 && (
                <div className="px-5 py-3 border-t border-[var(--crm-border)]">
                  <PaginationBar
                    page={page}
                    totalPages={totalPages}
                    totalItems={filtered.length}
                    showingCount={paginated.length}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </FintechCard>
          )}
        </>
      )}
    </div>
  )
}

export function AuditoriaPage() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Auditoria"
        subtitle="Histórico imutável de quem alterou o quê e quando no seu workspace"
      />
      <AuditoriaSection />
    </div>
  )
}

export default AuditoriaPage
