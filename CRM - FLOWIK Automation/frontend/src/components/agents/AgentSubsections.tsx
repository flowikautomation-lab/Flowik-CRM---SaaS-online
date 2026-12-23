import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'
import { formatBrl } from '@/lib/dashboard-helpers'
import {
  FintechButton,
  StatusBadge,
  ToggleSwitch,
} from '@/components/ui/fintech'
import {
  Download,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'

type Product = Tables<'products'>

export interface EmpresaInfo {
  localizacao?: string
  historia?: string
  missao?: string
  diferenciais?: string
  formas_pagamento?: string
}

export interface FaqEntry {
  id: string
  pergunta: string
  resposta: string
}

export interface ObjecaoEntry {
  id: string
  objecao: string
  resposta: string
}

export interface PlanilhaConhecimento {
  id: string
  nome: string
  colunas: string[]
  totalLinhas: number
  amostra: Array<Record<string, string>>
  importadoEm: string
}

export interface IntegracaoPermissao {
  ler?: boolean
  enviar?: boolean
}

export type IntegracoesConfigMap = Record<string, IntegracaoPermissao>

export const AGENT_CATALOG_INTEGRATIONS = [
  { id: 'google_calendar', channel: 'google_calendar', name: 'Google Calendar', desc: 'Agendar e consultar horários' },
  { id: 'google_sheets', channel: 'google_sheets', name: 'Google Sheets', desc: 'Consultar produtos/planos e gravar leads' },
  { id: 'whatsapp', channel: 'whatsapp_waha', name: 'WhatsApp', desc: 'Canal principal de atendimento' },
  { id: 'notion', channel: 'notion', name: 'Notion', desc: 'Playbooks, notas e base de leads' },
  { id: 'webhooks', channel: 'webhooks', name: 'Webhooks', desc: 'Disparar e receber eventos HTTPS' },
  { id: 'telegram', channel: 'telegram', name: 'Telegram', desc: 'Atendimento via Bot Telegram' },
  { id: 'instagram_direct', channel: 'instagram_direct', name: 'Instagram Direct', desc: 'Mensagens diretas do Instagram' },
  { id: 'facebook_messenger', channel: 'facebook_messenger', name: 'Facebook Messenger', desc: 'Conversas da página no Facebook' },
  { id: 'olx', channel: 'olx', name: 'OLX', desc: 'Leads de anúncios (em breve)' },
  { id: 'webmotors', channel: 'webmotors', name: 'Webmotors', desc: 'Propostas de veículos (em breve)' },
] as const

export function parseEmpresaInfo(raw: unknown): EmpresaInfo {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const obj = raw as Record<string, unknown>
  return {
    localizacao: typeof obj.localizacao === 'string' ? obj.localizacao : '',
    historia: typeof obj.historia === 'string' ? obj.historia : '',
    missao: typeof obj.missao === 'string' ? obj.missao : '',
    diferenciais: typeof obj.diferenciais === 'string' ? obj.diferenciais : '',
    formas_pagamento: typeof obj.formas_pagamento === 'string' ? obj.formas_pagamento : '',
  }
}

export function parseFaqList(raw: unknown): FaqEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      pergunta: typeof item.pergunta === 'string' ? item.pergunta : '',
      resposta: typeof item.resposta === 'string' ? item.resposta : '',
    }))
    .filter((item) => item.pergunta.trim() || item.resposta.trim())
}

export function parseObjecoesList(raw: unknown): ObjecaoEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      objecao: typeof item.objecao === 'string' ? item.objecao : '',
      resposta: typeof item.resposta === 'string' ? item.resposta : '',
    }))
    .filter((item) => item.objecao.trim() || item.resposta.trim())
}

