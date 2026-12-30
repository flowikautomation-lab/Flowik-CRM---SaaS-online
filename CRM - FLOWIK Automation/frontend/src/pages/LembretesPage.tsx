import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Bot,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Plus,
  Search,
  Send,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import { useAuth } from '@/contexts/AuthContext'
import { useTheme } from '@/contexts/ThemeContext'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'

// New table added in migration 202612230001 not yet in generated database.ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

export type ReminderColor = 'amarelo' | 'azul' | 'verde' | 'rosa' | 'roxo' | 'laranja'
export type ReminderTipo = 'reuniao' | 'remarcacao' | 'cancelamento' | 'followup' | 'aniversario' | 'geral'
export type ReminderOrigem = 'manual' | 'ia' | 'sistema'

interface BirthdayContactRow {
  id: string
  nome: string | null
  telefone: string | null
  data_nascimento: string | null
}

interface BirthdayRuleRow {
  id: string
  tenant_id: string
  organization_id: string | null
  nome: string
  ativo: boolean
  tom_de_voz: string
  mensagem_template: string | null
  cupom_oferta: string | null
  canal_aniversario: 'whatsapp' | 'instagram' | 'facebook'
  horario_envio: string
}

function getDaysUntilBirthday(dateStr: string | null): number | null {
  if (!dateStr) return null
  const parts = dateStr.split('-')
  if (parts.length !== 3) return null
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (!month || !day) return null
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let next = new Date(now.getFullYear(), month - 1, day)
  if (next.getTime() < today.getTime()) {
    next = new Date(now.getFullYear() + 1, month - 1, day)
  }
  return Math.round((next.getTime() - today.getTime()) / 86_400_000)
}

export interface ReminderRow {
  id: string
  tenant_id: string
  contact_id: string | null
  appointment_id: string | null
  titulo: string
  conteudo: string | null
  cor: ReminderColor
  lembrar_em: string | null
  origem: ReminderOrigem
  tipo: ReminderTipo
  concluido: boolean
  criado_em: string
}

const COLOR_STYLES: Record<
  ReminderColor,
  { label: string; swatch: string; lightBg: string; lightBorder: string; darkBg: string; darkBorder: string; accent: string }
> = {
  amarelo: {
    label: 'Amarelo',
    swatch: '#FACC15',
    lightBg: '#FEF9C3',
    lightBorder: '#FDE047',
    darkBg: 'rgba(250, 204, 21, 0.14)',
    darkBorder: 'rgba(250, 204, 21, 0.35)',
    accent: '#CA8A04',
  },
  azul: {
    label: 'Azul',
    swatch: '#3B82F6',
    lightBg: '#DBEAFE',
    lightBorder: '#93C5FD',
    darkBg: 'rgba(59, 130, 246, 0.15)',
    darkBorder: 'rgba(59, 130, 246, 0.38)',
    accent: '#2563EB',
  },
  verde: {
    label: 'Verde',
    swatch: '#10B981',
    lightBg: '#D1FAE5',
    lightBorder: '#6EE7B7',
    darkBg: 'rgba(16, 185, 129, 0.14)',
    darkBorder: 'rgba(16, 185, 129, 0.35)',
    accent: '#059669',
  },
  rosa: {
    label: 'Rosa',
    swatch: '#F43F5E',
    lightBg: '#FFE4E6',
    lightBorder: '#FDA4AF',
    darkBg: 'rgba(244, 63, 94, 0.15)',
    darkBorder: 'rgba(244, 63, 94, 0.38)',
    accent: '#E11D48',
  },
  roxo: {
    label: 'Roxo',
    swatch: '#8B5CF6',
    lightBg: '#EDE9FE',
    lightBorder: '#C4B5FD',
    darkBg: 'rgba(139, 92, 246, 0.15)',
    darkBorder: 'rgba(139, 92, 246, 0.38)',
    accent: '#7C3AED',
  },
  laranja: {
    label: 'Laranja',
    swatch: '#F97316',
    lightBg: '#FFEDD5',
    lightBorder: '#FDBA74',
    darkBg: 'rgba(249, 115, 22, 0.15)',
    darkBorder: 'rgba(249, 115, 22, 0.38)',
    accent: '#EA580C',
  },
}

