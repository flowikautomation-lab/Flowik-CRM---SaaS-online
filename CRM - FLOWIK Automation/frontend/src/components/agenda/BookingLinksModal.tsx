import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, ImagePlus, Link2, Loader2, Palette, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { FintechButton, ToggleSwitch } from '@/components/ui/fintech'

interface BookingDesign {
  company_name?: string | null
  logo_url?: string | null
  primary_color?: string
  accent_color?: string
  bg_color?: string
  footer_text?: string | null
  button_label?: string | null
}

interface BookingLink {
  id: string
  slug: string
  titulo: string
  descricao: string | null
  duracao_minutos: number
  buffer_minutos: number
  dias_semana: number[]
  hora_inicio: string
  hora_fim: string
  accent_color: string
  design?: BookingDesign | null
  is_active: boolean
  send_whatsapp_confirmation: boolean
  bookings_count: number
}

const WEEKDAYS = [
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
]

export function BookingLinksModal({
  orgId,
  onClose,
}: {
  orgId: string | null | undefined
  onClose: () => void
}) {
  const [links, setLinks] = useState<BookingLink[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingDesignLink, setEditingDesignLink] = useState<BookingLink | null>(null)
  const [designDraft, setDesignDraft] = useState<{
    titulo: string
    descricao: string
    company_name: string
    logo_url: string
    primary_color: string
    accent_color: string
    bg_color: string
    button_label: string
    footer_text: string
  }>({
    titulo: '',
    descricao: '',
    company_name: '',
    logo_url: '',
    primary_color: '#0D0D12',
    accent_color: '#2563EB',
    bg_color: '#F8FAFC',
    button_label: 'Confirmar agendamento',
    footer_text: 'Agendamento inteligente via Flowik CRM',
  })
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [savingDesign, setSavingDesign] = useState(false)

  const openDesignEditor = (link: BookingLink) => {
    const d = link.design || {}
    setEditingDesignLink(link)
    setDesignDraft({
      titulo: link.titulo || '',
      descricao: link.descricao || '',
      company_name: d.company_name || '',
      logo_url: d.logo_url || '',
      primary_color: d.primary_color || link.accent_color || '#0D0D12',
      accent_color: d.accent_color || link.accent_color || '#2563EB',
      bg_color: d.bg_color || '#F8FAFC',
      button_label: d.button_label || 'Confirmar agendamento',
      footer_text: d.footer_text || 'Agendamento inteligente via Flowik CRM',
    })
  }

  const handleUploadDesignLogo = async (file: File) => {
    if (!orgId) return
    setUploadingLogo(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/proposals/upload-logo', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'x-organization-id': orgId },
        body: form,
      })
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !json.url) {
        toast.error(json.error || 'Erro ao enviar logo.')
        return
      }
      setDesignDraft((prev) => ({ ...prev, logo_url: json.url! }))
      toast.success('Logo carregada!')
    } finally {
      setUploadingLogo(false)
    }
  }

  const handleSaveDesign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingDesignLink) return
    setSavingDesign(true)
    try {
      const res = await fetch('/api/booking-links', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({
          id: editingDesignLink.id,
          titulo: designDraft.titulo.trim() || editingDesignLink.titulo,
          descricao: designDraft.descricao.trim() || null,
          accent_color: designDraft.accent_color,
          design: {
            company_name: designDraft.company_name.trim() || null,
            logo_url: designDraft.logo_url.trim() || null,
            primary_color: designDraft.primary_color,
            accent_color: designDraft.accent_color,
            bg_color: designDraft.bg_color,
            button_label: designDraft.button_label.trim() || 'Confirmar agendamento',
            footer_text: designDraft.footer_text.trim() || 'Agendamento inteligente via Flowik CRM',
          },
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; link?: BookingLink }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao salvar design.')
        return
      }
      setLinks((prev) =>
        prev.map((l) => (l.id === editingDesignLink.id && json.link ? { ...l, ...json.link } : l))
      )
      setEditingDesignLink(null)
      toast.success('Design do agendamento salvo!')
    } finally {
      setSavingDesign(false)
    }
  }

  const [slug, setSlug] = useState('')
  const [titulo, setTitulo] = useState('Reunião comercial')
  const [descricao, setDescricao] = useState('')
  const [duracao, setDuracao] = useState(30)
  const [buffer, setBuffer] = useState(10)
  const [horaInicio, setHoraInicio] = useState('09:00')
  const [horaFim, setHoraFim] = useState('18:00')
  const [dias, setDias] = useState<number[]>([1, 2, 3, 4, 5])
  const [accent, setAccent] = useState('#0066FF')
  const [waConfirm, setWaConfirm] = useState(true)

  const headers = useCallback(
    () => ({
      'Content-Type': 'application/json',
      ...(orgId ? { 'x-organization-id': orgId } : {}),
    }),
    [orgId]
  )

  const loadLinks = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    try {
      const res = await fetch('/api/booking-links', {
        credentials: 'same-origin',
        headers: { 'x-organization-id': orgId },
      })
      const json = (await res.json().catch(() => ({}))) as { links?: BookingLink[] }
      setLinks(json.links || [])
      if ((json.links || []).length === 0) setShowForm(true)
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    void loadLinks()
  }, [loadLinks])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanSlug = slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
    if (cleanSlug.length < 3) {
      toast.error('Escolha um link com pelo menos 3 letras ou números.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/booking-links', {
        method: 'POST',
        credentials: 'same-origin',
        headers: headers(),
        body: JSON.stringify({
          slug: cleanSlug,
          titulo: titulo.trim() || 'Reunião',
          descricao: descricao.trim() || null,
          duracao_minutos: Number(duracao),
          buffer_minutos: Number(buffer),
          dias_semana: dias.length > 0 ? dias : [1, 2, 3, 4, 5],
          hora_inicio: horaInicio,
          hora_fim: horaFim,
          accent_color: accent,
          send_whatsapp_confirmation: waConfirm,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        toast.error(json.error || 'Erro ao criar link.')
        return
      }
      toast.success('Link público criado!')
      setSlug('')
      setDescricao('')
      setShowForm(false)
      await loadLinks()
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (link: BookingLink, next: boolean) => {
    const res = await fetch('/api/booking-links', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: headers(),
      body: JSON.stringify({ id: link.id, is_active: next }),
    })
    if (res.ok) {
      setLinks((prev) => prev.map((l) => (l.id === link.id ? { ...l, is_active: next } : l)))
    }
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm('Excluir este link público de agendamento?')) return
    const res = await fetch(`/api/booking-links?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: headers(),
    })
    if (res.ok) {
      toast.success('Link removido.')
      setLinks((prev) => prev.filter((l) => l.id !== id))
    }
  }

  const copyUrl = (linkSlug: string, id: string) => {
    const url = `${window.location.origin}/a/${linkSlug}`
    void navigator.clipboard.writeText(url)
    setCopiedId(id)
    toast.success('Link copiado!')
    window.setTimeout(() => setCopiedId(null), 1600)
  }

  const toggleDay = (dayId: number) => {
    setDias((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]))
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[var(--crm-border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-accent)]">
              <Link2 className="w-4.5 h-4.5" />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Link de Agendamento Público (/a/)
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Sincronizado com sua agenda, Google Calendar, Lembretes e confirmação no WhatsApp.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="flex items-center gap-2 text-[13px] text-[var(--crm-text-muted)] py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando links...
            </div>
          ) : (
            <>
              {links.length > 0 && (
                <div className="space-y-2.5">
                  {links.map((link) => (
                    <div
                      key={link.id}
                      className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-semibold text-[var(--crm-text)]">
                            {link.titulo}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--crm-accent)]">
                            /a/{link.slug}
                          </span>
                        </div>
                        <p className="text-[12px] text-[var(--crm-text-muted)] mt-0.5">
                          {link.duracao_minutos} min · {link.hora_inicio} às {link.hora_fim} ·{' '}
                          {link.bookings_count} agendamento(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDesignEditor(link)}
                          className="h-8 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12px] font-medium text-[var(--crm-text)] inline-flex items-center gap-1 cursor-pointer hover:border-[var(--crm-border-strong)]"
                          title="Editar design da página pública"
                        >
                          <Palette className="w-3.5 h-3.5" />
                          Design
                        </button>
                        <button
                          type="button"
                          onClick={() => copyUrl(link.slug, link.id)}
                          className="h-8 px-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12px] font-medium text-[var(--crm-text)] inline-flex items-center gap-1 cursor-pointer hover:border-[var(--crm-border-strong)]"
                        >
                          {copiedId === link.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          Copiar
                        </button>
                        <a
                          href={`/a/${link.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="h-8 w-8 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] inline-flex items-center justify-center text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]"
                          title="Abrir página pública"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <ToggleSwitch
                          checked={link.is_active}
                          onChange={(next) => void handleToggleActive(link, next)}
                          label={`Ativar link ${link.slug}`}
                        />
                        <button
                          type="button"
                          onClick={() => void handleDelete(link.id)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-danger)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                          title="Excluir"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {editingDesignLink && (
                <form
                  onSubmit={handleSaveDesign}
                  className="rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)]/40 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[var(--crm-text)]">
                        Editar design: /a/{editingDesignLink.slug}
                      </h3>
                      <p className="text-[12px] text-[var(--crm-text-muted)]">
                        Personalize logo, cores, textos e botão exibidos na página pública de agendamento.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingDesignLink(null)}
                      className="text-[12px] text-[var(--crm-text-muted)] hover:underline cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>

                  {/* Pré-visualização ao vivo */}
                  <div
                    className="rounded-xl border border-[var(--crm-border)] overflow-hidden"
                    style={{ backgroundColor: designDraft.bg_color }}
                  >
                    <div
                      className="px-4 py-3 text-white flex items-center gap-3"
                      style={{ backgroundColor: designDraft.primary_color }}
                    >
                      {designDraft.logo_url && (
                        <img
                          src={designDraft.logo_url}
                          alt="Logo"
                          className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] opacity-85 truncate">
                          {designDraft.company_name || 'Sua empresa'}
                        </p>
                        <p className="text-[13px] font-semibold truncate">
                          {designDraft.titulo || 'Reunião comercial'}
                        </p>
                      </div>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-600 truncate">
                        {designDraft.footer_text || 'Agendamento inteligente via Flowik CRM'}
                      </span>
                      <span
                        className="px-2.5 py-1 rounded-md text-[10px] font-semibold text-white shrink-0"
                        style={{ backgroundColor: designDraft.accent_color }}
                      >
                        {designDraft.button_label || 'Confirmar agendamento'}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">Nome da empresa</label>
                      <input
                        value={designDraft.company_name}
                        onChange={(e) => setDesignDraft((p) => ({ ...p, company_name: e.target.value }))}
                        placeholder="Ex.: Minha Empresa"
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">Título da página</label>
                      <input
                        value={designDraft.titulo}
                        onChange={(e) => setDesignDraft((p) => ({ ...p, titulo: e.target.value }))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[12px] font-medium text-[var(--crm-text)] cursor-pointer hover:border-[var(--crm-border-strong)]">
                      {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                      <span>{designDraft.logo_url ? 'Trocar logo' : 'Enviar logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) void handleUploadDesignLogo(file)
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {designDraft.logo_url && (
                      <button
                        type="button"
                        onClick={() => setDesignDraft((p) => ({ ...p, logo_url: '' }))}
                        className="text-[12px] text-[var(--crm-danger)] hover:underline cursor-pointer"
                      >
                        Remover logo
                      </button>
                    )}
                    <div className="flex items-center gap-3 ml-auto">
                      <label className="flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                        Topo
                        <input
                          type="color"
                          value={designDraft.primary_color}
                          onChange={(e) => setDesignDraft((p) => ({ ...p, primary_color: e.target.value }))}
                          className="w-7 h-7 rounded border border-[var(--crm-border)] cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                        Destaque
                        <input
                          type="color"
                          value={designDraft.accent_color}
                          onChange={(e) => setDesignDraft((p) => ({ ...p, accent_color: e.target.value }))}
                          className="w-7 h-7 rounded border border-[var(--crm-border)] cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-[11px] text-[var(--crm-text-muted)]">
                        Fundo
                        <input
                          type="color"
                          value={designDraft.bg_color}
                          onChange={(e) => setDesignDraft((p) => ({ ...p, bg_color: e.target.value }))}
                          className="w-7 h-7 rounded border border-[var(--crm-border)] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">Texto do botão</label>
                      <input
                        value={designDraft.button_label}
                        onChange={(e) => setDesignDraft((p) => ({ ...p, button_label: e.target.value }))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">Rodapé</label>
                      <input
                        value={designDraft.footer_text}
                        onChange={(e) => setDesignDraft((p) => ({ ...p, footer_text: e.target.value }))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <FintechButton type="button" variant="secondary" size="sm" onClick={() => setEditingDesignLink(null)}>
                      Cancelar
                    </FintechButton>
                    <FintechButton type="submit" variant="contrast" size="sm" loading={savingDesign}>
                      Salvar design
                    </FintechButton>
                  </div>
                </form>
              )}

              {!showForm ? (
                <FintechButton variant="secondary" size="sm" onClick={() => setShowForm(true)}>
                  <Plus className="w-3.5 h-3.5" />
                  Criar novo link de agendamento
                </FintechButton>
              ) : (
                <form
                  onSubmit={handleCreate}
                  className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/30 p-4 space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13.5px] font-semibold text-[var(--crm-text)]">
                      Novo link público
                    </h3>
                    {links.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowForm(false)}
                        className="text-[12px] text-[var(--crm-text-muted)] hover:underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">
                        Link personalizado (/a/...)
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="minha-empresa"
                        value={slug}
                        onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[var(--crm-text-muted)] mb-1">
                        Título da reunião
                      </label>
                      <input
                        type="text"
                        required
                        value={titulo}
                        onChange={(e) => setTitulo(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="Descrição curta (opcional)"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 text-[13px] text-[var(--crm-text)]"
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[var(--crm-text-muted)] mb-1">Duração (min)</label>
                      <input
                        type="number"
                        min={10}
                        max={240}
                        value={duracao}
                        onChange={(e) => setDuracao(Number(e.target.value))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--crm-text-muted)] mb-1">Intervalo (min)</label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={buffer}
                        onChange={(e) => setBuffer(Number(e.target.value))}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--crm-text-muted)] mb-1">Início</label>
                      <input
                        type="time"
                        value={horaInicio}
                        onChange={(e) => setHoraInicio(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[var(--crm-text-muted)] mb-1">Término</label>
                      <input
                        type="time"
                        value={horaFim}
                        onChange={(e) => setHoraFim(e.target.value)}
                        className="w-full h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] px-2.5 text-[13px] text-[var(--crm-text)]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {WEEKDAYS.map((d) => {
                      const active = dias.includes(d.id)
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => toggleDay(d.id)}
                          className={`h-8 px-3 rounded-lg text-[12px] font-medium border cursor-pointer ${
                            active
                              ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                              : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)]'
                          }`}
                        >
                          {d.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={accent}
                        onChange={(e) => setAccent(e.target.value)}
                        className="w-8 h-8 rounded border border-[var(--crm-border)] cursor-pointer"
                      />
                      <span className="text-[12px] text-[var(--crm-text-muted)]">
                        Confirmar automaticamente via WhatsApp
                      </span>
                      <ToggleSwitch checked={waConfirm} onChange={setWaConfirm} />
                    </div>
                    <FintechButton type="submit" size="sm" disabled={saving}>
                      {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Criar link
                    </FintechButton>
                  </div>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
