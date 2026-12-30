import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import type { Tables } from '@/types/database'
import { toast } from 'sonner'
import { AdminAffiliatesPanel } from '@/components/admin/AdminAffiliatesPanel'
import { AdminSystemErrorsPanel } from '@/components/admin/AdminSystemErrorsPanel'
import { AdminReset2faPanel } from '@/components/admin/AdminReset2faPanel'
import { AdminWahaHealthPanel } from '@/components/admin/AdminWahaHealthPanel'
import {
  ShieldAlert,
  Handshake,
  Plus,
  ArrowRight,
  Building2,
  Users,
  BarChart3,
  MessageSquare,
  Radio,
  UserPlus,
  ShieldCheck,
  Trash2,
  Bot,
  KeyRound,
  PlugZap,
  CheckCircle2,
  Loader2,
  ClipboardList,
  Calendar,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react'

type Tenant = Tables<'tenants'> & {
  is_custom_plan?: boolean
  custom_plan_name?: string | null
  custom_limits?: {
    maxLeadsPerMonth?: number
    maxUsers?: number
    aiCreditsMonthly?: number
    maxWhatsappMessages?: number
    maxWhatsappNumbers?: number
  } | null
}

interface AdminUserRow {
  id: string
  email: string
  nome: string
  is_super_admin: boolean
  created_at: string
  last_sign_in_at: string | null
  workspaces: Array<{ tenant_id: string; tenant_nome: string; role: string }>
}

interface PlatformStats {
  total_tenants: number
  total_users: number
  total_contacts: number
  total_messages: number
  active_sessions: number
}

type AIProvider = 'openai' | 'gemini' | 'anthropic' | 'openai_compatible'

const AI_MODEL_SUGGESTIONS: Record<AIProvider, string[]> = {
  openai: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  anthropic: ['claude-3-5-haiku-latest', 'claude-3-7-sonnet-latest'],
  openai_compatible: ['llama-3.3-70b-versatile', 'openai/gpt-4o-mini'],
}

export function AdminPage() {
  const { profile, user } = useAuth()
  const { switchTenant, refreshTenants } = useTenant()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'overview' | 'tenants' | 'users' | 'mfa' | 'ai' | 'onboarding' | 'demos' | 'affiliates' | 'errors'>('overview')
  const [unresolvedErrorCount, setUnresolvedErrorCount] = useState(0)
  const [demoBookings, setDemoBookings] = useState<
    Array<{
      id: string
      name: string
      phone: string
      email: string | null
      company_name: string
      role: string
      niche: string
      pain_point: string
      scheduled_start: string
      source: string
      status: 'scheduled' | 'completed' | 'cancelled' | 'no_show'
      google_event_link: string | null
      whatsapp_notified_at: string | null
      metadata?: {
        lead_whatsapp_sent?: boolean
        support_email_sent?: boolean
      } | null
      created_at: string
    }>
  >([])
  const [loadingDemos, setLoadingDemos] = useState(false)
  const [demosError, setDemosError] = useState<string | null>(null)
  const [onboardingItems, setOnboardingItems] = useState<
    Array<{
      id: string
      user_id: string
      workspace_id: string
      user_email: string | null
      user_name: string | null
      organization_name: string | null
      completed: boolean
      completed_at: string | null
      updated_at: string
      answers: {
        welcome?: {
          country?: string
          language?: string
          timezone?: string
          annualRevenue?: string
          segment?: string
          goal?: string
          businessAddress?: string
          googleMapsUrl?: string
        }
        knowledge?: {
          description?: string
          tone?: string
          faqs?: string
          skills?: Array<{ nome?: string; descricao?: string }>
          products?: Array<{ nome?: string; preco?: number | null; descricao?: string }>
        }
        qualification?: { questions?: string[] }
        team?: { invites?: Array<{ email?: string; role?: string }>; skipped?: boolean }
      }
      source: string
    }>
  >([])
  const [loadingOnboarding, setLoadingOnboarding] = useState(false)
  const [onboardingError, setOnboardingError] = useState<string | null>(null)
  const [onboardingSearch, setOnboardingSearch] = useState('')
  const [onboardingFilter, setOnboardingFilter] = useState<'all' | 'completed' | 'in_progress'>('all')
  const [expandedOnboardingId, setExpandedOnboardingId] = useState<string | null>(null)
  const [stats, setStats] = useState<PlatformStats | null>(null)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [users, setUsers] = useState<AdminUserRow[]>([])
  const [adminAlerts, setAdminAlerts] = useState<
    Array<{
      id: string
      workflow_name: string | null
      error_message: string | null
      criado_em: string
    }>
  >([])
  const [loading, setLoading] = useState(true)

  // Novo tenant
  const [nome, setNome] = useState('')
  const [ownerEmail, setOwnerEmail] = useState('')
  const [plano, setPlano] = useState('pro')
  const [creatingTenant, setCreatingTenant] = useState(false)

  // Novo usuário
  const [newUserEmail, setNewUserEmail] = useState('')
  const [newUserNome, setNewUserNome] = useState('')
  const [newUserPass, setNewUserPass] = useState('')
  const [newUserSuper, setNewUserSuper] = useState(false)
  const [newUserTenantId, setNewUserTenantId] = useState('')
  const [newUserCreateWs, setNewUserCreateWs] = useState(false)
  const [newUserWsName, setNewUserWsName] = useState('')
  const [newUserPlanMode, setNewUserPlanMode] = useState<'start' | 'professional' | 'business' | 'sob_medida'>('start')
  const newUserRole: 'owner' | 'admin' | 'agente' = 'agente'
  const [creatingUser, setCreatingUser] = useState(false)

  // Modal Plano Sob Medida / Limites personalizados
  const [editingLimitsTenant, setEditingLimitsTenant] = useState<Tenant | null>(null)
  const [limitsForm, setLimitsForm] = useState({
    plan_mode: 'sob_medida' as 'start' | 'professional' | 'business' | 'sob_medida',
    custom_plan_name: 'Plano Sob Medida',
    maxLeadsPerMonth: '5000',
    maxUsers: '20',
    aiCreditsMonthly: '10000',
    maxWhatsappMessages: '10000',
    maxWhatsappNumbers: '10',
  })
  const [savingLimits, setSavingLimits] = useState(false)

  // Assistente (LLM Global)
  const [aiProvider, setAiProvider] = useState<AIProvider>('openai')
  const [aiModel, setAiModel] = useState('gpt-4o-mini')
  const [aiBaseUrl, setAiBaseUrl] = useState('')
  const [aiApiKey, setAiApiKey] = useState('')
  const [aiKeyMasked, setAiKeyMasked] = useState('')
  const [aiConfigured, setAiConfigured] = useState(false)
  const [aiAtivo, setAiAtivo] = useState(false)
  const [aiMaxTokens, setAiMaxTokens] = useState(1500)
  const [aiUpdatedAt, setAiUpdatedAt] = useState<string | null>(null)
  const [loadingAi, setLoadingAi] = useState(false)
  const [savingAi, setSavingAi] = useState(false)
  const [testingAi, setTestingAi] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<{
    ok: boolean
    latency_ms?: number
    preview?: string
    error?: string
  } | null>(null)


  const loadAll = async () => {
    setLoading(true)
    const [tRes, sRes, uRes, eRes, sysCountRes] = await Promise.all([
      supabase.from('tenants').select('*').order('criado_em', { ascending: false }),
      supabase.rpc('admin_platform_stats'),
      supabase.rpc('admin_list_users'),
      (supabase as unknown as {
        from: (t: string) => {
          select: (cols: string) => {
            order: (col: string, opts: { ascending: boolean }) => {
              limit: (n: number) => Promise<{
                data: Array<{
                  id: string
                  workflow_name: string | null
                  error_message: string | null
                  criado_em: string
                }> | null
              }>
            }
          }
        }
      })
        .from('n8n_workflow_errors')
        .select('id, workflow_name, error_message, criado_em')
        .order('criado_em', { ascending: false })
        .limit(10),
      fetch('/api/admin/system-errors?status=open', { credentials: 'include', cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
    if (tRes.data) setTenants(tRes.data)
    if (sRes.data) setStats(sRes.data as unknown as PlatformStats)
    if (uRes.data) setUsers(uRes.data as unknown as AdminUserRow[])
    if (eRes?.data) setAdminAlerts(eRes.data)
    if (sysCountRes && typeof sysCountRes.unresolvedCount === 'number') {
      setUnresolvedErrorCount(sysCountRes.unresolvedCount)
    }
    setLoading(false)
  }

  useEffect(() => {
    if (profile?.is_super_admin) {
      loadAll()
    }
  }, [profile?.is_super_admin])

  const loadAiConfig = async () => {
    setLoadingAi(true)
    const { data, error } = await supabase.functions.invoke('admin-ai-config', {
      body: { action: 'get' },
    })
    setLoadingAi(false)
    if (error || data?.error) {
      toast.error(data?.error || 'Erro ao carregar configuração da Assistente.')
      return
    }
    setAiConfigured(Boolean(data?.configured))
    setAiProvider((data?.provider || 'openai') as AIProvider)
    setAiModel(data?.model || 'gpt-4o-mini')
    setAiBaseUrl(data?.base_url || '')
    setAiKeyMasked(data?.api_key_masked || '')
    setAiAtivo(Boolean(data?.ativo))
    setAiMaxTokens(Number(data?.max_output_tokens || 1500))
    setAiUpdatedAt(data?.atualizado_em || null)
  }

  useEffect(() => {
    if (profile?.is_super_admin && tab === 'ai') {
      loadAiConfig()
    }
    if (profile?.is_super_admin && tab === 'onboarding') {
      setLoadingOnboarding(true)
      setOnboardingError(null)
      fetch('/api/admin/onboarding-responses', { credentials: 'include' })
        .then(async (res) => {
          const json = (await res.json().catch(() => ({}))) as {
            items?: typeof onboardingItems
            error?: string
          }
          if (!res.ok) {
            throw new Error(json.error || 'Erro ao carregar respostas do onboarding.')
          }
          setOnboardingItems(Array.isArray(json.items) ? json.items : [])
        })
        .catch((err) => {
          setOnboardingError(err instanceof Error ? err.message : 'Erro ao carregar respostas.')
        })
        .finally(() => setLoadingOnboarding(false))
    }
    if (profile?.is_super_admin && tab === 'demos') {
      setLoadingDemos(true)
      setDemosError(null)
      fetch('/api/admin/demo-bookings', { credentials: 'include', cache: 'no-store' })
        .then(async (res) => {
          const json = (await res.json().catch(() => ({}))) as {
            items?: typeof demoBookings
            error?: string
          }
          if (!res.ok) throw new Error(json.error || 'Erro ao carregar demonstrações.')
          setDemoBookings(Array.isArray(json.items) ? json.items : [])
        })
        .catch((err) => {
          setDemosError(err instanceof Error ? err.message : 'Erro ao carregar demonstrações.')
        })
        .finally(() => setLoadingDemos(false))
    }
  }, [profile?.is_super_admin, tab])

  const handleSaveAiConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingAi(true)
    setAiTestResult(null)
    const { data, error } = await supabase.functions.invoke('admin-ai-config', {
      body: {
        action: 'save',
        provider: aiProvider,
        model: aiModel.trim(),
        base_url: aiBaseUrl.trim() || null,
        api_key: aiApiKey.trim() || undefined,
        ativo: aiAtivo,
        max_output_tokens: aiMaxTokens,
      },
    })
    setSavingAi(false)
    if (error || data?.error) {
      toast.error(data?.error || 'Erro ao salvar provedor de IA.')
      return
    }
    setAiConfigured(true)
    setAiKeyMasked(data?.api_key_masked || aiKeyMasked)
    setAiUpdatedAt(data?.atualizado_em || new Date().toISOString())
    setAiApiKey('')
    toast.success('Configuração da Assistente salva com criptografia AES-256-GCM!')
  }

  const handleTestAiConfig = async () => {
    setTestingAi(true)
    setAiTestResult(null)
    const { data, error } = await supabase.functions.invoke('admin-ai-config', {
      body: {
        action: 'test',
        provider: aiProvider,
        model: aiModel.trim(),
        base_url: aiBaseUrl.trim() || null,
        api_key: aiApiKey.trim() || undefined,
      },
    })
    setTestingAi(false)
    if (error) {
      setAiTestResult({ ok: false, error: error.message || 'Falha ao chamar função de teste.' })
      return
    }
    setAiTestResult(data)
    if (data?.ok) {
      toast.success(`Conexão validada em ${data.latency_ms}ms!`)
    } else {
      toast.error(data?.error || 'Falha ao validar API Key.')
    }
  }

  if (!profile?.is_super_admin) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <div className="space-y-2 max-w-sm">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-lg font-bold">Acesso Restrito</h2>
          <p className="text-xs text-slate-500">
            Esta área é exclusiva para o administrador da OS Automation.
          </p>
        </div>
      </div>
    )
  }

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim() || !ownerEmail.trim()) return
    setCreatingTenant(true)
    const { data, error } = await supabase.functions.invoke('admin-create-tenant', {
      body: { nome: nome.trim(), owner_email: ownerEmail.trim(), plano },
    })
    setCreatingTenant(false)
    if (error || data?.error) {
      toast.error(data?.error || 'Erro ao criar tenant.')
    } else {
      toast.success('Workspace criado e convite enviado ao owner!')
      setNome('')
      setOwnerEmail('')
      await refreshTenants()
      loadAll()
    }
  }

  const handleUpdateTenant = async (t: Tenant, newPlano: string, newIa: boolean) => {
    const { error } = await supabase.rpc('admin_update_tenant', {
      p_tenant_id: t.id,
      p_plano: newPlano,
      p_ia_ativa: newIa,
    })
    if (error) toast.error('Erro ao atualizar workspace.')
    else {
      toast.success('Workspace atualizado.')
      loadAll()
    }
  }

  const openLimitsModal = (t: Tenant) => {
    const cl = t.custom_limits || {}
    const mode = t.is_custom_plan
      ? 'sob_medida'
      : t.plano === 'business'
      ? 'business'
      : t.plano === 'professional'
      ? 'professional'
      : 'start'
    setLimitsForm({
      plan_mode: mode,
      custom_plan_name: t.custom_plan_name || 'Plano Sob Medida',
      maxLeadsPerMonth: String(cl.maxLeadsPerMonth ?? 5000),
      maxUsers: String(cl.maxUsers ?? 20),
      aiCreditsMonthly: String(cl.aiCreditsMonthly ?? 10000),
      maxWhatsappMessages: String(cl.maxWhatsappMessages ?? 10000),
      maxWhatsappNumbers: String(cl.maxWhatsappNumbers ?? 10),
    })
    setEditingLimitsTenant(t)
  }

  const handleSaveCustomLimits = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingLimitsTenant) return
    setSavingLimits(true)
    try {
      const res = await fetch('/api/admin/workspaces/limits', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: editingLimitsTenant.id,
          plan_mode: limitsForm.plan_mode,
          custom_plan_name:
            limitsForm.plan_mode === 'sob_medida' ? limitsForm.custom_plan_name.trim() : null,
          custom_limits:
            limitsForm.plan_mode === 'sob_medida'
              ? {
                  maxLeadsPerMonth: Math.max(1, Number(limitsForm.maxLeadsPerMonth) || 500),
                  maxUsers: Math.max(1, Number(limitsForm.maxUsers) || 3),
                  aiCreditsMonthly: Math.max(1, Number(limitsForm.aiCreditsMonthly) || 500),
                  maxWhatsappMessages: Math.max(1, Number(limitsForm.maxWhatsappMessages) || 1000),
                  maxWhatsappNumbers: Math.max(1, Number(limitsForm.maxWhatsappNumbers) || 2),
                }
              : null,
        }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(json.error || 'Erro ao atualizar limites do workspace.')
        return
      }
      toast.success('Limites e plano atualizados com segurança!')
      setEditingLimitsTenant(null)
      await loadAll()
    } finally {
      setSavingLimits(false)
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUserEmail.trim() || !newUserPass.trim()) return
    if (newUserPass.length < 12) {
      toast.error('A senha deve ter no mínimo 12 caracteres.')
      return
    }
    setCreatingUser(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          password: newUserPass,
          nome: newUserNome.trim() || newUserEmail.split('@')[0],
          is_super_admin: newUserSuper,
          tenant_id: newUserCreateWs ? undefined : newUserTenantId || undefined,
          role: newUserRole,
          create_workspace: newUserCreateWs,
          workspace_name: newUserWsName.trim() || undefined,
          plan_mode: newUserPlanMode,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok || data.error) {
        toast.error(data.error || 'Erro ao criar conta.')
      } else {
        toast.success('Conta criada com sucesso!')
        setNewUserEmail('')
        setNewUserNome('')
        setNewUserPass('')
        setNewUserSuper(false)
        setNewUserCreateWs(false)
        setNewUserWsName('')
        await loadAll()
      }
    } finally {
      setCreatingUser(false)
    }
  }

  const handleToggleSuperAdmin = async (u: AdminUserRow) => {
    const { error } = await supabase.rpc('admin_toggle_super_admin', {
      p_user_id: u.id,
      p_is_super: !u.is_super_admin,
    })
    if (error) {
      toast.error(error.message || 'Erro ao alterar permissão ADM.')
    } else {
      toast.success(
        !u.is_super_admin ? `${u.nome} promovido a Super ADM.` : `${u.nome} removido de Super ADM.`
      )
      loadAll()
    }
  }

  const handleAssignWorkspace = async (
    userId: string,
    tenantId: string,
    role: 'owner' | 'admin' | 'agente'
  ) => {
    if (!tenantId) return
    const { error } = await supabase.rpc('admin_assign_user_tenant', {
      p_user_id: userId,
      p_tenant_id: tenantId,
      p_role: role,
    })
    if (error) toast.error('Erro ao vincular usuário.')
    else {
      toast.success('Vínculo atualizado!')
      loadAll()
    }
  }

  const handleRemoveWorkspace = async (userId: string, tenantId: string) => {
    const { error } = await supabase.rpc('admin_remove_user_tenant', {
      p_user_id: userId,
      p_tenant_id: tenantId,
    })
    if (error) toast.error('Erro ao desvincular.')
    else {
      toast.success('Usuário desvinculado do workspace.')
      loadAll()
    }
  }

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6 max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#1D4ED8]" />
            <h1 className="text-2xl font-bold text-[#F8F9FB]">
              Gestão ADM · OS Automation
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Painel exclusivo do administrador para gerenciar o app, workspaces e usuários
          </p>
        </div>

        <div className="flex flex-wrap items-center bg-[var(--crm-surface)] p-1 rounded-xl border border-[var(--crm-border)] gap-0.5">
          {(
            [
              { id: 'overview', label: 'Visão Geral', icon: BarChart3 },
              { id: 'tenants', label: 'Workspaces', icon: Building2 },
              { id: 'users', label: 'Usuários', icon: Users },
              { id: 'onboarding', label: 'Respostas Onboarding', icon: ClipboardList },
              { id: 'demos', label: 'Demonstrações', icon: Calendar },
              { id: 'affiliates', label: 'Associados & Saques', icon: Handshake },
              { id: 'mfa', label: 'Reset 2FA', icon: ShieldCheck },
              {
                id: 'errors',
                label: unresolvedErrorCount > 0 ? `Erros & Logs (${unresolvedErrorCount})` : 'Erros & Logs',
                icon: ShieldAlert,
              },
              { id: 'ai', label: 'Assistente (LLM)', icon: Bot },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${tab === item.id
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[var(--crm-text-muted)] hover:text-[var(--crm-text)]'
                  }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Aba 1: Visão Geral */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <AdminWahaHealthPanel />
          {adminAlerts.length > 0 && (
            <div className="p-4 rounded-2xl bg-[var(--crm-danger-soft)] border border-[var(--crm-danger)]/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--crm-danger-text)]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Alertas internos de IA e automações ({adminAlerts.length})</span>
                </div>
                <span className="text-[11px] text-[var(--crm-text-muted)]">
                  Visível apenas para Super ADM (admin.temp)
                </span>
              </div>
              <div className="divide-y divide-[var(--crm-border)]/60 max-h-52 overflow-y-auto">
                {adminAlerts.map((al) => (
                  <div key={al.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--crm-text)]">
                        {al.workflow_name || 'Alerta de sistema'}
                      </p>
                      <p className="text-[var(--crm-text-muted)] break-words">
                        {al.error_message || 'Erro registrado na execução.'}
                      </p>
                    </div>
                    <span className="text-[11px] text-[var(--crm-text-subtle)] shrink-0 tabular-nums">
                      {al.criado_em ? new Date(al.criado_em).toLocaleString('pt-BR') : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="p-4 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Workspaces</span>
                <Building2 className="w-4 h-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold">{stats?.total_tenants ?? tenants.length}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Usuários</span>
                <Users className="w-4 h-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold">{stats?.total_users ?? users.length}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Contatos</span>
                <Users className="w-4 h-4 text-slate-600" />
              </div>
              <p className="text-2xl font-extrabold">{stats?.total_contacts ?? 0}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Mensagens</span>
                <MessageSquare className="w-4 h-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold">{stats?.total_messages ?? 0}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                <span>Sessões WAHA</span>
                <Radio className="w-4 h-4 text-[#1D4ED8]" />
              </div>
              <p className="text-2xl font-extrabold">{stats?.active_sessions ?? 0}</p>
            </div>
          </div>

          {loading && (
            <p className="text-xs text-slate-400">Carregando estatísticas da plataforma...</p>
          )}
        </div>
      )}

      {/* Aba 2: Workspaces */}
      {tab === 'tenants' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateTenant}
            className="p-5 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[180px] space-y-1">
              <label className="text-xs font-semibold">Nome do Workspace</label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Clínica OdontoPrime"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="flex-1 min-w-[200px] space-y-1">
              <label className="text-xs font-semibold">E-mail do Owner</label>
              <input
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="dono@empresa.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="w-32 space-y-1">
              <label className="text-xs font-semibold">Plano</label>
              <select
                value={plano}
                onChange={(e) => setPlano(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              >
                <option value="free">Free</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingTenant}
              className="px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {creatingTenant ? 'Criando...' : 'Criar Workspace'}
            </button>
          </form>

          <div className="bg-[#1A1B25] rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-500 font-semibold">
                <tr>
                  <th className="p-3">Workspace</th>
                  <th className="p-3">Slug</th>
                  <th className="p-3">Plano</th>
                  <th className="p-3">IA Global</th>
                  <th className="p-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tenants.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-bold flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#1D4ED8]" />
                      {t.nome}
                    </td>
                    <td className="p-3 text-[var(--crm-text-muted)]">{t.slug}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {t.is_custom_plan ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                            {t.custom_plan_name || 'Sob Medida'}
                          </span>
                        ) : (
                          <select
                            value={t.plano}
                            onChange={(e) => handleUpdateTenant(t, e.target.value, t.ia_ativa)}
                            className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs uppercase font-semibold"
                          >
                            <option value="starter">Start</option>
                            <option value="professional">Professional</option>
                            <option value="business">Business</option>
                          </select>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <button
                        onClick={() => handleUpdateTenant(t, t.plano, !t.ia_ativa)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${t.ia_ativa
                          ? 'bg-blue-100 text-[#1D4ED8] dark:bg-blue-900/40 dark:text-blue-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                      >
                        {t.ia_ativa ? 'Ativa' : 'Inativa'}
                      </button>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openLimitsModal(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                        >
                          Limites
                        </button>
                        <button
                          onClick={() => {
                            switchTenant(t.id)
                            navigate('/dashboard')
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A1B25] text-white hover:bg-[#1D4ED8] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Entrar <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Aba 3: Usuários do App */}
      {tab === 'users' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateUser}
            className="p-5 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
          >
            <div className="md:col-span-1 space-y-1">
              <label className="text-xs font-semibold">Nome</label>
              <input
                type="text"
                value={newUserNome}
                onChange={(e) => setNewUserNome(e.target.value)}
                placeholder="Nome"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-semibold">E-mail *</label>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="usuario@empresa.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="text-xs font-semibold">Senha *</label>
              <input
                type="password"
                required
                minLength={12}
                value={newUserPass}
                onChange={(e) => setNewUserPass(e.target.value)}
                placeholder="Min. 12 chars"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>
            <div className="md:col-span-1 space-y-1">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newUserCreateWs}
                  onChange={(e) => setNewUserCreateWs(e.target.checked)}
                />
                Novo workspace
              </label>
              {newUserCreateWs ? (
                <select
                  value={newUserPlanMode}
                  onChange={(e) =>
                    setNewUserPlanMode(
                      e.target.value as 'start' | 'professional' | 'business' | 'sob_medida'
                    )
                  }
                  className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="start">Start (2 WA / 3 users)</option>
                  <option value="professional">Pro (7 WA / 15 users)</option>
                  <option value="business">Business (25 WA / 50 users)</option>
                  <option value="sob_medida">Plano Sob Medida</option>
                </select>
              ) : (
                <select
                  value={newUserTenantId}
                  onChange={(e) => setNewUserTenantId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                >
                  <option value="">Nenhum</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="md:col-span-1 flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={newUserSuper}
                  onChange={(e) => setNewUserSuper(e.target.checked)}
                />
                ADM
              </label>
              <button
                type="submit"
                disabled={creatingUser}
                className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Criar
              </button>
            </div>
          </form>

          <div className="bg-[#1A1B25] rounded-2xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-slate-500 font-semibold">
                <tr>
                  <th className="p-3">Usuário</th>
                  <th className="p-3">Nível</th>
                  <th className="p-3">Workspaces vinculados</th>
                  <th className="p-3 text-right">Vincular Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3">
                      <p className="font-bold text-[#F8F9FB]">{u.nome}</p>
                      <p className="text-[11px] text-slate-500">{u.email}</p>
                    </td>
                    <td className="p-3">
                      <button
                        disabled={u.id === user?.id}
                        onClick={() => handleToggleSuperAdmin(u)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer disabled:opacity-60 ${u.is_super_admin
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                      >
                        {u.is_super_admin ? 'Super ADM' : 'Usuário Padrão'}
                      </button>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {(u.workspaces || []).length === 0 ? (
                          <span className="text-slate-400">Sem vínculo</span>
                        ) : (
                          u.workspaces.map((w) => (
                            <span
                              key={w.tenant_id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-medium"
                            >
                              {w.tenant_nome} ({w.role})
                              <button
                                onClick={() => handleRemoveWorkspace(u.id, w.tenant_id)}
                                className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                title="Remover vínculo"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            handleAssignWorkspace(u.id, e.target.value, 'agente')
                            e.target.value = ''
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      >
                        <option value="" disabled>
                          + Adicionar a workspace...
                        </option>
                        {tenants.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nome}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Aba 4: Assistente (LLM Global) */}
      {tab === 'ai' && (
        <div className="space-y-4">
          <div className="p-5 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#2563EB]">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#F8F9FB]">
                  Provedor LLM da Assistente
                </h2>
                <p className="text-xs text-slate-500">
                  A chave inserida abaixo é criptografada no servidor (AES-256-GCM) e compartilhada
                  com isolamento multi-tenant e limite de 1.000 chars/semana por usuário.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs">
              {aiConfigured && aiKeyMasked ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Chave ativa ({aiKeyMasked})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-medium">
                  Chave ainda não configurada
                </span>
              )}
            </div>
          </div>

          {loadingAi ? (
            <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando configurações da Assistente...
            </div>
          ) : (
            <form
              onSubmit={handleSaveAiConfig}
              className="p-6 rounded-2xl bg-[#1A1B25] border border-slate-200 dark:border-slate-700 space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Provedor de IA *</label>
                  <select
                    value={aiProvider}
                    onChange={(e) => {
                      const next = e.target.value as AIProvider
                      setAiProvider(next)
                      setAiModel(AI_MODEL_SUGGESTIONS[next][0])
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <option value="openai">OpenAI (GPT-4o / GPT-4.1)</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="anthropic">Anthropic (Claude)</option>
                    <option value="openai_compatible">
                      Endpoint Compatível OpenAI (Groq, OpenRouter, Together)
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Modelo *</label>
                  <input
                    type="text"
                    required
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="Ex: gpt-4o-mini"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-xs text-[var(--crm-text)]"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {AI_MODEL_SUGGESTIONS[aiProvider].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setAiModel(m)}
                        className="px-2 py-0.5 rounded bg-[var(--crm-surface-2)] border border-[var(--crm-border)] hover:bg-[var(--crm-surface-3)] text-[11px] text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer transition-colors"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#2563EB]" />
                    API Key do Provedor {aiConfigured ? '(opcional para manter atual)' : '*'}
                  </label>
                  <input
                    type="password"
                    required={!aiConfigured}
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    autoComplete="new-password"
                    placeholder={
                      aiConfigured
                        ? `Deixe vazio para manter ${aiKeyMasked || 'a chave salva'}`
                        : 'Cole sua API Key secreta (sk-..., AIza..., sk-ant-...)'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-xs text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    URL Base {aiProvider === 'openai_compatible' ? '*' : '(opcional)'}
                  </label>
                  <input
                    type="url"
                    required={aiProvider === 'openai_compatible'}
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    placeholder={
                      aiProvider === 'openai_compatible'
                        ? 'https://api.groq.com/openai/v1'
                        : 'Padrão oficial do provedor'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-xs text-[var(--crm-text)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Limite de tokens por resposta</label>
                  <input
                    type="number"
                    min={256}
                    max={4096}
                    value={aiMaxTokens}
                    onChange={(e) => setAiMaxTokens(Number(e.target.value) || 1500)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-xs text-[var(--crm-text)]"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 w-full bg-slate-50 dark:bg-slate-800/60">
                    <input
                      type="checkbox"
                      checked={aiAtivo}
                      onChange={(e) => setAiAtivo(e.target.checked)}
                      className="w-4 h-4 accent-[#2563EB]"
                    />
                    <div>
                      <p className="text-xs font-semibold">Ativar Assistente no CRM</p>
                      <p className="text-[11px] text-slate-500">
                        Libera o assistente comercial para os usuários dos workspaces
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {aiTestResult && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    aiTestResult.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {aiTestResult.ok ? (
                    <span>
                      Conexão bem-sucedida ({aiTestResult.latency_ms}ms), retorno: &ldquo;
                      {aiTestResult.preview}&rdquo;
                    </span>
                  ) : (
                    <span>Falha no teste: {aiTestResult.error}</span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">
                  {aiUpdatedAt
                    ? `Última atualização: ${new Date(aiUpdatedAt).toLocaleString('pt-BR')}`
                    : 'Nenhuma configuração gravada ainda'}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestAiConfig}
                    disabled={testingAi || savingAi}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {testingAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PlugZap className="w-3.5 h-3.5 text-[#2563EB]" />
                    )}
                    Testar Conexão
                  </button>
                  <button
                    type="submit"
                    disabled={savingAi || testingAi}
                    className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    Salvar Provedor IA
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
      {/* Aba: Respostas do Onboarding (exclusivo Super Admin) */}
      {tab === 'onboarding' && (() => {
        const query = onboardingSearch.trim().toLowerCase()
        const filtered = onboardingItems.filter((item) => {
          if (onboardingFilter === 'completed' && !item.completed) return false
          if (onboardingFilter === 'in_progress' && item.completed) return false
          if (!query) return true
          const hay = [
            item.user_name,
            item.user_email,
            item.organization_name,
            item.answers?.welcome?.segment,
            item.answers?.welcome?.country,
            item.answers?.knowledge?.description,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
          return hay.includes(query)
        })
        const REVENUE_LABELS: Record<string, string> = {
          ate_300k: 'Até R$ 300 mil / ano',
          '300k_1_5m': 'R$ 300 mil a R$ 1,5 milhão / ano',
          '1_5m_10m': 'R$ 1,5 milhão a R$ 10 milhões / ano',
          acima_10m: 'Acima de R$ 10 milhões / ano',
        }
        const SEGMENT_LABELS: Record<string, string> = {
          saas: 'SaaS / Tecnologia',
          ecommerce: 'E-commerce',
          clinic: 'Clínica / Saúde',
          real_estate: 'Imobiliária',
          agency: 'Agência / Serviços',
          education: 'Educação',
        }
        const GOAL_LABELS: Record<string, string> = {
          attend: 'Atender 24h',
          qualify: 'Qualificar leads',
          schedule: 'Agendar reuniões',
        }

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[var(--crm-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={onboardingSearch}
                  onChange={(e) => setOnboardingSearch(e.target.value)}
                  placeholder="Buscar por nome, e-mail, empresa ou segmento..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-xs text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Todos (${onboardingItems.length})` },
                    {
                      id: 'completed',
                      label: `Concluídos (${onboardingItems.filter((i) => i.completed).length})`,
                    },
                    {
                      id: 'in_progress',
                      label: `Em andamento (${onboardingItems.filter((i) => !i.completed).length})`,
                    },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setOnboardingFilter(flt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors border ${
                      onboardingFilter === flt.id
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                        : 'bg-[var(--crm-surface-2)] text-[var(--crm-text-muted)] border-[var(--crm-border)] hover:text-[var(--crm-text)]'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            {onboardingError && (
              <div className="rounded-xl border border-[var(--crm-danger)]/35 bg-[var(--crm-danger-soft)] px-4 py-3 text-xs text-[var(--crm-danger-text)]">
                {onboardingError}
              </div>
            )}

            {loadingOnboarding ? (
              <div className="flex items-center gap-2 text-xs text-[var(--crm-text-muted)] p-6">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Carregando respostas reais do onboarding...</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-10 text-center space-y-2">
                <ClipboardList className="w-8 h-8 text-[var(--crm-text-subtle)] mx-auto" />
                <p className="text-sm font-semibold text-[var(--crm-text)]">
                  Nenhuma resposta encontrada
                </p>
                <p className="text-xs text-[var(--crm-text-muted)]">
                  Assim que novos usuários responderem ao onboarding, os registros aparecerão aqui em tempo real.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((item) => {
                  const isOpen = expandedOnboardingId === item.id
                  const w = item.answers?.welcome
                  const k = item.answers?.knowledge
                  const q = item.answers?.qualification
                  const tm = item.answers?.team
                  const displayDate = item.completed_at || item.updated_at

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedOnboardingId(isOpen ? null : item.id)}
                        className="w-full p-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--crm-text)]">
                              {item.user_name || item.user_email || 'Usuário sem nome'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                                item.completed
                                  ? 'bg-[var(--crm-success-soft)] text-[var(--crm-success-text)] border-[var(--crm-success)]/35'
                                  : 'bg-[var(--crm-warning-soft)] text-[var(--crm-warning-text)] border-[var(--crm-warning)]/35'
                              }`}
                            >
                              {item.completed ? 'Concluído' : 'Em andamento'}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--crm-text-muted)] truncate">
                            {item.user_email || 'Sem e-mail'} ·{' '}
                            {item.organization_name || 'Workspace'}
                            {w?.segment ? ` · ${SEGMENT_LABELS[w.segment] || w.segment}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[11px] text-[var(--crm-text-subtle)] tabular-nums">
                            {displayDate ? new Date(displayDate).toLocaleString('pt-BR') : ''}
                          </span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-[var(--crm-text-muted)]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[var(--crm-text-muted)]" />
                          )}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-[var(--crm-border)] bg-[var(--crm-surface-2)]/60 p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-1.5">
                            <h4 className="font-semibold text-[var(--crm-text)]">Boas-vindas e Empresa</h4>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">País / Idioma:</strong>{' '}
                              {w?.country || 'Não informado'} / {w?.language || 'Não informado'}
                            </p>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">Fuso horário:</strong>{' '}
                              {w?.timezone || 'Não informado'}
                            </p>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">Faturamento anual:</strong>{' '}
                              {w?.annualRevenue
                                ? REVENUE_LABELS[w.annualRevenue] || w.annualRevenue
                                : 'Não informado'}
                            </p>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">Segmento:</strong>{' '}
                              {w?.segment ? SEGMENT_LABELS[w.segment] || w.segment : 'Não informado'}
                            </p>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">Objetivo:</strong>{' '}
                              {w?.goal ? GOAL_LABELS[w.goal] || w.goal : 'Não informado'}
                            </p>
                            {w?.businessAddress && (
                              <p className="text-[var(--crm-text-muted)]">
                                <strong className="text-[var(--crm-text)]">Endereço:</strong>{' '}
                                {w.businessAddress}
                              </p>
                            )}
                            {w?.googleMapsUrl && (
                              <p className="text-[var(--crm-text-muted)] break-all">
                                <strong className="text-[var(--crm-text)]">Google Maps:</strong>{' '}
                                {w.googleMapsUrl}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-1.5">
                            <h4 className="font-semibold text-[var(--crm-text)]">Agente de IA</h4>
                            <p className="text-[var(--crm-text-muted)]">
                              <strong className="text-[var(--crm-text)]">Tom de voz:</strong>{' '}
                              {k?.tone || 'Não informado'}
                            </p>
                            {k?.description && (
                              <p className="text-[var(--crm-text-muted)]">
                                <strong className="text-[var(--crm-text)]">Descrição:</strong>{' '}
                                {k.description}
                              </p>
                            )}
                            {k?.faqs && (
                              <p className="text-[var(--crm-text-muted)] whitespace-pre-wrap">
                                <strong className="text-[var(--crm-text)]">FAQs:</strong> {k.faqs}
                              </p>
                            )}
                            {Array.isArray(k?.skills) && k.skills.length > 0 && (
                              <p className="text-[var(--crm-text-muted)]">
                                <strong className="text-[var(--crm-text)]">Skills:</strong>{' '}
                                {k.skills.map((s) => s.nome).filter(Boolean).join(', ')}
                              </p>
                            )}
                            {Array.isArray(k?.products) && k.products.length > 0 && (
                              <p className="text-[var(--crm-text-muted)]">
                                <strong className="text-[var(--crm-text)]">Produtos:</strong>{' '}
                                {k.products
                                  .map((p) =>
                                    p.preco != null ? `${p.nome} (R$ ${p.preco})` : p.nome
                                  )
                                  .filter(Boolean)
                                  .join(', ')}
                              </p>
                            )}
                          </div>

                          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-1.5">
                            <h4 className="font-semibold text-[var(--crm-text)]">Qualificação</h4>
                            {Array.isArray(q?.questions) && q.questions.length > 0 ? (
                              <ul className="list-disc list-inside text-[var(--crm-text-muted)] space-y-1">
                                {q.questions.map((question, idx) => (
                                  <li key={idx}>{question}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-[var(--crm-text-subtle)]">Sem perguntas registradas.</p>
                            )}
                          </div>

                          <div className="rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-3.5 space-y-1.5">
                            <h4 className="font-semibold text-[var(--crm-text)]">Equipe</h4>
                            {Array.isArray(tm?.invites) && tm.invites.length > 0 ? (
                              <ul className="list-disc list-inside text-[var(--crm-text-muted)] space-y-1">
                                {tm.invites.map((inv, idx) => (
                                  <li key={idx}>
                                    {inv.email} ({inv.role})
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-[var(--crm-text-subtle)]">
                                {tm?.skipped
                                  ? 'Etapa pulada pelo usuário.'
                                  : 'Nenhum convite enviado no onboarding.'}
                              </p>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })()}

      {/* Aba: Demonstrações Agendadas (exclusivo Super Admin) */}
      {tab === 'demos' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--crm-text)]">
                Demonstrações & Assessorias Agendadas
              </h2>
              <p className="text-xs text-[var(--crm-text-muted)]">
                Leads capturados pelo Flowy AI (Landing Page e Assessoria Gratuita no CRM) com envio
                automático de confirmação por WhatsApp e e-mail para support@flowik.online.
              </p>
            </div>
            <span className="rounded-full border border-[var(--crm-border)] bg-[var(--crm-surface)] px-3 py-1 text-xs font-semibold text-[var(--crm-text)]">
              {demoBookings.length} agendamento(s)
            </span>
          </div>

          {loadingDemos ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
            </div>
          ) : demosError ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-200">
              {demosError}
            </div>
          ) : demoBookings.length === 0 ? (
            <div className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-10 text-center text-xs text-[var(--crm-text-muted)]">
              Nenhuma demonstração agendada ainda.
            </div>
          ) : (
            <div className="space-y-3">
              {demoBookings.map((b) => {
                const digits = (b.phone || '').replace(/\D/g, '')
                const waNumber = digits.length <= 11 ? `55${digits}` : digits
                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--crm-text)]">
                            {b.name}
                          </span>
                          <span className="text-xs font-medium text-[var(--crm-text-muted)]">
                            · {b.company_name} ({b.role})
                          </span>
                          <span className="rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 px-2 py-0.5 text-[10.5px] font-semibold">
                            {b.source === 'crm_advisory_promo' ? 'Assessoria CRM' : 'Landing Page'}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--crm-text-muted)]">
                          <strong>Horário:</strong>{' '}
                          {new Date(b.scheduled_start).toLocaleString('pt-BR')} ·{' '}
                          <strong>Nicho:</strong> {b.niche} · <strong>WhatsApp:</strong> {b.phone}
                          {b.email ? ` · ${b.email}` : ''}
                        </p>
                        <p className="text-xs text-[var(--crm-text)]">
                          <strong>Dor:</strong> {b.pain_point}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={b.status}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as typeof b.status
                            const res = await fetch('/api/admin/demo-bookings', {
                              method: 'PATCH',
                              credentials: 'include',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: b.id, status: nextStatus }),
                            })
                            if (res.ok) {
                              setDemoBookings((prev) =>
                                prev.map((row) =>
                                  row.id === b.id ? { ...row, status: nextStatus } : row
                                )
                              )
                              toast.success('Status atualizado!')
                            } else {
                              toast.error('Erro ao atualizar status.')
                            }
                          }}
                          className="rounded-lg border border-[var(--crm-border)] bg-[var(--crm-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--crm-text)]"
                        >
                          <option value="scheduled">Agendada</option>
                          <option value="completed">Concluída</option>
                          <option value="cancelled">Cancelada</option>
                          <option value="no_show">Não compareceu</option>
                        </select>
                        <a
                          href={`https://wa.me/${waNumber}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold"
                        >
                          WhatsApp
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        {b.google_event_link && (
                          <a
                            href={b.google_event_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--crm-border)] px-3 py-1.5 text-xs font-semibold text-[var(--crm-text)]"
                          >
                            Agenda
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--crm-text-muted)]">
                      <span>
                        Alerta dono WA: {b.whatsapp_notified_at ? 'Enviado' : 'Pendente'}
                      </span>
                      <span>·</span>
                      <span>
                        Boas-vindas lead WA: {b.metadata?.lead_whatsapp_sent ? 'Enviado' : 'Pendente'}
                      </span>
                      <span>·</span>
                      <span>
                        E-mail support@flowik.online:{' '}
                        {b.metadata?.support_email_sent ? 'Enviado' : 'Pendente'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Aba: Associados, Saques com Comprovante & Rastreio de Placas */}
      {tab === 'affiliates' && <AdminAffiliatesPanel />}

      {tab === 'mfa' && <AdminReset2faPanel />}

      {tab === 'errors' && (
        <AdminSystemErrorsPanel onUnresolvedCountChange={setUnresolvedErrorCount} />
      )}

      {editingLimitsTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveCustomLimits}
            className="w-full max-w-lg rounded-2xl bg-[var(--crm-surface)] border border-[var(--crm-border)] p-6 space-y-4 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[var(--crm-text)]">
                Editar limites: {editingLimitsTenant.nome}
              </h3>
              <p className="text-xs text-[var(--crm-text-muted)]">
                Alteração exclusiva Super ADM, inviolável no banco de dados.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1 sm:col-span-2">
                <label className="font-semibold text-[var(--crm-text)]">Modalidade do plano</label>
                <select
                  value={limitsForm.plan_mode}
                  onChange={(e) =>
                    setLimitsForm((f) => ({
                      ...f,
                      plan_mode: e.target.value as 'start' | 'professional' | 'business' | 'sob_medida',
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                >
                  <option value="start">Start (2 WhatsApp / 3 usuários)</option>
                  <option value="professional">Professional (7 WhatsApp / 15 usuários)</option>
                  <option value="business">Business (25 WhatsApp / 50 usuários)</option>
                  <option value="sob_medida">Plano Sob Medida (limites personalizados)</option>
                </select>
              </div>

              {limitsForm.plan_mode === 'sob_medida' && (
                <>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-semibold text-[var(--crm-text)]">Nome do plano</label>
                    <input
                      type="text"
                      value={limitsForm.custom_plan_name}
                      onChange={(e) =>
                        setLimitsForm((f) => ({ ...f, custom_plan_name: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-[var(--crm-text)]">Leads / mês</label>
                    <input
                      type="number"
                      min={1}
                      value={limitsForm.maxLeadsPerMonth}
                      onChange={(e) =>
                        setLimitsForm((f) => ({ ...f, maxLeadsPerMonth: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-[var(--crm-text)]">Total de usuários</label>
                    <input
                      type="number"
                      min={1}
                      value={limitsForm.maxUsers}
                      onChange={(e) => setLimitsForm((f) => ({ ...f, maxUsers: e.target.value }))}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-[var(--crm-text)]">Créditos de IA / mês</label>
                    <input
                      type="number"
                      min={1}
                      value={limitsForm.aiCreditsMonthly}
                      onChange={(e) =>
                        setLimitsForm((f) => ({ ...f, aiCreditsMonthly: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-[var(--crm-text)]">Números WhatsApp</label>
                    <input
                      type="number"
                      min={1}
                      value={limitsForm.maxWhatsappNumbers}
                      onChange={(e) =>
                        setLimitsForm((f) => ({ ...f, maxWhatsappNumbers: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="font-semibold text-[var(--crm-text)]">Mensagens WhatsApp / mês</label>
                    <input
                      type="number"
                      min={1}
                      value={limitsForm.maxWhatsappMessages}
                      onChange={(e) =>
                        setLimitsForm((f) => ({ ...f, maxWhatsappMessages: e.target.value }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface-2)] text-[var(--crm-text)]"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLimitsTenant(null)}
                className="px-4 py-2 rounded-lg border border-[var(--crm-border)] text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingLimits}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingLimits ? 'Salvando...' : 'Salvar limites'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