const TIPO_LABELS: Record<ReminderTipo, string> = {
  reuniao: 'Reunião',
  remarcacao: 'Remarcação',
  cancelamento: 'Cancelamento',
  followup: 'FollowUp',
  aniversario: 'Aniversário',
  geral: 'Nota',
}

type FilterKey = 'todos' | 'pendentes' | 'concluidos' | 'reuniao' | 'aniversario' | 'automaticos'
type PageTabKey = 'lembretes' | 'aniversariantes'

const EMPTY_FORM = {
  titulo: '',
  conteudo: '',
  cor: 'amarelo' as ReminderColor,
  tipo: 'geral' as ReminderTipo,
  lembrar_em: '',
}

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function LembretesPage() {
  const { currentTenant } = useTenant()
  const { user } = useAuth()
  const { theme } = useTheme()
  const queryClient = useQueryClient()
  const tenantId = currentTenant?.id

  const [activeTab, setActiveTab] = useState<PageTabKey>('lembretes')
  const [filter, setFilter] = useState<FilterKey>('todos')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ReminderRow | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [dispatchingBirthdays, setDispatchingBirthdays] = useState(false)
  const [bRuleModalOpen, setBRuleModalOpen] = useState(false)
  const [editingBRule, setEditingBRule] = useState<BirthdayRuleRow | null>(null)
  const [bRuleNome, setBRuleNome] = useState('')
  const [bRuleCanal, setBRuleCanal] = useState<'whatsapp' | 'instagram' | 'facebook'>('whatsapp')
  const [bRuleHorario, setBRuleHorario] = useState('09:00')
  const [bRuleTom, setBRuleTom] = useState('Amigável e caloroso')
  const [bRuleCupom, setBRuleCupom] = useState('')
  const [bRuleTemplate, setBRuleTemplate] = useState(
    'Feliz aniversário, {nome}! Desejamos um dia incrível e preparamos o cupom {cupom} para você.'
  )
  const [savingBRule, setSavingBRule] = useState(false)

  const remindersQuery = useQuery<ReminderRow[]>({
    queryKey: ['reminders', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('reminders')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('concluido', { ascending: true })
        .order('lembrar_em', { ascending: true, nullsFirst: false })
        .order('criado_em', { ascending: false })
      if (error) throw error
      return (data || []) as ReminderRow[]
    },
  })

  // Realtime sync for automatic reminders from meetings or AI agents
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`reminders-${tenantId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reminders', filter: `tenant_id=eq.${tenantId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId, queryClient])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!tenantId) throw new Error('Workspace não encontrado.')
      if (!form.titulo.trim()) throw new Error('Informe um título para o lembrete.')
      const payload = {
        titulo: form.titulo.trim(),
        conteudo: form.conteudo.trim() || null,
        cor: form.cor,
        tipo: form.tipo,
        lembrar_em: form.lembrar_em ? new Date(form.lembrar_em).toISOString() : null,
      }
      if (editing) {
        const { error } = await db
          .from('reminders')
          .update(payload)
          .eq('id', editing.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
      } else {
        const { error } = await db.from('reminders').insert({
          ...payload,
          tenant_id: tenantId,
          origem: 'manual',
          criado_por: user?.id ?? null,
        })
        if (error) throw error
      }
    },
    onSuccess: () => {
      toast.success(editing ? 'Lembrete atualizado!' : 'Lembrete criado!')
      setModalOpen(false)
      setEditing(null)
      setForm(EMPTY_FORM)
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Não foi possível salvar o lembrete.')
    },
  })

  const toggleDoneMutation = useMutation({
    mutationFn: async (item: ReminderRow) => {
      if (!tenantId) return
      const { error } = await db
        .from('reminders')
        .update({ concluido: !item.concluido })
        .eq('id', item.id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao atualizar lembrete.'),
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!tenantId) return
      const { error } = await db
        .from('reminders')
        .delete()
        .eq('id', id)
        .eq('tenant_id', tenantId)
      if (error) throw error
    },
    onSuccess: () => {
      toast.success('Lembrete excluído.')
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao excluir lembrete.'),
  })

  const birthdayContactsQuery = useQuery<BirthdayContactRow[]>({
    queryKey: ['birthday-contacts', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('contacts')
        .select('id, nome, telefone, data_nascimento')
        .eq('tenant_id', tenantId)
        .order('ultima_msg_em', { ascending: false, nullsFirst: false })
        .limit(60)
      if (error) throw error
      return (data || []) as BirthdayContactRow[]
    },
  })

  const birthdayRulesQuery = useQuery<BirthdayRuleRow[]>({
    queryKey: ['birthday-rules', tenantId],
    enabled: Boolean(tenantId),
    queryFn: async () => {
      if (!tenantId) return []
      const { data, error } = await db
        .from('social_automation_rules')
        .select('id, tenant_id, organization_id, nome, ativo, tom_de_voz, mensagem_template, cupom_oferta, canal_aniversario, horario_envio')
        .eq('tenant_id', tenantId)
        .eq('tipo', 'birthday_reminder')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data || []) as BirthdayRuleRow[]
    },
  })

  const handleSaveBirthdayDate = async (contactId: string, birthDate: string) => {
    if (!tenantId) return
    const { error } = await db
      .from('contacts')
      .update({ data_nascimento: birthDate || null })
      .eq('id', contactId)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao salvar data de nascimento.')
      return
    }
    toast.success('Data de aniversário salva!')
    void queryClient.invalidateQueries({ queryKey: ['birthday-contacts', tenantId] })
  }

  const handleCreateBirthdayReminderCard = async (contact: BirthdayContactRow) => {
    if (!tenantId) return
    const { error } = await db.from('reminders').insert({
      tenant_id: tenantId,
      contact_id: contact.id,
      titulo: `🎂 Aniversário: ${contact.nome || 'Contato'}`,
      conteudo: `Lembrete de aniversário para ${contact.nome || 'contato'}${contact.telefone ? ` (${contact.telefone})` : ''}.`,
      cor: 'rosa',
      tipo: 'aniversario',
      origem: 'manual',
      criado_por: user?.id ?? null,
      lembrar_em: new Date().toISOString(),
    })
    if (error) {
      toast.error('Erro ao criar lembrete de aniversário.')
      return
    }
    toast.success('Lembrete de aniversário adicionado!')
    void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
  }

  const handleDispatchBirthdays = async () => {
    if (!tenantId) return
    setDispatchingBirthdays(true)
    try {
      const res = await fetch('/api/social/birthday-dispatch', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenant_id: tenantId }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        checked?: number
        sent?: number
        skipped?: number
        error?: string
      }
      if (!res.ok || !json.ok) throw new Error(json.error || 'Erro ao disparar aniversariantes.')
      toast.success(
        `Aniversariantes verificados: ${json.checked || 0} | Enviados: ${json.sent || 0} | Ignorados: ${json.skipped || 0}.`
      )
      void queryClient.invalidateQueries({ queryKey: ['reminders', tenantId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao disparar aniversariantes.')
    } finally {
      setDispatchingBirthdays(false)
    }
  }

  const openNewBirthdayRule = () => {
    setEditingBRule(null)
    setBRuleNome('')
    setBRuleCanal('whatsapp')
    setBRuleHorario('09:00')
    setBRuleTom('Amigável e caloroso')
    setBRuleCupom('')
    setBRuleTemplate('Feliz aniversário, {nome}! Desejamos um dia incrível e preparamos o cupom {cupom} para você.')
    setBRuleModalOpen(true)
  }

  const openEditBirthdayRule = (rule: BirthdayRuleRow) => {
    setEditingBRule(rule)
    setBRuleNome(rule.nome)
    setBRuleCanal(rule.canal_aniversario || 'whatsapp')
    setBRuleHorario(rule.horario_envio || '09:00')
    setBRuleTom(rule.tom_de_voz || 'Amigável e caloroso')
    setBRuleCupom(rule.cupom_oferta || '')
    setBRuleTemplate(rule.mensagem_template || '')
    setBRuleModalOpen(true)
  }

  const handleSaveBirthdayRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId || !bRuleNome.trim()) {
      toast.error('Informe o nome da regra de aniversário.')
      return
    }
    setSavingBRule(true)
    try {
      const payload = {
        tenant_id: tenantId,
        organization_id: currentTenant?.organization_id || null,
        nome: bRuleNome.trim(),
        plataforma: bRuleCanal,
        tipo: 'birthday_reminder',
        canal_aniversario: bRuleCanal,
        horario_envio: bRuleHorario || '09:00',
        tom_de_voz: bRuleTom.trim() || 'Amigável e caloroso',
        cupom_oferta: bRuleCupom.trim() || null,
        mensagem_template: bRuleTemplate.trim() || null,
      }
      if (editingBRule) {
        const { error } = await db
          .from('social_automation_rules')
          .update(payload)
          .eq('id', editingBRule.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
        toast.success('Regra atualizada!')
      } else {
        const { error } = await db
          .from('social_automation_rules')
          .insert({ ...payload, ativo: true })
        if (error) throw error
        toast.success('Regra criada!')
      }
      setBRuleModalOpen(false)
      void queryClient.invalidateQueries({ queryKey: ['birthday-rules', tenantId] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar regra.')
    } finally {
      setSavingBRule(false)
    }
  }

  const handleToggleBirthdayRule = async (rule: BirthdayRuleRow, next: boolean) => {
    if (!tenantId) return
    const { error } = await db
      .from('social_automation_rules')
      .update({ ativo: next })
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao atualizar regra.')
      return
    }
    void queryClient.invalidateQueries({ queryKey: ['birthday-rules', tenantId] })
  }

  const handleDeleteBirthdayRule = async (rule: BirthdayRuleRow) => {
    if (!tenantId || !window.confirm(`Excluir a regra "${rule.nome}"?`)) return
    const { error } = await db
      .from('social_automation_rules')
      .delete()
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao excluir regra.')
      return
    }
    toast.success('Regra excluída.')
    void queryClient.invalidateQueries({ queryKey: ['birthday-rules', tenantId] })
  }

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setModalOpen(true)
  }

  const openEdit = (item: ReminderRow) => {
    setEditing(item)
    setForm({
      titulo: item.titulo,
      conteudo: item.conteudo || '',
      cor: item.cor || 'amarelo',
      tipo: item.tipo || 'geral',
      lembrar_em: toLocalDateTimeInput(item.lembrar_em),
    })
    setModalOpen(true)
  }

  const items = remindersQuery.data || []

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (filter === 'pendentes' && item.concluido) return false
      if (filter === 'concluidos' && !item.concluido) return false
      if (
        filter === 'reuniao' &&
        item.tipo !== 'reuniao' &&
        item.tipo !== 'remarcacao' &&
        item.tipo !== 'cancelamento'
      ) {
        return false
      }
      if (filter === 'aniversario' && item.tipo !== 'aniversario') return false
      if (filter === 'automaticos' && item.origem === 'manual') return false
      if (q) {
        const hay = `${item.titulo} ${item.conteudo || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [items, filter, search])

  const counts = useMemo(() => {
    const pendentes = items.filter((i) => !i.concluido).length
    const concluidos = items.filter((i) => i.concluido).length
    const automaticos = items.filter((i) => i.origem !== 'manual').length
    return { total: items.length, pendentes, concluidos, automaticos }
  }, [items])

  const filterTabs: Array<{ key: FilterKey; label: string }> = [
    { key: 'todos', label: `Todos (${counts.total})` },
    { key: 'pendentes', label: `Pendentes (${counts.pendentes})` },
    { key: 'concluidos', label: `Concluídos (${counts.concluidos})` },
    { key: 'reuniao', label: 'Reuniões' },
    { key: 'aniversario', label: 'Aniversários' },
    { key: 'automaticos', label: `IA / Automáticos (${counts.automaticos})` },
  ]

  const birthdayContacts = birthdayContactsQuery.data || []
  const birthdayRules = birthdayRulesQuery.data || []
  const upcomingBirthdays = useMemo(
    () =>
      birthdayContacts
        .map((c) => ({ contact: c, days: getDaysUntilBirthday(c.data_nascimento) }))
        .filter((x): x is { contact: BirthdayContactRow; days: number } => x.days !== null && x.days <= 30)
        .sort((a, b) => a.days - b.days),
    [birthdayContacts]
  )

  return (
    <div className="p-5 sm:p-8 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Lembretes"
        subtitle="Post-its rápidos, alertas automáticos da agenda e subpágina de aniversariantes"
        actions={
          activeTab === 'aniversariantes' ? (
            <div className="flex flex-wrap items-center gap-2">
              <FintechButton variant="secondary" onClick={openNewBirthdayRule}>
                <Plus className="w-4 h-4" />
                <span>Nova regra</span>
              </FintechButton>
              <FintechButton
                variant="contrast"
                loading={dispatchingBirthdays}
                onClick={() => void handleDispatchBirthdays()}
              >
                <Send className="w-4 h-4" />
                <span>Disparar aniversariantes de hoje</span>
              </FintechButton>
            </div>
          ) : (
            <FintechButton variant="contrast" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              <span>Novo lembrete</span>
            </FintechButton>
          )
        }
      />

      <UnderlineTabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as PageTabKey)}
        tabs={[
          { id: 'lembretes', label: 'Lembretes', count: counts.pendentes },
          { id: 'aniversariantes', label: 'Aniversariantes', count: upcomingBirthdays.length },
        ]}
      />

      {activeTab === 'aniversariantes' ? (
        <div className="space-y-6">
          {/* Upcoming Birthdays Alert Cards */}
          <FintechCard className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)] flex items-center gap-2">
                  <Cake className="w-4 h-4 text-[#E11D48]" />
                  Próximos aniversariantes (30 dias)
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  No dia do aniversário, o sistema também gera um card automático na aba Lembretes.
                </p>
              </div>
              <StatusBadge tone={upcomingBirthdays.some((u) => u.days === 0) ? 'success' : 'neutral'}>
                {upcomingBirthdays.filter((u) => u.days === 0).length} hoje
              </StatusBadge>
            </div>
            {upcomingBirthdays.length === 0 ? (
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Nenhum contato faz aniversário nos próximos 30 dias. Preencha as datas abaixo para ativar os alertas.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {upcomingBirthdays.map(({ contact, days }) => (
                  <div
                    key={contact.id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      days === 0
                        ? 'border-[#FDA4AF] bg-[#FFE4E6]/50 dark:bg-[#F43F5E]/15'
                        : 'border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[var(--crm-text)] truncate">
                        {contact.nome || 'Sem nome'}
                      </p>
                      <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                        {days === 0 ? 'Hoje!' : `Em ${days} dia(s)`} · {contact.data_nascimento}
                      </p>
                    </div>
                    <FintechButton
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCreateBirthdayReminderCard(contact)}
                    >
                      Criar lembrete
                    </FintechButton>
                  </div>
                ))}
              </div>
            )}
          </FintechCard>

          {/* Birthday Automation Rules */}
          <FintechCard className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Regras de felicitação automática
                </h2>
                <p className="text-[12px] text-[var(--crm-text-muted)]">
                  Configure canal, horário sugerido, cupom e mensagem de aniversário.
                </p>
              </div>
              <FintechButton variant="secondary" size="sm" onClick={openNewBirthdayRule}>
                <Plus className="w-3.5 h-3.5" />
                Criar regra
              </FintechButton>
            </div>
            {birthdayRules.length === 0 ? (
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Nenhuma regra de aniversário configurada ainda.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {birthdayRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/50 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[14px] font-semibold text-[var(--crm-text)]">{rule.nome}</p>
                        <p className="text-[12px] text-[var(--crm-text-muted)]">
                          Canal: {rule.canal_aniversario} · {rule.horario_envio}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={rule.ativo}
                        onChange={(v) => void handleToggleBirthdayRule(rule, v)}
                        label={`Ativar regra ${rule.nome}`}
                      />
                    </div>
                    {rule.cupom_oferta && (
                      <p className="text-[12px] text-[var(--crm-success-text)]">
                        Cupom: <span className="font-mono font-semibold">{rule.cupom_oferta}</span>
                      </p>
                    )}
                    {rule.mensagem_template && (
                      <p className="text-[12px] text-[var(--crm-text-muted)] line-clamp-2">
                        {rule.mensagem_template}
                      </p>
                    )}
                    <div className="flex justify-end gap-2 pt-1">
                      <FintechButton variant="secondary" size="sm" onClick={() => openEditBirthdayRule(rule)}>
                        Editar
                      </FintechButton>
                      <FintechButton
                        variant="dangerOutline"
                        size="sm"
                        onClick={() => void handleDeleteBirthdayRule(rule)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </FintechButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </FintechCard>

          {/* Contacts Birth Date Table */}
          <FintechCard className="space-y-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Datas de aniversário dos contatos
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Edite a data de nascimento para que o sistema avise você em Lembretes e envie mensagens no dia certo.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--crm-border)] text-[11px] uppercase tracking-wider text-[var(--crm-text-subtle)]">
                    <th className="py-2 pr-3 font-medium">Contato</th>
                    <th className="py-2 px-3 font-medium">Telefone</th>
                    <th className="py-2 pl-3 font-medium text-right">Data de aniversário</th>
                  </tr>
                </thead>
                <tbody>
                  {birthdayContacts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-6 text-center text-[var(--crm-text-muted)]">
                        Nenhum contato encontrado neste workspace.
                      </td>
                    </tr>
                  ) : (
                    birthdayContacts.map((c) => (
                      <tr key={c.id} className="border-b border-[var(--crm-border)]/60">
                        <td className="py-2 pr-3 font-medium text-[var(--crm-text)]">
                          {c.nome || 'Sem nome'}
                        </td>
                        <td className="py-2 px-3 text-[var(--crm-text-muted)]">{c.telefone || '—'}</td>
                        <td className="py-2 pl-3 text-right">
                          <input
                            type="date"
                            defaultValue={c.data_nascimento || ''}
                            onBlur={(e) => {
                              if (e.target.value !== (c.data_nascimento || '')) {
                                void handleSaveBirthdayDate(c.id, e.target.value)
                              }
                            }}
                            className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-2.5 py-1 text-[12px] text-[var(--crm-text)]"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </FintechCard>
        </div>
      ) : (
      <>

      {/* Summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total de notas', value: counts.total, icon: StickyNote, tone: 'text-[var(--crm-accent)]' },
          { label: 'Pendentes', value: counts.pendentes, icon: Clock, tone: 'text-[var(--crm-warning)]' },
          { label: 'Concluídos', value: counts.concluidos, icon: CheckCircle2, tone: 'text-[var(--crm-success)]' },
          { label: 'Criados pela IA', value: counts.automaticos, icon: Bot, tone: 'text-[var(--crm-purple)]' },
        ].map((kpi) => {
          const Icon = kpi.icon
          return (
            <FintechCard key={kpi.label} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[12px] text-[var(--crm-text-muted)]">{kpi.label}</p>
                <p className="text-[22px] font-semibold tabular-nums text-[var(--crm-text)] mt-0.5">
                  {kpi.value}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center shrink-0">
                <Icon className={`w-4.5 h-4.5 ${kpi.tone}`} />
              </div>
            </FintechCard>
          )
        })}
      </div>

      {/* Filters & search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = filter === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--crm-primary-pill)] text-[var(--crm-primary-pill-fg)] border-transparent'
                    : 'bg-[var(--crm-surface)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar lembretes..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--crm-surface)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
          />
        </div>
      </div>

      {/* Error banner */}
      {remindersQuery.isError && (
        <FintechCard className="p-4 border-[var(--crm-warning-border)] bg-[var(--crm-warning-soft)] text-[13px] text-[var(--crm-warning-text)]">
          Não foi possível carregar os lembretes agora. Verifique se a migration mais recente foi aplicada no Supabase.
        </FintechCard>
      )}

      {/* Post-it grid */}
      {remindersQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl crm-skeleton border border-[var(--crm-border)]" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <FintechCard className="py-14 px-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center mx-auto text-[var(--crm-text-muted)]">
            <StickyNote className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Nenhum lembrete por aqui
            </h3>
            <p className="text-[13px] text-[var(--crm-text-muted)] max-w-md mx-auto">
              Crie um post-it manual ou agende uma reunião na Agenda para que os cards automáticos apareçam aqui.
            </p>
          </div>
          <FintechButton variant="contrast" onClick={openCreate}>
            <Plus className="w-4 h-4" />
            <span>Criar primeiro lembrete</span>
          </FintechButton>
        </FintechCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredItems.map((item) => {
            const style = COLOR_STYLES[item.cor] || COLOR_STYLES.amarelo
            const isDark = theme === 'dark'
            return (
              <div
                key={item.id}
                style={{
                  backgroundColor: isDark ? style.darkBg : style.lightBg,
                  borderColor: isDark ? style.darkBorder : style.lightBorder,
                }}
                className={`group relative rounded-2xl border p-4 flex flex-col justify-between gap-3 min-h-[172px] shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                  item.concluido ? 'opacity-65' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                        style={{
                          backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(13,13,18,0.08)',
                          color: isDark ? '#F8F9FB' : '#0D0D12',
                        }}
                      >
                        {TIPO_LABELS[item.tipo] || 'Nota'}
                      </span>
                      {item.origem !== 'manual' && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                          style={{
                            backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.65)',
                            color: isDark ? '#E2E8F0' : '#334155',
                          }}
                        >
                          <Bot className="w-3 h-3" />
                          {item.origem === 'ia' ? 'IA' : 'Agenda'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        title="Editar"
                        className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center text-[var(--crm-text)] cursor-pointer transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(item.id)}
                        title="Excluir"
                        className="w-7 h-7 rounded-lg hover:bg-black/10 flex items-center justify-center text-[var(--crm-danger)] cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3
                    className={`text-[14.5px] font-semibold leading-snug text-[var(--crm-text)] ${
                      item.concluido ? 'line-through' : ''
                    }`}
                  >
                    {item.titulo}
                  </h3>

                  {item.conteudo && (
                    <p className="text-[12.5px] leading-relaxed whitespace-pre-line text-[var(--crm-text)]/80 line-clamp-5">
                      {item.conteudo}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crm-text)]/75 tabular-nums">
                    <Calendar className="w-3 h-3" />
                    {item.lembrar_em
                      ? new Date(item.lembrar_em).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Sem data'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toggleDoneMutation.mutate(item)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      item.concluido
                        ? 'bg-emerald-600 text-white'
                        : 'bg-black/10 hover:bg-black/20 dark:bg-white/15 dark:hover:bg-white/25 text-[var(--crm-text)]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    {item.concluido ? 'Feito' : 'Concluir'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create / Edit modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                {editing ? 'Editar lembrete' : 'Novo lembrete (Post-it)'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Título</label>
                <input
                  type="text"
                  value={form.titulo}
                  onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                  placeholder="Ex.: Retornar proposta para Maria"
                  className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Detalhes</label>
                <textarea
                  rows={4}
                  value={form.conteudo}
                  onChange={(e) => setForm((f) => ({ ...f, conteudo: e.target.value }))}
                  placeholder="Anote contexto, valor ou próximos passos..."
                  className="w-full p-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none focus:ring-2 focus:ring-[var(--crm-accent)]/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Tipo</label>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as ReminderTipo }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[13px] text-[var(--crm-text)] focus:outline-none"
                  >
                    <option value="geral">Nota geral</option>
                    <option value="reuniao">Reunião</option>
                    <option value="remarcacao">Remarcação</option>
                    <option value="cancelamento">Cancelamento</option>
                    <option value="followup">FollowUp</option>
                    <option value="aniversario">Aniversário</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-[var(--crm-text)]">Lembrar em</label>
                  <input
                    type="datetime-local"
                    value={form.lembrar_em}
                    onChange={(e) => setForm((f) => ({ ...f, lembrar_em: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[12px] text-[var(--crm-text)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-medium text-[var(--crm-text)]">Cor do post-it</label>
                <div className="flex items-center gap-2">
                  {(Object.keys(COLOR_STYLES) as ReminderColor[]).map((colorKey) => {
                    const meta = COLOR_STYLES[colorKey]
                    const selected = form.cor === colorKey
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, cor: colorKey }))}
                        title={meta.label}
                        className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                          selected ? 'scale-110 border-[var(--crm-text)]' : 'border-transparent opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: meta.swatch }}
                      />
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-[var(--crm-border)] flex items-center justify-end gap-2">
              <FintechButton variant="secondary" onClick={() => setModalOpen(false)}>
                Cancelar
              </FintechButton>
              <FintechButton
                variant="contrast"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
              >
                {saveMutation.isPending ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar lembrete'}
              </FintechButton>
            </div>
          </div>
        </div>
      )}
      </>
      )}

      {/* Birthday Rule Modal */}
      {bRuleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--crm-border)] flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                {editingBRule ? 'Editar regra de aniversário' : 'Nova regra de aniversário'}
              </h2>
              <button
                type="button"
                onClick={() => setBRuleModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveBirthdayRule(e)} className="p-5 space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Nome da regra *
                </label>
                <input
                  type="text"
                  required
                  value={bRuleNome}
                  onChange={(e) => setBRuleNome(e.target.value)}
                  placeholder="Ex.: Parabéns VIP com cupom"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">Canal</label>
                  <select
                    value={bRuleCanal}
                    onChange={(e) => setBRuleCanal(e.target.value as 'whatsapp' | 'instagram' | 'facebook')}
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  >
                    <option value="whatsapp">WhatsApp</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">Horário</label>
                  <input
                    type="time"
                    value={bRuleHorario}
                    onChange={(e) => setBRuleHorario(e.target.value)}
                    className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">Cupom (opcional)</label>
                <input
                  type="text"
                  value={bRuleCupom}
                  onChange={(e) => setBRuleCupom(e.target.value)}
                  placeholder="Ex.: NIVER15"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] font-mono text-[var(--crm-text)]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">Tom de voz</label>
                <input
                  type="text"
                  value={bRuleTom}
                  onChange={(e) => setBRuleTom(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Mensagem (use {'{nome}'} e {'{cupom}'})
                </label>
                <textarea
                  rows={3}
                  value={bRuleTemplate}
                  onChange={(e) => setBRuleTemplate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <FintechButton variant="secondary" type="button" onClick={() => setBRuleModalOpen(false)}>
                  Cancelar
                </FintechButton>
                <FintechButton variant="contrast" type="submit" loading={savingBRule}>
                  Salvar regra
                </FintechButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
