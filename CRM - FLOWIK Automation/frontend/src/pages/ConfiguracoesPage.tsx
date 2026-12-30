import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useAccess } from '@/contexts/AccessContext'
import { useTenant } from '@/contexts/TenantContext'
import { useTheme } from '@/contexts/ThemeContext'
import { SegurancaSection } from '@/pages/SegurancaPage'
import { AuditoriaSection } from '@/pages/AuditoriaPage'
import { UsuarioPage } from '@/pages/UsuarioPage'
import { InvoicesSection } from '@/components/settings/InvoicesSection'
import { Refund7DaysCard } from '@/components/billing/Refund7DaysCard'
import { playNotificationSound } from '@/lib/notificationSound'
import {
  DEFAULT_NOTIFICATION_PREFS,
  normalizeNotificationPrefs,
  readLocalNotificationPrefs,
  writeLocalNotificationPrefs,
  type NotificationPrefs,
} from '@/lib/notificationPrefs'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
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
  Check,
  CreditCard,
  ExternalLink,
  Eye,
  Play,
  Volume1,
  Volume2,
  VolumeX,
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

type SettingsTab =
  | 'conta'
  | 'notificacoes'
  | 'seguranca'
  | 'auditoria'
  | 'localizacao'
  | 'notas_fiscais'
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

