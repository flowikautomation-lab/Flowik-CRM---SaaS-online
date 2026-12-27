import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertCircle,
  Bot,
  Check,
  ExternalLink,
  Loader2,
  RefreshCw,
  Save,
  Search,
  Table2,
  X,
} from 'lucide-react'
import { useTenant } from '@/contexts/TenantContext'
import { FintechButton, StatusBadge } from '@/components/ui/fintech'
import { IntegrationBrandLogo } from '@/components/integrations/IntegrationBrandLogo'

interface GoogleSheetAiConfig {
  readEnabled: boolean
  writeLeadsEnabled: boolean
  writeSalesEnabled: boolean
  updateStockEnabled: boolean
  salesSheetName: string
  productColumn: string
  stockColumn: string
  columnsHint: string
  writeColumns: string[]
}

interface GoogleSheetDetails {
  connected: boolean
  spreadsheetId: string
  spreadsheetTitle: string
  spreadsheetUrl: string | null
  activeTab: string
  availableTabs: string[]
  headers: string[]
  rows: string[][]
  aiConfig: GoogleSheetAiConfig
  error?: string
}

const DEFAULT_AI_CONFIG: GoogleSheetAiConfig = {
  readEnabled: true,
  writeLeadsEnabled: true,
  writeSalesEnabled: false,
  updateStockEnabled: false,
  salesSheetName: 'Vendas',
  productColumn: 'Produto',
  stockColumn: 'Estoque',
  columnsHint: 'Produto | Preço | Estoque | Descrição',
  writeColumns: ['data', 'cliente', 'telefone', 'produto', 'quantidade', 'valor', 'status'],
}

const WRITE_COLUMN_OPTIONS = [
  { key: 'data', label: 'Data' },
  { key: 'cliente', label: 'Cliente' },
  { key: 'telefone', label: 'Telefone' },
  { key: 'produto', label: 'Produto' },
  { key: 'quantidade', label: 'Qtd' },
  { key: 'valor', label: 'Valor' },
  { key: 'status', label: 'Status' },
  { key: 'resumo', label: 'Resumo' },
]

