import React, { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Tables } from '@/types/database'

export type Tenant = Tables<'tenants'> & {
  organization_id?: string | null
  business_segment?: string | null
  team_size?: string | null
  onboarding_completed?: boolean
  onboarding_step?: number
  commercial_info?: Record<string, unknown> | null
  crm_preferences?: Record<string, unknown> | null
}

export interface TenantSubscription {
  id: string
  status: string
  stripe_customer_id: string | null
  current_period_end: string | null
  trial_ends_at: string | null
  plan_name: string | null
  plan_slug: string | null
}

export type MemberRole = 'owner' | 'admin' | 'agente'

interface TenantContextType {
  currentTenant: Tenant | null
  tenants: Tenant[]
  currentRole: MemberRole | null
  canManageWorkspace: boolean
  subscription: TenantSubscription | null
  hasActiveSubscription: boolean
  loading: boolean
  switchTenant: (tenantId: string) => void
  refreshTenants: (opts?: { silent?: boolean }) => Promise<void>
}

const TenantContext = createContext<TenantContextType | undefined>(undefined)

export function TenantProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, loading: authLoading } = useAuth()
  const [currentTenant, setCurrentTenant] = useState<Tenant | null>(null)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [rolesByTenant, setRolesByTenant] = useState<Map<string, MemberRole>>(() => new Map())
  const [subscription, setSubscription] = useState<TenantSubscription | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)

  const loadSubscriptionForTenant = async (tenant: Tenant | null) => {
    if (!tenant?.organization_id) {
      setSubscription(null)
      return
    }
    try {
      const { data } = await (supabase as unknown as {
        from: (t: string) => {
          select: (s: string) => {
            eq: (c: string, v: string) => {
              maybeSingle: () => Promise<{
                data: {
                  id: string
                  status: string
                  stripe_customer_id: string | null
                  current_period_end: string | null
                  trial_ends_at: string | null
                  plan?: { name?: string; slug?: string } | Array<{ name?: string; slug?: string }> | null
                } | null
              }>
            }
          }
        }
      })
        .from('subscriptions')
        .select('id, status, stripe_customer_id, current_period_end, trial_ends_at, plan:plans(name, slug)')
        .eq('organization_id', tenant.organization_id)
        .maybeSingle()

      if (data) {
        const planObj = Array.isArray(data.plan) ? data.plan[0] : data.plan
        setSubscription({
          id: data.id,
          status: data.status,
          stripe_customer_id: data.stripe_customer_id,
          current_period_end: data.current_period_end,
          trial_ends_at: data.trial_ends_at ?? null,
          plan_name: planObj?.name ?? null,
          plan_slug: planObj?.slug ?? null,
        })
      } else {
        setSubscription(null)
      }
    } catch {
      setSubscription(null)
    }
  }

  const fetchTenants = async (opts?: { silent?: boolean }) => {
    const isSilent = Boolean(opts?.silent)
    if (!user) {
      setTenants([])
      setCurrentTenant(null)
      setSubscription(null)
      setLoadedUserId(null)
      setLoading(false)
      return
    }
    try {
      if (!isSilent) {
        setLoading(true)
      }
      let [tenantsRes, memberRes] = await Promise.all([
        supabase
          .from('tenants')
          .select('*')
          .order('criado_em', { ascending: true }),
        supabase
          .from('tenant_members')
          .select('tenant_id, role')
          .eq('user_id', user.id),
      ])

      if (!tenantsRes.error && (tenantsRes.data || []).length === 0) {
        try {
          await supabase.rpc('ensure_workspace', {
            p_nome: profile?.nome || user.email?.split('@')[0] || 'Meu workspace',
          })
          ;[tenantsRes, memberRes] = await Promise.all([
            supabase
              .from('tenants')
              .select('*')
              .order('criado_em', { ascending: true }),
            supabase
              .from('tenant_members')
              .select('tenant_id, role')
              .eq('user_id', user.id),
          ])
        } catch {
          // Non-fatal recovery attempt
        }
      }

      if (tenantsRes.error) {
        console.warn('Aviso ao buscar tenants:', tenantsRes.error.message)
        setTenants([])
        setRolesByTenant(new Map())
        setCurrentTenant(null)
        setSubscription(null)
        return
      }

      const tenantList = (tenantsRes.data || []) as Tenant[]
      const memberRows = (memberRes.data || []) as Array<{ tenant_id: string; role?: MemberRole | null }>
      const roleMap = new Map<string, MemberRole>()
      for (const m of memberRows) {
        const normalized: MemberRole =
          m.role === 'owner' || m.role === 'admin' || m.role === 'agente' ? m.role : 'agente'
        roleMap.set(m.tenant_id, normalized)
      }
      setRolesByTenant(roleMap)
      const ownTenantIds = new Set(memberRows.map((m) => m.tenant_id))
      const roleRank = (id: string) => {
        const r = roleMap.get(id)
        return r === 'owner' ? 0 : r === 'admin' ? 1 : 2
      }
      const prioritizedTenants = [...tenantList].sort((a, b) => {
        const aOwn = ownTenantIds.has(a.id) ? 0 : 1
        const bOwn = ownTenantIds.has(b.id) ? 0 : 1
        if (aOwn !== bOwn) return aOwn - bOwn
        return roleRank(a.id) - roleRank(b.id)
      })
      setTenants(prioritizedTenants)

      const savedTenantId = localStorage.getItem('tenant-id')
      let active: Tenant | null = null
      if (
        savedTenantId &&
        prioritizedTenants.some((t) => t.id === savedTenantId) &&
        (profile?.is_super_admin || ownTenantIds.has(savedTenantId))
      ) {
        active = prioritizedTenants.find((t) => t.id === savedTenantId) || null
      } else if (ownTenantIds.size > 0) {
        active = prioritizedTenants.find((t) => ownTenantIds.has(t.id)) || null
        if (active) localStorage.setItem('tenant-id', active.id)
      } else if (profile?.is_super_admin && prioritizedTenants.length > 0) {
        active = prioritizedTenants[0]
        localStorage.setItem('tenant-id', prioritizedTenants[0].id)
      }
      setCurrentTenant(active)
      await loadSubscriptionForTenant(active)
    } catch (err) {
      console.error('Erro inesperado ao buscar tenants:', err)
      setTenants([])
      setCurrentTenant(null)
      setSubscription(null)
    } finally {
      setLoadedUserId(user.id)
      if (!isSilent) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    if (authLoading) return
    void fetchTenants()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, authLoading])

  const switchTenant = (tenantId: string) => {
    const found = tenants.find((t) => t.id === tenantId)
    if (found) {
      setCurrentTenant(found)
      localStorage.setItem('tenant-id', found.id)
      loadSubscriptionForTenant(found)
    }
  }

  const isTrialValid = Boolean(
    subscription &&
      (subscription.status === 'trialing' || subscription.status === 'trial') &&
      (!subscription.trial_ends_at ||
        new Date(subscription.trial_ends_at).getTime() > Date.now())
  )

  const hasActiveSubscription = Boolean(
    profile?.is_super_admin || subscription?.status === 'active' || isTrialValid
  )

  const currentRole: MemberRole | null = currentTenant
    ? rolesByTenant.get(currentTenant.id) ?? (profile?.is_super_admin ? 'owner' : null)
    : null

  const canManageWorkspace = Boolean(
    profile?.is_super_admin || currentRole === 'owner' || currentRole === 'admin'
  )

  const effectiveLoading =
    authLoading || loading || (Boolean(user?.id) && loadedUserId !== user?.id)

  return (
    <TenantContext.Provider
      value={{
        currentTenant,
        tenants,
        currentRole,
        canManageWorkspace,
        subscription,
        hasActiveSubscription,
        loading: effectiveLoading,
        switchTenant,
        refreshTenants: (opts?: { silent?: boolean }) => fetchTenants({ silent: opts?.silent ?? true }),
      }}
    >
      {children}
    </TenantContext.Provider>
  )
}

export function useTenant() {
  const context = useContext(TenantContext)
  if (!context) {
    throw new Error('useTenant deve ser usado dentro de TenantProvider')
  }
  return context
}