interface LocalizationPrefs {
  language: 'pt-BR' | 'en' | 'es'
  timezone: string
  currency: 'BRL' | 'USD' | 'EUR'
  dateFormat: 'dd/MM/yyyy' | 'MM/dd/yyyy'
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
  const { access, refetchAccess } = useAccess()
  const { theme, setTheme } = useTheme()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialTab = useMemo<SettingsTab>(() => {
    const t = searchParams.get('tab')
    if (t === 'plano' || t === 'billing') return 'billing'
    if (
      t === 'conta' ||
      t === 'notificacoes' ||
      t === 'seguranca' ||
      t === 'auditoria' ||
      t === 'localizacao' ||
      t === 'notas_fiscais'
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
  const [companyLegalName, setCompanyLegalName] = useState('')
  const [companyCnpj, setCompanyCnpj] = useState('')
  const [companyPhone, setCompanyPhone] = useState('')
  const [companyEmail, setCompanyEmail] = useState('')
  const [companyAddress, setCompanyAddress] = useState('')
  const [membersCount, setMembersCount] = useState(1)

  // Notificações & Localização
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(() =>
    readLocalNotificationPrefs()
  )
  const [locPrefs, setLocPrefs] = useState<LocalizationPrefs>(DEFAULT_LOCALIZATION)
  const [businessAddress, setBusinessAddress] = useState('')
  const [googleMapsUrl, setGoogleMapsUrl] = useState('')

  // Uso / Plano / Billing
  const [contactsCount, setContactsCount] = useState(0)
  const [aiCreditsUsed, setAiCreditsUsed] = useState(0)
  const [openingPortal, setOpeningPortal] = useState(false)
  const [plans, setPlans] = useState<BillingPlanItem[]>([])
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('annual')
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null)
  const autoCheckoutTriggeredRef = useRef(false)
  const [autoCheckoutBanner, setAutoCheckoutBanner] = useState(false)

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
        const merged = normalizeNotificationPrefs(prefs.notifications as Partial<NotificationPrefs>)
        setNotifPrefs(merged)
        writeLocalNotificationPrefs(merged)
      } else {
        setNotifPrefs(readLocalNotificationPrefs())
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
      const savedLoc = prefs.business_location as { address?: string; google_maps_url?: string } | undefined
      const savedCompany = (prefs.company_info || {}) as {
        legal_name?: string
        cnpj?: string
        phone?: string
        email?: string
        address?: string
      }
      const tenantAny = currentTenant as unknown as {
        business_address?: string | null
        google_maps_url?: string | null
        proposal_settings?: Record<string, unknown> | null
      }
      const propSet = (tenantAny.proposal_settings || {}) as Record<string, unknown>
      setBusinessAddress(tenantAny.business_address || savedLoc?.address || '')
      setGoogleMapsUrl(tenantAny.google_maps_url || savedLoc?.google_maps_url || '')
      setCompanyLegalName(savedCompany.legal_name || String(propSet.company_name || currentTenant.nome || ''))
      setCompanyCnpj(savedCompany.cnpj || String(propSet.company_cnpj || ''))
      setCompanyPhone(savedCompany.phone || String(propSet.company_phone || ''))
      setCompanyEmail(savedCompany.email || String(propSet.company_email || ''))
      setCompanyAddress(savedCompany.address || String(propSet.company_address || tenantAny.business_address || savedLoc?.address || ''))

      const [mRes, cRes, msgRes, pRes] = await Promise.all([
        supabase
          .from('tenant_members')
          .select('user_id', { count: 'exact', head: true })
          .eq('tenant_id', currentTenant.id),
        supabase
          .from('contacts')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', currentTenant.id),
        supabase
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .eq('tenant_id', currentTenant.id)
          .eq('direcao', 'out'),
        supabase
          .from('plans')
          .select('id, slug, name, description, monthly_price, currency, ordem, limits')
          .eq('is_active', true)
          .order('ordem', { ascending: true }),
      ])

      setMembersCount(mRes.count ?? 1)
      setContactsCount(cRes.count || 0)
      if (pRes.data) setPlans(pRes.data as unknown as BillingPlanItem[])

      let aiUsageSum = 0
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

        aiUsageSum = (aiRes.data || []).reduce((acc, r) => acc + (r.quantity || 0), 0)
      }
      setAiCreditsUsed(Math.max(aiUsageSum, msgRes.count || 0))
    } finally {
      setLoading(false)
    }
  }, [currentTenant])

  useEffect(() => {
    void loadDetails()
  }, [loadDetails])

  const planSlug = resolvePlanSlug(subscription?.plan_slug || currentTenant?.plano)
  const basePlanLimits = PLAN_LIMITS_BY_SLUG[planSlug]
  const customLimits = access?.custom_limits || null
  const planLimits = {
    name: access?.is_custom_plan ? access.custom_plan_name || 'Plano Sob Medida' : basePlanLimits.name,
    maxLeads:
      typeof customLimits?.maxLeadsPerMonth === 'number' && customLimits.maxLeadsPerMonth > 0
        ? customLimits.maxLeadsPerMonth
        : basePlanLimits.maxLeads,
    maxUsers:
      typeof customLimits?.maxUsers === 'number' && customLimits.maxUsers > 0
        ? customLimits.maxUsers
        : basePlanLimits.maxUsers,
    maxAiCredits:
      typeof customLimits?.aiCreditsMonthly === 'number' && customLimits.aiCreditsMonthly > 0
        ? customLimits.aiCreditsMonthly
        : basePlanLimits.maxAiCredits,
  }

  const persistNotifPrefs = async (next: NotificationPrefs) => {
    writeLocalNotificationPrefs(next)
    if (!currentTenant) return
    const currentPrefs = (currentTenant.crm_preferences || {}) as Record<string, unknown>
    await (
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
        crm_preferences: {
          ...currentPrefs,
          notifications: next,
        },
      })
      .eq('id', currentTenant.id)
  }

  const updateNotifPrefs = (
    updater: (prev: NotificationPrefs) => NotificationPrefs,
    persistNow = true
  ) => {
    setNotifPrefs((prev) => {
      const next = normalizeNotificationPrefs(updater(prev))
      if (persistNow) {
        void persistNotifPrefs(next)
      } else {
        writeLocalNotificationPrefs(next)
      }
      return next
    })
  }

  const handleTogglePushMethod = async (nextChecked: boolean) => {
    if (
      nextChecked &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      try {
        const result = await Notification.requestPermission()
        if (result === 'denied') {
          toast.error('Permissão de notificações bloqueada no navegador.')
          updateNotifPrefs((p) => ({ ...p, methods: { ...p.methods, push: false } }))
          return
        }
      } catch {
        // continue gracefully
      }
    }
    updateNotifPrefs((p) => ({ ...p, methods: { ...p.methods, push: nextChecked } }))
    toast.success(
      nextChecked ? 'Notificações push ativadas.' : 'Notificações push desativadas.'
    )
  }

  const handleSaveChanges = async () => {
    if (!currentTenant) return
    setSaving(true)
    try {
      const currentPrefs = (currentTenant.crm_preferences || {}) as Record<string, unknown>
      writeLocalNotificationPrefs(notifPrefs)
      const cleanAddress = businessAddress.trim() || companyAddress.trim()
      const cleanMapsUrl = googleMapsUrl.trim()
      const cleanCnpjDigits = companyCnpj.replace(/\D/g, '')
      const cleanLegalName = companyLegalName.trim()
      const cleanPhone = companyPhone.trim()
      const cleanEmail = companyEmail.trim()
      const cleanCompanyAddr = companyAddress.trim()

      if (tab === 'conta') {
        if (!cleanLegalName) {
          toast.error('Informe a Razão Social / Nome da empresa (obrigatório).')
          setSaving(false)
          return
        }
        if (cleanCnpjDigits.length !== 11 && cleanCnpjDigits.length !== 14) {
          toast.error('Informe um CNPJ (14 dígitos) ou CPF (11 dígitos) válido (obrigatório).')
          setSaving(false)
          return
        }
        if (!cleanPhone) {
          toast.error('Informe o telefone comercial da empresa (obrigatório).')
          setSaving(false)
          return
        }
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          toast.error('Informe um e-mail comercial válido da empresa (obrigatório).')
          setSaving(false)
          return
        }
        if (!cleanCompanyAddr) {
          toast.error('Informe o endereço completo da empresa (obrigatório).')
          setSaving(false)
          return
        }
      }

      if (cleanMapsUrl && !/^https?:\/\//i.test(cleanMapsUrl)) {
        toast.error('Informe um link válido do Google Maps começando com https://')
        setSaving(false)
        return
      }
      const currentPropSettings = (
        ((currentTenant as unknown as { proposal_settings?: Record<string, unknown> | null }).proposal_settings) || {}
      ) as Record<string, unknown>
      const baseUpdate: Record<string, unknown> = {
        nome: workspaceName.trim() || currentTenant.nome,
        crm_preferences: {
          ...currentPrefs,
          notifications: notifPrefs,
          localization: locPrefs,
          company_info: {
            legal_name: cleanLegalName,
            cnpj: companyCnpj.trim(),
            phone: cleanPhone,
            email: cleanEmail,
            address: cleanCompanyAddr,
          },
          business_location: {
            address: cleanAddress || null,
            google_maps_url: cleanMapsUrl || null,
          },
        },
        proposal_settings: {
          ...currentPropSettings,
          ...(cleanLegalName ? { company_name: cleanLegalName } : {}),
          ...(companyCnpj.trim() ? { company_cnpj: companyCnpj.trim() } : {}),
          ...(cleanPhone ? { company_phone: cleanPhone } : {}),
          ...(cleanEmail ? { company_email: cleanEmail } : {}),
          ...(cleanCompanyAddr ? { company_address: cleanCompanyAddr } : {}),
        },
      }
      const extendedUpdate: Record<string, unknown> = {
        ...baseUpdate,
        business_address: cleanAddress || null,
        google_maps_url: cleanMapsUrl || null,
      }
      const tbl = supabase as unknown as {
        from: (t: string) => {
          update: (v: Record<string, unknown>) => {
            eq: (c: string, val: string) => Promise<{ error: { message: string } | null }>
          }
        }
      }
      let { error } = await tbl.from('tenants').update(extendedUpdate).eq('id', currentTenant.id)
      if (error && /column .* does not exist/i.test(error.message || '')) {
        const retry = await tbl.from('tenants').update(baseUpdate).eq('id', currentTenant.id)
        error = retry.error
      }
      if (error) throw error

      // Sync address & Google Maps link into active AI agents' empresa_info
      if (cleanAddress || cleanMapsUrl) {
        const { data: agentRows } = await supabase
          .from('ai_agents')
          .select('id, empresa_info')
          .eq('tenant_id', currentTenant.id)
        for (const ag of agentRows || []) {
          const prevInfo =
            ag.empresa_info && typeof ag.empresa_info === 'object' && !Array.isArray(ag.empresa_info)
              ? (ag.empresa_info as Record<string, unknown>)
              : {}
          await supabase
            .from('ai_agents')
            .update({
              empresa_info: {
                ...prevInfo,
                ...(cleanAddress ? { localizacao: cleanAddress } : {}),
                ...(cleanMapsUrl ? { google_maps_url: cleanMapsUrl } : {}),
              },
            })
            .eq('id', ag.id)
            .eq('tenant_id', currentTenant.id)
        }
      }
      await refreshTenants()
      toast.success('Configurações salvas com sucesso.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar configurações.')
    } finally {
      setSaving(false)
    }
  }

  const handleCheckoutPlan = useCallback(
    async (planSlugTarget: string, intervalOverride?: BillingInterval) => {
      if (!currentTenant || !canManageWorkspace) return
      const effectiveInterval = intervalOverride || billingInterval
      setCheckoutPlan(planSlugTarget)
      try {
        const normalizedCurrency = (locPrefs.currency || 'BRL').toLowerCase()
        const cleanSlug = planSlugTarget.trim().toLowerCase()
        const normalizedPlanSlug =
          cleanSlug === 'start'
            ? 'starter'
            : cleanSlug === 'pro'
            ? 'professional'
            : cleanSlug
        const res = await fetch('/api/billing/checkout', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(currentTenant.organization_id
              ? { 'x-organization-id': currentTenant.organization_id }
              : {}),
          },
          body: JSON.stringify({
            planSlug: normalizedPlanSlug,
            billingInterval: effectiveInterval,
            currency: normalizedCurrency,
          }),
        })
        const data = (await res.json().catch(() => ({}))) as {
          checkoutUrl?: string
          error?: string
        }
        if (!res.ok || !data.checkoutUrl) {
          throw new Error(data.error || 'Erro ao iniciar checkout da Stripe.')
        }
        window.location.assign(data.checkoutUrl)
      } catch (err) {
        setAutoCheckoutBanner(false)
        toast.error(err instanceof Error ? err.message : 'Erro ao iniciar checkout.')
      } finally {
        setCheckoutPlan(null)
      }
    },
    [billingInterval, canManageWorkspace, currentTenant, locPrefs.currency]
  )

  useEffect(() => {
    const requestedPlan = searchParams.get('checkout_plan')
    const shouldAuto = searchParams.get('autocheckout') === '1'
    if (
      !requestedPlan ||
      !shouldAuto ||
      loading ||
      !currentTenant ||
      !canManageWorkspace ||
      autoCheckoutTriggeredRef.current
    ) {
      return
    }
    const rawBilling = searchParams.get('billing')
    const safeBilling: BillingInterval =
      rawBilling === 'monthly' || rawBilling === 'annual' || rawBilling === 'biennial'
        ? rawBilling
        : 'annual'
    autoCheckoutTriggeredRef.current = true
    setBillingInterval(safeBilling)
    setAutoCheckoutBanner(true)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('autocheckout')
    nextParams.delete('checkout_plan')
    nextParams.delete('billing')
    setSearchParams(nextParams, { replace: true })
    void handleCheckoutPlan(requestedPlan, safeBilling)
  }, [canManageWorkspace, currentTenant, handleCheckoutPlan, loading, searchParams, setSearchParams])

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
      const data = (await res.json().catch(() => ({}))) as {
        portalUrl?: string
        error?: string
      }
      if (res.ok && data.portalUrl) {
        window.location.assign(data.portalUrl)
        return
      }
      throw new Error(data.error || 'Nenhuma fatura encontrada para este workspace ainda.')
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível abrir o portal de faturas agora.'
      )
    } finally {
      setOpeningPortal(false)
    }
  }

  if (loading) {
    return <ConfiguracoesSkeleton />
  }

  const usageRows = [
    { label: 'Leads no ciclo', used: contactsCount, limit: planLimits.maxLeads },
    { label: 'Usuários ativos', used: membersCount, limit: planLimits.maxUsers },
    { label: 'Créditos de IA', used: aiCreditsUsed, limit: planLimits.maxAiCredits },
  ]

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto space-y-6">
      <PageHeader
        title="Configurações"
        subtitle="Gerencie workspace, notificações, segurança, auditoria, localização e assinatura"
        actions={
          <FintechButton variant="contrast" loading={saving} onClick={() => void handleSaveChanges()}>
            Salvar alterações
          </FintechButton>
        }
      />

      {autoCheckoutBanner && (
        <div className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/10 px-4 py-3 text-[13px] text-[var(--crm-text)] flex items-center gap-2.5">
          <CreditCard className="w-4 h-4 text-[#2563EB] shrink-0 animate-pulse" />
          <span>Redirecionando você para o pagamento seguro da Stripe...</span>
        </div>
      )}

      <UnderlineTabs<SettingsTab>
        activeId={tab}
        onChange={handleChangeTab}
        tabs={[
          { id: 'conta', label: 'Meu perfil' },
          { id: 'notificacoes', label: 'Notificações' },
          { id: 'seguranca', label: 'Privacidade e Segurança' },
          { id: 'auditoria', label: 'Auditoria' },
          { id: 'localizacao', label: 'Localização' },
          { id: 'notas_fiscais', label: 'Notas Fiscais' },
          { id: 'billing', label: 'Billing' },
        ]}
      />

      {/* Tab 1: Meu perfil (+ Workspace + Aparência) */}
      {tab === 'conta' && (
        <div className="space-y-6">
          <UsuarioPage embedded />
          <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crm-text)]">
                  Dados do workspace e da empresa
                </h2>
                <p className="text-[12.5px] text-[var(--crm-text-muted)]">
                  Campos marcados com <span className="text-red-500 font-semibold">*</span> são obrigatórios para emissão de propostas e conformidade legal.
                </p>
              </div>
              {(!companyCnpj.trim() || !companyLegalName.trim() || !companyAddress.trim()) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Cadastro empresarial pendente
                </span>
              )}
            </div>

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

              <div className="space-y-1.5">
                <label htmlFor="company-legal-name" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Razão Social / Nome da empresa <span className="text-red-500">*</span>
                </label>
                <input
                  id="company-legal-name"
                  type="text"
                  required
                  value={companyLegalName}
                  onChange={(e) => setCompanyLegalName(e.target.value)}
                  placeholder="Ex.: Minha Empresa Serviços Ltda"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="company-cnpj" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  CNPJ ou CPF <span className="text-red-500">*</span>
                </label>
                <input
                  id="company-cnpj"
                  type="text"
                  required
                  value={companyCnpj}
                  onChange={(e) => setCompanyCnpj(e.target.value)}
                  placeholder="00.000.000/0001-00"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] font-mono focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="company-phone" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Telefone comercial <span className="text-red-500">*</span>
                </label>
                <input
                  id="company-phone"
                  type="tel"
                  required
                  value={companyPhone}
                  onChange={(e) => setCompanyPhone(e.target.value)}
                  placeholder="+55 41 99999-9999"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="company-email" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  E-mail comercial <span className="text-red-500">*</span>
                </label>
                <input
                  id="company-email"
                  type="email"
                  required
                  value={companyEmail}
                  onChange={(e) => setCompanyEmail(e.target.value)}
                  placeholder="contato@suaempresa.com.br"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[14px] text-[var(--crm-text)] focus:outline-none focus:border-[var(--crm-accent)]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="company-address" className="block text-[13px] font-medium text-[var(--crm-text)]">
                  Endereço completo da empresa <span className="text-red-500">*</span>
                </label>
                <input
                  id="company-address"
                  type="text"
                  required
                  value={companyAddress}
                  onChange={(e) => setCompanyAddress(e.target.value)}
                  placeholder="Rua, número, bairro, cidade - UF, CEP"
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
          </div>
        </div>
      )}

      {/* Tab 2: Notificações (100% funcional + Volume do som) */}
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
              onChange={(v) => updateNotifPrefs((p) => ({ ...p, general: v }))}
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
              onChange={(v) => updateNotifPrefs((p) => ({ ...p, conversationAlerts: v }))}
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
              onChange={(v) => updateNotifPrefs((p) => ({ ...p, planLimitAlerts: v }))}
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
              onChange={(v) => updateNotifPrefs((p) => ({ ...p, weeklySummary: v }))}
              label="Resumo semanal de desempenho"
            />
          </FintechCard>

          <FintechCard className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-[15px] font-semibold text-[var(--crm-text)]">
                  Som das notificações
                </h2>
                <p className="text-[13px] text-[var(--crm-text-muted)]">
                  Ative ou ajuste o volume do som tocado ao receber mensagens e transbordos.
                </p>
              </div>
              <ToggleSwitch
                checked={notifPrefs.soundEnabled}
                onChange={(v) =>
                  updateNotifPrefs((p) => ({
                    ...p,
                    soundEnabled: v,
                    soundVolume: v && p.soundVolume === 0 ? DEFAULT_NOTIFICATION_PREFS.soundVolume : p.soundVolume,
                  }))
                }
                label="Ativar som das notificações"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                aria-label="Alternar mudo"
                onClick={() =>
                  updateNotifPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }))
                }
                className="w-9 h-9 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] flex items-center justify-center text-[var(--crm-text)] hover:bg-[var(--crm-surface-3)] transition-colors cursor-pointer shrink-0"
              >
                {!notifPrefs.soundEnabled || notifPrefs.soundVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[var(--crm-text-muted)]" />
                ) : notifPrefs.soundVolume < 50 ? (
                  <Volume1 className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <div className="flex-1 min-w-[180px] flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={!notifPrefs.soundEnabled}
                  value={notifPrefs.soundEnabled ? notifPrefs.soundVolume : 0}
                  onChange={(e) => {
                    const nextVol = Number(e.target.value)
                    updateNotifPrefs(
                      (p) => ({
                        ...p,
                        soundEnabled: nextVol > 0,
                        soundVolume: nextVol,
                      }),
                      false
                    )
                  }}
                  onMouseUp={() => void persistNotifPrefs(notifPrefs)}
                  onTouchEnd={() => void persistNotifPrefs(notifPrefs)}
                  aria-label="Volume do som de notificação"
                  className="w-full accent-[var(--crm-accent)] cursor-pointer disabled:opacity-50"
                />
                <span className="w-11 text-right text-[13px] font-semibold text-[var(--crm-text)] tabular-nums">
                  {notifPrefs.soundEnabled ? notifPrefs.soundVolume : 0}%
                </span>
              </div>

              <FintechButton
                variant="secondary"
                size="sm"
                onClick={() =>
                  playNotificationSound(
                    true,
                    notifPrefs.soundVolume > 0
                      ? notifPrefs.soundVolume
                      : DEFAULT_NOTIFICATION_PREFS.soundVolume
                  )
                }
              >
                <Play className="w-3.5 h-3.5" />
                <span>Testar som</span>
              </FintechButton>
            </div>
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
                  updateNotifPrefs((p) => ({ ...p, methods: { ...p.methods, email: v } }))
                }
                title="E-mail"
                description="Receba notificações no seu endereço de e-mail cadastrado."
              />
              <CheckboxRow
                checked={notifPrefs.methods.push}
                onChange={(v) => void handleTogglePushMethod(v)}
                title="Notificações push"
                description="Receba alertas imediatos no navegador durante o atendimento."
              />
            </div>
          </FintechCard>
        </div>
      )}

      {/* Tab 4: Segurança (2FA, sessões, chaves de API e LGPD) */}
      {tab === 'seguranca' && <SegurancaSection embedded />}

      {/* Tab 5: Auditoria (trilha imutável do workspace) */}
      {tab === 'auditoria' && <AuditoriaSection embedded />}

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
                  Modo visualização: apenas Owner e Admin podem assinar ou alterar o plano.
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
                              ? `Plano ${(access?.plano || planLimits.name).replace(/^./, (c) => c.toUpperCase())}`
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
                        { value: 'biennial' as const, label: 'Bianual' },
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
                    <StatusBadge
                      tone={
                        access?.acesso === 'bloqueado' ||
                        access?.status === 'expired' ||
                        subscription?.status === 'expired' ||
                        subscription?.status === 'canceled'
                          ? 'danger'
                          : subscription?.status === 'past_due'
                          ? 'warning'
                          : 'success'
                      }
                    >
                      {access?.acesso === 'bloqueado' ||
                      access?.status === 'expired' ||
                      subscription?.status === 'expired' ||
                      subscription?.status === 'canceled'
                        ? 'Expirado'
                        : subscription?.status === 'trialing'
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

            <Refund7DaysCard
              canManage={canManageWorkspace}
              isPaid={isPaid}
              onRefunded={() => {
                void refetchAccess()
              }}
            />

            {plans.length > 0 && (() => {
              const LANDING_PLAN_COPY: Record<
                string,
                { tagline: string; badge?: string; features: string[]; cta: string; ctaUpgrade: string }
              > = {
                start: {
                  tagline: 'Seu primeiro assistente de vendas com IA. Responde leads no WhatsApp enquanto você foca em fechar.',
                  features: [
                    'IA responde cada novo lead no WhatsApp dia e noite',
                    'Entende texto, áudio, imagens e PDFs',
                    'Pontuação do lead (quente, morno, frio) e resumo de intenção',
                    'Caixa de entrada compartilhada para toda a equipe',
                    'Pipeline de vendas com arrastar e soltar',
                    'Transferência para humano em 1 clique com histórico completo',
                    'Ensine a IA com FAQs e documentos da sua empresa',
                    'Login com Google e workspace isolado',
                    'Suporte padrão (resposta em até 1 dia útil)',
                  ],
                  cta: 'Começar no Start',
                  ctaUpgrade: 'Mudar para Start',
                },
                professional: {
                  tagline: 'Tudo do Start, mais automações e IA que aceleram seu funil e multiplicam conversões.',
                  badge: 'Mais escolhido',
                  features: [
                    'Tudo do plano Start incluído',
                    'Fluxos de qualificação automatizados: a IA pergunta, pontua e roteia',
                    'Múltiplos pipelines e etapas personalizadas',
                    'Regras de horário comercial: IA fora do expediente, equipe de dia',
                    'Assistente de IA no CRM para diagnósticos e sugestões',
                    'Papéis e permissões granulares para até 15 membros',
                    'Relatório semanal de performance (leads, tempo de resposta e conversão)',
                    'Suporte prioritário (primeira resposta em até 4 horas úteis)',
                  ],
                  cta: 'Desbloquear Professional',
                  ctaUpgrade: 'Evoluir para Professional',
                },
                business: {
                  tagline: 'Tudo do Professional, projetado para grandes equipes e operações de alto volume.',
                  badge: 'Escala total',
                  features: [
                    'Tudo do plano Professional incluído',
                    'Capacidade para 6.000 leads, 50 assentos e 15.000 créditos de IA/mês',
                    'IA multilíngue para operações em múltiplas regiões',
                    'Trilha de auditoria completa: quem fez o quê e quando',
                    'Governança avançada de equipes e relatórios customizados (CSV/JSON)',
                    'Onboarding dedicado com especialista Flowik',
                    'SLA prioritário (primeira resposta em até 1 hora útil)',
                    'Apoio em questionários de segurança e DPA',
                  ],
                  cta: 'Escalar com Business',
                  ctaUpgrade: 'Evoluir para Business',
                },
              }

              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  {plans.map((plan) => {
                    const slugKey = plan.slug.toLowerCase() === 'starter' ? 'start' : plan.slug.toLowerCase()
                    const isCurrent = isPaid && (access?.plano || '').toLowerCase() === plan.slug.toLowerCase()
                    const isPro = slugKey === 'professional'
                    const copy = LANDING_PLAN_COPY[slugKey]
                    const baseMonthly = typeof plan.monthly_price === 'number' ? plan.monthly_price : null
                    const price =
                      baseMonthly == null
                        ? null
                        : billingInterval === 'annual'
                        ? Math.round(baseMonthly * 0.85)
                        : billingInterval === 'biennial'
                        ? Math.round(baseMonthly * 0.75)
                        : baseMonthly
                    const maxLeads = Number(plan.limits?.maxLeads ?? (slugKey === 'start' ? 500 : slugKey === 'professional' ? 2000 : 6000))
                    const maxUsers = Number(plan.limits?.maxUsers ?? (slugKey === 'start' ? 3 : slugKey === 'professional' ? 15 : 50))
                    const maxAiCredits = Number(
                      (plan.limits as Record<string, unknown> | undefined)?.maxAiCredits ??
                        (slugKey === 'start' ? 500 : slugKey === 'professional' ? 3000 : 15000)
                    )

                    return (
                      <FintechCard
                        key={plan.id}
                        className={`flex flex-col justify-between gap-5 relative overflow-hidden ${
                          isPro
                            ? 'border-[#2563EB]/60 ring-1 ring-[#2563EB]/30 shadow-[0_18px_45px_rgba(37,99,235,0.12)]'
                            : ''
                        }`}
                      >
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-[18px] font-bold tracking-tight text-[var(--crm-text)] uppercase">
                              {plan.name.replace(/^./, (c) => c.toUpperCase())}
                            </h3>
                            {isCurrent ? (
                              <StatusBadge tone="success">Atual</StatusBadge>
                            ) : copy?.badge ? (
                              <StatusBadge tone={isPro ? 'info' : 'neutral'}>{copy.badge}</StatusBadge>
                            ) : null}
                          </div>

                          <div>
                            <p className="text-[30px] font-bold text-[var(--crm-text)] tabular-nums leading-none">
                              {formatBillingPrice(price)}
                              <span className="text-[13px] font-normal text-[var(--crm-text-muted)]">
                                {' '}
                                /mês
                              </span>
                            </p>
                            {billingInterval === 'annual' && (
                              <p className="text-[11.5px] font-medium text-[var(--crm-success-text)] mt-1">
                                Economia de 15% no ciclo anual
                              </p>
                            )}
                            {billingInterval === 'biennial' && (
                              <p className="text-[11.5px] font-medium text-[var(--crm-success-text)] mt-1">
                                Economia de 25% no ciclo bianual
                              </p>
                            )}
                          </div>

                          <p className="text-[12.5px] leading-relaxed text-[var(--crm-text-muted)]">
                            {copy?.tagline || plan.description}
                          </p>

                          <div className="rounded-xl bg-[var(--crm-surface-2)] border border-[var(--crm-border)] p-3 space-y-1.5 text-[12px] tabular-nums">
                            <div className="flex items-center justify-between">
                              <span className="text-[var(--crm-text-muted)]">Leads / mês</span>
                              <span className="font-semibold text-[var(--crm-text)]">
                                Até {maxLeads.toLocaleString('pt-BR')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[var(--crm-text-muted)]">Membros da equipe</span>
                              <span className="font-semibold text-[var(--crm-text)]">{maxUsers}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-[var(--crm-text-muted)]">Créditos de IA / mês</span>
                              <span className="font-semibold text-[var(--crm-text)]">
                                {maxAiCredits.toLocaleString('pt-BR')}
                              </span>
                            </div>
                          </div>

                          <ul className="space-y-2.5 pt-1 text-[12.5px] leading-snug text-[var(--crm-text)]">
                            {(copy?.features || ['Todas as páginas do CRM desbloqueadas']).map((feat) => (
                              <li key={feat} className="flex items-start gap-2">
                                <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isPro ? 'text-[#2563EB]' : 'text-[#40C4AA]'}`} />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <FintechButton
                          variant={isPro ? 'primary' : 'contrast'}
                          disabled={!canManageWorkspace || isCurrent}
                          loading={checkoutPlan === plan.slug}
                          onClick={() => {
                            const cleanSlug = plan.slug.trim().toLowerCase()
                            const normalized =
                              cleanSlug === 'start'
                                ? 'starter'
                                : cleanSlug === 'pro'
                                ? 'professional'
                                : cleanSlug
                            window.location.assign(
                              `/checkout?plan=${encodeURIComponent(normalized)}&billing=${encodeURIComponent(
                                billingInterval
                              )}&from=app`
                            )
                          }}
                          className="w-full"
                        >
                          {isCurrent
                            ? 'Plano ativo'
                            : isPaid
                            ? copy?.ctaUpgrade || 'Mudar plano'
                            : copy?.cta || 'Assinar'}
                        </FintechButton>
                      </FintechCard>
                    )
                  })}
                </div>
              )
            })()}
          </div>
        )
      })()}

      {/* Tab 6: Localização */}
      {tab === 'localizacao' && (
        <div className="space-y-5 max-w-4xl">
          <FintechCard className="space-y-5">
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
        </div>
      )}

      {tab === 'notas_fiscais' && currentTenant?.id && (
        <InvoicesSection tenantId={currentTenant.id} />
      )}
    </div>
  )
}
