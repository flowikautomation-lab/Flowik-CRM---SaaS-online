import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase, LANDING_URL } from '@/lib/supabase'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant } from '@/contexts/TenantContext'
import { useTheme } from '@/contexts/ThemeContext'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import type { Tables } from '@/types/database'
import {
  FintechButton,
  FintechCard,
  PageHeader,
  SegmentedControl,
  SkeletonBlock,
  StatusBadge,
  ToggleSwitch,
  UnderlineTabs,
} from '@/components/ui/fintech'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react'

interface BillingPlanItem {
  id: string
  slug: string
  name: string
  description: string | null
  monthly_price: number | null
  currency: string
  ordem: number
  limits: Record<string, unknown> | null
}

type BillingInterval = 'monthly' | 'annual' | 'biennial'

function formatBillingPrice(centsOrUnits: number | null | undefined): string {
  if (typeof centsOrUnits !== 'number' || !Number.isFinite(centsOrUnits)) return 'Sob consulta'
  const value = centsOrUnits > 5000 ? centsOrUnits / 100 : centsOrUnits
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value)
}

type Stage = Tables<'pipeline_stages'>
type Member = Tables<'tenant_members'>

type SettingsTab =
  | 'conta'
  | 'equipe'
  | 'notificacoes'
  | 'seguranca'
  | 'localizacao'
  | 'billing'

const PLAN_LIMITS_BY_SLUG: Record<
  'start' | 'professional' | 'business',
  { name: string; maxLeads: number; maxUsers: number; maxAiCredits: number }
> = {
  start: { name: 'Start', maxLeads: 500, maxUsers: 3, maxAiCredits: 500 },
  professional: { name: 'Professional', maxLeads: 2000, maxUsers: 15, maxAiCredits: 3000 },
  business: { name: 'Business', maxLeads: 6000, maxUsers: 50, maxAiCredits: 15000 },
}

function resolvePlanSlug(raw: string | null | undefined): 'start' | 'professional' | 'business' {
  const cleaned = (raw || '').trim().toLowerCase()
  if (cleaned === 'business') return 'business'
  if (cleaned === 'professional') return 'professional'
  return 'start'
}

interface NotificationPrefs {
  general: boolean
  conversationAlerts: boolean
  planLimitAlerts: boolean
  weeklySummary: boolean
  methods: {
    email: boolean
    push: boolean
  }
}

interface LocalizationPrefs {
  language: 'pt-BR' | 'en' | 'es'
  timezone: string
  currency: 'BRL' | 'USD' | 'EUR'
  dateFormat: 'dd/MM/yyyy' | 'MM/dd/yyyy'
}

const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  general: true,
  conversationAlerts: true,
  planLimitAlerts: true,
  weeklySummary: false,
  methods: {
    email: true,
    push: true,
  },
}

const DEFAULT_LOCALIZATION: LocalizationPrefs = {
  language: 'pt-BR',
  timezone: 'America/Sao_Paulo',
  currency: 'BRL',
  dateFormat: 'dd/MM/yyyy',
}

export function ConfiguracoesSkeleton() {
  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6" aria-busy="true" aria-label="Carregando configurações">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-[31px] w-48" />
          <SkeletonBlock className="h-[20px] w-80" />
        </div>
        <SkeletonBlock className="h-10 w-36 rounded-lg" />
      </div>
      <div className="flex gap-6 border-b border-[var(--crm-border)] pb-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <SkeletonBlock key={i} className="h-5 w-24" />
        ))}
      </div>
      <div className="space-y-4">
        <SkeletonBlock className="h-[92px] w-full rounded-2xl" />
        <SkeletonBlock className="h-[92px] w-full rounded-2xl" />
        <SkeletonBlock className="h-[92px] w-full rounded-2xl" />
        <SkeletonBlock className="h-[140px] w-full rounded-2xl" />
      </div>
    </div>
  )
}

