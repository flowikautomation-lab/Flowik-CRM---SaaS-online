import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { FintechButton, ToggleSwitch } from '@/components/ui/fintech'

export interface FormFieldConfig {
  id: string
  name: string
  label: string
  type: 'text' | 'tel' | 'email' | 'textarea' | 'select'
  placeholder: string
  required: boolean
  options?: string[]
}

interface LeadFormRow {
  id: string
  slug: string
  title: string
  subtitle: string | null
  button_label: string
  success_message: string
  accent_color: string
  background_style: 'light' | 'dark' | 'gradient'
  card_style: 'elevated' | 'bordered' | 'minimal'
  fields: FormFieldConfig[]
  auto_ai_contact: boolean
  ai_outreach_prompt: string | null
  offer_id: string | null
  is_active: boolean
  submissions_count: number
}

interface OfferLite {
  id: string
  nome: string
}

const DEFAULT_FIELDS: FormFieldConfig[] = [
  { id: 'f_nome', name: 'nome', label: 'Nome completo', type: 'text', placeholder: 'Seu nome', required: true },
  { id: 'f_tel', name: 'telefone', label: 'WhatsApp', type: 'tel', placeholder: '(41) 99999-9999', required: true },
  { id: 'f_email', name: 'email', label: 'E-mail', type: 'email', placeholder: 'voce@empresa.com', required: false },
]

function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

function sanitizeFieldName(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'campo'
  )
}

