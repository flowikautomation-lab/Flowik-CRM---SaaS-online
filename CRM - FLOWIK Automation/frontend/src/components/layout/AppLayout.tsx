import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { useAccess } from '@/contexts/AccessContext'
import { useTheme } from '@/contexts/ThemeContext'
import { useMessageNotifications } from '@/hooks/useMessageNotifications'
import { supabase } from '@/lib/supabase'
import { BrandLogo } from '@/components/BrandLogo'
import { TrialBanner } from '@/components/access/TrialBanner'
import { CrmGuidedTour } from '@/components/onboarding/CrmGuidedTour'
import { FreeAdvisoryPromoModal } from '@/components/onboarding/FreeAdvisoryPromoModal'
import {
  getRouteSlug,
  getRouteTitle,
  getVisibleNavigationGroups,
  type NavigationIconName,
} from '@/config/navigation'
import {
  SIDEBAR_HOLD_MS,
  applySidebarOrder,
  reorderSlugs,
  type SidebarOrderMap,
} from '@/lib/sidebarOrder'
import { toast } from 'sonner'
import { ShellHeaderContext, SkeletonBlock } from '@/components/ui/fintech'
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  CreditCard,
  FileSearch,
  Gauge,
  GitMerge,
  Handshake,
  Headphones,
  HelpCircle,
  Kanban,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Package,
  Plug,
  Radio,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Sun,
  Target,
  User,
  UserCheck,
  Users,
  Workflow,
  Wrench,
  X,
} from 'lucide-react'

const ICON_MAP: Record<NavigationIconName, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  MessageSquare,
  Mail,
  Users,
  Kanban,
  SlidersHorizontal,
  Calendar,
  StickyNote,
  Repeat,
  Bot,
  GitMerge,
  Workflow,
  Share2,
  Clock,
  Activity,
  Radio,
  Plug,
  Package,
  Handshake,
  Target,
  UserCheck,
  BarChart3,
  Gauge,
  FileSearch,
  CreditCard,
  ShieldCheck,
  Settings,
  ShieldAlert,
  MapPin,
}

const SUPPORT_EMAIL = 'support@flowik.online'
const SUPPORT_EMAIL_URL =
  'mailto:support@flowik.online?subject=Suporte%20Flowik%20CRM'
const SUPPORT_WHATSAPP_LABEL = '+55 41 98785-0821'
const SUPPORT_WHATSAPP_NUMBER = '5541987850821'
const SUPPORT_WHATSAPP_URL = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=Ol%C3%A1%2C%20preciso%20de%20suporte%20no%20Flowik%20CRM`
const SUPPORT_CARDS = [
  {
    id: 'tecnico',
    title: 'Suporte Técnico',
    desc: 'Erros, conexões e integrações',
    href: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent('Olá! Preciso de Suporte Técnico no Flowik CRM.')}`,
    icon: Wrench,
    cardClass: 'bg-blue-500/10 hover:bg-blue-500/20 border-blue-500/35 text-blue-700 dark:text-blue-200',
    iconClass: 'bg-blue-600 text-white',
  },
  {
    id: 'duvidas',
    title: 'Ajuda e Dúvidas',
    desc: 'Como usar recursos e IA',
    href: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent('Olá! Tenho uma dúvida sobre como usar o Flowik CRM.')}`,
    icon: HelpCircle,
    cardClass: 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/35 text-emerald-700 dark:text-emerald-200',
    iconClass: 'bg-emerald-600 text-white',
  },
  {
    id: 'personalizado',
    title: 'Atendimento Personalizado',
    desc: 'Plano sob medida e consultoria',
    href: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent('Olá! Gostaria de um Atendimento Personalizado no Flowik CRM.')}`,
    icon: Sparkles,
    cardClass: 'bg-violet-500/10 hover:bg-violet-500/20 border-violet-500/35 text-violet-700 dark:text-violet-200',
    iconClass: 'bg-violet-600 text-white',
  },
] as const

