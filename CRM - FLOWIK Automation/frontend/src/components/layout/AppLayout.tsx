import { useState, useEffect } from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useTenant } from '@/contexts/TenantContext'
import { BrandLogo } from '@/components/BrandLogo'
import { LANDING_URL } from '@/lib/supabase'
import {
  LayoutDashboard,
  MessageSquare,
  Users,
  Calendar,
  Radio,
  Package,
  Settings,
  ShieldAlert,
  LogOut,
  GitMerge,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  PhoneCall,
  Megaphone,
  Gauge,
  CreditCard,
  Bot,
} from 'lucide-react'

interface NavGroup {
  title: string
  items: Array<{
    label: string
    path: string
    icon: React.ComponentType<{ className?: string }>
  }>
}

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/inbox': 'Inbox',
  '/contatos': 'Contatos',
  '/agenda': 'Agenda',
  '/chamadas': 'Ligações',
  '/roteadores': 'Agentes',
  '/assistente': 'Assistente',
  '/campanhas': 'Campanhas',
  '/conexoes': 'Conexões',
  '/produtos': 'Produtos',
  '/relatorios': 'Relatórios',
  '/consumo': 'Consumo',
  '/configuracoes': 'Configurações',
  '/admin': 'Administração',
}

export function AppLayout() {
  const { profile, user, signOut } = useAuth()
  const { currentTenant, subscription } = useTenant()
  const location = useLocation()

  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem('sidebar-collapsed') === 'true'
  })
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('dark')
  }, [])

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed))
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const navGroups: NavGroup[] = [
    {
      title: 'PRINCIPAL',
      items: [
        { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { label: 'Inbox', path: '/inbox', icon: MessageSquare },
        { label: 'Contatos', path: '/contatos', icon: Users },
        { label: 'Agenda', path: '/agenda', icon: Calendar },
      ],
    },
    {
      title: 'OPERAÇÃO & VOZ',
      items: [
        { label: 'Assistente', path: '/assistente', icon: Bot },
        { label: 'Agentes', path: '/roteadores', icon: GitMerge },
        { label: 'Ligações', path: '/chamadas', icon: PhoneCall },
        { label: 'Campanhas', path: '/campanhas', icon: Megaphone },
      ],
    },
    {
      title: 'PLATAFORMA',
      items: [
        { label: 'Conexões', path: '/conexoes', icon: Radio },
        { label: 'Produtos', path: '/produtos', icon: Package },
        { label: 'Relatórios', path: '/relatorios', icon: BarChart3 },
        { label: 'Consumo', path: '/consumo', icon: Gauge },
        { label: 'Configurações', path: '/configuracoes', icon: Settings },
        ...(profile?.is_super_admin
          ? [{ label: 'Administração', path: '/admin', icon: ShieldAlert }]
          : []),
      ],
    },
  ]

  const currentModuleTitle = ROUTE_TITLES[location.pathname] || 'FLOWIK CRM'
  const displayName =
    profile?.nome || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Usuário'
  const displayEmail = user?.email || currentTenant?.nome || 'Workspace'
  const planBadge = subscription?.plan_name || currentTenant?.plano || 'Ativo'

  const handleSignOut = async () => {
    await signOut()
    window.location.assign('/login')
  }

  const sidebarBody = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed
    return (
      <div className="relative flex flex-col h-full min-h-0 bg-[#090A0F] border-r border-[#272835] text-[#F8F9FB]">
        {/* Header Logo + circular collapse button matching Figma Fintech Dashboard */}
        <div
          className={`h-16 border-b border-[#272835] flex items-center shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <BrandLogo collapsed={isCompact} />
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#1A1B25] cursor-pointer"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={isCompact ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            className="hidden lg:flex absolute -right-3.5 top-[18px] z-20 w-7 h-7 rounded-full border border-[#272835] bg-[#14161F] hover:bg-[#1A1B25] text-[#A4ABB8] hover:text-[#F8F9FB] items-center justify-center transition-colors cursor-pointer"
          >
            {isCompact ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        )}

        {/* Categorized Navigation */}
        <nav
          className={`flex-1 overflow-y-auto min-h-0 ${
            isCompact ? 'px-2.5 py-4 space-y-3' : 'px-3 py-4 space-y-5'
          }`}
        >
          {navGroups.map((group, idx) => (
            <div key={group.title}>
              {!isCompact ? (
                <p className="px-3 mb-2 text-[10px] font-medium uppercase tracking-[0.14em] text-[#808897] select-none">
                  {group.title}
                </p>
              ) : (
                idx > 0 && <div className="mx-2 my-2 border-t border-[#272835]" />
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      title={item.label}
                      className={({ isActive }) =>
                        isCompact
                          ? `flex items-center justify-center h-9 w-full rounded-[10px] transition-colors ${
                              isActive
                                ? 'bg-[#F8F9FB] text-[#0D0D12]'
                                : 'text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#14161F]'
                            }`
                          : `flex items-center gap-3 px-3 py-2 rounded-[10px] text-[13px] transition-colors ${
                              isActive
                                ? 'bg-[#F8F9FB] text-[#0D0D12] font-semibold'
                                : 'text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#14161F] font-medium'
                            }`
                      }
                    >
                      <Icon className="w-[17px] h-[17px] shrink-0" />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Plan Card (matching Figma Support card + Section 5 requirement) */}
        <div className={`shrink-0 border-t border-[#272835] ${isCompact ? 'p-2.5 space-y-2' : 'p-3 space-y-3'}`}>
          {!isCompact ? (
            <div className="rounded-xl border border-[#272835] bg-[#14161F] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CreditCard className="w-4 h-4 text-[#A4ABB8] shrink-0" />
                  <span className="text-[12px] font-semibold text-[#F8F9FB] truncate">
                    Plano {planBadge}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#40C4AA]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#40C4AA]" />
                  Ativo
                </span>
              </div>
              <p className="text-[11px] leading-[15px] text-[#808897]">
                Gerencie assinatura, limites de leads e créditos do workspace.
              </p>
              <a
                href={`${LANDING_URL}/billing`}
                className="w-full inline-flex items-center justify-center rounded-lg border border-[#353849] bg-[#1A1B25] hover:bg-[#272835] py-1.5 text-[12px] font-medium text-[#F8F9FB] transition-colors"
              >
                Gerenciar Plano
              </a>
            </div>
          ) : (
            <a
              href={`${LANDING_URL}/billing`}
              title={`Plano ${planBadge} — Gerenciar`}
              className="flex items-center justify-center h-9 w-full rounded-lg border border-[#272835] bg-[#14161F] text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#1A1B25]"
            >
              <CreditCard className="w-4 h-4" />
            </a>
          )}

          {/* User Profile Row */}
          {!isCompact ? (
            <div className="flex items-center justify-between gap-2.5 px-1 py-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#1A1B25] border border-[#353849] text-[#F8F9FB] flex items-center justify-center text-xs font-semibold shrink-0">
                  {displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#F8F9FB] truncate">{displayName}</p>
                  <p className="text-[11px] text-[#808897] truncate">{displayEmail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="w-7 h-7 rounded-full border border-[#272835] bg-[#14161F] hover:bg-[#1A1B25] text-[#A4ABB8] hover:text-[#ED8296] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sair da conta"
              aria-label="Sair da conta"
              className="flex items-center justify-center h-9 w-full rounded-lg text-[#A4ABB8] hover:text-[#ED8296] hover:bg-[#14161F] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0D0D12] text-[#F8F9FB]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 transition-[width] duration-200 relative ${
          collapsed ? 'w-[72px]' : 'w-[240px]'
        }`}
      >
        {sidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[260px] max-w-[82vw] h-full flex flex-col">
            {sidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-[#0D0D12]">
        {/* Mobile Header (hidden on desktop so Figma PageHeader sits flush at top) */}
        <header className="lg:hidden h-14 px-4 border-b border-[#272835] bg-[#090A0F] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menu"
              className="p-2 -ml-2 rounded-lg text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#1A1B25] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-[14px] font-semibold text-[#F8F9FB] truncate">
              {currentModuleTitle}
            </span>
          </div>
          <span className="text-[11px] text-[#808897] truncate max-w-[140px]">
            {currentTenant?.nome || 'FLOWIK'}
          </span>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto bg-[#0D0D12]">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