function CheckboxRow({
  checked,
  onChange,
  title,
  description,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  title: string
  description: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-start gap-3 text-left w-full py-2 cursor-pointer group"
    >
      <span
        className={`mt-0.5 w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
          checked
            ? 'bg-[var(--crm-accent)] border-[var(--crm-accent)] text-white'
            : 'border-[var(--crm-border-strong)] bg-transparent group-hover:border-[var(--crm-text-muted)]'
        }`}
      >
        {checked && <Check className="w-3 h-3 stroke-[3]" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-[var(--crm-text)]">{title}</span>
        <span className="block text-[12px] text-[var(--crm-text-muted)]">{description}</span>
      </span>
    </button>
  )
}

export function ConfiguracoesPage() {
  const { currentTenant, tenants, subscription, canManageWorkspace, switchTenant, refreshTenants } =
    useTenant()
  const { access } = useAccess()
  const { theme, setTheme } = useTheme()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab = useMemo<SettingsTab>(() => {
    const t = searchParams.get('tab')
    if (t === 'plano' || t === 'billing') return 'billing'
    if (
      t === 'conta' ||
      t === 'equipe' ||
      t === 'notificacoes' ||
      t === 'seguranca' ||
      t === 'localizacao'
    ) {
      return t
    }
    return 'conta'
  }, [searchParams])

  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Conta
  const [workspaceName, setWorkspaceName] = useState('')
  const [stages, setStages] = useState<Stage[]>([])
  const [newStageName, setNewStageName] = useState('')
  const [newStageColor, setNewStageColor] = useState('#2563EB')

  // Equipe
  const [members, setMembers] = useState<Member[]>([])
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'agente'>('agente')
  const [inviting, setInviting] = useState(false)

  // Notificações & Localização
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(DEFAULT_NOTIFICATIONS)
  const [locPrefs, setLocPrefs] = useState<LocalizationPrefs>(DEFAULT_LOCALIZATION)

  // Uso / Plano / Billing
  const [contactsCount, setContactsCount] = useState(0)
  const [aiCreditsUsed, setAiCreditsUsed] = useState(0)
  const [openingPortal, setOpeningPortal] = useState(false)
  const [exportingLgpd, setExportingLgpd] = useState(false)
  const [plans, setPlans] = useState<BillingPlanItem[]>([])
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('annual')
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  const handleChangeTab = (next: SettingsTab) => {
    setTab(next)
    setSearchParams({ tab: next }, { replace: true })
  }

  const loadDetails = useCallback(async () => {
    if (!currentTenant) return
    setLoading(true)
    try {
      setWorkspaceName(currentTenant.nome || '')
      const prefs = (currentTenant.crm_preferences || {}) as Record<string, unknown>
      if (prefs.notifications && typeof prefs.notifications === 'object') {
        const n = prefs.notifications as Partial<NotificationPrefs>
        setNotifPrefs({
          general: n.general ?? DEFAULT_NOTIFICATIONS.general,
          conversationAlerts: n.conversationAlerts ?? DEFAULT_NOTIFICATIONS.conversationAlerts,
          planLimitAlerts: n.planLimitAlerts ?? DEFAULT_NOTIFICATIONS.planLimitAlerts,
          weeklySummary: n.weeklySummary ?? DEFAULT_NOTIFICATIONS.weeklySummary,
          methods: {
            email: n.methods?.email ?? true,
            push: n.methods?.push ?? true,
          },
        })
      }
      if (prefs.localization && typeof prefs.localization === 'object') {
        const l = prefs.localization as Partial<LocalizationPrefs>
        setLocPrefs({
          language: l.language ?? DEFAULT_LOCALIZATION.language,
          timezone: l.timezone ?? DEFAULT_LOCALIZATION.timezone,
          currency: l.currency ?? DEFAULT_LOCALIZATION.currency,
          dateFormat: l.dateFormat ?? DEFAULT_LOCALIZATION.dateFormat,
        })
      }

      const [sRes, mRes, cRes, pRes] = await Promise.all([
        supabase
          .from('pipeline_stages')
          .select('*')
          .eq('tenant_id', currentTenant.id)
          .order('ordem', { ascending: true }),
        supabase
          .from('tenant_members')
          .select('*')
          .eq('tenant_id', currentTenant.id),
        supabase
          .from('contacts')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', currentTenant.id),
        supabase
          .from('plans')
          .select('id, slug, name, description, monthly_price, currency, ordem, limits')
          .eq('is_active', true)
          .order('ordem', { ascending: true }),
      ])

      if (sRes.data) setStages(sRes.data)
      if (mRes.data) setMembers(mRes.data)
      setContactsCount(cRes.count || 0)
      if (pRes.data) setPlans(pRes.data as unknown as BillingPlanItem[])

      if (currentTenant.organization_id) {
        const aiRes = await (
          supabase as unknown as {
            from: (t: string) => {
              select: (s: string) => {
                eq: (c: string, v: string) => Promise<{ data: Array<{ quantity: number }> | null }>
              }
            }
          }
        )
          .from('ai_usage')
          .select('quantity')
          .eq('organization_id', currentTenant.organization_id)

        const sum = (aiRes.data || []).reduce((acc, r) => acc + (r.quantity || 0), 0)
        setAiCreditsUsed(sum)
      }
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadDetails()
  }, [loadDetails])

  const planSlug = resolvePlanSlug(subscription?.plan_slug || currentTenant?.plano)
  const planLimits = PLAN_LIMITS_BY_SLUG[planSlug]
  const seatLimitReached = members.length >= planLimits.maxUsers

  const handleSaveChanges = async () => {
    if (!currentTenant) return
    setSaving(true)
    try {
      const currentPrefs = (currentTenant.crm_preferences || {}) as Record<string, unknown>
      const { error } = await (
        supabase as unknown as {
          from: (t: string) => {
            update: (v: Record<string, unknown>) => {
              eq: (c: string, val: string) => Promise<{ error: { message: string } | null }>
            }
          }
        }
      )
        .from('tenants')
        .update({
          nome: workspaceName.trim() || currentTenant.nome,
          crm_preferences: {
            ...currentPrefs,
            notifications: notifPrefs,
            localization: locPrefs,
          },
        })
        .eq('id', currentTenant.id)
      if (error) throw error
      await refreshTenants()
      toast.success('Configurações salvas com sucesso.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    } finally {
      setSaving(false)
    }
  }

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !newStageName.trim()) return
    const { error } = await supabase.from('pipeline_stages').insert({
      tenant_id: currentTenant.id,
      nome: newStageName.trim(),
      cor: newStageColor,
      ordem: stages.length + 1,
    })
    if (error) {
      toast.error('Erro ao criar etapa.')
    } else {
      setNewStageName('')
      toast.success('Etapa adicionada.')
      await loadDetails()
    }
  }

  const handleDeleteStage = async (id: string) => {
    if (!currentTenant) return
    const { error } = await supabase
      .from('pipeline_stages')
      .delete()
      .eq('id', id)
      .eq('tenant_id', currentTenant.id)
    if (error) toast.error('Erro ao remover etapa.')
    else {
      toast.success('Etapa removida.')
      await loadDetails()
    }
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentTenant || !inviteEmail.trim()) return
    if (seatLimitReached) {
      toast.error(`Limite de ${planLimits.maxUsers} usuários do plano ${planLimits.name} atingido.`)
      return
    }
    setInviting(true)
    const { data, error } = await supabase.functions.invoke('invite-member', {
      body: { tenant_id: currentTenant.id, email: inviteEmail.trim(), role: inviteRole },
    })
    setInviting(false)
    if (error || data?.error) {
      toast.error(data?.error || 'Erro ao convidar membro.')
    } else {
      toast.success('Convite enviado!')
      setInviteEmail('')
      await loadDetails()
    }
  }

  const handleChangeRole = async (userId: string, role: 'owner' | 'admin' | 'agente') => {
    if (!currentTenant) return
    const { error } = await supabase
      .from('tenant_members')
      .update({ role })
      .eq('tenant_id', currentTenant.id)
      .eq('user_id', userId)
    if (error) toast.error('Erro ao alterar função.')
    else {
      toast.success('Função atualizada.')
      await loadDetails()
    }
  }

  const handleCheckoutPlan = async (planSlugTarget: string) => {
    if (!currentTenant || !canManageWorkspace) return
    setCheckoutPlan(planSlugTarget)
    try {
      const { data, error } = await supabase.functions.invoke('billing-checkout', {
        body: {
          tenant_id: currentTenant.id,
          plan_slug: planSlugTarget,
          billing_interval: billingInterval,
        },
      })
      if (error) throw error
      const res = data as { checkoutUrl?: string; error?: string } | null
      if (res?.error) throw new Error(res.error)
      if (!res?.checkoutUrl) throw new Error('URL de checkout indisponível.')
      window.location.assign(res.checkoutUrl)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao iniciar checkout.')
    } finally {
      setCheckoutPlan(null)
    }
  }

  const handleOpenBillingPortal = async () => {
    setOpeningPortal(true)
    try {
      const headers: Record<string, string> = {}
      if (currentTenant?.organization_id) {
        headers['x-organization-id'] = currentTenant.organization_id
      }
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        credentials: 'include',
        headers,
      })
      if (!res.ok) throw new Error('portal_fallback')
      const data = (await res.json()) as { portalUrl?: string }
      if (data.portalUrl) {
        window.location.assign(data.portalUrl)
        return
      }
      throw new Error('portal_fallback')
    } catch {
      window.location.assign(`${LANDING_URL}/billing`)
    } finally {
      setOpeningPortal(false)
    }
  }

  const handleLgpdExport = async () => {
    setExportingLgpd(true)
    try {
      const res = await fetch('/api/privacy/export', { method: 'POST' })
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error || 'Exportação indisponível no momento.')
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'flowik-lgpd-export.json'
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Exportação concluída.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao exportar dados.')
    } finally {
      setExportingLgpd(false)
    }
  }

  if (loading) {
    return <ConfiguracoesSkeleton />
  }

  const usageRows = [
    { label: 'Leads no ciclo', used: contactsCount, limit: planLimits.maxLeads },
    { label: 'Usuários ativos', used: members.length, limit: planLimits.maxUsers },
    { label: 'Créditos de IA', used: aiCreditsUsed, limit: planLimits.maxAiCredits },
  ]

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Configurações"
        subtitle="Gerencie workspace, equipe, notificações, segurança e assinatura"
        actions={
          <FintechButton variant="contrast" loading={saving} onClick={() => void handleSaveChanges()}>
            Salvar alterações
          </FintechButton>
        }
      />

      <UnderlineTabs<SettingsTab>
        activeId={tab}
        onChange={handleChangeTab}
        tabs={[
          { id: 'conta', label: 'Conta' },
          { id: 'equipe', label: 'Equipe' },
          { id: 'notificacoes', label: 'Notificações' },
          { id: 'seguranca', label: 'Privacidade e Segurança' },
          { id: 'localizacao', label: 'Localização' },
          { id: 'billing', label: 'Billing' },
        ]}
      />

      {/* Tab 1: Conta (Workspace + Etapas do funil) */}
      {tab === 'conta' && (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Dados do workspace
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="workspace-active-select" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Workspace ativo
                </label>
                <select
                  id="workspace-active-select"
                  value={currentTenant?.id || ''}
                  onChange={(e) => {
                    switchTenant(e.target.value)
                    toast.success('Workspace alterado.')
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="workspace-name-input" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Nome do workspace
                </label>
                <input
                  id="workspace-name-input"
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>
            </div>
          </FintechCard>

          <FintechCard className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Aparência</h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Escolha entre o tema escuro e o tema claro para a interface do CRM.
              </p>
            </div>
            <SegmentedControl
              options={[
                { value: 'dark' as const, label: 'Escuro' },
                { value: 'light' as const, label: 'Claro' },
              ]}
              value={theme}
              onChange={setTheme}
            />
          </FintechCard>

          <FintechCard className="space-y-4">
            <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
              Etapas do funil
            </h2>

            <div className="divide-y divide-[var(--crm-border)]">
              {stages.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.cor }}
                    />
                    <span className="text-[14px] font-medium text-[var(--crm-text)]">{s.nome}</span>
                    {s.is_inicial && <StatusBadge tone="neutral">Inicial</StatusBadge>}
                  </div>
                  {!s.is_inicial && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteStage(s.id)}
                      aria-label={`Remover etapa ${s.nome}`}
                      className="p-1.5 rounded-lg text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleAddStage} className="flex flex-wrap items-center gap-2.5 pt-2">
              <input
                type="color"
                value={newStageColor}
                onChange={(e) => setNewStageColor(e.target.value)}
                aria-label="Cor da etapa"
                className="w-10 h-10 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] cursor-pointer"
              />
              <input
                type="text"
                value={newStageName}
                onChange={(e) => setNewStageName(e.target.value)}
                placeholder="Nome da nova etapa..."
                className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)]"
              />
              <FintechButton type="submit" variant="contrast" className="h-10">
                <Plus className="w-4 h-4" />
                <span>Adicionar</span>
              </FintechButton>
            </form>
          </FintechCard>
        </div>
      )}

      {/* Tab 2: Equipe */}
      {tab === 'equipe' && (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Membros da equipe
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)] tabular-nums">
                  {members.length} de {planLimits.maxUsers} assentos utilizados no plano {planLimits.name}.
                </p>
              </div>
              {seatLimitReached && (
                <StatusBadge tone="warning">Limite do plano atingido</StatusBadge>
              )}
            </div>

            {seatLimitReached ? (
              <div className="rounded-xl border border-[rgba(255,189,76,0.28)] bg-[var(--crm-warning-soft)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--crm-warning)]">
                <span>
                  Você atingiu o limite de {planLimits.maxUsers} usuários do plano {planLimits.name}.
                </span>
                <button
                  type="button"
                  onClick={() => handleChangeTab('billing')}
                  className="font-semibold underline underline-offset-2 cursor-pointer"
                >
                  Ver plano
                </button>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="E-mail do colaborador..."
                  className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'admin' | 'agente')}
                  className="h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
                >
                  <option value="agente">Agente</option>
                  <option value="admin">Admin</option>
                </select>
                <FintechButton type="submit" variant="contrast" loading={inviting} className="h-10">
                  <UserPlus className="w-4 h-4" />
                  <span>Convidar</span>
                </FintechButton>
              </form>
            )}

            <div className="divide-y divide-[var(--crm-border)] pt-2">
              {members.map((m) => (
                <div key={m.user_id} className="py-3 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[var(--crm-text)] truncate">{m.user_id}</span>
                  <select
                    value={m.role}
                    onChange={(e) =>
                      void handleChangeRole(m.user_id, e.target.value as 'owner' | 'admin' | 'agente')
                    }
                    className="h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[13px] text-[var(--crm-text)] cursor-pointer"
                  >
                    <option value="owner">Owner</option>
                    <option value="admin">Admin</option>
                    <option value="agente">Agente</option>
                  </select>
                </div>
              ))}
            </div>
          </FintechCard>
        </div>
      )}

      {/* Tab 3: Notificações (1:1 com Design CRM/config.jpg — apenas E-mail e Push) */}
      {tab === 'notificacoes' && (
        <div className="space-y-4 max-w-4xl">
          <FintechCard className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Notificações gerais
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Receba atualizações sobre atividade da conta, alertas de segurança e avisos importantes.
              </p>
            </div>
            <ToggleSwitch
              checked={notifPrefs.general}
              onChange={(v) => setNotifPrefs((p) => ({ ...p, general: v }))}
              label="Notificações gerais"
            />
          </FintechCard>

          <FintechCard className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Alertas de novas conversas
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Seja notificado quando um novo lead enviar mensagem no WhatsApp.
              </p>
            </div>
            <ToggleSwitch
              checked={notifPrefs.conversationAlerts}
              onChange={(v) => setNotifPrefs((p) => ({ ...p, conversationAlerts: v }))}
              label="Alertas de novas conversas"
            />
          </FintechCard>

          <FintechCard className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Alertas de limite do plano
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Avise quando o uso de leads, usuários ou créditos de IA atingir 80% do limite.
              </p>
            </div>
            <ToggleSwitch
              checked={notifPrefs.planLimitAlerts}
              onChange={(v) => setNotifPrefs((p) => ({ ...p, planLimitAlerts: v }))}
              label="Alertas de limite do plano"
            />
          </FintechCard>

          <FintechCard className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Resumo semanal de desempenho
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Receba toda segunda-feira um consolidado de atendimento e conversão do funil.
              </p>
            </div>
            <ToggleSwitch
              checked={notifPrefs.weeklySummary}
              onChange={(v) => setNotifPrefs((p) => ({ ...p, weeklySummary: v }))}
              label="Resumo semanal de desempenho"
            />
          </FintechCard>

          <FintechCard className="space-y-3">
            <div className="space-y-0.5">
              <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                Método de notificação
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Escolha como deseja receber as notificações da sua conta.
              </p>
            </div>

            <div className="divide-y divide-[var(--crm-border)] pt-1">
              <CheckboxRow
                checked={notifPrefs.methods.email}
                onChange={(v) =>
                  setNotifPrefs((p) => ({ ...p, methods: { ...p.methods, email: v } }))
                }
                title="E-mail"
                description="Receba notificações no seu endereço de e-mail cadastrado."
              />
              <CheckboxRow
                checked={notifPrefs.methods.push}
                onChange={(v) =>
                  setNotifPrefs((p) => ({ ...p, methods: { ...p.methods, push: v } }))
                }
                title="Notificações push"
                description="Receba alertas imediatos no navegador durante o atendimento."
              />
            </div>
          </FintechCard>
        </div>
      )}

      {/* Tab 4: Privacidade e Segurança */}
      {tab === 'seguranca' && (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Segurança da conta e credenciais
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Tokens de integrações são armazenados criptografados com AES-256-GCM no servidor.
                </p>
              </div>
              <StatusBadge tone="success">Protegido</StatusBadge>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Link to="/usuario">
                <FintechButton variant="contrast">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Gerenciar senha, 2FA e sessões</span>
                  <ArrowRight className="w-4 h-4" />
                </FintechButton>
              </Link>
            </div>
          </FintechCard>

          <FintechCard className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                Portabilidade de dados (LGPD)
              </h2>
              <p className="text-[13px] text-[var(--crm-text-muted)]">
                Exporte os registros vinculados ao seu workspace em formato JSON.
              </p>
            </div>
            <FintechButton
              variant="secondary"
              loading={exportingLgpd}
              onClick={() => void handleLgpdExport()}
            >
              <Download className="w-4 h-4" />
              <span>Exportar dados</span>
            </FintechButton>
          </FintechCard>
        </div>
      )}

      {/* Tab 6: Billing (ao lado de Localização) */}
      {tab === 'billing' && (() => {
        const isTrial = access?.acesso === 'trial'
        const isPaid = access?.acesso === 'pago'
        const isBlocked = access?.acesso === 'bloqueado'
        const daysLeft = access?.dias_restantes ?? 0
        return (
          <div className="space-y-5">
            {!canManageWorkspace && (
              <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-text-muted)]">
                <Eye className="w-4 h-4 shrink-0" />
                <span>
                  Modo visualização — apenas Owner e Admin podem assinar ou alterar o plano.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-5">
                {/* Status + ciclo */}
                <FintechCard className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text)]">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                            {isTrial
                              ? 'Período de teste gratuito'
                              : isPaid
                              ? `Plano ${access?.plano || planLimits.name}`
                              : isBlocked
                              ? 'Assinatura encerrada'
                              : `Plano ${planLimits.name}`}
                          </h2>
                          <StatusBadge
                            tone={isPaid ? 'success' : isTrial ? 'warning' : isBlocked ? 'danger' : 'neutral'}
                          >
                            {isPaid ? 'Ativo' : isTrial ? 'Trial' : isBlocked ? 'Expirado' : 'Ativo'}
                          </StatusBadge>
                        </div>
                        <p className="text-[13px] text-[var(--crm-text-muted)]">
                          {isTrial && access?.trial_fim
                            ? `Termina em ${daysLeft <= 1 ? 'menos de 1 dia' : `${daysLeft} dias`} (${format(new Date(access.trial_fim), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}).`
                            : isPaid && access?.valido_ate
                            ? `Próxima renovação em ${format(new Date(access.valido_ate), 'dd/MM/yyyy', { locale: ptBR })}.`
                            : isBlocked
                            ? 'Seus dados estão preservados. Assine um plano para reativar todos os recursos.'
                            : 'Gerencie sua assinatura, ciclo e faturas pelo portal seguro Stripe.'}
                        </p>
                      </div>
                    </div>

                    <SegmentedControl
                      options={[
                        { value: 'monthly' as const, label: 'Mensal' },
                        { value: 'annual' as const, label: 'Anual' },
                        { value: 'biennial' as const, label: '24 meses' },
                      ]}
                      value={billingInterval}
                      onChange={setBillingInterval}
                    />
                  </div>

                  {access?.cancelar_no_fim && access?.valido_ate && (
                    <div className="rounded-xl border border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] px-4 py-3 flex items-center gap-2.5 text-[13px] text-[var(--crm-warning)]">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        Cancelamento agendado para{' '}
                        {format(new Date(access.valido_ate), 'dd/MM/yyyy', { locale: ptBR })}. Você mantém acesso total até lá.
                      </span>
                    </div>
                  )}
                </FintechCard>

                {/* Uso do ciclo */}
                <FintechCard className="space-y-5">
                  <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Uso do ciclo</h2>
                  <div className="space-y-4">
                    {usageRows.map((row) => {
                      const pct = Math.min(100, Math.round((row.used / Math.max(row.limit, 1)) * 100))
                      const isHigh = pct >= 80
                      return (
                        <div key={row.label} className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="font-medium text-[var(--crm-text)]">{row.label}</span>
                            <span className="tabular-nums text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">
                                {row.used.toLocaleString('pt-BR')}
                              </strong>{' '}
                              / {row.limit.toLocaleString('pt-BR')} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[var(--crm-surface-2)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isHigh ? 'bg-[var(--crm-warning)]' : 'bg-[var(--crm-accent)]'
                              }`}
                              style={{ width: `${Math.max(pct, row.used > 0 ? 2 : 0)}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </FintechCard>
              </div>

              {/* Account Status Card */}
              <FintechCard className="lg:col-span-4 space-y-4">
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">Status da conta</h2>
                <div className="space-y-3 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--crm-text-muted)]">Plano atual</span>
                    <span className="font-semibold text-[var(--crm-text)]">{planLimits.name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--crm-text-muted)]">Status</span>
                    <StatusBadge tone={subscription?.status === 'past_due' ? 'warning' : 'success'}>
                      {subscription?.status === 'trialing'
                        ? 'Teste'
                        : subscription?.status === 'past_due'
                        ? 'Pendente'
                        : 'Ativo'}
                    </StatusBadge>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--crm-text-muted)]">Renovação</span>
                    <span className="font-semibold text-[var(--crm-text)] tabular-nums">
                      {subscription?.current_period_end
                        ? new Date(subscription.current_period_end).toLocaleDateString('pt-BR')
                        : '—'}
                    </span>
                  </div>
                </div>
                <div className="pt-2 border-t border-[var(--crm-border)] space-y-2">
                  <FintechButton
                    variant="contrast"
                    loading={openingPortal}
                    disabled={!canManageWorkspace}
                    onClick={() => void handleOpenBillingPortal()}
                    className="w-full"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Gerenciar faturas</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </FintechButton>
                </div>
              </FintechCard>
            </div>

            {plans.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {plans.map((plan) => {
                  const isCurrent =
                    isPaid && (access?.plano || '').toLowerCase() === plan.slug.toLowerCase()
                  const baseMonthly = typeof plan.monthly_price === 'number' ? plan.monthly_price : null
                  const price =
                    baseMonthly == null
                      ? null
                      : billingInterval === 'annual'
                      ? Math.round(baseMonthly * 0.85)
                      : billingInterval === 'biennial'
                      ? Math.round(baseMonthly * 0.75)
                      : baseMonthly
                  const maxLeads = Number(plan.limits?.maxLeads ?? 0)
                  const maxUsers = Number(plan.limits?.maxUsers ?? 0)

                  return (
                    <FintechCard key={plan.id} className="flex flex-col justify-between gap-5">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[18px] font-semibold text-[var(--crm-text)]">
                            {plan.name}
                          </h3>
                          {isCurrent && <StatusBadge tone="success">Atual</StatusBadge>}
                        </div>
                        <p className="text-[28px] font-semibold text-[var(--crm-text)] tabular-nums">
                          {formatBillingPrice(price)}
                          <span className="text-[13px] font-normal text-[var(--crm-text-muted)]">
                            {' '}
                            /mês
                          </span>
                        </p>
                        {plan.description && (
                          <p className="text-[13px] text-[var(--crm-text-muted)]">
                            {plan.description}
                          </p>
                        )}
                        <ul className="space-y-2 pt-2 text-[13px] text-[var(--crm-text)]">
                          <li className="flex items-center gap-2">
                            <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                            <span>Todas as páginas do CRM desbloqueadas</span>
                          </li>
                          {maxLeads > 0 && (
                            <li className="flex items-center gap-2">
                              <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                              <span>Até {maxLeads.toLocaleString('pt-BR')} leads/mês</span>
                            </li>
                          )}
                          {maxUsers > 0 && (
                            <li className="flex items-center gap-2">
                              <Check className="w-4 h-4 text-[#40C4AA] shrink-0" />
                              <span>Até {maxUsers} usuários</span>
                            </li>
                          )}
                        </ul>
                      </div>

                      <FintechButton
                        variant={plan.slug === 'professional' ? 'primary' : 'contrast'}
                        disabled={!canManageWorkspace || isCurrent}
                        loading={checkoutPlan === plan.slug}
                        onClick={() => void handleCheckoutPlan(plan.slug)}
                        className="w-full"
                      >
                        {isCurrent ? 'Plano ativo' : isPaid ? 'Mudar plano' : 'Assinar'}
                      </FintechButton>
                    </FintechCard>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}

      {/* Tab 6: Localização */}
      {tab === 'localizacao' && (
        <FintechCard className="max-w-4xl space-y-5">
          <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
            Preferências regionais
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--crm-text)]">Idioma</label>
              <select
                value={locPrefs.language}
                onChange={(e) =>
                  setLocPrefs((l) => ({
                    ...l,
                    language: e.target.value as 'pt-BR' | 'en' | 'es',
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                Fuso horário
              </label>
              <select
                value={locPrefs.timezone}
                onChange={(e) => setLocPrefs((l) => ({ ...l, timezone: e.target.value }))}
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
              >
                <option value="America/Sao_Paulo">America/Sao_Paulo (Brasília)</option>
                <option value="America/Manaus">America/Manaus</option>
                <option value="America/Fortaleza">America/Fortaleza</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/Lisbon">Europe/Lisbon</option>
                <option value="UTC">UTC</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--crm-text)]">Moeda</label>
              <select
                value={locPrefs.currency}
                onChange={(e) =>
                  setLocPrefs((l) => ({ ...l, currency: e.target.value as 'BRL' | 'USD' | 'EUR' }))
                }
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
              >
                <option value="BRL">Real (R$)</option>
                <option value="USD">Dólar (US$)</option>
                <option value="EUR">Euro (€)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[13px] font-medium text-[var(--crm-text)]">
                Formato de data
              </label>
              <select
                value={locPrefs.dateFormat}
                onChange={(e) =>
                  setLocPrefs((l) => ({
                    ...l,
                    dateFormat: e.target.value as 'dd/MM/yyyy' | 'MM/dd/yyyy',
                  }))
                }
                className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] cursor-pointer"
              >
                <option value="dd/MM/yyyy">DD/MM/AAAA</option>
                <option value="MM/dd/yyyy">MM/DD/AAAA</option>
              </select>
            </div>
          </div>
        </FintechCard>
      )}
    </div>
  )
}