export function AppLayout() {
  const { profile, user, loading: authLoading, signOut, markTourCompletedLocal } = useAuth()
  const { currentTenant } = useTenant()
  const { access, isPageUnlocked, isRestrictedByAdmin } = useAccess()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar-collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [supportHoverOpen, setSupportHoverOpen] = useState(false)
  const supportCloseTimerRef = useRef<number | null>(null)
  const openSupportHover = useCallback(() => {
    if (supportCloseTimerRef.current) {
      window.clearTimeout(supportCloseTimerRef.current)
      supportCloseTimerRef.current = null
    }
    setSupportHoverOpen(true)
  }, [])
  const scheduleCloseSupportHover = useCallback(() => {
    if (supportCloseTimerRef.current) window.clearTimeout(supportCloseTimerRef.current)
    supportCloseTimerRef.current = window.setTimeout(() => {
      setSupportHoverOpen(false)
      supportCloseTimerRef.current = null
    }, 180)
  }, [])
  useEffect(() => {
    return () => {
      if (supportCloseTimerRef.current) window.clearTimeout(supportCloseTimerRef.current)
    }
  }, [])
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [supportModalOpen, setSupportModalOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [advisoryPromoOpen, setAdvisoryPromoOpen] = useState(false)
  const [hasSocialChannelConnected, setHasSocialChannelConnected] = useState(false)
  const [hoveredSubmenu, setHoveredSubmenu] = useState<{
    slug: string
    label: string
    top: number
    left: number
    children: Array<{
      slug: string
      label: string
      path: string
      icon: React.ComponentType<{ className?: string }>
    }>
  } | null>(null)
  const [mobileExpandedParent, setMobileExpandedParent] = useState<string | null>(null)
  const hoverCloseTimerRef = useRef<number | null>(null)
  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current)
      hoverCloseTimerRef.current = null
    }
  }, [])
  const scheduleHoverClose = useCallback(() => {
    cancelHoverClose()
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredSubmenu(null)
    }, 170)
  }, [cancelHoverClose])
  const sidebarOrderStorageKey = `flowik:sidebar-order-v2:${user?.id || 'anonymous'}`
  const collapsedGroupsStorageKey = `flowik:sidebar-collapsed-groups:${user?.id || 'anonymous'}`
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(`flowik:sidebar-collapsed-groups:${user?.id || 'anonymous'}`)
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
    } catch {
      return {}
    }
  })
  const [sidebarOrder, setSidebarOrder] = useState<SidebarOrderMap>(() => {
    try {
      const raw = localStorage.getItem(`flowik:sidebar-order-v2:${user?.id || 'anonymous'}`)
      return raw ? (JSON.parse(raw) as SidebarOrderMap) : {}
    } catch {
      return {}
    }
  })
  const [holdingItem, setHoldingItem] = useState<{ groupTitle: string; slug: string } | null>(null)
  const [draggingItem, setDraggingItem] = useState<{ groupTitle: string; slug: string } | null>(null)
  const holdTimerRef = useRef<number | null>(null)
  const holdShowTimerRef = useRef<number | null>(null)
  const holdOriginRef = useRef<{ x: number; y: number } | null>(null)
  const suppressClickRef = useRef(false)
  const draggingItemRef = useRef<{ groupTitle: string; slug: string } | null>(null)
  const sidebarOrderRef = useRef<SidebarOrderMap>(sidebarOrder)
  const tourStorageKey = `flowik:crm-tour-completed:${user?.id || 'anonymous'}`
  const advisoryPromoStorageKey = `flowik:advisory-promo-seen:${user?.id || 'anonymous'}`
  const notifPromptDismissKey = `flowik:notif-prompt-dismissed:${user?.id || 'anonymous'}`
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(() => {
    try {
      return localStorage.getItem(`flowik:notif-prompt-dismissed:${user?.id || 'anonymous'}`) === 'true'
    } catch {
      return false
    }
  })

  const messageNotifs = useMessageNotifications({
    tenantId: currentTenant?.id,
    onOpenContact: (contactId) => navigate(`/inbox?contato=${contactId}`),
    onOpenActivities: () => navigate('/activities'),
  })

  const supportDismissKey = `flowik:support-card-dismissed:${user?.id || 'anonymous'}`
  const [supportDismissed, setSupportDismissed] = useState(() => {
    try {
      return localStorage.getItem(`flowik:support-card-dismissed:${user?.id || 'anonymous'}`) === 'true'
    } catch {
      return false
    }
  })

  const userMenuRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem('sidebar-collapsed', String(collapsed))
    } catch {
      // ignore storage errors
    }
  }, [collapsed])

  useEffect(() => {
    try {
      setSupportDismissed(localStorage.getItem(supportDismissKey) === 'true')
    } catch {
      setSupportDismissed(false)
    }
  }, [supportDismissKey])

  useEffect(() => {
    try {
      setNotifPromptDismissed(localStorage.getItem(notifPromptDismissKey) === 'true')
    } catch {
      setNotifPromptDismissed(false)
    }
  }, [notifPromptDismissKey])

  // Auto-open the spotlight guided tour once on the user's first CRM access after onboarding
  useEffect(() => {
    if (authLoading || !user?.id || !profile) return
    const onboardingDone = Boolean(
      profile.onboarding_concluido_em || currentTenant?.onboarding_completed
    )
    if (!onboardingDone || profile.crm_tour_completed_at) return
    try {
      if (localStorage.getItem(tourStorageKey)) return
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setCollapsed(false)
      setTourOpen(true)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [
    authLoading,
    user?.id,
    profile,
    currentTenant?.onboarding_completed,
    tourStorageKey,
  ])

  const advisoryPromoCheckedRef = useRef(false)
  const maybeOpenOneTimeAdvisoryPromo = useCallback(() => {
    if (!user?.id || profile?.is_super_admin || advisoryPromoCheckedRef.current) return
    try {
      if (localStorage.getItem(advisoryPromoStorageKey)) {
        advisoryPromoCheckedRef.current = true
        return
      }
    } catch {
      // ignore storage errors
    }
    advisoryPromoCheckedRef.current = true
    fetch('/api/onboarding/advisory-promo', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json())
      .then((data: { shouldShow?: boolean; seenAt?: string | null }) => {
        if (data?.shouldShow) {
          try {
            localStorage.setItem(advisoryPromoStorageKey, new Date().toISOString())
          } catch {
            // ignore storage errors
          }
          setAdvisoryPromoOpen(true)
          void fetch('/api/onboarding/advisory-promo', {
            method: 'POST',
            credentials: 'include',
          }).catch(() => undefined)
        } else {
          try {
            localStorage.setItem(advisoryPromoStorageKey, data?.seenAt || '1')
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        advisoryPromoCheckedRef.current = false
      })
  }, [user?.id, profile?.is_super_admin, advisoryPromoStorageKey])

  useEffect(() => {
    if (authLoading || !user?.id || !profile || profile.is_super_admin || tourOpen) return
    if (advisoryPromoCheckedRef.current) return
    const onboardingDone = Boolean(
      profile.onboarding_concluido_em || currentTenant?.onboarding_completed
    )
    const tourDone = Boolean(profile.crm_tour_completed_at)
    if (!onboardingDone || !tourDone) return
    const timer = window.setTimeout(() => {
      maybeOpenOneTimeAdvisoryPromo()
    }, 900)
    return () => window.clearTimeout(timer)
  }, [
    authLoading,
    user?.id,
    profile,
    currentTenant?.onboarding_completed,
    tourOpen,
    maybeOpenOneTimeAdvisoryPromo,
  ])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(collapsedGroupsStorageKey)
      setCollapsedGroups(raw ? (JSON.parse(raw) as Record<string, boolean>) : {})
    } catch {
      setCollapsedGroups({})
    }
  }, [collapsedGroupsStorageKey])

  const toggleGroupCollapsed = useCallback(
    (groupTitle: string) => {
      setCollapsedGroups((prev) => {
        const next = { ...prev, [groupTitle]: !prev[groupTitle] }
        try {
          localStorage.setItem(collapsedGroupsStorageKey, JSON.stringify(next))
        } catch {
          // ignore storage errors
        }
        return next
      })
    },
    [collapsedGroupsStorageKey]
  )

  const handleEnsureSidebarExpanded = useCallback(() => {
    setCollapsed(false)
    setCollapsedGroups({})
  }, [])

  const handleCompleteTour = useCallback(() => {
    setTourOpen(false)
    if (!user?.id) return
    const nowIso = new Date().toISOString()
    try {
      localStorage.setItem(tourStorageKey, nowIso)
    } catch {
      // ignore storage errors
    }
    markTourCompletedLocal(nowIso)
    void supabase
      .from('profiles')
      .update({ crm_tour_completed_at: nowIso })
      .eq('id', user.id)
      .then(() => undefined, () => undefined)

    // Show the one-time Free Advisory promo modal right after completing the guided tour
    maybeOpenOneTimeAdvisoryPromo()
  }, [user?.id, tourStorageKey, markTourCompletedLocal, maybeOpenOneTimeAdvisoryPromo])

  useEffect(() => {
    setMobileOpen(false)
    setUserMenuOpen(false)
    setSearchOpen(false)
    setNotificationsOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false)
        setSearchOpen(false)
        setNotificationsOpen(false)
        setSupportModalOpen(false)
        setMobileOpen(false)
      }
    }
    const onClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [])

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 0)
    } else {
      setSearchQuery('')
    }
  }, [searchOpen])

  useEffect(() => {
    sidebarOrderRef.current = sidebarOrder
  }, [sidebarOrder])

  useEffect(() => {
    draggingItemRef.current = draggingItem
  }, [draggingItem])

  useEffect(() => {
    const remoteOrder = (profile as { sidebar_order?: SidebarOrderMap | null } | null)?.sidebar_order
    if (remoteOrder && typeof remoteOrder === 'object' && Object.keys(remoteOrder).length > 0) {
      setSidebarOrder(remoteOrder)
      try {
        localStorage.setItem(sidebarOrderStorageKey, JSON.stringify(remoteOrder))
      } catch {
        // ignore storage errors
      }
      return
    }
    try {
      const raw = localStorage.getItem(sidebarOrderStorageKey)
      if (raw) setSidebarOrder(JSON.parse(raw) as SidebarOrderMap)
    } catch {
      // ignore storage errors
    }
  }, [profile, sidebarOrderStorageKey])

  const persistSidebarOrder = useCallback(
    (nextOrder: SidebarOrderMap) => {
      setSidebarOrder(nextOrder)
      sidebarOrderRef.current = nextOrder
      try {
        localStorage.setItem(sidebarOrderStorageKey, JSON.stringify(nextOrder))
      } catch {
        // ignore storage errors
      }
      if (user?.id) {
        void (
          supabase as unknown as {
            from: (t: string) => {
              update: (v: Record<string, unknown>) => {
                eq: (c: string, val: string) => Promise<unknown>
              }
            }
          }
        )
          .from('profiles')
          .update({ sidebar_order: nextOrder })
          .eq('id', user.id)
          .then(
            () => undefined,
            () => undefined
          )
      }
    },
    [sidebarOrderStorageKey, user?.id]
  )

  const clearHoldTimers = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    if (holdShowTimerRef.current !== null) {
      window.clearTimeout(holdShowTimerRef.current)
      holdShowTimerRef.current = null
    }
    holdOriginRef.current = null
    setHoldingItem(null)
  }, [])

  useEffect(() => {
    return () => clearHoldTimers()
  }, [clearHoldTimers])

  useEffect(() => {
    let active = true
    const checkSocialConnection = async () => {
      if (!currentTenant?.organization_id) {
        if (active) setHasSocialChannelConnected(false)
        return
      }
      try {
        const res = await fetch('/api/integrations/channels', {
          credentials: 'same-origin',
          headers: { 'x-organization-id': currentTenant.organization_id },
        })
        if (!res.ok) return
        const data = (await res.json()) as {
          channels?: Array<{ channel?: string; status?: string }>
        }
        const connected = Boolean(
          (data.channels || []).some(
            (c) =>
              (c.channel === 'instagram_direct' || c.channel === 'facebook_messenger') &&
              c.status === 'connected'
          )
        )
        if (active) setHasSocialChannelConnected(connected)
      } catch {
        // non-blocking sidebar probe
      }
    }
    void checkSocialConnection()
    const onChanged = () => {
      void checkSocialConnection()
    }
    window.addEventListener('flowik:integrations-changed', onChanged)
    return () => {
      active = false
      window.removeEventListener('flowik:integrations-changed', onChanged)
    }
  }, [currentTenant?.organization_id])

  const navGroups = useMemo(
    () =>
      getVisibleNavigationGroups(Boolean(profile?.is_super_admin)).map((group) => {
        const mappedItems = group.items
          .filter(
            (item) =>
              !item.requiresSocialConnection ||
              hasSocialChannelConnected ||
              location.pathname === item.crmPath
          )
          .map((item) => ({
            slug: item.slug,
            label: item.label,
            path: item.crmPath,
            icon: ICON_MAP[item.icon],
            children: (item.children || [])
              .filter(
                (child) =>
                  !child.requiresSocialConnection ||
                  hasSocialChannelConnected ||
                  location.pathname === child.crmPath
              )
              .map((child) => ({
                slug: child.slug,
                label: child.label,
                path: child.crmPath,
                icon: ICON_MAP[child.icon],
              })),
          }))
        const orderedItems =
          group.title === 'ADMINISTRAÇÃO'
            ? mappedItems
            : applySidebarOrder(group.title, mappedItems, sidebarOrder)
        return {
          title: group.title,
          items: orderedItems,
        }
      }),
    [profile?.is_super_admin, sidebarOrder, hasSocialChannelConnected, location.pathname]
  )

  const handleRevealSidebarSubmenu = useCallback(
    (targetSlug: string | null) => {
      if (!targetSlug) {
        setHoveredSubmenu(null)
        return
      }
      for (const group of navGroups) {
        for (const item of group.items) {
          const children = item.children || []
          if (children.length > 1 && children.some((c) => c.slug === targetSlug)) {
            const parentEl = document.querySelector<HTMLElement>(`[data-tour="${item.slug}"]`)
            if (parentEl) {
              const rect = parentEl.getBoundingClientRect()
              const estimatedH = children.length * 40 + 44
              const top = Math.max(
                12,
                Math.min(rect.top - 4, window.innerHeight - estimatedH - 12)
              )
              setHoveredSubmenu({
                slug: item.slug,
                label: item.label,
                top,
                left: rect.right + 10,
                children,
              })
              return
            }
          }
        }
      }
      setHoveredSubmenu(null)
    },
    [navGroups]
  )

  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      if (draggingItemRef.current) {
        const active = draggingItemRef.current
        const els = document.elementsFromPoint(e.clientX, e.clientY)
        const targetEl = els.find((el) => {
          const groupAttr = el.getAttribute('data-sidebar-group')
          const slugAttr = el.getAttribute('data-sidebar-slug')
          return groupAttr === active.groupTitle && Boolean(slugAttr) && slugAttr !== active.slug
        })
        if (!targetEl) return
        const targetSlug = targetEl.getAttribute('data-sidebar-slug')
        if (!targetSlug) return
        const groupObj = navGroups.find((g) => g.title === active.groupTitle)
        if (!groupObj) return
        const currentSlugs = groupObj.items.map((it) => it.slug)
        const reordered = reorderSlugs(currentSlugs, active.slug, targetSlug)
        if (reordered.join('|') === currentSlugs.join('|')) return
        const nextOrder = { ...sidebarOrderRef.current, [active.groupTitle]: reordered }
        setSidebarOrder(nextOrder)
        sidebarOrderRef.current = nextOrder
        return
      }
      if (holdOriginRef.current) {
        const dx = Math.abs(e.clientX - holdOriginRef.current.x)
        const dy = Math.abs(e.clientY - holdOriginRef.current.y)
        if (dx > 10 || dy > 10) {
          clearHoldTimers()
        }
      }
    }

    const onWindowPointerUp = () => {
      if (draggingItemRef.current) {
        draggingItemRef.current = null
        setDraggingItem(null)
        persistSidebarOrder(sidebarOrderRef.current)
        toast.success('Ordem do menu salva.')
        window.setTimeout(() => {
          suppressClickRef.current = false
        }, 120)
        return
      }
      clearHoldTimers()
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', onWindowPointerUp)
    window.addEventListener('pointercancel', onWindowPointerUp)
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', onWindowPointerUp)
      window.removeEventListener('pointercancel', onWindowPointerUp)
    }
  }, [clearHoldTimers, navGroups, persistSidebarOrder])

  const startHoldToReorder = (
    e: React.PointerEvent,
    groupTitle: string,
    slug: string
  ) => {
    if (groupTitle === 'ADMINISTRAÇÃO' || e.button !== 0) return
    clearHoldTimers()
    holdOriginRef.current = { x: e.clientX, y: e.clientY }
    holdShowTimerRef.current = window.setTimeout(() => {
      setHoldingItem({ groupTitle, slug })
    }, 350)
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null
      holdShowTimerRef.current = null
      holdOriginRef.current = null
      setHoldingItem(null)
      suppressClickRef.current = true
      const active = { groupTitle, slug }
      draggingItemRef.current = active
      setDraggingItem(active)
      toast.info('Modo reordenação ativado: arraste para mover a página.')
    }, SIDEBAR_HOLD_MS)
  }

  const allNavItems = useMemo(() => {
    const out: Array<{
      slug: string
      label: string
      path: string
      icon: React.ComponentType<{ className?: string }>
      group: string
    }> = []
    const seen = new Set<string>()
    for (const g of navGroups) {
      for (const item of g.items) {
        if (item.children && item.children.length > 0) {
          for (const child of item.children) {
            if (!seen.has(child.path)) {
              seen.add(child.path)
              out.push({ ...child, group: g.title })
            }
          }
        } else if (!seen.has(item.path)) {
          seen.add(item.path)
          out.push({ ...item, group: g.title })
        }
      }
    }
    out.push({ slug: 'usuario', label: 'Meu perfil', path: '/usuario', icon: User, group: 'CONTA' })
    return out
  }, [navGroups])

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return allNavItems
    return allNavItems.filter(
      (item) => item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
    )
  }, [allNavItems, searchQuery])

  const currentModuleTitle = getRouteTitle(location.pathname)

  useEffect(() => {
    document.title = `${currentModuleTitle} | FLOWIK CRM`
  }, [currentModuleTitle])
  const displayName =
    profile?.nome || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Usuário'
  const displayEmail = user?.email || currentTenant?.nome || ''
  const avatarUrl =
    profile?.avatar_url ||
    (typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : null)

  const handleDismissSupport = () => {
    setSupportDismissed(true)
    try {
      localStorage.setItem(supportDismissKey, 'true')
    } catch {
      // ignore storage errors
    }
  }

  const handleSignOut = async () => {
    setUserMenuOpen(false)
    await signOut()
    window.location.assign('/login')
  }

  const shellHeaderValue = useMemo(
    () => ({
      openSearch: () => {
        setNotificationsOpen(false)
        setSearchOpen(true)
      },
      toggleNotifications: () => {
        setSearchOpen(false)
        setNotificationsOpen((v) => !v)
      },
      unreadCount: messageNotifs.unreadCount,
      theme,
      toggleTheme,
    }),
    [messageNotifs.unreadCount, theme, toggleTheme]
  )

  const sidebarBody = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed
    return (
      <div className="relative flex flex-col h-full min-h-0 bg-[var(--crm-sidebar)] border-r border-[var(--crm-sidebar-border)] text-[var(--crm-sidebar-text)]">
        {/* Top Logo Block — matches Figma LOGO / Finance App */}
        <div
          className={`h-[64px] flex items-center shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          <BrandLogo collapsed={isCompact} surface="sidebar" />
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Circular inverse-light collapse toggle sitting on sidebar right border */}
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={isCompact ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={isCompact ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="hidden lg:flex absolute -right-3.5 top-[18px] z-20 w-7 h-7 rounded-full border border-[var(--crm-inverse-border)] bg-[var(--crm-inverse-surface)] hover:bg-[var(--crm-inverse-surface-2)] text-[var(--crm-inverse-text)] items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]"
          >
            {isCompact ? (
              <ChevronRight className="w-3.5 h-3.5 stroke-[2.25]" />
            ) : (
              <ChevronLeft className="w-3.5 h-3.5 stroke-[2.25]" />
            )}
          </button>
        )}

        {/* Categorized Navigation */}
        <nav
          aria-label="Navegação principal"
          className={`flex-1 overflow-y-auto min-h-0 ${
            isCompact ? 'px-2.5 py-1.5 space-y-2.5' : 'px-3 py-1.5 space-y-3.5'
          }`}
        >
          {navGroups.map((group, idx) => {
            const isGroupCollapsed = !isCompact && Boolean(collapsedGroups[group.title])
            const visibleGroupItems = group.items.filter((item) => {
              const pageSlug = getRouteSlug(item.path)
              return !(pageSlug && item.path !== '/admin' && isRestrictedByAdmin(pageSlug))
            })
            const groupHasPendingActivities =
              isGroupCollapsed &&
              messageNotifs.pendingActivitiesCount > 0 &&
              visibleGroupItems.some(
                (item) =>
                  item.path === '/activities' ||
                  (item.children || []).some((ch) => ch.path === '/activities')
              )

            return (
              <div key={group.title}>
                {!isCompact ? (
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.title)}
                    aria-expanded={!isGroupCollapsed}
                    aria-label={`${isGroupCollapsed ? 'Expandir' : 'Minimizar'} seção ${group.title}`}
                    className="group w-full flex items-center justify-between gap-2 px-3 py-1 mb-1 rounded-[8px] text-[11px] leading-[15px] font-medium tracking-[0.04em] text-[var(--crm-sidebar-text-subtle)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] transition-colors cursor-pointer select-none"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <span>{group.title}</span>
                      {groupHasPendingActivities && (
                        <span
                          aria-label={`${messageNotifs.pendingActivitiesCount} pendência${messageNotifs.pendingActivitiesCount === 1 ? '' : 's'}`}
                          className="w-2 h-2 rounded-full bg-[var(--crm-warning)] shrink-0"
                        />
                      )}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {isGroupCollapsed && visibleGroupItems.length > 0 && (
                        <span className="text-[10px] opacity-60 tabular-nums">
                          {visibleGroupItems.length}
                        </span>
                      )}
                      <ChevronDown
                        className={`w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-transform duration-200 ${
                          isGroupCollapsed ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </span>
                  </button>
                ) : (
                  idx > 0 && <div className="mx-2 my-1.5 border-t border-[var(--crm-sidebar-border)]" />
                )}

                {!isGroupCollapsed && (
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      const pageSlug = getRouteSlug(item.path)
                      if (pageSlug && item.path !== '/admin' && isRestrictedByAdmin(pageSlug)) {
                        return null
                      }
                      const locked = Boolean(
                        pageSlug && item.path !== '/admin' && !isPageUnlocked(pageSlug)
                      )
                      const visibleChildren = (item.children || []).filter((ch) => {
                        const cSlug = getRouteSlug(ch.path)
                        return !(cSlug && ch.path !== '/admin' && isRestrictedByAdmin(cSlug))
                      })
                      const hasFlyout = visibleChildren.length > 1
                      const childActive = visibleChildren.some(
                        (ch) => location.pathname === ch.path
                      )
                      const activitiesBadge =
                        item.path === '/activities' ||
                        visibleChildren.some((ch) => ch.path === '/activities')
                          ? messageNotifs.pendingActivitiesCount
                          : 0
                      const isHolding =
                        holdingItem?.groupTitle === group.title && holdingItem?.slug === item.slug
                      const isDragging =
                        draggingItem?.groupTitle === group.title && draggingItem?.slug === item.slug
                      const mobileOpenChildren =
                        isMobile && hasFlyout && (mobileExpandedParent === item.slug || childActive)

                      return (
                        <div
                          key={item.path}
                          onMouseEnter={(e) => {
                            if (isMobile || !hasFlyout) return
                            cancelHoverClose()
                            const rect = e.currentTarget.getBoundingClientRect()
                            const estimatedH = visibleChildren.length * 40 + 44
                            const top = Math.max(
                              12,
                              Math.min(rect.top - 4, window.innerHeight - estimatedH - 12)
                            )
                            setHoveredSubmenu({
                              slug: item.slug,
                              label: item.label,
                              top,
                              left: rect.right + 8,
                              children: visibleChildren,
                            })
                          }}
                          onMouseLeave={() => {
                            if (!isMobile && hasFlyout) scheduleHoverClose()
                          }}
                        >
                        <NavLink
                          to={item.path}
                          data-tour={item.slug}
                          data-sidebar-group={group.title}
                          data-sidebar-slug={item.slug}
                          draggable={false}
                          onPointerDown={(e) => startHoldToReorder(e, group.title, item.slug)}
                          onClick={(e) => {
                            if (suppressClickRef.current) {
                              e.preventDefault()
                              e.stopPropagation()
                              return
                            }
                            if (isMobile && hasFlyout) {
                              setMobileExpandedParent((prev) =>
                                prev === item.slug ? null : item.slug
                              )
                            }
                          }}
                          title={
                            isCompact
                              ? locked
                                ? `${item.label} | Disponível nos planos`
                                : activitiesBadge > 0
                                  ? `${item.label} (${activitiesBadge} pendente${activitiesBadge === 1 ? '' : 's'})`
                                  : item.label
                              : locked
                              ? 'Disponível nos planos'
                              : hasFlyout
                                ? 'Passe o mouse para ver subpáginas'
                                : group.title !== 'ADMINISTRAÇÃO'
                                  ? 'Segure por 3 segundos para reordenar'
                                  : undefined
                          }
                          aria-label={isCompact ? item.label : undefined}
                          className={({ isActive }) => {
                            const activeNow = isActive || childActive
                            const dragStyle = isDragging
                              ? 'ring-2 ring-[var(--crm-accent)] scale-[1.02] cursor-grabbing z-10 select-none'
                              : isHolding
                                ? 'ring-1 ring-[var(--crm-accent)]/60 select-none'
                                : 'select-none'
                            return isCompact
                              ? `relative overflow-hidden flex items-center justify-center h-9 w-full rounded-[10px] transition-all ${dragStyle} ${
                                  activeNow
                                    ? 'bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)]'
                                    : 'text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)]'
                                }`
                              : `relative overflow-hidden flex items-center justify-between gap-2 h-9 px-3 rounded-[10px] text-[14px] leading-[20px] transition-all ${dragStyle} ${
                                  activeNow
                                    ? 'bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] font-semibold'
                                    : 'text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] font-medium'
                                }`
                          }}
                        >
                          {isHolding && !isDragging && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0 left-0 h-[2px] bg-[var(--crm-accent)] animate-[crm-hold-progress_2.65s_linear_forwards]"
                            />
                          )}
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon className="w-[17px] h-[17px] stroke-[1.75] shrink-0" />
                            {!isCompact && <span className="truncate">{item.label}</span>}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {!isCompact && activitiesBadge > 0 && !locked && (
                              <span
                                aria-label={`${activitiesBadge} pendência${activitiesBadge === 1 ? '' : 's'}`}
                                className="min-w-[20px] h-5 px-1.5 rounded-full bg-[var(--crm-warning)] text-[#0d0d12] text-[11px] font-semibold inline-flex items-center justify-center tabular-nums shrink-0"
                              >
                                {activitiesBadge > 99 ? '99+' : activitiesBadge}
                              </span>
                            )}
                            {!isCompact && locked && (
                              <Lock className="w-3.5 h-3.5 shrink-0 opacity-65" aria-label="Disponível nos planos" />
                            )}
                            {!isCompact && hasFlyout && (
                              <ChevronRight className="w-3.5 h-3.5 opacity-55 shrink-0" />
                            )}
                          </span>
                          {isCompact && activitiesBadge > 0 && !locked && (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--crm-warning)]"
                            />
                          )}
                        </NavLink>

                        {mobileOpenChildren && (
                          <div className="mt-0.5 ml-4 pl-2.5 border-l border-[var(--crm-sidebar-border)] space-y-0.5">
                            {visibleChildren.map((ch) => {
                              const ChIcon = ch.icon
                              const cSlug = getRouteSlug(ch.path)
                              const cLocked = Boolean(cSlug && !isPageUnlocked(cSlug))
                              return (
                                <NavLink
                                  key={ch.path}
                                  to={ch.path}
                                  className={({ isActive }) =>
                                    `flex items-center justify-between gap-2 h-8 px-2.5 rounded-lg text-[13px] transition-colors ${
                                      isActive
                                        ? 'bg-[var(--crm-sidebar-hover)] text-[var(--crm-sidebar-text)] font-semibold'
                                        : 'text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)]'
                                    }`
                                  }
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <ChIcon className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">{ch.label}</span>
                                  </span>
                                  {cLocked && <Lock className="w-3 h-3 opacity-60 shrink-0" />}
                                </NavLink>
                              )
                            })}
                          </div>
                        )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        {/* Bottom Trial Progress Card + Support Card + User Row */}
        <div className={`shrink-0 ${isCompact ? 'p-2.5 space-y-2' : 'p-3 space-y-2.5'}`}>
          {!isCompact && access?.acesso === 'trial' && !access.is_super_admin && (
            <div className="rounded-[12px] border border-[var(--crm-sidebar-border)] bg-[var(--crm-sidebar-hover)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="font-semibold text-[var(--crm-sidebar-text)]">
                  Trial gratuito
                </span>
                <span className="text-[var(--crm-sidebar-text-muted)] tabular-nums">
                  {(access.dias_restantes ?? 0) <= 1
                    ? 'Último dia'
                    : `${access.dias_restantes} dias restantes`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--crm-sidebar-border)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#40C4AA] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(10, Math.round(((3 - Math.min(3, access.dias_restantes ?? 0)) / 3) * 100))
                    )}%`,
                  }}
                />
              </div>
              <NavLink
                to="/billing"
                className="w-full inline-flex items-center justify-center rounded-[8px] bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] py-1.5 text-[12px] font-semibold text-white transition-colors"
              >
                Fazer upgrade
              </NavLink>
            </div>
          )}

          {!supportDismissed &&
            (!isCompact ? (
              <div className="rounded-[12px] bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] p-3 space-y-2 border border-[var(--crm-inverse-border)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Headphones className="w-4 h-4 text-[var(--crm-inverse-text)] shrink-0 stroke-[1.75]" />
                    <span className="text-[13px] leading-[18px] font-semibold text-[var(--crm-inverse-text)] truncate">
                      Precisa de ajuda?
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDismissSupport}
                    aria-label="Dispensar cartão de suporte"
                    className="p-0.5 rounded-md text-[var(--crm-inverse-text-muted)] hover:text-[var(--crm-inverse-text)] hover:bg-[var(--crm-inverse-surface-2)] cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[12px] leading-[17px] text-[var(--crm-inverse-text-muted)]">
                  Fale com um especialista da Flowik para obter suporte.
                </p>
                <button
                  type="button"
                  onClick={() => setSupportModalOpen(true)}
                  className="w-full inline-flex items-center justify-center rounded-[8px] border border-[var(--crm-inverse-border)] bg-[var(--crm-inverse-surface)] hover:bg-[var(--crm-inverse-surface-2)] py-2 text-[12px] leading-[17px] font-semibold text-[var(--crm-inverse-text)] transition-colors cursor-pointer"
                >
                  Falar com o suporte
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setSupportModalOpen(true)}
                title="Precisa de ajuda? Falar com o suporte"
                aria-label="Falar com o suporte"
                className="flex items-center justify-center h-10 w-full rounded-[10px] bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] hover:bg-[var(--crm-inverse-surface-2)] transition-colors cursor-pointer"
              >
                <Headphones className="w-[18px] h-[18px] stroke-[1.75]" />
              </button>
            ))}

          {/* User Profile Footer Row with Popover Menu */}
          <div ref={!isMobile ? userMenuRef : undefined} className="relative">
            {authLoading ? (
              !isCompact ? (
                <div className="flex items-center justify-between gap-2.5 px-1 py-1.5" aria-busy="true">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
                    <div className="space-y-1.5">
                      <SkeletonBlock className="h-3 w-20" />
                      <SkeletonBlock className="h-2.5 w-28" />
                    </div>
                  </div>
                  <SkeletonBlock className="w-7 h-7 rounded-full shrink-0" />
                </div>
              ) : (
                <div className="flex justify-center py-1">
                  <SkeletonBlock className="w-9 h-9 rounded-full" />
                </div>
              )
            ) : !isCompact ? (
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="w-full flex items-center justify-between gap-2.5 px-1 py-1.5 rounded-[10px] hover:bg-[var(--crm-sidebar-hover)] transition-colors cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--crm-accent)]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-9 h-9 rounded-full object-cover shrink-0 border border-[var(--crm-sidebar-border)]"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[var(--crm-sidebar-hover)] border border-[var(--crm-sidebar-border)] text-[var(--crm-sidebar-text)] flex items-center justify-center text-[13px] font-semibold shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[13px] leading-[18px] font-semibold text-[var(--crm-sidebar-text)] truncate">
                      {displayName}
                    </p>
                    <p className="text-[12px] leading-[16px] text-[var(--crm-sidebar-text-subtle)] truncate">
                      {displayEmail}
                    </p>
                  </div>
                </div>
                <span className="w-7 h-7 rounded-full bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] flex items-center justify-center shrink-0">
                  <ChevronRight className="w-3.5 h-3.5 stroke-[2.25]" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setUserMenuOpen((open) => !open)}
                title={displayName}
                aria-label="Abrir menu da conta"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="flex items-center justify-center h-10 w-full rounded-[10px] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer transition-colors"
              >
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={displayName}
                    className="w-8 h-8 rounded-full object-cover border border-[var(--crm-sidebar-border)]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[var(--crm-sidebar-hover)] border border-[var(--crm-sidebar-border)] text-[var(--crm-sidebar-text)] flex items-center justify-center text-[12px] font-semibold">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
                )}
              </button>
            )}

            {/* Popover Account Menu */}
            {userMenuOpen && (
              <div
                role="menu"
                aria-label="Menu do usuário"
                className={`absolute z-40 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 min-w-[200px] ${
                  isCompact ? 'left-full bottom-0 ml-2' : 'left-0 right-0 bottom-full mb-2'
                }`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/usuario')
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  <span>Meu perfil</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/notificacoes')
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Bell className="w-4 h-4 text-[var(--crm-text-muted)]" />
                    <span>Notificações</span>
                  </span>
                  {messageNotifs.unreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--crm-accent)] text-white text-[10px] font-semibold inline-flex items-center justify-center tabular-nums">
                      {messageNotifs.unreadCount > 99 ? '99+' : messageNotifs.unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    navigate('/configuracoes')
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  <span>Configurações</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    setCollapsed(false)
                    setTourOpen(true)
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                >
                  <Compass className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  <span>Tour guiado</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    toggleTheme()
                    setUserMenuOpen(false)
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                >
                  {theme === 'light' ? (
                    <Moon className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  ) : (
                    <Sun className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  )}
                  <span>{theme === 'light' ? 'Tema escuro' : 'Tema claro'}</span>
                </button>
                {Object.keys(sidebarOrder).length > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      persistSidebarOrder({})
                      setUserMenuOpen(false)
                      toast.info('Ordem padrão do menu restaurada.')
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-[var(--crm-text-muted)]" />
                    <span>Restaurar ordem do menu</span>
                  </button>
                )}
                <div className="my-1 border-t border-[var(--crm-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sair</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <ShellHeaderContext.Provider value={shellHeaderValue}>
      <div className="flex h-screen w-screen overflow-hidden bg-[var(--crm-bg)] text-[var(--crm-text)]">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col shrink-0 transition-[width] duration-200 relative ${
            collapsed ? 'w-[72px]' : 'w-[240px]'
          }`}
        >
          {sidebarBody(false)}
        </aside>

        {/* Desktop Hover Flyout Submenu */}
        {hoveredSubmenu && (
          <div
            role="menu"
            aria-label={`Subpáginas de ${hoveredSubmenu.label}`}
            style={{ top: hoveredSubmenu.top, left: hoveredSubmenu.left }}
            onMouseEnter={cancelHoverClose}
            onMouseLeave={scheduleHoverClose}
            className="hidden lg:block fixed z-[75] w-[224px] rounded-xl border border-white/[0.12] bg-[#0D0D12] text-[var(--crm-sidebar-text)] shadow-[0_18px_48px_rgba(0,0,0,0.52)] ring-1 ring-black/40 p-1.5 space-y-0.5"
          >
            <div className="px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 border-b border-white/[0.08] mb-1">
              {hoveredSubmenu.label}
            </div>
            {hoveredSubmenu.children.map((ch) => {
              const ChIcon = ch.icon
              const cSlug = getRouteSlug(ch.path)
              const cLocked = Boolean(cSlug && !isPageUnlocked(cSlug))
              const cBadge =
                ch.path === '/activities' ? messageNotifs.pendingActivitiesCount : 0
              return (
                <NavLink
                  key={ch.path}
                  to={ch.path}
                  data-tour={ch.slug}
                  onClick={() => setHoveredSubmenu(null)}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-2 h-9 px-2.5 rounded-lg text-[13px] transition-colors ${
                      isActive
                        ? 'bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] font-semibold'
                        : 'text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] font-medium'
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ChIcon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{ch.label}</span>
                  </span>
                  {cBadge > 0 && !cLocked && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--crm-warning)] text-[#0d0d12] text-[10.5px] font-semibold inline-flex items-center justify-center tabular-nums shrink-0">
                      {cBadge > 99 ? '99+' : cBadge}
                    </span>
                  )}
                  {cLocked && <Lock className="w-3.5 h-3.5 opacity-65 shrink-0" />}
                </NavLink>
              )
            })}
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70 backdrop-blur-md"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-[260px] max-w-[82vw] h-full flex flex-col">
              {sidebarBody(true)}
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[var(--crm-bg)] relative">
          {/* Mobile Header */}
          <header className="lg:hidden h-14 px-4 border-b border-[var(--crm-sidebar-border)] bg-[var(--crm-sidebar)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
                className="p-2 -ml-2 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="text-[14px] font-semibold text-[var(--crm-sidebar-text)] truncate">
                {currentModuleTitle}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
                className="p-2 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={shellHeaderValue.openSearch}
                aria-label="Buscar no CRM"
                className="p-2 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={shellHeaderValue.toggleNotifications}
                aria-label="Notificações"
                className="relative p-2 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {messageNotifs.unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--crm-danger)]"
                  />
                )}
              </button>
            </div>
          </header>

          {/* Browser notification permission prompt (top-right, non-blocking) */}
          {messageNotifs.browserPermission === 'default' && !notifPromptDismissed && !notificationsOpen && (
            <div
              role="status"
              className="fixed top-16 lg:top-4 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--crm-border-strong)] bg-[var(--crm-surface)] p-4 shadow-xl space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--crm-accent)]/15 text-[var(--crm-accent)] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[13px] font-semibold text-[var(--crm-text)]">
                    Ativar notificações?
                  </p>
                  <p className="text-[12px] leading-[17px] text-[var(--crm-text-muted)]">
                    Receba alertas com som de novas mensagens e revisões da IA mesmo em outras abas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotifPromptDismissed(true)
                    try {
                      localStorage.setItem(notifPromptDismissKey, 'true')
                    } catch {
                      // ignore
                    }
                  }}
                  aria-label="Fechar aviso de notificações"
                  className="p-0.5 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setNotifPromptDismissed(true)
                    try {
                      localStorage.setItem(notifPromptDismissKey, 'true')
                    } catch {
                      // ignore
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg text-[12px] font-medium text-[var(--crm-text-muted)] hover:text-[var(--crm-text)] cursor-pointer"
                >
                  Agora não
                </button>
                <button
                  type="button"
                  onClick={() => void messageNotifs.requestBrowserPermission()}
                  className="px-3 py-1.5 rounded-lg bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] text-white text-[12px] font-semibold cursor-pointer"
                >
                  Ativar notificações
                </button>
              </div>
            </div>
          )}

          {/* Notifications Dropdown anchored top-right */}
          {notificationsOpen && (
            <div
              ref={notifRef}
              role="dialog"
              aria-label="Notificações"
              className="fixed lg:absolute top-16 right-5 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-4 shadow-xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--crm-text)]">
                  Notificações {messageNotifs.unreadCount > 0 ? `(${messageNotifs.unreadCount})` : ''}
                </h2>
                <div className="flex items-center gap-1">
                  {messageNotifs.unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={messageNotifs.markAllRead}
                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[var(--crm-accent)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                    >
                      Marcar lidas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false)
                      navigate('/configuracoes?tab=notificacoes')
                    }}
                    aria-label="Configurações de notificações"
                    title="Configurações de notificações"
                    className="p-1.5 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    aria-label="Fechar notificações"
                    className="p-1 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {messageNotifs.browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void messageNotifs.requestBrowserPermission()}
                  className="w-full py-2 px-3 rounded-xl bg-[var(--crm-accent)]/15 border border-[var(--crm-accent)]/40 text-[12px] font-semibold text-[var(--crm-accent)] hover:bg-[var(--crm-accent)]/25 cursor-pointer transition-colors"
                >
                  Ativar notificações fora do app
                </button>
              )}

              {messageNotifs.items.length === 0 ? (
                <div className="py-5 text-center space-y-1">
                  <p className="text-[13px] font-medium text-[var(--crm-text-muted)]">
                    Nenhuma notificação por enquanto
                  </p>
                  <p className="text-[12px] text-[var(--crm-text-subtle)]">
                    Novas mensagens e revisões da IA aparecerão aqui com som.
                  </p>
                </div>
              ) : (
                <div className="max-h-[280px] overflow-y-auto divide-y divide-[var(--crm-border)] -mx-1 px-1">
                  {messageNotifs.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        messageNotifs.markRead(item.id)
                        setNotificationsOpen(false)
                        if (item.kind === 'activity') {
                          navigate('/activities')
                        } else if (item.kind === 'email') {
                          navigate('/emails')
                        } else if (item.contactId) {
                          navigate(`/inbox?contato=${item.contactId}`)
                        }
                      }}
                      className={`w-full text-left py-2.5 px-2 rounded-lg hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer space-y-1 ${
                        item.read ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[var(--crm-text)] truncate">
                          {!item.read && (
                            <span
                              className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${
                                item.kind === 'activity'
                                  ? item.transbordoTipo === 'nao_soube_responder'
                                    ? 'bg-[var(--crm-purple)]'
                                    : 'bg-[var(--crm-warning)]'
                                  : item.kind === 'email'
                                    ? 'bg-[#7C3AED]'
                                    : 'bg-[var(--crm-accent)]'
                              }`}
                            />
                          )}
                          {item.senderName}
                        </span>
                        <span className="text-[11px] text-[var(--crm-text-subtle)] shrink-0 tabular-nums">
                          {new Date(item.createdAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      {item.kind === 'activity' && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                            item.transbordoTipo === 'nao_soube_responder'
                              ? 'bg-[var(--crm-purple-soft)] text-[var(--crm-purple-text)] border-[var(--crm-purple-border)]'
                              : 'bg-[var(--crm-warning-soft)] text-[var(--crm-warning-text)] border-[var(--crm-warning-border)]'
                          }`}
                        >
                          {item.transbordoTipo === 'nao_soube_responder' ? 'Dúvida IA' : 'Ajuda IA'}
                        </span>
                      )}
                      <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                        {item.preview}
                      </p>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false)
                  navigate('/notificacoes')
                }}
                className="w-full py-2 px-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:bg-[var(--crm-surface-3)] text-[12px] font-semibold text-[var(--crm-text)] transition-colors cursor-pointer"
              >
                Ver todas as notificações
              </button>
            </div>
          )}

          {/* Quick Route Search Modal */}
          {searchOpen && (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-[12vh] px-4 backdrop-blur-md"
              onClick={() => setSearchOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Buscar no CRM"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[460px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] overflow-hidden"
              >
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--crm-border)]">
                  <Search className="w-4 h-4 text-[var(--crm-text-subtle)] shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ir para uma página..."
                    className="flex-1 bg-transparent text-[14px] text-[var(--crm-text)] placeholder:text-[var(--crm-text-subtle)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Fechar busca"
                    className="p-1 rounded-md text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-[300px] overflow-y-auto p-2 space-y-0.5">
                  {filteredSearchItems.length === 0 ? (
                    <p className="px-3 py-6 text-center text-[13px] text-[var(--crm-text-muted)]">
                      Nenhum resultado encontrado.
                    </p>
                  ) : (
                    filteredSearchItems.map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.path}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false)
                            navigate(item.path)
                          }}
                          className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-[14px] text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] transition-colors cursor-pointer text-left"
                        >
                          <span className="flex items-center gap-3 min-w-0">
                            <Icon className="w-4 h-4 text-[var(--crm-text-muted)] shrink-0" />
                            <span className="truncate font-medium">{item.label}</span>
                          </span>
                          <span className="text-[12px] text-[var(--crm-text-subtle)] shrink-0">
                            {item.group}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Official Support Modal */}
          {supportModalOpen && (
            <div
              className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-md"
              onClick={() => setSupportModalOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Falar com o suporte Flowik"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[420px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-[18px] leading-[25px] font-semibold text-[var(--crm-text)]">
                      Suporte Flowik
                    </h2>
                    <p className="text-[13px] leading-[18px] text-[var(--crm-text-muted)]">
                      Escolha o canal oficial para falar com a nossa equipe.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(false)}
                    aria-label="Fechar suporte"
                    className="p-1 rounded-lg text-[var(--crm-text-subtle)] hover:text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <a
                    href={SUPPORT_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:border-[var(--crm-border-strong)] p-4 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[var(--crm-success-soft)] text-[var(--crm-success)] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--crm-text)]">WhatsApp</p>
                        <p className="text-[12px] text-[var(--crm-text-muted)] tabular-nums">
                          {SUPPORT_WHATSAPP_LABEL}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)] shrink-0" />
                  </a>

                  <a
                    href={SUPPORT_EMAIL_URL}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface-2)] hover:border-[var(--crm-border-strong)] p-4 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[var(--crm-accent-soft)] text-[var(--crm-accent)] flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[var(--crm-text)]">E-mail</p>
                        <p className="text-[12px] text-[var(--crm-text-muted)] truncate">
                          {SUPPORT_EMAIL}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--crm-text-subtle)] shrink-0" />
                  </a>
                </div>
              </div>
            </div>
          )}

          <TrialBanner />
          <main className="flex-1 min-h-0 overflow-y-auto bg-[var(--crm-bg)]">
            <Outlet />
          </main>
        </div>
      </div>
      <CrmGuidedTour
        open={tourOpen}
        onClose={handleCompleteTour}
        onEnsureSidebarExpanded={handleEnsureSidebarExpanded}
        onRevealSidebarTarget={handleRevealSidebarSubmenu}
      />
      <FreeAdvisoryPromoModal
        open={advisoryPromoOpen}
        onClose={() => setAdvisoryPromoOpen(false)}
      />
      {/* Botão flutuante lateral direito de Suporte Flowik com popover sob demanda */}
      <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center pointer-events-none">
        {supportHoverOpen && (
          <div
            role="menu"
            aria-label="Opções de suporte 24h"
            onMouseEnter={openSupportHover}
            onMouseLeave={scheduleCloseSupportHover}
            className="pointer-events-auto mr-2 w-[248px] rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-2.5 shadow-2xl space-y-2 animate-in fade-in slide-in-from-right-2 duration-150"
          >
            <p className="px-1.5 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--crm-text-subtle)]">
              Suporte Flowik · 24h
            </p>
            {SUPPORT_CARDS.map((card) => {
              const CardIcon = card.icon
              return (
                <a
                  key={card.id}
                  role="menuitem"
                  href={card.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onFocus={openSupportHover}
                  onBlur={scheduleCloseSupportHover}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 transition-colors ${card.cardClass}`}
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.iconClass}`}>
                    <CardIcon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-semibold leading-tight truncate text-[var(--crm-text)]">
                      {card.title}
                    </span>
                    <span className="block text-[11px] leading-tight truncate text-[var(--crm-text-muted)] mt-0.5">
                      {card.desc}
                    </span>
                  </span>
                </a>
              )
            })}
          </div>
        )}

        <a
          href={SUPPORT_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Suporte Flowik no WhatsApp"
          aria-label="Falar com o Suporte Flowik no WhatsApp"
          onMouseEnter={openSupportHover}
          onMouseLeave={scheduleCloseSupportHover}
          onFocus={openSupportHover}
          onBlur={scheduleCloseSupportHover}
          className="pointer-events-auto flex flex-col items-center gap-1.5 rounded-l-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-2 py-3 shadow-lg border border-r-0 border-[#1D4ED8]/40 transition-all hover:pr-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
        >
          <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span
            className="text-[11px] font-semibold tracking-wide select-none"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Suporte
          </span>
        </a>
      </div>
    </ShellHeaderContext.Provider>
  )
}
