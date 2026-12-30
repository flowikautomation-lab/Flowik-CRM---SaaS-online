import { useEffect, useState } from 'react'
import { Building2, ExternalLink, FileText, Loader2, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { FintechButton } from '@/components/ui/fintech'

export function CopilotBar({
  tenantId,
  contactId,
  onPickSuggestion,
}: {
  tenantId: string
  contactId: string
  onPickSuggestion: (text: string) => void
}) {
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<Array<{ label: string; text: string }>>([])

  const askCopilot = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/inbox/copilot', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, contactId }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        suggestions?: Array<{ label: string; text: string }>
        error?: string
      }
      if (!res.ok || !json.ok || !json.suggestions?.length) {
        toast.error(json.error || 'Não foi possível gerar sugestões agora.')
        return
      }
      setSuggestions(json.suggestions)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-[var(--crm-text-subtle)]">
          Ao responder manualmente, a IA é pausada neste contato.
        </span>
        <button
          type="button"
          onClick={() => void askCopilot()}
          disabled={loading}
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer disabled:opacity-50 shrink-0"
        >
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
          <span>Sugerir resposta (IA)</span>
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--crm-text-subtle)]">
            <span>Clique para inserir no campo de mensagem:</span>
            <button
              type="button"
              onClick={() => setSuggestions([])}
              className="hover:text-[var(--crm-text)] cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  onPickSuggestion(s.text)
                  setSuggestions([])
                }}
                className="text-left rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/70 hover:bg-[var(--crm-surface-2)] px-2.5 py-1.5 transition-colors cursor-pointer"
              >
                <span className="block text-[10.5px] font-semibold text-[var(--crm-accent)]">
                  {s.label}
                </span>
                <span className="block text-[11.5px] text-[var(--crm-text)] line-clamp-2">
                  {s.text}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function CnpjEnrichRow({
  tenantId,
  contactId,
  initialCnpj,
  onEnriched,
}: {
  tenantId: string
  contactId: string
  initialCnpj?: string | null
  onEnriched: (empresa: string) => void
}) {
  const [cnpj, setCnpj] = useState(initialCnpj || '')
  const [loading, setLoading] = useState(false)
  const [summary, setSummary] = useState<string | null>(null)

  useEffect(() => {
    setCnpj(initialCnpj || '')
    setSummary(null)
  }, [contactId, initialCnpj])

  const enrich = async () => {
    const digits = cnpj.replace(/\D/g, '')
    if (digits.length !== 14) {
      toast.error('Digite um CNPJ válido com 14 dígitos.')
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/enrichment/cnpj', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId, contactId, cnpj: digits }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        empresa?: string
        dados?: { cnae?: string; cidade?: string; uf?: string; situacao?: string; porte?: string }
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao consultar CNPJ.')
        return
      }
      if (json.empresa) onEnriched(json.empresa)
      const parts = [json.dados?.situacao, json.dados?.porte, json.dados?.cidade && json.dados?.uf ? `${json.dados.cidade}/${json.dados.uf}` : null].filter(Boolean)
      setSummary([parts.join(' | '), json.dados?.cnae].filter(Boolean).join(' • '))
      toast.success('Empresa enriquecida via BrasilAPI!')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-1.5 pt-1">
      <label className="text-[12px] font-medium text-[var(--crm-text-muted)] flex items-center gap-1">
        <Building2 className="w-3 h-3" />
        CNPJ (BrasilAPI)
      </label>
      <div className="flex gap-1.5">
        <input
          type="text"
          value={cnpj}
          onChange={(e) => setCnpj(e.target.value)}
          placeholder="00.000.000/0000-00"
          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] text-[var(--crm-text)]"
        />
        <FintechButton
          type="button"
          size="sm"
          variant="secondary"
          disabled={loading}
          onClick={() => void enrich()}
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Buscar'}
        </FintechButton>
      </div>
      {summary && (
        <p className="text-[11px] text-[var(--crm-text-muted)] leading-snug">{summary}</p>
      )}
    </div>
  )
}

interface ProposalListRow {
  id: string
  public_token: string
  titulo: string
  total: number
  status: string
  view_count: number
}