export function CustomFormBuilderModal({ onClose }: { onClose: () => void }) {
  const { currentTenant } = useTenant()
  const [forms, setForms] = useState<LeadFormRow[]>([])
  const [offers, setOffers] = useState<OfferLite[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('Solicite seu atendimento')
  const [subtitle, setSubtitle] = useState('Preencha abaixo e nossa equipe chama você no WhatsApp.')
  const [slug, setSlug] = useState('contato')
  const [buttonLabel, setButtonLabel] = useState('Quero falar com a equipe')
  const [successMessage, setSuccessMessage] = useState('Recebemos seus dados! Em breve nossa equipe entra em contato pelo WhatsApp.')
  const [accentColor, setAccentColor] = useState('#2563EB')
  const [backgroundStyle, setBackgroundStyle] = useState<'light' | 'dark' | 'gradient'>('light')
  const [cardStyle, setCardStyle] = useState<'elevated' | 'bordered' | 'minimal'>('elevated')
  const [fields, setFields] = useState<FormFieldConfig[]>(DEFAULT_FIELDS)
  const [autoAiContact, setAutoAiContact] = useState(true)
  const [aiPrompt, setAiPrompt] = useState('')
  const [offerId, setOfferId] = useState('')
  const [isActive, setIsActive] = useState(true)

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://flowik.online'

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/forms', { credentials: 'include' })
      if (res.ok) {
        const json = (await res.json()) as { forms?: LeadFormRow[] }
        setForms(Array.isArray(json.forms) ? json.forms : [])
      }
      if (currentTenant?.id) {
        const { data } = await (supabase as unknown as {
          from: (t: string) => {
            select: (cols: string) => {
              eq: (col: string, val: string) => {
                order: (col: string, opts: { ascending: boolean }) => Promise<{ data: OfferLite[] | null }>
              }
            }
          }
        })
          .from('offers')
          .select('id, nome')
          .eq('tenant_id', currentTenant.id)
          .order('created_at', { ascending: false })
        setOffers(data || [])
      }
    } catch {
      toast.error('Erro ao carregar formulários.')
    } finally {
      setLoading(false)
    }
  }, [currentTenant?.id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const resetToNew = () => {
    setEditingId(null)
    setTitle('Solicite seu atendimento')
    setSubtitle('Preencha abaixo e nossa equipe chama você no WhatsApp.')
    setSlug(`contato-${Math.random().toString(36).slice(2, 6)}`)
    setButtonLabel('Quero falar com a equipe')
    setSuccessMessage('Recebemos seus dados! Em breve nossa equipe entra em contato pelo WhatsApp.')
    setAccentColor('#2563EB')
    setBackgroundStyle('light')
    setCardStyle('elevated')
    setFields(DEFAULT_FIELDS)
    setAutoAiContact(true)
    setAiPrompt('')
    setOfferId('')
    setIsActive(true)
  }

  const selectForm = (f: LeadFormRow) => {
    setEditingId(f.id)
    setTitle(f.title)
    setSubtitle(f.subtitle || '')
    setSlug(f.slug)
    setButtonLabel(f.button_label || 'Enviar')
    setSuccessMessage(f.success_message || 'Recebemos seus dados!')
    setAccentColor(f.accent_color || '#2563EB')
    setBackgroundStyle(f.background_style || 'light')
    setCardStyle(f.card_style || 'elevated')
    setFields(Array.isArray(f.fields) && f.fields.length > 0 ? f.fields : DEFAULT_FIELDS)
    setAutoAiContact(Boolean(f.auto_ai_contact))
    setAiPrompt(f.ai_outreach_prompt || '')
    setOfferId(f.offer_id || '')
    setIsActive(Boolean(f.is_active))
  }

  const handleSave = async () => {
    const cleanSlug = sanitizeSlug(slug)
    if (cleanSlug.length < 3) {
      toast.error('Informe uma rota válida com pelo menos 3 caracteres.')
      return
    }
    if (!title.trim()) {
      toast.error('Informe um título para o formulário.')
      return
    }
    setSaving(true)
    try {
      const normalizedFields = fields.map((f, idx) => ({
        ...f,
        name: sanitizeFieldName(f.name || f.label || `campo_${idx + 1}`),
        label: f.label.trim() || `Campo ${idx + 1}`,
        placeholder: f.placeholder || '',
        options:
          f.type === 'select'
            ? (f.options || []).map((o) => o.trim()).filter(Boolean)
            : undefined,
      }))

      const res = await fetch('/api/forms', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          slug: cleanSlug,
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          button_label: buttonLabel.trim() || 'Enviar',
          success_message: successMessage.trim() || 'Recebemos seus dados!',
          accent_color: accentColor,
          background_style: backgroundStyle,
          card_style: cardStyle,
          fields: normalizedFields,
          auto_ai_contact: autoAiContact,
          ai_outreach_prompt: aiPrompt.trim() || null,
          offer_id: offerId || null,
          is_active: isActive,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; form?: LeadFormRow }
      if (!res.ok) {
        toast.error(json.error || 'Erro ao salvar formulário.')
        return
      }
      toast.success(editingId ? 'Formulário atualizado!' : 'Formulário criado e publicado!')
      if (json.form) setEditingId(json.form.id)
      await loadData()
    } catch {
      toast.error('Erro de conexão ao salvar formulário.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja excluir este formulário?')) return
    const res = await fetch(`/api/forms?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    })
    if (!res.ok) {
      toast.error('Não foi possível excluir o formulário.')
      return
    }
    toast.success('Formulário excluído.')
    if (editingId === id) resetToNew()
    await loadData()
  }

  const handleCopyLink = async (formSlug: string) => {
    const url = `${baseOrigin}/f/${formSlug}`
    await navigator.clipboard.writeText(url).catch(() => undefined)
    setCopiedSlug(formSlug)
    toast.success('Link do formulário copiado!')
    setTimeout(() => setCopiedSlug(null), 1800)
  }

  const updateField = (idx: number, patch: Partial<FormFieldConfig>) => {
    setFields((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  const moveField = (idx: number, dir: -1 | 1) => {
    setFields((prev) => {
      const target = idx + dir
      if (target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [moved] = copy.splice(idx, 1)
      copy.splice(target, 0, moved)
      return copy
    })
  }

  const addField = () => {
    const n = fields.length + 1
    setFields((prev) => [
      ...prev,
      {
        id: `f_${Date.now()}`,
        name: `campo_${n}`,
        label: 'Novo campo',
        type: 'text',
        placeholder: '',
        required: false,
      },
    ])
  }

  const previewIsDark = backgroundStyle === 'dark'
  const previewBg =
    backgroundStyle === 'dark'
      ? 'bg-[#09090B] text-zinc-100'
      : backgroundStyle === 'gradient'
        ? 'bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 text-slate-900'
        : 'bg-[#F8FAFC] text-slate-900'
  const previewCard =
    cardStyle === 'minimal'
      ? 'bg-transparent'
      : cardStyle === 'bordered'
        ? previewIsDark
          ? 'bg-zinc-900 border border-zinc-800'
          : 'bg-white border border-slate-200'
        : previewIsDark
          ? 'bg-zinc-900 border border-zinc-800 shadow-lg'
          : 'bg-white border border-slate-200 shadow-lg'

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-6xl max-h-[92vh] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--crm-accent)]/12 text-[var(--crm-accent)] flex items-center justify-center shrink-0">
              <FileText className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)] truncate">
                Formulários Editáveis de Captura
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                Personalize título, subtítulo, design, campos, rota /f/sua-rota e contato automático pela IA.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
          {/* Left sidebar: saved forms */}
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--crm-border)] p-4 space-y-3 bg-[var(--crm-surface-2)]/30">
            <FintechButton variant="contrast" size="sm" className="w-full" onClick={resetToNew}>
              <Plus className="w-3.5 h-3.5" />
              Novo formulário
            </FintechButton>

            {loading ? (
              <p className="text-[12px] text-[var(--crm-text-muted)]">Carregando...</p>
            ) : forms.length === 0 ? (
              <p className="text-[12px] text-[var(--crm-text-muted)] leading-relaxed">
                Nenhum formulário criado ainda. Configure ao lado e clique em Salvar formulário.
              </p>
            ) : (
              <div className="space-y-2">
                {forms.map((f) => (
                  <div
                    key={f.id}
                    className={`rounded-xl border p-3 transition-colors cursor-pointer ${
                      editingId === f.id
                        ? 'border-[var(--crm-accent)] bg-[var(--crm-surface)]'
                        : 'border-[var(--crm-border)] bg-[var(--crm-surface)]/70 hover:border-[var(--crm-border-strong)]'
                    }`}
                    onClick={() => selectForm(f)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12.5px] font-semibold text-[var(--crm-text)] truncate">
                        {f.title}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleDelete(f.id)
                        }}
                        className="text-[var(--crm-text-subtle)] hover:text-rose-500 cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] font-mono text-[var(--crm-text-muted)] truncate mt-0.5">
                      /f/{f.slug}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="text-[10.5px] text-[var(--crm-text-subtle)]">
                        {f.submissions_count || 0} envio(s)
                      </span>
                      <div className="flex items-center gap-1.5">
                        {f.auto_ai_contact && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] font-medium">
                            IA
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void handleCopyLink(f.slug)
                          }}
                          className="text-[var(--crm-accent)] hover:opacity-80 cursor-pointer"
                          title="Copiar link"
                        >
                          {copiedSlug === f.slug ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <a
                          href={`${baseOrigin}/f/${f.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                          title="Abrir página pública"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Middle editor */}
          <div className="lg:col-span-5 p-5 space-y-4 overflow-y-auto border-b lg:border-b-0 lg:border-r border-[var(--crm-border)]">
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-[11.5px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Título do formulário
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Subtítulo
                </label>
                <input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Rota personalizada
                </label>
                <div className="flex items-center rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] overflow-hidden">
                  <span className="px-2.5 py-2 text-[12px] font-mono text-[var(--crm-text-subtle)] border-r border-[var(--crm-border)]">
                    /f/
                  </span>
                  <input
                    value={slug}
                    onChange={(e) => setSlug(sanitizeSlug(e.target.value))}
                    placeholder="meu-orcamento"
                    className="flex-1 bg-transparent px-2.5 py-2 text-[13px] font-mono text-[var(--crm-text)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Cor principal
                </label>
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] p-1 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Fundo
                </label>
                <select
                  value={backgroundStyle}
                  onChange={(e) => setBackgroundStyle(e.target.value as 'light' | 'dark' | 'gradient')}
                  className="h-9 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 text-[12px] text-[var(--crm-text)]"
                >
                  <option value="light">Claro</option>
                  <option value="dark">Escuro</option>
                  <option value="gradient">Gradiente suave</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Card
                </label>
                <select
                  value={cardStyle}
                  onChange={(e) => setCardStyle(e.target.value as 'elevated' | 'bordered' | 'minimal')}
                  className="h-9 w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2 text-[12px] text-[var(--crm-text)]"
                >
                  <option value="elevated">Elevado</option>
                  <option value="bordered">Com borda</option>
                  <option value="minimal">Minimalista</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Texto do botão
                </label>
                <input
                  value={buttonLabel}
                  onChange={(e) => setButtonLabel(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 text-[12.5px] text-[var(--crm-text)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                  Vincular à Oferta (opcional)
                </label>
                <select
                  value={offerId}
                  onChange={(e) => setOfferId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-1.5 text-[12.5px] text-[var(--crm-text)]"
                >
                  <option value="">Sem vínculo</option>
                  {offers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--crm-text-muted)] mb-1">
                Mensagem após envio
              </label>
              <input
                value={successMessage}
                onChange={(e) => setSuccessMessage(e.target.value)}
                className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-1.5 text-[12.5px] text-[var(--crm-text)]"
              />
            </div>

            {/* Editable fields */}
            <div className="space-y-2.5 pt-2 border-t border-[var(--crm-border)]">
              <div className="flex items-center justify-between">
                <h3 className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                  Campos / Cards ({fields.length})
                </h3>
                <button
                  type="button"
                  onClick={addField}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--crm-accent)] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar campo
                </button>
              </div>

              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-2.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <input
                      value={field.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      placeholder="Rótulo do campo"
                      className="flex-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[12px] text-[var(--crm-text)]"
                    />
                    <select
                      value={field.type}
                      onChange={(e) =>
                        updateField(idx, { type: e.target.value as FormFieldConfig['type'] })
                      }
                      className="rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                    >
                      <option value="text">Texto</option>
                      <option value="tel">WhatsApp / Tel</option>
                      <option value="email">E-mail</option>
                      <option value="textarea">Texto longo</option>
                      <option value="select">Lista</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      className="p-1 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                      title="Subir"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      className="p-1 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                      title="Descer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-[var(--crm-text-subtle)] hover:text-rose-500 cursor-pointer"
                        title="Remover"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={field.placeholder}
                      onChange={(e) => updateField(idx, { placeholder: e.target.value })}
                      placeholder="Placeholder (opcional)"
                      className="flex-1 rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                    />
                    <label className="inline-flex items-center gap-1 text-[11px] text-[var(--crm-text-muted)] shrink-0">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => updateField(idx, { required: e.target.checked })}
                      />
                      Obrigatório
                    </label>
                  </div>
                  {field.type === 'select' && (
                    <input
                      value={(field.options || []).join(', ')}
                      onChange={(e) =>
                        updateField(idx, {
                          options: e.target.value.split(',').map((s) => s.trim()),
                        })
                      }
                      placeholder="Opções separadas por vírgula (ex.: Manhã, Tarde, Noite)"
                      className="w-full rounded-md border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2 py-1 text-[11.5px] text-[var(--crm-text)]"
                    />
                  )}
                </div>
              ))}
            </div>

            {/* AI Auto Outreach */}
            <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[var(--crm-accent)]" />
                  <span className="text-[12.5px] font-semibold text-[var(--crm-text)]">
                    Agente de IA chama o lead ao preencher
                  </span>
                </div>
                <ToggleSwitch
                  checked={autoAiContact}
                  onChange={setAutoAiContact}
                  label="Ativar contato automático por IA"
                />
              </div>
              {autoAiContact && (
                <textarea
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Instrução opcional para a primeira mensagem no WhatsApp (ex.: Agradeça pelo interesse e pergunte o melhor horário)."
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-2 text-[12px] text-[var(--crm-text)] resize-none"
                />
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[var(--crm-text-muted)]">Formulário publicado</span>
                <ToggleSwitch checked={isActive} onChange={setIsActive} label="Ativar formulário" />
              </div>
            </div>
          </div>

          {/* Right live preview */}
          <div className={`lg:col-span-4 p-5 flex items-center justify-center ${previewBg}`}>
            <div className={`w-full max-w-sm rounded-2xl p-5 space-y-3 ${previewCard}`}>
              <div>
                <h3 className="text-[18px] font-bold leading-snug">{title || 'Título do formulário'}</h3>
                {subtitle && (
                  <p className={`text-[12px] mt-1 ${previewIsDark ? 'text-zinc-400' : 'text-slate-600'}`}>
                    {subtitle}
                  </p>
                )}
              </div>
              {fields.map((f) => (
                <div key={f.id} className="space-y-1">
                  <span className={`block text-[11px] font-semibold ${previewIsDark ? 'text-zinc-300' : 'text-slate-700'}`}>
                    {f.label}
                    {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                  </span>
                  <div
                    className={`rounded-lg border px-3 py-2 text-[12px] ${
                      previewIsDark
                        ? 'border-zinc-700 bg-zinc-950 text-zinc-500'
                        : 'border-slate-300 bg-white text-slate-400'
                    }`}
                  >
                    {f.placeholder || (f.type === 'select' ? 'Selecione...' : '')}
                  </div>
                </div>
              ))}
              <div
                className="rounded-xl py-2.5 px-4 text-center text-[13px] font-semibold text-white"
                style={{ backgroundColor: accentColor }}
              >
                {buttonLabel || 'Enviar'}
              </div>
              <p className={`text-[10.5px] text-center font-mono ${previewIsDark ? 'text-zinc-500' : 'text-slate-400'}`}>
                {baseOrigin}/f/{sanitizeSlug(slug) || 'sua-rota'}
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--crm-border)] flex items-center justify-between gap-3 bg-[var(--crm-surface)]">
          <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
            {editingId && (
              <button
                type="button"
                onClick={() => void handleCopyLink(sanitizeSlug(slug))}
                className="inline-flex items-center gap-1.5 font-medium text-[var(--crm-accent)] hover:underline cursor-pointer"
              >
                {copiedSlug === sanitizeSlug(slug) ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copiar link /f/{sanitizeSlug(slug)}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <FintechButton variant="secondary" size="sm" onClick={onClose}>
              Fechar
            </FintechButton>
            <FintechButton variant="contrast" size="sm" loading={saving} onClick={() => void handleSave()}>
              <Save className="w-3.5 h-3.5" />
              Salvar formulário
            </FintechButton>
          </div>
        </div>
      </div>
    </div>
  )
}
