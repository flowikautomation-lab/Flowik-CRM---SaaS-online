import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  Cake,
  Camera,
  CheckCircle2,
  MessageCircle,
  MessagesSquare,
  Plug,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'
import {
  EmptyStateCard,
  FintechButton,
  FintechCard,
  PageHeader,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'

type RuleType = 'comment_to_dm' | 'comment_auto_reply' | 'birthday_reminder'
type Platform = 'instagram' | 'facebook' | 'whatsapp' | 'all'

interface SocialRule {
  id: string
  tenant_id: string
  organization_id: string | null
  nome: string
  plataforma: Platform
  tipo: RuleType
  ativo: boolean
  palavras_chave: string[]
  escopo_posts: 'all' | 'specific'
  post_ids: string[]
  prompt_ia: string | null
  tom_de_voz: string
  mensagem_template: string | null
  cupom_oferta: string | null
  canal_aniversario: 'whatsapp' | 'instagram' | 'facebook'
  horario_envio: string
  created_at: string
}

interface SocialLog {
  id: string
  plataforma: string
  tipo: string
  author_name: string | null
  trigger_text: string | null
  ai_reply: string | null
  status: string
  error_message: string | null
  created_at: string
}

interface ContactBirthdayRow {
  id: string
  nome: string | null
  telefone: string | null
  data_nascimento: string | null
}

function socialDb() {
  return supabase as unknown as { from: (t: string) => any }
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function AutomacoesSociaisPage() {
  const { currentTenant } = useTenant()
  const tenantId = currentTenant?.id
  const orgId = currentTenant?.organization_id

  const [loading, setLoading] = useState(true)
  const [igConnected, setIgConnected] = useState(false)
  const [fbConnected, setFbConnected] = useState(false)
  const [activeTab, setActiveTab] = useState<RuleType>('comment_to_dm')

  const [rules, setRules] = useState<SocialRule[]>([])
  const [logs, setLogs] = useState<SocialLog[]>([])
  const [contacts, setContacts] = useState<ContactBirthdayRow[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<SocialRule | null>(null)
  const [saving, setSaving] = useState(false)
  const [dispatchingBirthdays, setDispatchingBirthdays] = useState(false)

  // Rule form state
  const [formNome, setFormNome] = useState('')
  const [formPlataforma, setFormPlataforma] = useState<Platform>('instagram')
  const [formPalavras, setFormPalavras] = useState('')
  const [formEscopo, setFormEscopo] = useState<'all' | 'specific'>('all')
  const [formPostIds, setFormPostIds] = useState('')
  const [formPrompt, setFormPrompt] = useState('')
  const [formTom, setFormTom] = useState('Amigável e consultivo')
  const [formTemplate, setFormTemplate] = useState('')
  const [formCupom, setFormCupom] = useState('')
  const [formCanalAniv, setFormCanalAniv] = useState<'whatsapp' | 'instagram' | 'facebook'>('whatsapp')
  const [formHorario, setFormHorario] = useState('09:00')

  const loadAll = useCallback(async () => {
    if (!tenantId || !orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [chRes, rulesRes, logsRes, contactsRes] = await Promise.all([
        fetch('/api/integrations/channels', {
          credentials: 'same-origin',
          headers: { 'x-organization-id': orgId },
        }).then((r) => (r.ok ? r.json() : { channels: [] })),
        socialDb()
          .from('social_automation_rules')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false }),
        socialDb()
          .from('social_automation_logs')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false })
          .limit(30),
        socialDb()
          .from('contacts')
          .select('id, nome, telefone, data_nascimento')
          .eq('tenant_id', tenantId)
          .order('ultima_msg_em', { ascending: false })
          .limit(40),
      ])

      const chList = (chRes?.channels || []) as Array<{ channel?: string; status?: string }>
      setIgConnected(chList.some((c) => c.channel === 'instagram_direct' && c.status === 'connected'))
      setFbConnected(
        chList.some((c) => c.channel === 'facebook_messenger' && c.status === 'connected')
      )
      setRules((rulesRes.data || []) as SocialRule[])
      setLogs((logsRes.data || []) as SocialLog[])
      setContacts((contactsRes.data || []) as ContactBirthdayRow[])
    } catch {
      toast.error('Erro ao carregar automações sociais.')
    } finally {
      setLoading(false)
    }
  }, [tenantId, orgId])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Realtime execution logs
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`social-logs-${tenantId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'social_automation_logs',
          filter: `tenant_id=eq.${tenantId}`,
        },
        (payload) => {
          const row = payload.new as SocialLog
          setLogs((prev) => [row, ...prev].slice(0, 30))
        }
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tenantId])

  const filteredRules = rules.filter((r) => r.tipo === activeTab)

  const openNewRule = () => {
    setEditingRule(null)
    setFormNome('')
    setFormPlataforma(igConnected ? 'instagram' : fbConnected ? 'facebook' : 'all')
    setFormPalavras('')
    setFormEscopo('all')
    setFormPostIds('')
    setFormPrompt('')
    setFormTom('Amigável e consultivo')
    setFormTemplate(
      activeTab === 'birthday_reminder'
        ? 'Feliz aniversário, {nome}! Desejamos um dia incrível e preparamos o cupom {cupom} para você.'
        : ''
    )
    setFormCupom('')
    setFormCanalAniv('whatsapp')
    setFormHorario('09:00')
    setModalOpen(true)
  }

  const openEditRule = (rule: SocialRule) => {
    setEditingRule(rule)
    setFormNome(rule.nome)
    setFormPlataforma(rule.plataforma)
    setFormPalavras((rule.palavras_chave || []).join(', '))
    setFormEscopo(rule.escopo_posts)
    setFormPostIds((rule.post_ids || []).join(', '))
    setFormPrompt(rule.prompt_ia || '')
    setFormTom(rule.tom_de_voz || 'Amigável e consultivo')
    setFormTemplate(rule.mensagem_template || '')
    setFormCupom(rule.cupom_oferta || '')
    setFormCanalAniv(rule.canal_aniversario || 'whatsapp')
    setFormHorario(rule.horario_envio || '09:00')
    setModalOpen(true)
  }

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!tenantId) return
    if (!formNome.trim()) {
      toast.error('Informe o nome da regra.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        tenant_id: tenantId,
        organization_id: orgId || null,
        nome: formNome.trim(),
        plataforma: activeTab === 'birthday_reminder' ? formCanalAniv : formPlataforma,
        tipo: editingRule?.tipo || activeTab,
        palavras_chave: formPalavras
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        escopo_posts: formEscopo,
        post_ids: formPostIds
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        prompt_ia: formPrompt.trim() || null,
        tom_de_voz: formTom.trim() || 'Amigável e consultivo',
        mensagem_template: formTemplate.trim() || null,
        cupom_oferta: formCupom.trim() || null,
        canal_aniversario: formCanalAniv,
        horario_envio: formHorario || '09:00',
      }

      if (editingRule) {
        const { error } = await socialDb()
          .from('social_automation_rules')
          .update(payload)
          .eq('id', editingRule.id)
          .eq('tenant_id', tenantId)
        if (error) throw error
        toast.success('Regra atualizada!')
      } else {
        const { error } = await socialDb()
          .from('social_automation_rules')
          .insert({ ...payload, ativo: true })
        if (error) throw error
        toast.success('Regra criada!')
      }
      setModalOpen(false)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar regra.')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleRule = async (rule: SocialRule, next: boolean) => {
    if (!tenantId) return
    const { error } = await socialDb()
      .from('social_automation_rules')
      .update({ ativo: next })
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao atualizar status da regra.')
      return
    }
    setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, ativo: next } : r)))
  }

  const handleDeleteRule = async (rule: SocialRule) => {
    if (!tenantId) return
    if (!window.confirm(`Excluir a regra "${rule.nome}"?`)) return
    const { error } = await socialDb()
      .from('social_automation_rules')
      .delete()
      .eq('id', rule.id)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao excluir regra.')
      return
    }
    toast.success('Regra excluída.')
    await loadAll()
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
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao disparar aniversariantes.')
    } finally {
      setDispatchingBirthdays(false)
    }
  }

  const handleSaveBirthday = async (contactId: string, birthDate: string) => {
    if (!tenantId) return
    const { error } = await socialDb()
      .from('contacts')
      .update({ data_nascimento: birthDate || null })
      .eq('id', contactId)
      .eq('tenant_id', tenantId)
    if (error) {
      toast.error('Erro ao salvar data de nascimento.')
      return
    }
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, data_nascimento: birthDate || null } : c))
    )
    toast.success('Data de aniversário salva!')
  }

  if (loading) {
    return (
      <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-5">
        <PageHeader title="Automações Sociais" subtitle="Instagram, Facebook e Lembretes de Aniversário com IA" />
        <SkeletonBlock className="h-44 rounded-2xl" />
      </div>
    )
  }

  const anySocialConnected = igConnected || fbConnected

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Automações Sociais"
        subtitle="Automatize comentários em posts, Reels e Lives do Instagram, Facebook e lembretes de aniversário com IA."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={igConnected ? 'success' : 'neutral'} dot={igConnected}>
              <Camera className="w-3 h-3" /> Instagram
            </StatusBadge>
            <StatusBadge tone={fbConnected ? 'success' : 'neutral'} dot={fbConnected}>
              <MessagesSquare className="w-3 h-3" /> Facebook
            </StatusBadge>
            <FintechButton variant="primary" size="sm" onClick={openNewRule}>
              <Plus className="w-4 h-4" /> Nova regra
            </FintechButton>
          </div>
        }
      />

      {!anySocialConnected && activeTab !== 'birthday_reminder' && (
        <EmptyStateCard
          icon={Plug}
          title="Conecte seu Instagram ou Facebook para ativar automações de comentários"
          description="Assim que conectar sua conta em Integrações, os webhooks da Meta passarão a acionar suas regras de Comentário → Direct e Resposta Automática em Comentários."
          action={
            <Link to="/integracoes">
              <FintechButton variant="primary">Ir para Integrações</FintechButton>
            </Link>
          }
        />
      )}

      <UnderlineTabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as RuleType)}
        tabs={[
          {
            id: 'comment_to_dm',
            label: 'Comentário → Direct',
            count: rules.filter((r) => r.tipo === 'comment_to_dm').length,
          },
          {
            id: 'comment_auto_reply',
            label: 'Resposta em Comentários',
            count: rules.filter((r) => r.tipo === 'comment_auto_reply').length,
          },
          {
            id: 'birthday_reminder',
            label: 'Aniversariantes',
            count: rules.filter((r) => r.tipo === 'birthday_reminder').length,
          },
        ]}
      />

      {filteredRules.length === 0 ? (
        <EmptyStateCard
          icon={activeTab === 'birthday_reminder' ? Cake : MessageCircle}
          title="Nenhuma regra cadastrada nesta categoria"
          description={
            activeTab === 'comment_to_dm'
              ? 'Crie sua primeira regra para responder palavras-chave em posts, Reels e Lives do Instagram enviando Direct automaticamente.'
              : 'Crie sua primeira regra para que o Agente de IA responda automaticamente mantendo o tom da sua marca.'
          }
          action={
            <FintechButton variant="primary" onClick={openNewRule}>
              <Plus className="w-4 h-4" /> Criar regra
            </FintechButton>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRules.map((rule) => (
            <FintechCard key={rule.id} className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[15px] font-semibold text-[var(--crm-text)] truncate">
                      {rule.nome}
                    </h3>
                    <StatusBadge tone="info">{rule.plataforma}</StatusBadge>
                  </div>
                  <p className="text-[12px] text-[var(--crm-text-muted)] mt-1">
                    Tom: {rule.tom_de_voz}
                    {rule.tipo !== 'birthday_reminder' &&
                      ` · ${rule.escopo_posts === 'all' ? 'Todos os posts' : `${rule.post_ids.length} post(s)`}`}
                    {rule.tipo === 'birthday_reminder' &&
                      ` · Canal: ${rule.canal_aniversario} · ${rule.horario_envio}`}
                  </p>
                </div>
                <ToggleSwitch
                  checked={rule.ativo}
                  onChange={(val) => void handleToggleRule(rule, val)}
                  label={`Ativar regra ${rule.nome}`}
                />
              </div>

              {rule.palavras_chave.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {rule.palavras_chave.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-[var(--crm-surface-2)] border border-[var(--crm-border)] text-[11px] font-mono text-[var(--crm-text)]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}

              {rule.cupom_oferta && (
                <p className="text-[12px] text-[var(--crm-success-text)]">
                  Cupom configurado: <span className="font-mono font-semibold">{rule.cupom_oferta}</span>
                </p>
              )}

              {rule.prompt_ia && (
                <p className="text-[12px] text-[var(--crm-text-muted)] line-clamp-2">
                  Prompt: {rule.prompt_ia}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--crm-border)]">
                <FintechButton variant="secondary" size="sm" onClick={() => openEditRule(rule)}>
                  Editar
                </FintechButton>
                <FintechButton
                  variant="dangerOutline"
                  size="sm"
                  onClick={() => void handleDeleteRule(rule)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </FintechButton>
              </div>
            </FintechCard>
          ))}
        </div>
      )}

      {activeTab === 'birthday_reminder' && (
        <FintechCard className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Aniversariantes do dia & datas dos leads
              </h2>
              <p className="text-[12px] text-[var(--crm-text-muted)]">
                Defina a data de nascimento dos seus contatos e dispare manualmente ou via agendamento diário.
              </p>
            </div>
            <FintechButton
              variant="primary"
              size="sm"
              loading={dispatchingBirthdays}
              onClick={() => void handleDispatchBirthdays()}
            >
              <Send className="w-3.5 h-3.5" />
              Disparar aniversariantes de hoje
            </FintechButton>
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
                {contacts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-[var(--crm-text-muted)]">
                      Nenhum contato encontrado neste workspace.
                    </td>
                  </tr>
                ) : (
                  contacts.map((c) => (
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
                              void handleSaveBirthday(c.id, e.target.value)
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
      )}

      {/* Realtime Execution Logs */}
      <FintechCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--crm-accent)]" />
            <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
              Execuções em tempo real ({logs.length})
            </h2>
          </div>
        </div>
        {logs.length === 0 ? (
          <p className="text-[13px] text-[var(--crm-text-muted)] py-4">
            Nenhuma execução registrada ainda.
          </p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge
                      tone={log.status === 'sent' ? 'success' : log.status === 'failed' ? 'danger' : 'warning'}
                    >
                      {log.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Enviado
                        </span>
                      ) : log.status === 'failed' ? (
                        'Falhou'
                      ) : (
                        log.status
                      )}
                    </StatusBadge>
                    <span className="font-semibold text-[var(--crm-text)]">
                      {log.author_name || 'Usuário'}
                    </span>
                    <span className="text-[var(--crm-text-subtle)]">{log.plataforma} · {log.tipo}</span>
                  </div>
                  {log.trigger_text && (
                    <p className="text-[var(--crm-text-muted)] truncate">Gatilho: {log.trigger_text}</p>
                  )}
                  {log.ai_reply && (
                    <p className="text-[var(--crm-text)] truncate">IA: {log.ai_reply}</p>
                  )}
                  {log.error_message && (
                    <p className="text-[var(--crm-danger-text)]">{log.error_message}</p>
                  )}
                </div>
                <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums shrink-0">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </FintechCard>

      {/* Rule Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-[var(--crm-text)]">
                {editingRule ? 'Editar regra' : 'Nova regra de automação'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveRule(e)} className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Nome da regra *
                </label>
                <input
                  type="text"
                  required
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  placeholder="Ex.: Comentar QUERO no Reels"
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              {activeTab === 'birthday_reminder' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Canal de envio
                    </label>
                    <select
                      value={formCanalAniv}
                      onChange={(e) =>
                        setFormCanalAniv(e.target.value as 'whatsapp' | 'instagram' | 'facebook')
                      }
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    >
                      <option value="whatsapp">WhatsApp</option>
                      <option value="instagram">Instagram</option>
                      <option value="facebook">Facebook</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Horário sugerido
                    </label>
                    <input
                      type="time"
                      value={formHorario}
                      onChange={(e) => setFormHorario(e.target.value)}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        Rede
                      </label>
                      <select
                        value={formPlataforma}
                        onChange={(e) => setFormPlataforma(e.target.value as Platform)}
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                      >
                        <option value="instagram">Instagram</option>
                        <option value="facebook">Facebook</option>
                        <option value="all">Instagram e Facebook</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        Escopo de posts
                      </label>
                      <select
                        value={formEscopo}
                        onChange={(e) => setFormEscopo(e.target.value as 'all' | 'specific')}
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                      >
                        <option value="all">Todos os posts</option>
                        <option value="specific">Posts específicos</option>
                      </select>
                    </div>
                  </div>

                  {formEscopo === 'specific' && (
                    <div>
                      <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                        IDs dos posts (separados por vírgula)
                      </label>
                      <input
                        type="text"
                        value={formPostIds}
                        onChange={(e) => setFormPostIds(e.target.value)}
                        placeholder="Ex.: 179123456789, 179987654321"
                        className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] font-mono text-[var(--crm-text)]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Palavras-chave (separadas por vírgula; vazio = qualquer comentário)
                    </label>
                    <input
                      type="text"
                      value={formPalavras}
                      onChange={(e) => setFormPalavras(e.target.value)}
                      placeholder="Ex.: quero, valor, orçamento"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Tom de voz
                </label>
                <input
                  type="text"
                  value={formTom}
                  onChange={(e) => setFormTom(e.target.value)}
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              {activeTab === 'birthday_reminder' && (
                <>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Cupom / Oferta (opcional)
                    </label>
                    <input
                      type="text"
                      value={formCupom}
                      onChange={(e) => setFormCupom(e.target.value)}
                      placeholder="Ex.: NIVER15"
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] font-mono text-[var(--crm-text)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                      Mensagem base (use {'{nome}'} e {'{cupom}'})
                    </label>
                    <textarea
                      rows={2}
                      value={formTemplate}
                      onChange={(e) => setFormTemplate(e.target.value)}
                      className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[12px] font-medium text-[var(--crm-text-muted)] mb-1">
                  Instruções / Prompt da IA (opcional)
                </label>
                <textarea
                  rows={2}
                  value={formPrompt}
                  onChange={(e) => setFormPrompt(e.target.value)}
                  placeholder="Explique como o agente deve responder e conduzir o cliente."
                  className="w-full rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] px-3 py-2 text-[13px] text-[var(--crm-text)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <FintechButton variant="secondary" type="button" onClick={() => setModalOpen(false)}>
                  Cancelar
                </FintechButton>
                <FintechButton variant="primary" type="submit" loading={saving}>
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

export default AutomacoesSociaisPage
