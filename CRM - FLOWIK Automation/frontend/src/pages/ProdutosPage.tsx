import React, { useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { formatBrl } from '@/lib/dashboard-helpers'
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
} from '@/components/ui/fintech'
import {
  Download,
  Edit2,
  FileSpreadsheet,
  Image as ImageIcon,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

type Product = Tables<'products'>

const DB_FIELDS = [
  { key: 'nome', label: 'Nome *' },
  { key: 'sku', label: 'SKU' },
  { key: 'categoria', label: 'Categoria' },
  { key: 'preco', label: 'Preço' },
  { key: 'estoque', label: 'Estoque' },
  { key: 'descricao', label: 'Descrição' },
] as const

function ProdutosSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5" aria-busy="true" aria-label="Carregando produtos">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-36" />
          <SkeletonBlock className="h-[20px] w-72" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBlock className="h-9 w-32 rounded-lg" />
          <SkeletonBlock className="h-9 w-36 rounded-lg" />
        </div>
      </div>

      <FintechCard padding="p-4" className="flex items-center justify-between gap-4">
        <SkeletonBlock className="h-9 w-64 rounded-lg" />
        <SkeletonBlock className="h-9 w-72 rounded-lg" />
      </FintechCard>

      <FintechCard padding="p-0 overflow-hidden">
        <div className="h-11 border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)]" />
        <div className="divide-y divide-[var(--crm-border)]">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <SkeletonBlock className="h-9 w-9 rounded-lg" />
                <div className="space-y-1.5">
                  <SkeletonBlock className="h-4 w-44" />
                  <SkeletonBlock className="h-3 w-56" />
                </div>
              </div>
              <SkeletonBlock className="h-4 w-20" />
              <SkeletonBlock className="h-4 w-24" />
              <SkeletonBlock className="h-6 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </FintechCard>
    </div>
  )
}