export function GoogleSheetsPreviewModal({ onClose }: { onClose: () => void }) {
  const { currentTenant } = useTenant()
  const orgId = currentTenant?.organization_id

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [details, setDetails] = useState<GoogleSheetDetails | null>(null)
  const [spreadsheetIdInput, setSpreadsheetIdInput] = useState('')
  const [selectedTab, setSelectedTab] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [aiConfig, setAiConfig] = useState<GoogleSheetAiConfig>(DEFAULT_AI_CONFIG)

  const authHeaders = useCallback(() => {
    const h: Record<string, string> = { 'Content-Type': 'application/json' }
    if (orgId) h['x-organization-id'] = orgId
    return h
  }, [orgId])

  const loadSheet = useCallback(
    async (opts?: { spreadsheetId?: string; sheetName?: string }) => {
      if (!orgId) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const sp = new URLSearchParams()
        if (opts?.spreadsheetId) sp.set('spreadsheetId', opts.spreadsheetId)
        if (opts?.sheetName) sp.set('sheetName', opts.sheetName)
        const qs = sp.toString() ? `?${sp.toString()}` : ''
        const res = await fetch(`/api/integrations/google-sheets${qs}`, {
          credentials: 'same-origin',
          headers: authHeaders(),
        })
        const json = (await res.json()) as GoogleSheetDetails
        setDetails(json)
        setSpreadsheetIdInput(json.spreadsheetId || opts?.spreadsheetId || '')
        setSelectedTab(json.activeTab || '')
        if (json.aiConfig) setAiConfig(json.aiConfig)
      } catch {
        toast.error('Erro ao carregar pré-visualização da planilha.')
      } finally {
        setLoading(false)
      }
    },
    [orgId, authHeaders],
  )

  useEffect(() => {
    void loadSheet()
  }, [loadSheet])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/integrations/google-sheets', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: authHeaders(),
        body: JSON.stringify({
          spreadsheetId: spreadsheetIdInput.trim(),
          sheetName: selectedTab || undefined,
          aiConfig,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Erro ao salvar configuração.')
      }
      toast.success('Configuração do Google Sheets e do Agente de IA salva!')
      window.dispatchEvent(new Event('flowik:integrations-changed'))
      await loadSheet({ spreadsheetId: spreadsheetIdInput.trim(), sheetName: selectedTab || undefined })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  const toggleWriteColumn = (key: string) => {
    setAiConfig((prev) => {
      const exists = prev.writeColumns.includes(key)
      const next = exists
        ? prev.writeColumns.filter((c) => c !== key)
        : [...prev.writeColumns, key]
      return { ...prev, writeColumns: next.length > 0 ? next : ['data', 'cliente'] }
    })
  }

  const filteredRows = (details?.rows || []).filter((r) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return r.some((cell) => String(cell || '').toLowerCase().includes(q))
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização do Google Sheets"
    >
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--crm-border)]">
          <div className="flex items-center gap-3 min-w-0">
            <IntegrationBrandLogo id="google_sheets" size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)] truncate">
                  {details?.spreadsheetTitle || 'Pré-visualização — Google Sheets'}
                </h2>
                {details?.connected && (
                  <StatusBadge tone="success">Conectado</StatusBadge>
                )}
              </div>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Visualize estoque e produtos em tempo real e configure o que o Agente de IA pode ler ou preencher.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {details?.spreadsheetUrl && (
              <a
                href={details.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 text-[12px] font-medium text-[var(--crm-text)] hover:opacity-90"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Abrir planilha
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-2 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Spreadsheet ID & Tab Picker */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_200px_auto] gap-3 items-end">
            <div>
              <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                ID da planilha (da URL `/spreadsheets/d/ID/edit`)
              </label>
              <input
                type="text"
                value={spreadsheetIdInput}
                onChange={(e) => setSpreadsheetIdInput(e.target.value)}
                placeholder="Ex.: 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13px] text-[var(--crm-text)] font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                Aba de estoque / produtos
              </label>
              {details?.availableTabs && details.availableTabs.length > 0 ? (
                <select
                  value={selectedTab}
                  onChange={(e) => {
                    const tab = e.target.value
                    setSelectedTab(tab)
                    void loadSheet({ spreadsheetId: spreadsheetIdInput.trim(), sheetName: tab })
                  }}
                  className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13px] text-[var(--crm-text)]"
                >
                  {details.availableTabs.map((tab) => (
                    <option key={tab} value={tab}>
                      {tab}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={selectedTab}
                  onChange={(e) => setSelectedTab(e.target.value)}
                  placeholder="Ex.: Produtos"
                  className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13px] text-[var(--crm-text)]"
                />
              )}
            </div>
            <FintechButton
              type="button"
              variant="secondary"
              size="sm"
              loading={loading}
              onClick={() =>
                void loadSheet({
                  spreadsheetId: spreadsheetIdInput.trim(),
                  sheetName: selectedTab || undefined,
                })
              }
            >
              <RefreshCw className="w-3.5 h-3.5" /> Carregar
            </FintechButton>
          </div>

          {/* Preview Table */}
          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--crm-border)] bg-[var(--crm-surface)]">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--crm-text)]">
                <Table2 className="w-4 h-4 text-[#0F9D58]" />
                <span>
                  Pré-visualização ({filteredRows.length}{' '}
                  {filteredRows.length === 1 ? 'linha' : 'linhas'})
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[var(--crm-text-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar produto, preço ou estoque..."
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] text-[var(--crm-text)]"
                />
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-12 gap-2 text-[13px] text-[var(--crm-text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin" /> Lendo planilha no Google Sheets...
              </div>
            ) : details?.error ? (
              <div className="flex items-start gap-2.5 p-5 text-[13px] text-[var(--crm-warning-text)]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{details.error}</span>
              </div>
            ) : !details?.headers?.length ? (
              <div className="p-8 text-center text-[13px] text-[var(--crm-text-muted)]">
                Nenhuma célula encontrada nesta aba ainda.
              </div>
            ) : (
              <div className="max-h-[260px] overflow-auto">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead className="sticky top-0 bg-[var(--crm-surface)] border-b border-[var(--crm-border)]">
                    <tr>
                      <th className="px-3 py-2 text-[11px] font-medium text-[var(--crm-text-subtle)] w-10">
                        #
                      </th>
                      {details.headers.map((h, i) => (
                        <th
                          key={`${h}-${i}`}
                          className="px-3 py-2 font-semibold text-[var(--crm-text)] whitespace-nowrap"
                        >
                          {h || `Col ${i + 1}`}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="border-b border-[var(--crm-border)]/50 hover:bg-[var(--crm-surface)]/80"
                      >
                        <td className="px-3 py-1.5 text-[11px] text-[var(--crm-text-subtle)] font-mono">
                          {rIdx + 2}
                        </td>
                        {details.headers.map((_, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-1.5 text-[var(--crm-text-muted)] whitespace-nowrap max-w-[220px] truncate"
                          >
                            {row[cIdx] ?? ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* AI Read / Write Configuration */}
          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/40 p-4 space-y-4">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[var(--crm-accent)]" />
              <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                Permissões do Agente de IA na planilha
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  key: 'readEnabled' as const,
                  title: 'Consultar estoque, produtos e preços',
                  desc: 'A IA lê esta aba antes de responder sobre disponibilidade e valores.',
                },
                {
                  key: 'writeLeadsEnabled' as const,
                  title: 'Registrar leads qualificados',
                  desc: 'Adiciona uma linha automática quando um lead é atendido.',
                },
                {
                  key: 'writeSalesEnabled' as const,
                  title: 'Preencher planilha ao fechar venda',
                  desc: 'Grava cliente, produto, quantidade e valor na aba de vendas.',
                },
                {
                  key: 'updateStockEnabled' as const,
                  title: 'Baixar estoque automaticamente',
                  desc: 'Subtrai a quantidade vendida da coluna de estoque correspondente.',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3 cursor-pointer hover:border-[var(--crm-accent)]/40"
                >
                  <input
                    type="checkbox"
                    checked={aiConfig[item.key]}
                    onChange={(e) =>
                      setAiConfig((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 accent-[#0F9D58]"
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-[var(--crm-text)]">
                      {item.title}
                    </span>
                    <span className="block text-[11px] text-[var(--crm-text-muted)]">
                      {item.desc}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            {(aiConfig.writeSalesEnabled || aiConfig.updateStockEnabled) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Aba de vendas (escrita)
                  </label>
                  <input
                    type="text"
                    value={aiConfig.salesSheetName}
                    onChange={(e) =>
                      setAiConfig((prev) => ({ ...prev, salesSheetName: e.target.value }))
                    }
                    placeholder="Ex.: Vendas"
                    className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12px] text-[var(--crm-text)]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Coluna do produto (estoque)
                  </label>
                  <input
                    type="text"
                    value={aiConfig.productColumn}
                    onChange={(e) =>
                      setAiConfig((prev) => ({ ...prev, productColumn: e.target.value }))
                    }
                    placeholder="Ex.: Produto"
                    className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12px] text-[var(--crm-text)]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                    Coluna de quantidade (estoque)
                  </label>
                  <input
                    type="text"
                    value={aiConfig.stockColumn}
                    onChange={(e) =>
                      setAiConfig((prev) => ({ ...prev, stockColumn: e.target.value }))
                    }
                    placeholder="Ex.: Estoque"
                    className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[12px] text-[var(--crm-text)]"
                  />
                </div>
              </div>
            )}

            {aiConfig.writeSalesEnabled && (
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Colunas gravadas em cada venda
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WRITE_COLUMN_OPTIONS.map((opt) => {
                    const active = aiConfig.writeColumns.includes(opt.key)
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => toggleWriteColumn(opt.key)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition ${
                          active
                            ? 'bg-[#0F9D58]/15 border-[#0F9D58]/40 text-[#0F9D58]'
                            : 'bg-[var(--crm-surface)] border-[var(--crm-border)] text-[var(--crm-text-muted)]'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-[var(--crm-border)] bg-[var(--crm-surface)]">
          <FintechButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Fechar
          </FintechButton>
          <FintechButton type="button" variant="primary" size="sm" loading={saving} onClick={() => void handleSave()}>
            <Save className="w-3.5 h-3.5" /> Salvar configurações
          </FintechButton>
        </div>
      </div>
    </div>
  )
}