export function parsePlanilhas(raw: unknown): PlanilhaConhecimento[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
      nome: typeof item.nome === 'string' ? item.nome : 'Planilha',
      colunas: Array.isArray(item.colunas)
        ? item.colunas.filter((c): c is string => typeof c === 'string')
        : [],
      totalLinhas: typeof item.totalLinhas === 'number' ? item.totalLinhas : 0,
      amostra: Array.isArray(item.amostra)
        ? (item.amostra as Array<Record<string, string>>)
        : [],
      importadoEm:
        typeof item.importadoEm === 'string' ? item.importadoEm : new Date().toISOString(),
    }))
}

export function parseIntegracoesConfig(raw: unknown): IntegracoesConfigMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: IntegracoesConfigMap = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const entry = v as Record<string, unknown>
      out[k] = {
        ler: Boolean(entry.ler),
        enviar: Boolean(entry.enviar),
      }
    }
  }
  return out
}

export function AgentEmpresaSection({
  value,
  onChange,
}: {
  value: EmpresaInfo
  onChange: (next: EmpresaInfo) => void
}) {
  const setField = (key: keyof EmpresaInfo, val: string) => {
    onChange({ ...value, [key]: val })
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[var(--crm-text-muted)]">
        Preencha os dados institucionais da sua empresa. O agente de IA usa estas informações como fonte oficial em todas as conversas.
      </p>

      <div className="space-y-1.5">
        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
          Localização / Endereço e região atendida
        </label>
        <input
          type="text"
          value={value.localizacao || ''}
          onChange={(e) => setField('localizacao', e.target.value)}
          placeholder="Ex: Rua Exemplo, 123 — Curitiba/PR · Atendemos todo o Brasil online"
          className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
          História resumida
        </label>
        <textarea
          rows={3}
          value={value.historia || ''}
          onChange={(e) => setField('historia', e.target.value)}
          placeholder="Conte brevemente como a empresa começou, tempo de mercado e principais conquistas..."
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
          Missão e propósito
        </label>
        <textarea
          rows={2}
          value={value.missao || ''}
          onChange={(e) => setField('missao', e.target.value)}
          placeholder="Ex: Entregar atendimento ágil e soluções sob medida para cada cliente."
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
          Diferenciais competitivos
        </label>
        <textarea
          rows={3}
          value={value.diferenciais || ''}
          onChange={(e) => setField('diferenciais', e.target.value)}
          placeholder="Ex: Garantia estendida, suporte humanizado 7 dias, entrega expressa..."
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-[12px] font-medium text-[var(--crm-text-muted)]">
          Formas de pagamento aceitas
        </label>
        <textarea
          rows={2}
          value={value.formas_pagamento || ''}
          onChange={(e) => setField('formas_pagamento', e.target.value)}
          placeholder="Ex: Pix com 5% de desconto, cartão de crédito em até 12x, boleto bancário..."
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
      </div>
    </div>
  )
}