export function ProposalSection({
  tenantId,
  contactId,
  contactName,
}: {
  tenantId: string
  contactId: string
  contactName: string
}) {
  const [open, setOpen] = useState(false)
  const [proposals, setProposals] = useState<ProposalListRow[]>([])
  const [titulo, setTitulo] = useState(`Proposta comercial - ${contactName}`)
  const [desconto, setDesconto] = useState('0')
  const [observacoes, setObservacoes] = useState('')
  const [items, setItems] = useState<Array<{ nome: string; quantidade: number; preco_unitario: number }>>([
    { nome: '', quantidade: 1, preco_unitario: 0 },
  ])
  const [catalog, setCatalog] = useState<Array<{ nome: string; preco: number | null }>>([])
  const [submitting, setSubmitting] = useState(false)

  const loadProposals = async () => {
    const res = await fetch(`/api/proposals?tenantId=${tenantId}&contactId=${contactId}`, {
      credentials: 'same-origin',
    })
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; proposals?: ProposalListRow[] }
    if (json.ok) setProposals(json.proposals || [])
  }

  useEffect(() => {
    void loadProposals()
    setTitulo(`Proposta comercial - ${contactName || 'Cliente'}`)
  }, [tenantId, contactId])

  useEffect(() => {
    if (!open) return
    void supabase
      .from('products')
      .select('nome, preco')
      .eq('tenant_id', tenantId)
      .eq('ativo', true)
      .limit(20)
      .then(({ data }) => {
        if (Array.isArray(data)) setCatalog(data)
      })
  }, [open, tenantId])

  const submit = async (sendViaWhatsapp: boolean) => {
    const validItems = items.filter((i) => i.nome.trim() && i.quantidade > 0)
    if (!titulo.trim() || validItems.length === 0) {
      toast.error('Informe título e pelo menos 1 item.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId,
          contactId,
          titulo: titulo.trim(),
          observacoes: observacoes.trim() || undefined,
          desconto: Number(desconto) || 0,
          items: validItems,
          sendViaWhatsapp,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        publicUrl?: string
        whatsappSent?: boolean
        error?: string
      }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao criar proposta.')
        return
      }
      toast.success(
        sendViaWhatsapp
          ? json.whatsappSent
            ? 'Proposta PDF criada e enviada no WhatsApp!'
            : 'Proposta criada! (WhatsApp desconectado, copie o link.)'
          : 'Proposta PDF criada!'
      )
      setOpen(false)
      await loadProposals()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="p-5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[var(--crm-text)] flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-[var(--crm-accent)]" />
          Proposta PDF
        </h3>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-[11px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
        >
          Gerar proposta
        </button>
      </div>

      {proposals.length === 0 ? (
        <p className="text-[12px] text-[var(--crm-text-subtle)]">
          Gere um orçamento em PDF em 1 clique e acompanhe quando o lead abrir.
        </p>
      ) : (
        <div className="space-y-1.5">
          {proposals.slice(0, 3).map((p) => (
            <a
              key={p.id}
              href={`/p/${p.public_token}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 hover:bg-[var(--crm-surface-2)] text-[12px]"
            >
              <div className="min-w-0">
                <p className="font-medium text-[var(--crm-text)] truncate">{p.titulo}</p>
                <p className="text-[10.5px] text-[var(--crm-text-muted)]">
                  R$ {Number(p.total || 0).toFixed(2)} |{' '}
                  {p.view_count > 0 ? `Visualizada (${p.view_count}x)` : 'Enviada'}
                </p>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--crm-text-subtle)] shrink-0" />
            </a>
          ))}
        </div>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Gerar Proposta Comercial (PDF)
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-lg border border-[var(--crm-border)] inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto flex-1">
              <input
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Título da proposta"
                className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)]"
              />
              {catalog.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {catalog.slice(0, 6).map((c) => (
                    <button
                      key={c.nome}
                      type="button"
                      onClick={() =>
                        setItems((prev) => [
                          ...prev.filter((i) => i.nome.trim()),
                          { nome: c.nome, quantidade: 1, preco_unitario: Number(c.preco || 0) },
                        ])
                      }
                      className="px-2 py-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[11px] hover:bg-[var(--crm-surface-3)] cursor-pointer"
                    >
                      + {c.nome}
                    </button>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="Item / Serviço"
                      value={it.nome}
                      onChange={(e) =>
                        setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, nome: e.target.value } : x)))
                      }
                      className="col-span-6 h-8 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={it.quantidade}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, quantidade: Number(e.target.value) || 1 } : x))
                        )
                      }
                      className="col-span-2 h-8 px-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="R$"
                      value={it.preco_unitario}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, preco_unitario: Number(e.target.value) || 0 } : x
                          )
                        )
                      }
                      className="col-span-3 h-8 px-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-[var(--crm-danger)] flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, { nome: '', quantidade: 1, preco_unitario: 0 }])}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Adicionar item
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={desconto}
                  onChange={(e) => setDesconto(e.target.value)}
                  placeholder="Desconto (R$)"
                  className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px]"
                />
              </div>
              <textarea
                rows={2}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Condições de pagamento, garantia ou observações..."
                className="w-full p-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12.5px]"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-[var(--crm-border)] flex justify-end gap-2">
              <FintechButton variant="secondary" size="sm" disabled={submitting} onClick={() => void submit(false)}>
                Só salvar PDF
              </FintechButton>
              <FintechButton variant="contrast" size="sm" disabled={submitting} onClick={() => void submit(true)}>
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                Criar e enviar no WhatsApp
              </FintechButton>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
