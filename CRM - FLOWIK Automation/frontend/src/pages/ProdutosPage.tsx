import React, { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import {
  Package,
  Plus,
  Search,
  Upload,
  Download,
  Edit2,
  Trash2,
  X,
  Image as ImageIcon,
  FileSpreadsheet,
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

export function ProdutosPage() {
  const { currentTenant } = useTenant()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'ativo' | 'inativo'>('all')

  // CRUD Modal
  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [saving, setSaving] = useState(false)

  // Import CSV Modal
  const [csvHeaders, setCsvHeaders] = useState<string[]>([])
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([])
  const [colMap, setColMap] = useState<Record<string, string>>({})
  const [showCsvModal, setShowCsvModal] = useState(false)
  const [importingCsv, setImportingCsv] = useState(false)

  const loadProducts = async () => {
    if (!currentTenant) return
    setLoading(true)
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('tenant_id', currentTenant.id)
      .order('criado_em', { ascending: false })

    if (!error && data) setProducts(data)
    setLoading(false)
  }

  useEffect(() => {
    loadProducts()
  }, [currentTenant?.id])

  const categories = useMemo(() => {
    const set = new Set<string>()
    products.forEach((p) => {
      if (p.categoria) set.add(p.categoria)
    })
    return Array.from(set)
  }, [products])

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
      toast.success('Imagem enviada!')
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
        toast.success('Produto atualizado!')
      } else {
        const { error } = await supabase.from('products').insert(payload)
        if (error) throw error
        toast.success('Produto criado!')
      }
      setEditing(null)
      loadProducts()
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
      loadProducts()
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
          preco: colMap.preco && row[colMap.preco] ? Number(row[colMap.preco].replace(',', '.')) : null,
          estoque: colMap.estoque && row[colMap.estoque] ? parseInt(row[colMap.estoque], 10) : null,
          ativo: true,
        }))
        .filter((r) => Boolean(r.nome))

      const { error } = await supabase
        .from('products')
        .upsert(payload, { onConflict: 'tenant_id,sku', ignoreDuplicates: false })

      if (error) throw error
      toast.success(`${payload.length} produto(s) importado(s)!`)
      setShowCsvModal(false)
      loadProducts()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao importar CSV.')
    } finally {
      setImportingCsv(false)
    }
  }

  return (
    <div className="h-full flex flex-col overflow-hidden p-5 space-y-4">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D8E0EB] dark:border-[#343C4A]">
        <div>
          <h1 className="text-lg font-bold text-[#1E232B] dark:text-white tracking-tight">
            Produtos & Serviços
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Catálogo comercial consultado pela IA durante o atendimento
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-[#2F3643]">
            <Upload className="w-3.5 h-3.5" /> Importar planilha
            <input type="file" accept=".csv" onChange={handleCsvFile} className="hidden" />
          </label>

          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-[#2F3643]"
          >
            <Download className="w-3.5 h-3.5" /> Exportar CSV
          </button>

          <button
            onClick={() => setEditing({ nome: '', ativo: true })}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Novo Produto
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="shrink-0 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produto, SKU ou descrição..."
            className="w-full pl-8 pr-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
        >
          <option value="all">Todas as categorias</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'ativo' | 'inativo')}
          className="px-3 py-1.5 rounded-md border border-[#D8E0EB] dark:border-[#343C4A] bg-white dark:bg-[#272D37] text-xs"
        >
          <option value="all">Status: Todos</option>
          <option value="ativo">Ativos</option>
          <option value="inativo">Inativos</option>
        </select>
      </div>

      {/* Tabela */}
      <div className="flex-1 min-h-0 bg-white dark:bg-[#272D37] rounded-md border border-[#D8E0EB] dark:border-[#343C4A] overflow-auto">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Carregando produtos...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Package className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-xs text-slate-500">Nenhum produto cadastrado.</p>
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] dark:bg-[#222832] border-b border-[#D8E0EB] dark:border-[#343C4A] text-[11px] uppercase tracking-wider text-slate-500 font-semibold sticky top-0">
              <tr>
                <th className="p-3">Produto</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Categoria</th>
                <th className="p-3">Preço</th>
                <th className="p-3">Estoque</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      {p.imagem_url ? (
                        <img
                          src={p.imagem_url}
                          alt={p.nome}
                          className="w-9 h-9 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {p.nome}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate max-w-xs">
                          {p.descricao || 'Sem descrição'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 font-mono text-slate-500">{p.sku || '-'}</td>
                  <td className="p-3">{p.categoria || '-'}</td>
                  <td className="p-3 font-semibold">
                    {p.preco != null
                      ? `R$ ${Number(p.preco).toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}`
                      : '-'}
                  </td>
                  <td className="p-3">{p.estoque ?? '-'}</td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        p.ativo
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {p.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </td>
                  <td className="p-3 text-right space-x-1">
                    <button
                      onClick={() => setEditing(p)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(p.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Criar/Editar Produto */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">
                {editing.id ? 'Editar Produto' : 'Novo Produto'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1">
                <label className="text-xs font-semibold">Nome *</label>
                <input
                  type="text"
                  required
                  value={editing.nome || ''}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">SKU</label>
                <input
                  type="text"
                  value={editing.sku || ''}
                  onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Categoria</label>
                <input
                  type="text"
                  value={editing.categoria || ''}
                  onChange={(e) => setEditing({ ...editing, categoria: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Preço (R$)</label>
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
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold">Estoque</label>
                <input
                  type="number"
                  value={editing.estoque ?? ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      estoque: e.target.value ? parseInt(e.target.value, 10) : null,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className="text-xs font-semibold">Descrição (usada pela IA)</label>
                <textarea
                  rows={3}
                  value={editing.descricao || ''}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className="text-xs font-semibold">Imagem do Produto</label>
                <div className="flex items-center gap-3">
                  {editing.imagem_url && (
                    <img
                      src={editing.imagem_url}
                      alt="Preview"
                      className="w-12 h-12 rounded-lg object-cover border"
                    />
                  )}
                  <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer hover:bg-slate-50">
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

              <div className="col-span-2 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="prod-ativo"
                  checked={editing.ativo ?? true}
                  onChange={(e) => setEditing({ ...editing, ativo: e.target.checked })}
                />
                <label htmlFor="prod-ativo" className="text-xs font-semibold">
                  Produto ativo no catálogo
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Importar CSV */}
      {showCsvModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-700" />
                <h3 className="text-base font-bold">
                  Importar Planilha ({csvRows.length} linhas)
                </h3>
              </div>
              <button
                onClick={() => setShowCsvModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {DB_FIELDS.map((f) => (
                <div key={f.key} className="space-y-1">
                  <label className="text-xs font-semibold">{f.label}</label>
                  <select
                    value={colMap[f.key] || ''}
                    onChange={(e) => setColMap({ ...colMap, [f.key]: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="">-- Ignorar --</option>
                    {csvHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="text-xs font-semibold text-slate-500">
              Pré-visualização (primeiras 3 linhas)
            </div>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 dark:bg-slate-800">
                  <tr>
                    {DB_FIELDS.map((f) => (
                      <th key={f.key} className="p-2">
                        {f.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvRows.slice(0, 3).map((r, i) => (
                    <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                      {DB_FIELDS.map((f) => (
                        <td key={f.key} className="p-2 truncate max-w-[140px]">
                          {colMap[f.key] ? r[colMap[f.key]] : '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowCsvModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmCsvImport}
                disabled={importingCsv}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                {importingCsv ? 'Importando...' : 'Importar Produtos'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
