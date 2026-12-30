import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
  Type,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { FintechButton, FintechCard, ToggleSwitch } from '@/components/ui/fintech'

export interface QuickFunnelItem {
  id: string
  funnel_id: string
  tipo: 'texto' | 'imagem' | 'audio' | 'pdf' | 'documento'
  conteudo: string | null
  media_url: string | null
  media_mimetype: string | null
  file_name: string | null
  delay_ms: number
  ordem: number
}

export interface QuickFunnel {
  id: string
  tenant_id: string
  nome: string
  descricao: string | null
  cor: string
  emoji: string
  ordem: number
  ai_enabled: boolean
  ai_trigger_hint: string | null
  items: QuickFunnelItem[]
}

const PRE_FUNNELS = [
  {
    nome: 'Apresentação',
    emoji: '👋',
    cor: '#2563EB',
    descricao: 'Boas-vindas e explicação rápida do serviço',
    ai_trigger_hint: 'quando o lead perguntar como funciona ou chegar pela primeira vez',
    texts: [
      'Olá {nome}! Que bom falar com você. Nós ajudamos empresas a responder rápido e converter mais leads todos os dias.',
      'Me conta rapidinho: qual é o seu maior objetivo hoje para eu te mostrar o melhor caminho?',
    ],
  },
  {
    nome: 'Oferta / Fechamento',
    emoji: '🚀',
    cor: '#7C3AED',
    descricao: 'Condição especial e chamada para ação',
    ai_trigger_hint: 'quando o lead pedir preço, proposta ou condição de pagamento',
    texts: [
      '{nome}, preparei uma condição especial para você começar agora com acompanhamento completo.',
      'Prefere garantir hoje por aqui ou agendar 10 minutinhos para fecharmos os detalhes?',
    ],
  },
  {
    nome: 'Prova Social',
    emoji: '⭐',
    cor: '#059669',
    descricao: 'Resultados e confiança para quebrar objeções',
    ai_trigger_hint: 'quando o lead demonstrar dúvida ou pedir exemplos de resultados',
    texts: [
      '{nome}, clientes que começaram com a gente viram resultado logo nas primeiras semanas pela agilidade no atendimento.',
      'Posso te mandar um caso parecido com o seu negócio?',
    ],
  },
]

const dbAny = () => supabase as unknown as { from: (t: string) => any }

