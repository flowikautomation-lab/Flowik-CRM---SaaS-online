import React, { createContext, useContext, useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useTenant } from '@/contexts/TenantContext'

export interface AccessPageItem {
  slug: string
  nome: string
  liberada: boolean
  restrita_por_admin?: boolean
  titulo_bloqueio: string | null
  descricao: string | null
  beneficios: string[]
}

export interface AccessState {
  acesso: 'pago' | 'trial' | 'bloqueado'
  status: string | null
  plano: string | null
  is_custom_plan?: boolean
  custom_plan_name?: string | null
  custom_limits?: Record<string, number | null> | null
  trial_inicio: string | null
  trial_fim: string | null
  valido_ate: string | null
  cancelar_no_fim: boolean
  dias_restantes: number | null
  is_super_admin: boolean
  member_role?: string | null
  member_ativo?: boolean
  allowed_pages?: string[] | null
  paginas: AccessPageItem[]
}

interface AccessContextValue {
  access: AccessState | null
  loading: boolean
  isPageUnlocked: (slug: string) => boolean
  isRestrictedByAdmin: (slug: string) => boolean
  getPageMeta: (slug: string) => AccessPageItem | null
  refetchAccess: () => Promise<void>
}

const AccessContext = createContext<AccessContextValue | undefined>(undefined)

export function AccessProvider({ children }: { children: React.ReactNode }) {
  const { currentTenant, refreshTenants } = useTenant()
  const queryClient = useQueryClient()
  const tenantId = currentTenant?.id ?? null

  const query = useQuery<AccessState | null>({
    queryKey: ['access-state', tenantId],
    enabled: Boolean(tenantId),
    refetchOnWindowFocus: true,
    staleTime: 30_000,
    queryFn: async () => {
      if (!tenantId) return null
      const { data, error } = await supabase.rpc('get_access_state', {
        p_tenant: tenantId,
      })
      if (error) {
        console.warn('Aviso ao consultar get_access_state:', error.message)
        return null
      }
      const raw = data as unknown as AccessState
      if (!raw || typeof raw !== 'object') return null
      return {
        acesso: raw.acesso || 'bloqueado',
        status: raw.status ?? null,
        plano: raw.plano ?? null,
        trial_inicio: raw.trial_inicio ?? null,
        trial_fim: raw.trial_fim ?? null,
        valido_ate: raw.valido_ate ?? null,
        cancelar_no_fim: Boolean(raw.cancelar_no_fim),
        dias_restantes:
          typeof raw.dias_restantes === 'number' ? raw.dias_restantes : null,
        is_super_admin: Boolean(raw.is_super_admin),
        member_role: raw.member_role ?? null,
        member_ativo: raw.member_ativo ?? true,
        allowed_pages: Array.isArray(raw.allowed_pages) ? raw.allowed_pages : null,
        paginas: Array.isArray(raw.paginas) ? raw.paginas : [],
      }
    },
  })

  // Realtime subscription on public.subscriptions so payment unlocks UI immediately
  useEffect(() => {
    if (!tenantId) return
    const channel = supabase
      .channel(`subscriptions-access-${tenantId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['access-state', tenantId] })
          void refreshTenants()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, queryClient])

  const pageMap = useMemo(() => {
    const map = new Map<string, AccessPageItem>()
    for (const p of query.data?.paginas || []) {
      map.set(p.slug, p)
    }
    return map
  }, [query.data?.paginas])

  const value = useMemo<AccessContextValue>(() => {
    const isRestrictedByAdmin = (slug: string): boolean => {
      if (!query.data) return false
      if (query.data.is_super_admin) return false
      if (query.data.member_role === 'owner' || query.data.member_role === 'admin') return false
      if (slug === 'usuario') return false
      const entry = pageMap.get(slug)
      if (entry && typeof entry.restrita_por_admin === 'boolean') {
        return entry.restrita_por_admin
      }
      if (query.data.member_ativo === false) return true
      if (Array.isArray(query.data.allowed_pages)) {
        return !query.data.allowed_pages.includes(slug)
      }
      return false
    }

    const isPageUnlocked = (slug: string): boolean => {
      if (!query.data) return true
      if (query.data.is_super_admin) return true
      if (isRestrictedByAdmin(slug)) return false
      if (query.data.acesso === 'pago') return true
      if (query.data.acesso === 'trial' && (slug === 'assistente' || slug === 'funil')) {
        return true
      }
      const entry = pageMap.get(slug)
      if (entry) return Boolean(entry.liberada)
      return slug === 'billing' || slug === 'seguranca' || slug === 'configuracoes' || slug === 'usuario'
    }

    const getPageMeta = (slug: string): AccessPageItem | null => {
      return pageMap.get(slug) ?? null
    }

    return {
      access: query.data ?? null,
      loading: Boolean(tenantId) && query.isLoading,
      isPageUnlocked,
      isRestrictedByAdmin,
      getPageMeta,
      refetchAccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ['access-state', tenantId] })
      },
    }
  }, [query.data, query.isLoading, tenantId, pageMap, queryClient])

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>
}

export function useAccess() {
  const ctx = useContext(AccessContext)
  if (!ctx) {
    throw new Error('useAccess deve ser usado dentro de AccessProvider')
  }
  return ctx
}