export function ProdutosPage() {
  const { currentTenant } = useTenant()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'ativo' | 'inativo'>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const filterRef = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState(1)
  const pageSize = 10

  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [saving, setSaving] = useState(false)

  const [csvHeaders, setCsvHeaders] = useState<string[]>([])
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([])
  const [colMap, setColMap] = useState<Record<string, string>>({})
  const [showCsvModal, setShowCsvModal] = useState(false)
  const [importingCsv, setImportingCsv] = useState(false)

  const loadProducts = async () => {
    if (!currentTenant) return
    setLoading(true)
    setLoadError(null)
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('tenant_id', currentTenant.id)
        .order('criado_em', { ascending: false })
      if (error) throw error
      setProducts(data || [])
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar produtos.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadProducts()
  }, [currentTenant?.id])

  useEffect(() => {
    if (!filterOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [filterOpen])

  const categories = useMemo(() => {
    const set = new Set<string>()
    products.forEach((p) => {
      if (p.categoria) set.add(p.categoria)
    })
    return Array.from(set)
  }, [products])

  const statusCounts = useMemo(
    () => ({
      all: products.length,
      ativo: products.filter((p) => p.ativo).length,
      inativo: products.filter((p) => !p.ativo).length,
    }),
    [products]
  )

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (catFilter !== 'all' && p.categoria !== catFilter) return false
      if (statusFilter === 'ativo' && !p.ativo) return false
      if (statusFilter === 'inativo' && p.ativo) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          p.nome.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.descricao || '').toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [products, catFilter, statusFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage]
  )

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !currentTenant || !editing) return
    setUploadingImg(true)
    try {
      const ext = file.name.split('.').pop() || 'png'
      const path = `${currentTenant.id}/${crypto.randomUUID()}.${ext}`
      const { error } = await supabase.storage
        .from('product-images')
        .upload(path, file, { upsert: true })

      if (error) throw error
      const { data: pub } = supabase.storage.from('product-images').getPublicUrl(path)
      setEditing({ ...editing, imagem_url: pub.publicUrl })
      toast.success('Imagem enviada.')
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
    } finally {
      setUploadingImg(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !editing?.nome) return
    setSaving(true)
    try {
      const payload = {
        tenant_id: currentTenant.id,
        nome: editing.nome,
        sku: editing.sku || null,
        categoria: editing.categoria || null,
        descricao: editing.descricao || null,
        preco: editing.preco != null ? Number(editing.preco) : null,
        estoque: editing.estoque != null ? Number(editing.estoque) : null,
        imagem_url: editing.imagem_url || null,
        ativo: editing.ativo ?? true,
      }
      if (editing.id) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', currentTenant.id)
        if (error) throw error
        toast.success('Produto atualizado.')
      } else {
        const { error } = await supabase.from('products').insert(payload)
        if (error) throw error
        toast.success('Produto criado.')
      }
      setEditing(null)
      await loadProducts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar produto.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!currentTenant) return
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id)
      .eq('tenant_id', currentTenant.id)
    if (error) {
      toast.error('Sem permissão ou erro ao excluir.')
    } else {
      toast.success('Produto removido.')
      await loadProducts()
    }
  }

  const handleExportCsv = () => {
    const csv = Papa.unparse(
      filtered.map((p) => ({
        sku: p.sku || '',
        nome: p.nome,
        categoria: p.categoria || '',
        preco: p.preco ?? '',
        estoque: p.estoque ?? '',
        descricao: p.descricao || '',
        ativo: p.ativo ? 'sim' : 'nao',
      }))
    )
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `produtos-${currentTenant?.slug || 'catalogo'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const headers = results.meta.fields || []
        setCsvHeaders(headers)
        setCsvRows(results.data)
        const initialMap: Record<string, string> = {}
        DB_FIELDS.forEach((f) => {
          const match = headers.find((h) => h.toLowerCase().includes(f.key))
          if (match) initialMap[f.key] = match
        })
        setColMap(initialMap)
        setShowCsvModal(true)
      },
      error: () => toast.error('Erro ao ler arquivo CSV.'),
    })
    e.target.value = ''
  }

  const handleConfirmCsvImport = async () => {
    if (!currentTenant || !colMap.nome) {
      toast.error('Mapeie pelo menos a coluna Nome.')
      return
    }
    setImportingCsv(true)
    try {
      const payload = csvRows
        .map((row) => ({
          tenant_id: currentTenant.id,
          nome: row[colMap.nome]?.trim(),
          sku: colMap.sku ? row[colMap.sku]?.trim() || null : null,
          categoria: colMap.categoria ? row[colMap.categoria]?.trim() || null : null,
          descricao: colMap.descricao ? row[colMap.descricao]?.trim() || null : null,
          preco:
            colMap.preco && row[colMap.preco]
              ? Number(row[colMap.preco].replace(',', '.'))
              : null,
          estoque:
            colMap.estoque && row[colMap.estoque] ? parseInt(row[colMap.estoque], 10) : null,
          ativo: true,
        }))
        .filter((r) => Boolean(r.nome))

      const { error } = await supabase
        .from('products')
        .upsert(payload, { onConflict: 'tenant_id,sku', ignoreDuplicates: false })

      if (error) throw error
      toast.success(`${payload.length} produto(s) importado(s).`)
      setShowCsvModal(false)
      await loadProducts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao importar CSV.')
    } finally {
      setImportingCsv(false)
    }
  }

  if (loading) {
    return <ProdutosSkeleton />
  }

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
      <PageHeader
        title="Produtos"
        subtitle="Catálogo comercial consultado durante o atendimento"
        actions={
          <>
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[13px] font-semibold text-[var(--crm-text)] cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span>Importar CSV</span>
              <input type="file" accept=".csv" onChange={handleCsvFile} className="hidden" />
            </label>

            <FintechButton variant="secondary" onClick={handleExportCsv}>
              <Download className="w-4 h-4" />
              <span>Exportar CSV</span>
            </FintechButton>

            <FintechButton variant="contrast" onClick={() => setEditing({ nome: '', ativo: true })}>
              <Plus className="w-4 h-4" />
              <span>Novo produto</span>
            </FintechButton>
          </>
        }
      />

      {loadError ? (
        <ErrorStateCard description={loadError} onRetry={() => void loadProducts()} />
      ) : (
        <>
          <FintechCard padding="p-4" className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1" role="tablist" aria-label="Status dos produtos">
              {(
                [
                  { id: 'all', label: 'Todos', count: statusCounts.all },
                  { id: 'ativo', label: 'Ativos', count: statusCounts.ativo },
                  { id: 'inativo', label: 'Inativos', count: statusCounts.inativo },
                ] as const
              ).map((item) => {
                const active = statusFilter === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setStatusFilter(item.id)
                      setPage(1)
                    }}
                    className={`h-9 px-3.5 rounded-lg text-[13px] inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] font-semibold'
                        : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] font-medium'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`text-[12px] tabular-nums ${
                        active ? 'opacity-70' : 'text-[var(--crm-text-subtle)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] sm:w-[260px]">
                <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Buscar produto ou SKU..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-border-strong)]"
                />
              </div>

              <div className="relative" ref={filterRef}>
                <FintechButton
                  variant="secondary"
                  className="h-9"
                  onClick={() => setFilterOpen((v) => !v)}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filtrar</span>
                </FintechButton>

                {filterOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 space-y-3 shadow-xl z-30">
                    <div className="space-y-1.5">
                      <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                        Categoria
                      </label>
                      <select
                        value={catFilter}
                        onChange={(e) => {
                          setCatFilter(e.target.value)
                          setPage(1)
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                      >
                        <option value="all">Todas as categorias</option>
                        {categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <FintechButton
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setCatFilter('all')
                          setFilterOpen(false)
                        }}
                      >
                        Limpar
                      </FintechButton>
                      <FintechButton
                        variant="contrast"
                        size="sm"
                        onClick={() => setFilterOpen(false)}
                      >
                        Aplicar
                      </FintechButton>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </FintechCard>

          {filtered.length === 0 ? (
            <EmptyStateCard
              icon={Package}
              title="Nenhum produto cadastrado"
              description="Adicione produtos ou importe uma planilha CSV para disponibilizar seu catálogo ao atendimento."
              action={
                <FintechButton
                  variant="contrast"
                  onClick={() => setEditing({ nome: '', ativo: true })}
                >
                  <Plus className="w-4 h-4" />
                  <span>Novo produto</span>
                </FintechButton>
              }
            />
          ) : (
            <FintechCard padding="p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text-muted)]">
                      <th className="py-3 pl-5 pr-4">Produto</th>
                      <th className="py-3 px-4">SKU</th>
                      <th className="py-3 px-4">Categoria</th>
                      <th className="py-3 px-4">Preço</th>
                      <th className="py-3 px-4">Estoque</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 pl-4 pr-5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--crm-border)]">
                    {paginated.map((p) => (
                      <tr
                        key={p.id}
                        className="h-[64px] hover:bg-[var(--crm-surface-2)]/60 transition-colors"
                      >
                        <td className="py-3 pl-5 pr-4">
                          <div className="flex items-center gap-3">
                            {p.imagem_url ? (
                              <img
                                src={p.imagem_url}
                                alt={p.nome}
                                className="w-9 h-9 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text-subtle)] shrink-0">
                                <ImageIcon className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-[var(--crm-text)] truncate">
                                {p.nome}
                              </p>
                              <p className="text-[12px] text-[var(--crm-text-muted)] truncate max-w-xs">
                                {p.descricao || 'Sem descrição'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                          {p.sku || '—'}
                        </td>
                        <td className="py-3 px-4 text-[13px] text-[var(--crm-text-muted)]">
                          {p.categoria || '—'}
                        </td>
                        <td className="py-3 px-4 text-[14px] font-semibold text-[var(--crm-text)] tabular-nums whitespace-nowrap">
                          {p.preco != null ? formatBrl(Number(p.preco)) : '—'}
                        </td>
                        <td className="py-3 px-4 text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                          {p.estoque ?? '—'}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge tone={p.ativo ? 'success' : 'neutral'}>
                            {p.ativo ? 'Ativo' : 'Inativo'}
                          </StatusBadge>
                        </td>
                        <td className="py-3 pl-4 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditing(p)}
                              aria-label={`Editar ${p.nome}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(p.id)}
                              aria-label={`Excluir ${p.nome}`}
                              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                page={safePage}
                totalPages={totalPages}
                totalItems={filtered.length}
                showingCount={paginated.length}
                onPageChange={setPage}
              />
            </FintechCard>
          )}
        </>
      )}

      {/* Modal Criar / Editar Produto */}
      {editing && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4 backdrop-blur-md">
          <form
            role="dialog"
            aria-modal="true"
            aria-label={editing.id ? 'Editar produto' : 'Novo produto'}
            onSubmit={handleSave}
            className="w-full max-w-lg bg-[var(--crm-surface)] rounded-2xl border border-[var(--crm-border)] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                {editing.id ? 'Editar produto' : 'Novo produto'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Fechar modal"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="col-span-2 space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">Nome</label>
                <input
                  type="text"
                  required
                  value={editing.nome || ''}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">SKU</label>
                <input
                  type="text"
                  value={editing.sku || ''}
                  onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Categoria
                </label>
                <input
                  type="text"
                  value={editing.categoria || ''}
                  onChange={(e) => setEditing({ ...editing, categoria: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Preço (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.preco ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      preco: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Estoque
                </label>
                <input
                  type="number"
                  value={editing.estoque ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      estoque: e.target.value ? parseInt(e.target.value, 10) : null,
                    })
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] tabular-nums"
                />
              </div>

              <div className="col-span-2 space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Descrição
                </label>
                <textarea
                  rows={3}
                  value={editing.descricao || ''}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
                />
              </div>

              <div className="col-span-2 space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                  Imagem do produto
                </label>
                <div className="flex items-center gap-3">
                  {editing.imagem_url && (
                    <img
                      src={editing.imagem_url}
                      alt="Pré-visualização"
                      className="w-12 h-12 rounded-lg object-cover border border-[var(--crm-border)]"
                    />
                  )}
                  <label className="h-9 px-3.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[13px] font-medium text-[var(--crm-text)] inline-flex items-center cursor-pointer transition-colors">
                    {uploadingImg ? 'Enviando...' : 'Escolher imagem'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <label className="col-span-2 flex items-center gap-2.5 text-[13px] font-medium text-[var(--crm-text)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.ativo ?? true}
                  onChange={(e) => setEditing({ ...editing, ativo: e.target.checked })}
                  className="w-4 h-4 rounded accent-[var(--crm-accent)] cursor-pointer"
                />
                <span>Produto ativo no catálogo</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--crm-border)]">
              <FintechButton variant="secondary" type="button" onClick={() => setEditing(null)}>
                Cancelar
              </FintechButton>
              <FintechButton variant="contrast" type="submit" loading={saving}>
                Salvar
              </FintechButton>
            </div>
          </form>
        </div>
      )}

      {/* Modal Importar CSV */}
      {showCsvModal && (
        <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center p-4 backdrop-blur-md">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Importar planilha CSV"
            className="w-full max-w-2xl bg-[var(--crm-surface)] rounded-2xl border border-[var(--crm-border)] p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[var(--crm-border)] pb-3">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="w-5 h-5 text-[var(--crm-text)]" />
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Importar planilha ({csvRows.length} linhas)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                aria-label="Fechar modal"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {DB_FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                    {f.label}
                  </label>
                  <select
                    value={colMap[f.key] || ''}
                    onChange={(e) => setColMap({ ...colMap, [f.key]: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
                  >
                    <option value="">Ignorar coluna</option>
                    {csvHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-[12px] font-medium text-[var(--crm-text-muted)]">
                Pré-visualização (primeiras 3 linhas)
              </p>
              <div className="border border-[var(--crm-border)] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)]">
                    <tr>
                      {DB_FIELDS.map((f) => (
                        <th key={f.key} className="p-2.5 font-medium">
                          {f.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--crm-border)]">
                    {csvRows.slice(0, 3).map((r, i) => (
                      <tr key={i}>
                        {DB_FIELDS.map((f) => (
                          <td
                            key={f.key}
                            className="p-2.5 text-[var(--crm-text)] truncate max-w-[140px]"
                          >
                            {colMap[f.key] ? r[colMap[f.key]] : '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <FintechButton
                variant="secondary"
                type="button"
                onClick={() => setShowCsvModal(false)}
              >
                Cancelar
              </FintechButton>
              <FintechButton
                variant="contrast"
                type="button"
                loading={importingCsv}
                onClick={() => void handleConfirmCsvImport()}
              >
                Importar produtos
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