export function QuickFunnelsSection({
  tenantId,
  compact = false,
  onChanged,
}: {
  tenantId: string | null | undefined
  compact?: boolean
  onChanged?: () => void
}) {
  const [funnels, setFunnels] = useState<QuickFunnel[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmoji, setNewEmoji] = useState('🚀')
  const [newColor, setNewColor] = useState('#2563EB')
  const [recordingForFunnel, setRecordingForFunnel] = useState<string | null>(null)
  const [uploadingForFunnel, setUploadingForFunnel] = useState<string | null>(null)
  const [draftTexts, setDraftTexts] = useState<Record<string, string>>({})
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({})
  const [descDrafts, setDescDrafts] = useState<Record<string, string>>({})
  const [hintDrafts, setHintDrafts] = useState<Record<string, string>>({})
  const [itemTextDrafts, setItemTextDrafts] = useState<Record<string, string>>({})

  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])

  const loadFunnels = useCallback(async () => {
    if (!tenantId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [fRes, iRes] = await Promise.all([
        dbAny()
          .from('quick_funnels')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('ordem', { ascending: true }),
        dbAny()
          .from('quick_funnel_items')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('ordem', { ascending: true }),
      ])
      const fRows = (fRes.data || []) as Array<Omit<QuickFunnel, 'items'>>
      const iRows = (iRes.data || []) as QuickFunnelItem[]
      const byFunnel = new Map<string, QuickFunnelItem[]>()
      for (const it of iRows) {
        const list = byFunnel.get(it.funnel_id) || []
        list.push(it)
        byFunnel.set(it.funnel_id, list)
      }
      const next = fRows.map((f) => ({ ...f, items: byFunnel.get(f.id) || [] }))
      setFunnels(next)
      setNameDrafts(Object.fromEntries(next.map((f) => [f.id, f.nome])))
      setDescDrafts(Object.fromEntries(next.map((f) => [f.id, f.descricao || ''])))
      setHintDrafts(Object.fromEntries(next.map((f) => [f.id, f.ai_trigger_hint || ''])))
      setItemTextDrafts(
        Object.fromEntries(iRows.filter((it) => it.tipo === 'texto').map((it) => [it.id, it.conteudo || '']))
      )
    } finally {
      setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    void loadFunnels()
  }, [loadFunnels])

  const handleCreateFunnel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId || !newName.trim()) return
    setCreating(true)
    try {
      const { error } = await dbAny()
        .from('quick_funnels')
        .insert({
          tenant_id: tenantId,
          nome: newName.trim(),
          emoji: newEmoji.trim() || '🚀',
          cor: newColor,
          ordem: funnels.length,
          ai_enabled: false,
        })
      if (error) throw error
      setNewName('')
      toast.success('Funil criado!')
      await loadFunnels()
      onChanged?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar funil.')
    } finally {
      setCreating(false)
    }
  }

  const handleInstallPreset = async (preset: (typeof PRE_FUNNELS)[number]) => {
    if (!tenantId || creating) return
    setCreating(true)
    try {
      const { data: created, error } = await dbAny()
        .from('quick_funnels')
        .insert({
          tenant_id: tenantId,
          nome: preset.nome,
          emoji: preset.emoji,
          cor: preset.cor,
          descricao: preset.descricao,
          ai_enabled: true,
          ai_trigger_hint: preset.ai_trigger_hint,
          ordem: funnels.length,
        })
        .select('id')
        .single()
      if (error || !created?.id) throw error || new Error('Erro ao criar pré-funil.')

      for (let i = 0; i < preset.texts.length; i++) {
        await dbAny().from('quick_funnel_items').insert({
          tenant_id: tenantId,
          funnel_id: created.id,
          tipo: 'texto',
          conteudo: preset.texts[i],
          delay_ms: 850,
          ordem: i,
        })
      }
      toast.success(`Pré-funil "${preset.nome}" pronto! Edite os textos e clique em Salvar funil.`)
      await loadFunnels()
      onChanged?.()
    } catch {
      toast.error('Erro ao carregar pré-funil.')
    } finally {
      setCreating(false)
    }
  }

  const handleUpdateFunnel = async (id: string, patch: Partial<QuickFunnel>) => {
    if (!tenantId) return
    setFunnels((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)))
    try {
      const { items: _omit, ...dbPatch } = patch as Record<string, unknown>
      void _omit
      const { error } = await dbAny()
        .from('quick_funnels')
        .update(dbPatch)
        .eq('id', id)
        .eq('tenant_id', tenantId)
      if (error) throw error
      onChanged?.()
    } catch {
      toast.error('Erro ao salvar alterações do funil.')
      await loadFunnels()
    }
  }

  const handleSaveFunnel = async (funnel: QuickFunnel) => {
    if (!tenantId) return
    setSavingId(funnel.id)
    try {
      const nextName = (nameDrafts[funnel.id] ?? funnel.nome).trim() || funnel.nome
      const nextDesc = (descDrafts[funnel.id] ?? '').trim() || null
      const nextHint = (hintDrafts[funnel.id] ?? '').trim() || null

      const { error: fErr } = await dbAny()
        .from('quick_funnels')
        .update({
          nome: nextName,
          descricao: nextDesc,
          ai_trigger_hint: nextHint,
          emoji: funnel.emoji,
          cor: funnel.cor,
          ai_enabled: funnel.ai_enabled,
        })
        .eq('id', funnel.id)
        .eq('tenant_id', tenantId)
      if (fErr) throw fErr

      // Save inline edits of existing text items & persist current ordering
      await Promise.all(
        funnel.items.map((it, idx) =>
          dbAny()
            .from('quick_funnel_items')
            .update({
              ordem: idx,
              ...(it.tipo === 'texto'
                ? { conteudo: (itemTextDrafts[it.id] ?? it.conteudo ?? '').trim() }
                : {}),
            })
            .eq('id', it.id)
            .eq('tenant_id', tenantId)
        )
      )

      // If the user left text typed in the "+ Texto" input, include it on Save automatically!
      const pendingText = (draftTexts[funnel.id] || '').trim()
      if (pendingText) {
        await dbAny().from('quick_funnel_items').insert({
          tenant_id: tenantId,
          funnel_id: funnel.id,
          tipo: 'texto',
          conteudo: pendingText,
          delay_ms: 850,
          ordem: funnel.items.length,
        })
        setDraftTexts((prev) => ({ ...prev, [funnel.id]: '' }))
      }

      toast.success(`Funil "${nextName}" salvo com sucesso!`)
      await loadFunnels()
      onChanged?.()
    } catch {
      toast.error('Erro ao salvar funil.')
    } finally {
      setSavingId(null)
    }
  }

  const handleMoveItem = async (funnel: QuickFunnel, index: number, direction: -1 | 1) => {
    if (!tenantId) return
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= funnel.items.length) return

    const reordered = [...funnel.items]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIdx, 0, moved)

    setFunnels((prev) =>
      prev.map((f) => (f.id === funnel.id ? { ...f, items: reordered.map((it, i) => ({ ...it, ordem: i })) } : f))
    )

    try {
      await Promise.all(
        reordered.map((it, idx) =>
          dbAny()
            .from('quick_funnel_items')
            .update({ ordem: idx })
            .eq('id', it.id)
            .eq('tenant_id', tenantId)
        )
      )
      onChanged?.()
    } catch {
      toast.error('Erro ao reordenar mensagens.')
      await loadFunnels()
    }
  }

  const handleDeleteFunnel = async (id: string) => {
    if (!tenantId || !window.confirm('Excluir este funil e todas as mensagens dele?')) return
    const { error } = await dbAny().from('quick_funnels').delete().eq('id', id).eq('tenant_id', tenantId)
    if (!error) {
      setFunnels((prev) => prev.filter((f) => f.id !== id))
      toast.success('Funil excluído.')
      onChanged?.()
    }
  }

  const handleAddTextItem = async (funnel: QuickFunnel) => {
    if (!tenantId) return
    const text = (draftTexts[funnel.id] || '').trim()
    if (!text) return
    const { error } = await dbAny()
      .from('quick_funnel_items')
      .insert({
        tenant_id: tenantId,
        funnel_id: funnel.id,
        tipo: 'texto',
        conteudo: text,
        delay_ms: 850,
        ordem: funnel.items.length,
      })
    if (error) {
      toast.error('Erro ao adicionar mensagem.')
      return
    }
    setDraftTexts((prev) => ({ ...prev, [funnel.id]: '' }))
    await loadFunnels()
    onChanged?.()
  }

  const uploadAndAttachMedia = async (funnel: QuickFunnel, file: File) => {
    if (!tenantId) return
    setUploadingForFunnel(funnel.id)
    try {
      const fd = new FormData()
      fd.append('tenant_id', tenantId)
      fd.append('file', file)
      const res = await fetch('/api/funnels/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: fd,
      })
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        media_url?: string
        media_mimetype?: string
        file_name?: string
        tipo?: 'imagem' | 'audio' | 'pdf' | 'documento'
      }
      if (!res.ok || !json.ok || !json.media_url) {
        toast.error(json.error || 'Erro ao enviar arquivo.')
        return
      }
      const { error } = await dbAny()
        .from('quick_funnel_items')
        .insert({
          tenant_id: tenantId,
          funnel_id: funnel.id,
          tipo:
            json.tipo ||
            (file.type.startsWith('audio/')
              ? 'audio'
              : file.type === 'application/pdf'
                ? 'pdf'
                : file.type.startsWith('image/')
                  ? 'imagem'
                  : 'documento'),
          conteudo: json.file_name || null,
          media_url: json.media_url,
          media_mimetype: json.media_mimetype || file.type,
          file_name: json.file_name || file.name,
          delay_ms: 900,
          ordem: funnel.items.length,
        })
      if (error) throw error
      toast.success(
        json.tipo === 'audio'
          ? 'Áudio gravado adicionado ao funil!'
          : json.tipo === 'pdf' || json.tipo === 'documento'
            ? 'Documento adicionado ao funil!'
            : 'Imagem adicionada ao funil!'
      )
      await loadFunnels()
      onChanged?.()
    } catch {
      toast.error('Erro ao anexar mídia ao funil.')
    } finally {
      setUploadingForFunnel(null)
    }
  }

  const startRecording = async (funnel: QuickFunnel) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' })
        const ext = (mr.mimeType || '').includes('ogg') ? 'ogg' : 'webm'
        const file = new File([blob], `funil-audio-${Date.now()}.${ext}`, { type: blob.type })
        setRecordingForFunnel(null)
        void uploadAndAttachMedia(funnel, file)
      }
      recorderRef.current = mr
      mr.start()
      setRecordingForFunnel(funnel.id)
    } catch {
      toast.error('Não foi possível acessar o microfone.')
    }
  }

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop()
    }
  }

  const handleDeleteItem = async (itemId: string) => {
    if (!tenantId) return
    await dbAny().from('quick_funnel_items').delete().eq('id', itemId).eq('tenant_id', tenantId)
    await loadFunnels()
    onChanged?.()
  }

  return (
    <div className={compact ? 'space-y-4' : 'space-y-4 pt-6 border-t border-[var(--crm-border)]'}>
      {!compact && (
        <div>
          <h2 className="text-[18px] font-semibold text-[var(--crm-text)]">
            Funis de Disparo Rápido (Texto, Imagem, PDF e Áudio)
          </h2>
          <p className="text-[13px] text-[var(--crm-text-muted)]">
            Monte sequências prontas com emoji, cor, descrição, imagens, PDFs/documentos e áudios pré-gravados (enviados como gravados na hora). Dispare em 1 clique no Inbox ou deixe a IA usar durante a qualificação.
          </p>
        </div>
      )}

      <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3">
        <form onSubmit={handleCreateFunnel} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={newEmoji}
            onChange={(e) => setNewEmoji(e.target.value.slice(0, 4))}
            placeholder="🚀"
            className="w-12 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-center text-[15px]"
            title="Emoji do funil"
          />
          <input
            type="color"
            value={newColor}
            onChange={(e) => setNewColor(e.target.value)}
            className="w-9 h-9 rounded-lg border border-[var(--crm-border)] cursor-pointer"
            title="Cor do funil"
          />
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nome do funil (ex.: Apresentação, Oferta, Prova social...)"
            className="flex-1 min-w-[200px] h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13px] text-[var(--crm-text)]"
          />
          <FintechButton type="submit" size="sm" disabled={creating}>
            <Plus className="w-3.5 h-3.5" />
            Criar funil
          </FintechButton>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--crm-border)]/70">
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--crm-text-muted)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--crm-accent)]" />
            Pré-funis prontos (só editar e salvar):
          </span>
          {PRE_FUNNELS.map((preset) => (
            <button
              key={preset.nome}
              type="button"
              disabled={creating}
              onClick={() => void handleInstallPreset(preset)}
              className="px-2.5 py-1 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[11.5px] font-medium text-[var(--crm-text)] cursor-pointer disabled:opacity-50"
            >
              {preset.emoji} {preset.nome}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-24 rounded-xl crm-skeleton" />
      ) : funnels.length === 0 ? (
        <FintechCard className="p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
          Nenhum funil criado ainda. Clique em um pré-funil acima ou crie o seu do zero.
        </FintechCard>
      ) : (
        <div className="space-y-4">
          {funnels.map((funnel) => (
            <FintechCard key={funnel.id} className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-1 min-w-[240px]">
                  <input
                    type="text"
                    value={funnel.emoji}
                    onChange={(e) => void handleUpdateFunnel(funnel.id, { emoji: e.target.value.slice(0, 4) })}
                    className="w-10 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-center text-[16px]"
                  />
                  <input
                    type="color"
                    value={funnel.cor}
                    onChange={(e) => void handleUpdateFunnel(funnel.id, { cor: e.target.value })}
                    className="w-9 h-9 rounded-lg border border-[var(--crm-border)] cursor-pointer"
                  />
                  <div className="flex-1 space-y-1">
                    <input
                      type="text"
                      value={nameDrafts[funnel.id] ?? funnel.nome}
                      onChange={(e) =>
                        setNameDrafts((prev) => ({ ...prev, [funnel.id]: e.target.value }))
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-[var(--crm-border)]/60 focus:border-[var(--crm-border-strong)] bg-[var(--crm-surface-2)]/40 text-[15px] font-semibold text-[var(--crm-text)]"
                    />
                    <input
                      type="text"
                      value={descDrafts[funnel.id] ?? funnel.descricao ?? ''}
                      onChange={(e) =>
                        setDescDrafts((prev) => ({ ...prev, [funnel.id]: e.target.value }))
                      }
                      placeholder="Descrição curta (ex.: Envie após o lead perguntar como funciona)"
                      className="w-full h-7 px-2.5 rounded-lg border border-transparent hover:border-[var(--crm-border)] focus:border-[var(--crm-border-strong)] bg-transparent text-[12px] text-[var(--crm-text-muted)]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-[12px] text-[var(--crm-text-muted)]">
                    <span>IA pode enviar</span>
                    <ToggleSwitch
                      checked={funnel.ai_enabled}
                      onChange={(next) => void handleUpdateFunnel(funnel.id, { ai_enabled: next })}
                      label="Permitir que a IA envie este funil"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFunnel(funnel.id)}
                    className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--crm-danger)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                    title="Excluir funil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {funnel.ai_enabled && (
                <input
                  type="text"
                  value={hintDrafts[funnel.id] ?? funnel.ai_trigger_hint ?? ''}
                  onChange={(e) =>
                    setHintDrafts((prev) => ({ ...prev, [funnel.id]: e.target.value }))
                  }
                  placeholder="Quando a IA deve enviar? Ex.: quando o lead pedir preços, vídeo ou depoimentos"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/5 text-[12.5px] text-[var(--crm-text)]"
                />
              )}

              {/* Ordered sequence items */}
              <div className="space-y-2">
                {funnel.items.length > 0 && (
                  <p className="text-[11px] font-medium text-[var(--crm-text-subtle)] uppercase tracking-wide">
                    Ordem de envio (use as setas para mudar do 1º ao último)
                  </p>
                )}
                {funnel.items.map((it, idx) => (
                  <div
                    key={it.id}
                    className="flex items-center gap-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 px-3 py-2 text-[12.5px]"
                  >
                    <span className="text-[11px] font-bold text-[var(--crm-text-subtle)] w-5 shrink-0 tabular-nums">
                      {idx + 1}º
                    </span>
                    <div className="flex flex-col shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveItem(funnel, idx, -1)}
                        className="p-0.5 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] disabled:opacity-25 cursor-pointer"
                        title="Mover para cima"
                        aria-label="Mover para cima"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === funnel.items.length - 1}
                        onClick={() => void handleMoveItem(funnel, idx, 1)}
                        className="p-0.5 text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] disabled:opacity-25 cursor-pointer"
                        title="Mover para baixo"
                        aria-label="Mover para baixo"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                    {it.tipo === 'texto' && <Type className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                    {it.tipo === 'imagem' && <ImageIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                    {it.tipo === 'audio' && <Mic className="w-3.5 h-3.5 text-purple-500 shrink-0" />}
                    {(it.tipo === 'pdf' || it.tipo === 'documento') && (
                      <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    {it.tipo === 'texto' ? (
                      <input
                        type="text"
                        value={itemTextDrafts[it.id] ?? it.conteudo ?? ''}
                        onChange={(e) =>
                          setItemTextDrafts((prev) => ({ ...prev, [it.id]: e.target.value }))
                        }
                        className="flex-1 min-w-0 h-7 px-2 rounded border border-transparent hover:border-[var(--crm-border)] focus:border-[var(--crm-border-strong)] bg-transparent text-[12.5px] text-[var(--crm-text)]"
                      />
                    ) : (
                      <span className="flex-1 truncate text-[var(--crm-text)]">
                        {it.tipo === 'audio'
                          ? `Áudio pré-gravado (${it.file_name || 'PTT'})`
                          : it.tipo === 'pdf' || it.tipo === 'documento'
                            ? `Documento (${it.file_name || it.tipo.toUpperCase()})`
                            : `Imagem (${it.file_name || 'foto'})`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem(it.id)}
                      className="text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger)] cursor-pointer shrink-0"
                      title="Remover item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add item controls */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={draftTexts[funnel.id] || ''}
                  onChange={(e) => setDraftTexts((prev) => ({ ...prev, [funnel.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleAddTextItem(funnel)
                    }
                  }}
                  placeholder="Digite uma mensagem de texto (use {nome})..."
                  className="flex-1 min-w-[200px] h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[12.5px] text-[var(--crm-text)]"
                />
                <FintechButton variant="secondary" size="sm" onClick={() => void handleAddTextItem(funnel)}>
                  + Texto
                </FintechButton>
                <label className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--crm-surface-3)]">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{uploadingForFunnel === funnel.id ? 'Enviando...' : 'Imagem'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void uploadAndAttachMedia(funnel, f)
                      e.target.value = ''
                    }}
                  />
                </label>
                <label className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[12px] font-medium text-[var(--crm-text)] inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--crm-surface-3)]">
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF / Doc</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void uploadAndAttachMedia(funnel, f)
                      e.target.value = ''
                    }}
                  />
                </label>
                {recordingForFunnel === funnel.id ? (
                  <FintechButton variant="dangerOutline" size="sm" onClick={stopRecording}>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Parar áudio
                  </FintechButton>
                ) : (
                  <FintechButton
                    variant="secondary"
                    size="sm"
                    onClick={() => void startRecording(funnel)}
                    disabled={Boolean(recordingForFunnel) || uploadingForFunnel === funnel.id}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    Gravar áudio
                  </FintechButton>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--crm-border)]">
                <FintechButton
                  type="button"
                  variant="contrast"
                  size="sm"
                  disabled={savingId === funnel.id}
                  onClick={() => void handleSaveFunnel(funnel)}
                >
                  {savingId === funnel.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Salvar funil
                </FintechButton>
              </div>
            </FintechCard>
          ))}
        </div>
      )}
    </div>
  )
}