export function AgentFaqSection({
  items,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
}: {
  items: FaqEntry[]
  draft: { pergunta: string; resposta: string }
  onDraftChange: (next: { pergunta: string; resposta: string }) => void
  onAdd: () => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="space-y-5">
      {items.length === 0 ? (
        <p className="text-[13px] text-[var(--crm-text-muted)]">
          Nenhuma pergunta frequente cadastrada. Adicione dúvidas comuns e suas respostas oficiais abaixo.
        </p>
      ) : (
        <div className="divide-y divide-[var(--crm-border)] border-b border-[var(--crm-border)]">
          {items.map((item) => (
            <div key={item.id} className="py-3 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[14px] font-medium text-[var(--crm-text)]">
                  {item.pergunta}
                </p>
                <p className="text-[13px] text-[var(--crm-text-muted)] whitespace-pre-wrap">
                  {item.resposta}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label="Remover FAQ"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 pt-1">
        <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
          Adicionar pergunta frequente
        </h3>
        <input
          type="text"
          placeholder="Pergunta (ex: Qual o prazo de entrega?)"
          value={draft.pergunta}
          onChange={(e) => onDraftChange({ ...draft, pergunta: e.target.value })}
          className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
        />
        <textarea
          rows={3}
          placeholder="Resposta oficial que o agente deve dar..."
          value={draft.resposta}
          onChange={(e) => onDraftChange({ ...draft, resposta: e.target.value })}
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
        <FintechButton
          variant="secondary"
          type="button"
          onClick={onAdd}
          disabled={!draft.pergunta.trim() && !draft.resposta.trim()}
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar FAQ</span>
        </FintechButton>
      </div>
    </div>
  )
}

export function AgentObjecoesSection({
  items,
  draft,
  onDraftChange,
  onAdd,
  onRemove,
}: {
  items: ObjecaoEntry[]
  draft: { objecao: string; resposta: string }
  onDraftChange: (next: { objecao: string; resposta: string }) => void
  onAdd: () => void
  onRemove: (id: string) => void
}) {
  return (
    <div className="space-y-5">
      {items.length === 0 ? (
        <p className="text-[13px] text-[var(--crm-text-muted)]">
          Nenhuma objeção cadastrada. Ensine o agente a contornar objeções comuns de preço, prazo ou confiança.
        </p>
      ) : (
        <div className="divide-y divide-[var(--crm-border)] border-b border-[var(--crm-border)]">
          {items.map((item) => (
            <div key={item.id} className="py-3 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-[14px] font-medium text-[var(--crm-text)]">
                  “{item.objecao}”
                </p>
                <p className="text-[13px] text-[var(--crm-text-muted)] whitespace-pre-wrap">
                  {item.resposta}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label="Remover objeção"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3 pt-1">
        <h3 className="text-[13px] font-semibold text-[var(--crm-text)]">
          Adicionar objeção comum
        </h3>
        <input
          type="text"
          placeholder="Objeção do cliente (ex: Achei caro / Vou pensar melhor)"
          value={draft.objecao}
          onChange={(e) => onDraftChange({ ...draft, objecao: e.target.value })}
          className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)]"
        />
        <textarea
          rows={3}
          placeholder="Como o agente deve quebrar essa objeção com empatia e valor..."
          value={draft.resposta}
          onChange={(e) => onDraftChange({ ...draft, resposta: e.target.value })}
          className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] resize-none"
        />
        <FintechButton
          variant="secondary"
          type="button"
          onClick={onAdd}
          disabled={!draft.objecao.trim() && !draft.resposta.trim()}
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar objeção</span>
        </FintechButton>
      </div>
    </div>
  )
}

export function AgentProdutosSection({ tenantId }: { tenantId: string }) {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Partial<Product> | null>(null)
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('criado_em', { ascending: false })
      if (error) throw error
      setProducts(data || [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar produtos.')
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.nome.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.categoria || '').toLowerCase().includes(q) ||
        (p.descricao || '').toLowerCase().includes(q)
    )
  }, [products, search])

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing?.nome?.trim()) return
    setSaving(true)
    try {
      const payload = {
        tenant_id: tenantId,
        nome: editing.nome.trim(),
        sku: editing.sku?.trim() || null,
        categoria: editing.categoria?.trim() || null,
        descricao: editing.descricao?.trim() || null,
        preco: editing.preco != null && String(editing.preco) !== '' ? Number(editing.preco) : null,
        estoque:
          editing.estoque != null && String(editing.estoque) !== '' ? Number(editing.estoque) : null,
        ativo: editing.ativo ?? true,
      }
      if (editing.id) {
        const { error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
        toast.success('Produto atualizado.')
      } else {
        const { error } = await supabase.from('products').insert(payload)
        if (error) throw error
        toast.success('Produto adicionado ao catálogo.')
      }
      setEditing(null)
      await loadProducts()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar produto.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleAtivo = async (p: Product) => {
    const { error } = await supabase
      .from('products')
      .update({ ativo: !p.ativo })
      .eq('id', p.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao atualizar status.')
    } else {
      setProducts((prev) => prev.map((x) => (x.id === p.id ? { ...x, ativo: !x.ativo } : x)))
    }
  }

  const handleDelete = async (id: string) => {
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao remover produto.')
    } else {
      toast.success('Produto removido.')
      setProducts((prev) => prev.filter((x) => x.id !== id))
    }
  }

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const rows = results.data || []
          const payload = rows
            .map((r) => {
              const find = (...keys: string[]) => {
                for (const k of Object.keys(r)) {
                  const kl = k.toLowerCase()
                  if (keys.some((t) => kl.includes(t))) return r[k]?.trim() || ''
                }
                return ''
              }
              const nome = find('nome', 'name', 'produto', 'plano')
              if (!nome) return null
              const precoRaw = find('preco', 'preço', 'valor', 'price').replace(/[^\d.,-]/g, '').replace(',', '.')
              const estRaw = find('estoque', 'stock', 'qtd')
              return {
                tenant_id: tenantId,
                nome,
                sku: find('sku', 'codigo', 'código') || null,
                categoria: find('categoria', 'category', 'tipo') || null,
                descricao: find('descricao', 'descrição', 'desc') || null,
                preco: precoRaw && Number.isFinite(Number(precoRaw)) ? Number(precoRaw) : null,
                estoque: estRaw && Number.isFinite(Number(estRaw)) ? Number(estRaw) : null,
                ativo: true,
              }
            })
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
          if (payload.length === 0) {
            toast.error('Nenhuma linha válida encontrada (inclua uma coluna "nome").')
            return
          }
          const { error } = await supabase.from('products').insert(payload)
          if (error) throw error
          toast.success(`${payload.length} produto(s) importado(s)!`)
          await loadProducts()
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Erro ao importar CSV.')
        } finally {
          setImporting(false)
        }
      },
      error: () => {
        setImporting(false)
        toast.error('Erro ao ler arquivo CSV.')
      },
    })
    e.target.value = ''
  }

  const handleExportCsv = () => {
    const csv = Papa.unparse(
      products.map((p) => ({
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
    a.download = 'produtos-flowik.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar produto, SKU ou categoria..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? 'Importando...' : 'Importar CSV'}</span>
            <input type="file" accept=".csv,.tsv,text/csv" className="hidden" onChange={handleImportCsv} />
          </label>
          {products.length > 0 && (
            <FintechButton type="button" variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </FintechButton>
          )}
          <FintechButton
            type="button"
            variant="contrast"
            size="sm"
            onClick={() => setEditing({ nome: '', ativo: true })}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo produto</span>
          </FintechButton>
        </div>
      </div>

      {editing && (
        <form
          onSubmit={handleSaveProduct}
          className="rounded-xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-[13px] font-semibold text-[var(--crm-text)]">
              {editing.id ? 'Editar produto' : 'Novo produto ou plano'}
            </h4>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Cancelar produto"
              className="text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Nome do produto ou plano *"
              value={editing.nome || ''}
              onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
            />
            <input
              type="text"
              placeholder="SKU / Código (opcional)"
              value={editing.sku || ''}
              onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
            />
            <input
              type="text"
              placeholder="Categoria (ex: Plano, Serviço)"
              value={editing.categoria || ''}
              onChange={(e) => setEditing({ ...editing, categoria: e.target.value })}
              className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                placeholder="Preço (R$)"
                value={editing.preco ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    preco: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)] tabular-nums"
              />
              <input
                type="number"
                placeholder="Estoque"
                value={editing.estoque ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    estoque: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)] tabular-nums"
              />
            </div>
          </div>
          <textarea
            rows={2}
            placeholder="Descrição curta (usada pela IA para explicar o produto)..."
            value={editing.descricao || ''}
            onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[13px] text-[var(--crm-text)] resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={editing.ativo ?? true}
                onChange={(e) => setEditing({ ...editing, ativo: e.target.checked })}
                className="w-4 h-4 accent-[var(--crm-success)]"
              />
              <span>Ativo para consulta da IA</span>
            </label>
            <div className="flex items-center gap-2">
              <FintechButton type="button" variant="secondary" size="sm" onClick={() => setEditing(null)}>
                Cancelar
              </FintechButton>
              <FintechButton type="submit" variant="contrast" size="sm" loading={saving}>
                Salvar produto
              </FintechButton>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-[13px] text-[var(--crm-text-muted)] py-6 text-center">
          Carregando produtos...
        </p>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center space-y-2 rounded-xl border border-[var(--crm-border)]">
          <Package className="w-6 h-6 mx-auto text-[var(--crm-text-subtle)]" />
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            {search ? 'Nenhum produto encontrado para essa busca.' : 'Nenhum produto cadastrado ainda. Adicione produtos ou importe um CSV.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)] overflow-hidden">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-[var(--crm-surface)]"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-medium text-[var(--crm-text)] truncate">
                    {p.nome}
                  </span>
                  {p.sku && (
                    <span className="text-[12px] text-[var(--crm-text-subtle)]">({p.sku})</span>
                  )}
                  <StatusBadge tone={p.ativo ? 'success' : 'neutral'}>
                    {p.ativo ? 'Ativo' : 'Inativo'}
                  </StatusBadge>
                </div>
                <p className="text-[12px] text-[var(--crm-text-muted)] truncate tabular-nums">
                  {p.categoria || 'Geral'} · {p.preco != null ? formatBrl(Number(p.preco)) : 'Sob consulta'}
                  {p.estoque != null ? ` · Estoque: ${p.estoque}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ToggleSwitch
                  checked={Boolean(p.ativo)}
                  onChange={() => void handleToggleAtivo(p)}
                  label={`Ativar ${p.nome}`}
                />
                <button
                  type="button"
                  onClick={() => setEditing(p)}
                  aria-label={`Editar ${p.nome}`}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(p.id)}
                  aria-label={`Remover ${p.nome}`}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const INTEGRATION_LOGO_META: Record<
  string,
  { bg: string; fg: string; abbr: string; border: string }
> = {
  google_calendar: {
    bg: 'linear-gradient(135deg, #4285F4 0%, #1967D2 100%)',
    fg: '#FFFFFF',
    abbr: '31',
    border: 'rgba(66,133,244,0.35)',
  },
  google_sheets: {
    bg: 'linear-gradient(135deg, #0F9D58 0%, #188038 100%)',
    fg: '#FFFFFF',
    abbr: 'GS',
    border: 'rgba(15,157,88,0.35)',
  },
  whatsapp: {
    bg: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
    fg: '#FFFFFF',
    abbr: 'WA',
    border: 'rgba(37,211,102,0.35)',
  },
  notion: {
    bg: 'linear-gradient(135deg, #1F2937 0%, #09090B 100%)',
    fg: '#FFFFFF',
    abbr: 'N',
    border: 'rgba(100,116,139,0.4)',
  },
  webhooks: {
    bg: 'linear-gradient(135deg, #6366F1 0%, #4338CA 100%)',
    fg: '#FFFFFF',
    abbr: '{}',
    border: 'rgba(99,102,241,0.35)',
  },
  telegram: {
    bg: 'linear-gradient(135deg, #2AABEE 0%, #229ED9 100%)',
    fg: '#FFFFFF',
    abbr: 'TG',
    border: 'rgba(42,171,238,0.35)',
  },
  instagram_direct: {
    bg: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 55%, #8134AF 100%)',
    fg: '#FFFFFF',
    abbr: 'IG',
    border: 'rgba(221,42,123,0.35)',
  },
  facebook_messenger: {
    bg: 'linear-gradient(135deg, #00B2FF 0%, #006AFF 100%)',
    fg: '#FFFFFF',
    abbr: 'FB',
    border: 'rgba(0,106,255,0.35)',
  },
  olx: {
    bg: 'linear-gradient(135deg, #6E0AD6 0%, #4C0696 100%)',
    fg: '#FFFFFF',
    abbr: 'OLX',
    border: 'rgba(110,10,214,0.35)',
  },
  webmotors: {
    bg: 'linear-gradient(135deg, #E11D48 0%, #BE123C 100%)',
    fg: '#FFFFFF',
    abbr: 'WM',
    border: 'rgba(225,29,72,0.35)',
  },
}

function IntegrationBrandTile({ id }: { id: string }) {
  const meta = INTEGRATION_LOGO_META[id] || {
    bg: 'linear-gradient(135deg, #334155 0%, #0F172A 100%)',
    fg: '#FFFFFF',
    abbr: 'APP',
    border: 'rgba(148,163,184,0.3)',
  }
  return (
    <span
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold text-[12px] tracking-tight shadow-sm border"
      style={{
        background: meta.bg,
        color: meta.fg,
        borderColor: meta.border,
      }}
      aria-hidden="true"
    >
      {id === 'google_calendar' ? (
        <span className="flex flex-col items-center leading-none">
          <span className="text-[7px] uppercase opacity-90 font-semibold">CAL</span>
          <span className="text-[12px] font-extrabold">31</span>
        </span>
      ) : (
        meta.abbr
      )}
    </span>
  )
}

export function AgentIntegracoesSection({
  organizationId,
  integracoesConfig,
  planilhas,
  onChangeConfig,
  onChangePlanilhas,
}: {
  organizationId: string | null | undefined
  integracoesConfig: IntegracoesConfigMap
  planilhas: PlanilhaConhecimento[]
  onChangeConfig: (next: IntegracoesConfigMap) => void
  onChangePlanilhas: (next: PlanilhaConhecimento[]) => void
}) {
  const [connectedMap, setConnectedMap] = useState<Record<string, boolean>>({})
  const [loadingChannels, setLoadingChannels] = useState(true)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const headers: Record<string, string> = organizationId
          ? { 'x-organization-id': organizationId }
          : {}
        const [chRes, waRes] = await Promise.all([
          fetch('/api/integrations/channels', { cache: 'no-store', headers }).catch(() => null),
          fetch('/api/integrations/whatsapp/status', {
            cache: 'no-store',
            headers,
            credentials: 'same-origin',
          }).catch(() => null),
        ])
        const next: Record<string, boolean> = {}
        if (chRes && chRes.ok) {
          const data = (await chRes.json().catch(() => ({}))) as {
            channels?: Array<{ channel: string; status: string }>
          }
          for (const c of data.channels || []) {
            if (c.status === 'connected') next[c.channel] = true
          }
        }
        if (waRes && waRes.ok) {
          const wa = (await waRes.json().catch(() => ({}))) as {
            session?: { status?: string } | null
          }
          if (wa.session?.status === 'connected') next.whatsapp_waha = true
        }
        if (active) setConnectedMap(next)
      } finally {
        if (active) setLoadingChannels(false)
      }
    })()
    return () => {
      active = false
    }
  }, [organizationId])

  const handleTogglePerm = (id: string, field: 'ler' | 'enviar', checked: boolean) => {
    const prev = integracoesConfig[id] || {}
    onChangeConfig({
      ...integracoesConfig,
      [id]: { ...prev, [field]: checked },
    })
  }

  const handleSpreadsheetUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const cols = results.meta.fields || []
        const rows = (results.data || []).slice(0, 60)
        if (cols.length === 0 || rows.length === 0) {
          toast.error('Planilha vazia ou sem cabeçalho. Exporte seu Excel como CSV (UTF-8).')
          return
        }
        const entry: PlanilhaConhecimento = {
          id: crypto.randomUUID(),
          nome: file.name,
          colunas: cols,
          totalLinhas: (results.data || []).length,
          amostra: rows,
          importadoEm: new Date().toISOString(),
        }
        onChangePlanilhas([...planilhas, entry])
        toast.success(`Planilha "${file.name}" carregada (${entry.totalLinhas} linhas). Clique em Salvar agente.`)
      },
      error: () => toast.error('Não foi possível ler o arquivo. Use formato CSV ou TSV.'),
    })
    e.target.value = ''
  }

  return (
    <div className="space-y-6">
      {/* Planilhas para consulta da IA */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
              Planilhas de produtos, planos e valores
            </h3>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Envie arquivos CSV/TSV (exportados do Excel) para o agente consultar preços e especificações diretamente.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] cursor-pointer shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Enviar planilha (CSV)</span>
            <input
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              className="hidden"
              onChange={handleSpreadsheetUpload}
            />
          </label>
        </div>

        {planilhas.length === 0 ? (
          <p className="text-[12px] text-[var(--crm-text-subtle)]">
            Nenhuma planilha vinculada a este agente ainda.
          </p>
        ) : (
          <div className="divide-y divide-[var(--crm-border)] rounded-xl border border-[var(--crm-border)] overflow-hidden">
            {planilhas.map((pl) => (
              <div
                key={pl.id}
                className="px-4 py-3 flex items-center justify-between gap-3 bg-[var(--crm-surface)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="w-4 h-4 text-[var(--crm-success)] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--crm-text)] truncate">
                      {pl.nome}
                    </p>
                    <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                      {pl.totalLinhas} linhas · Colunas: {pl.colunas.slice(0, 5).join(', ')}
                      {pl.colunas.length > 5 ? '…' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangePlanilhas(planilhas.filter((x) => x.id !== pl.id))}
                  aria-label={`Remover planilha ${pl.nome}`}
                  className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Aplicativos da página Integrações */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
              Aplicativos conectados
            </h3>
            <p className="text-[12px] text-[var(--crm-text-muted)]">
              Defina quais integrações este agente pode consultar ou enviar dados automaticamente.
            </p>
          </div>
          <Link
            to="/integracoes"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crm-accent)] hover:underline shrink-0"
          >
            <span>Abrir Integrações</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pb-4">
          {AGENT_CATALOG_INTEGRATIONS.map((app) => {
            const isConnected = Boolean(connectedMap[app.channel])
            const perm = integracoesConfig[app.id] || {}
            return (
              <div
                key={app.id}
                className={`rounded-2xl border p-4 space-y-3.5 transition-all hover:shadow-sm ${
                  isConnected
                    ? 'border-[#40C4AA]/40 bg-[var(--crm-success-soft)]/35'
                    : 'border-[var(--crm-border)] bg-[var(--crm-surface)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <IntegrationBrandTile id={app.id} />
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[var(--crm-text)] truncate">
                        {app.name}
                      </p>
                      <p className="text-[11.5px] leading-snug text-[var(--crm-text-muted)] line-clamp-2">
                        {app.desc}
                      </p>
                    </div>
                  </div>
                  <StatusBadge tone={loadingChannels ? 'neutral' : isConnected ? 'success' : 'neutral'}>
                    {loadingChannels ? '...' : isConnected ? 'Conectado' : 'Desconectado'}
                  </StatusBadge>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--crm-border)]/80">
                  <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                    <ToggleSwitch
                      checked={Boolean(perm.ler)}
                      onChange={(checked) => handleTogglePerm(app.id, 'ler', checked)}
                      label={`Permitir consultar ${app.name}`}
                    />
                    <span>Consultar</span>
                  </div>
                  <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                    <ToggleSwitch
                      checked={Boolean(perm.enviar)}
                      onChange={(checked) => handleTogglePerm(app.id, 'enviar', checked)}
                      label={`Permitir enviar para ${app.name}`}
                    />
                    <span>Enviar dados</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
