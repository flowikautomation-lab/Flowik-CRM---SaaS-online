import { useCallback, useEffect, useRef, useState } from 'react'
import { FileText, Image as ImageIcon, Loader2, Mic, Plus, Square, Trash2, Type } from 'lucide-react'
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
      setFunnels(fRows.map((f) => ({ ...f, items: byFunnel.get(f.id) || [] })))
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

  const handleUpdateFunnel = async (id: string, patch: Partial<QuickFunnel>) => {
    if (!tenantId) return
    setSavingId(id)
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
    } finally {
      setSavingId(null)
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
        delay_ms: 800,
        ordem: funnel.items.length,
      })
    if (error) {
      toast.error('Erro ao adicionar mensagem.')
      return
    }
    setDraftTexts((prev) => ({ ...prev, [funnel.id]: '' }))
    await loadFunnels()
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
          tipo: json.tipo || (file.type.startsWith('audio/') ? 'audio' : file.type === 'application/pdf' ? 'pdf' : file.type.startsWith('image/') ? 'imagem' : 'documento'),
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

      <form
        onSubmit={handleCreateFunnel}
        className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 flex flex-wrap items-center gap-2.5"
      >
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
          placeholder="Nome do funil (ex.: Apresentação, Preço, Prova social...)"
          className="flex-1 min-w-[200px] h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 text-[13px] text-[var(--crm-text)]"
        />
        <FintechButton type="submit" size="sm" disabled={creating}>
          <Plus className="w-3.5 h-3.5" />
          Criar funil
        </FintechButton>
      </form>

      {loading ? (
        <div className="h-24 rounded-xl crm-skeleton" />
      ) : funnels.length === 0 ? (
        <FintechCard className="p-6 text-center text-[13px] text-[var(--crm-text-muted)]">
          Nenhum funil de disparo rápido criado ainda. Crie o primeiro acima para usar no Inbox e com a IA.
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
                      defaultValue={funnel.nome}
                      onBlur={(e) => {
                        const v = e.target.value.trim()
                        if (v && v !== funnel.nome) void handleUpdateFunnel(funnel.id, { nome: v })
                      }}
                      className="w-full h-8 px-2.5 rounded-lg border border-transparent hover:border-[var(--crm-border)] focus:border-[var(--crm-border-strong)] bg-transparent text-[15px] font-semibold text-[var(--crm-text)]"
                    />
                    <input
                      type="text"
                      defaultValue={funnel.descricao || ''}
                      placeholder="Descrição curta (ex.: Envie após o lead perguntar como funciona)"
                      onBlur={(e) =>
                        void handleUpdateFunnel(funnel.id, { descricao: e.target.value.trim() || null })
                      }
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
                  {savingId === funnel.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--crm-text-muted)]" />}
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
                  defaultValue={funnel.ai_trigger_hint || ''}
                  placeholder="Quando a IA deve enviar? Ex.: quando o lead pedir preços, vídeo ou depoimentos"
                  onBlur={(e) =>
                    void handleUpdateFunnel(funnel.id, { ai_trigger_hint: e.target.value.trim() || null })
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-accent)]/30 bg-[var(--crm-accent)]/5 text-[12.5px] text-[var(--crm-text)]"
                />
              )}

              {/* Items list */}
              <div className="space-y-2">
                {funnel.items.map((it, idx) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 px-3 py-2 text-[12.5px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-bold text-[var(--crm-text-subtle)] w-4">{idx + 1}.</span>
                      {it.tipo === 'texto' && <Type className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
                      {it.tipo === 'imagem' && <ImageIcon className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
                      {it.tipo === 'audio' && <Mic className="w-3.5 h-3.5 text-purple-500 shrink-0" />}
                      {(it.tipo === 'pdf' || it.tipo === 'documento') && <FileText className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                      <span className="truncate text-[var(--crm-text)]">
                        {it.tipo === 'texto'
                          ? it.conteudo
                          : it.tipo === 'audio'
                            ? `Áudio pré-gravado (${it.file_name || 'PTT'})`
                            : it.tipo === 'pdf' || it.tipo === 'documento'
                              ? `Documento (${it.file_name || it.tipo.toUpperCase()})`
                              : `Imagem (${it.file_name || 'foto'})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteItem(it.id)}
                      className="text-[var(--crm-text-subtle)] hover:text-[var(--crm-danger)] cursor-pointer shrink-0"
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
                  placeholder="Digite uma mensagem de texto (use {nome}) e clique em + Texto"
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
            </FintechCard>
          ))}
        </div>
      )}
    </div>
  )
}
