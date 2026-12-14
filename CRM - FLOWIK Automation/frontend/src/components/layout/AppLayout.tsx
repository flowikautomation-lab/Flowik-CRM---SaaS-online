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
  Building2,
  Menu,
  X,
  PhoneCall,
  Megaphone,
  Gauge,
  Bell,
  CreditCard,
  Sparkles,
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
  '/inbox': 'Inbox Omnichannel',
  '/contatos': 'Contatos & Pipeline',
  '/agenda': 'Agenda',
  '/chamadas': 'Ligações com IA',
  '/roteadores': 'Agentes & Roteadores IA',
  '/assistente': 'OS Intelligence',
  '/campanhas': 'Campanhas Automatizadas',
  '/conexoes': 'Conexões & Canais',
  '/produtos': 'Produtos & Serviços',
  '/relatorios': 'Relatórios & Analytics',
  '/consumo': 'Consumo & Faturamento',
  '/configuracoes': 'Configurações',
  '/admin': 'Gestão ADM',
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
      title: 'CORE',
      items: [
        { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { label: 'Inbox', path: '/inbox', icon: MessageSquare },
        { label: 'Contatos', path: '/contatos', icon: Users },
        { label: 'Agenda', path: '/agenda', icon: Calendar },
      ],
    },
    {
      title: 'IA & VOZ',
      items: [
        { label: 'OS Intelligence', path: '/assistente', icon: Sparkles },
        { label: 'Ligações IA', path: '/chamadas', icon: PhoneCall },
        { label: 'Agentes IA', path: '/roteadores', icon: GitMerge },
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
          ? [{ label: 'Gestão ADM', path: '/admin', icon: ShieldAlert }]
          : []),
      ],
    },
  ]

  const currentModuleTitle = ROUTE_TITLES[location.pathname] || 'FLOWIK CRM'
  const displayName =
    profile?.nome || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Usuário'
  const planBadge = subscription?.plan_name || currentTenant?.plano || 'Active'

  const handleSignOut = async () => {
    await signOut()
    window.location.assign('/login')
  }

  const sidebarBody = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed
    return (
      <div className="flex flex-col h-full min-h-0 bg-[#0A0A0E] border-r border-white/[0.07] text-[#F5F5F7]">
        {/* Header Logo — clean, zero overlap */}
        <div
          className={`h-16 border-b border-white/[0.06] flex items-center shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <BrandLogo collapsed={isCompact} />
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-white/60 hover:text-white"
              aria-label="Fechar menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Categorized Navigation */}
        <nav
          className={`flex-1 overflow-y-auto min-h-0 ${
            isCompact ? 'px-2 py-4 space-y-3' : 'px-3 py-4 space-y-5'
          }`}
        >
          {navGroups.map((group, idx) => (
            <div key={group.title}>
              {!isCompact ? (
                <p className="px-3 mb-2 text-[10px] font-mono uppercase tracking-[0.18em] text-white/35 select-none">
                  {group.title}
                </p>
              ) : (
                idx > 0 && <div className="mx-2 my-2 border-t border-white/[0.06]" />
              )}

              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      title={item.label}
                      className={({ isActive }) =>
                        isCompact
                          ? `flex items-center justify-center h-9 w-full rounded-lg transition-all ${
                              isActive
                                ? 'bg-[#14141C] text-white border border-[#8B5CF6]/30 shadow-[0_0_16px_rgba(139,92,246,0.12)]'
                                : 'text-white/50 hover:text-white hover:bg-white/[0.04]'
                            }`
                          : `flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-all ${
                              isActive
                                ? 'bg-[#14141C] text-white border border-[#8B5CF6]/25 font-medium shadow-[0_0_16px_rgba(139,92,246,0.10)]'
                                : 'text-white/55 hover:text-white hover:bg-white/[0.03] border border-transparent'
                            }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-[#A78BFA]' : 'text-white/45'
                            }`}
                          />
                          {!isCompact && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom: Plan + Collapse Sidebar (matching Resonaa reference) */}
        <div className="p-3 border-t border-white/[0.06] shrink-0 space-y-2">
          {!isCompact && (
            <a
              href={`${LANDING_URL}/billing`}
              className="flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#141419] px-3 py-2 text-[11px] hover:border-[#8B5CF6]/40 transition-colors"
            >
              <span className="font-mono uppercase text-white/60 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#A78BFA]" />
                Plano {planBadge}
              </span>
              <span className="text-[10px] font-mono text-[#C4B5FD]">Gerenciar</span>
            </a>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className={`w-full flex items-center ${
                isCompact ? 'justify-center' : 'gap-2 px-3'
              } py-2 rounded-lg text-xs text-white/50 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer`}
            >
              {isCompact ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>Recolher sidebar</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#060609] text-[#F5F5F7] antialiased">
      {/* Desktop Sidebar */}
      <aside
        style={{ width: collapsed ? '68px' : '244px' }}
        className="hidden lg:block h-full shrink-0 transition-[width] duration-200 ease-out z-20"
      >
        {sidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarBody(true)}</div>
        </div>
      )}

      {/* Main Canvas */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#060609]">
        {/* Minimalist Topbar */}
        <header className="h-14 shrink-0 border-b border-white/[0.06] bg-[#0A0A0E]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-white/10 bg-[#13151C] text-white/80 hover:text-white"
              aria-label="Abrir menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-white/45 hidden sm:inline">FLOWIK</span>
            <ChevronRight className="w-3.5 h-3.5 text-white/25 hidden sm:inline" />
            <span className="text-sm font-medium text-white truncate">{currentModuleTitle}</span>
          </div>

          <div className="flex items-center gap-3">
            {currentTenant && (
              <div className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#141419] px-3 py-1.5 text-xs text-white/80">
                <Building2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span className="truncate max-w-[160px]">{currentTenant.nome}</span>
              </div>
            )}

            <NavLink
              to="/consumo"
              title="Alertas e Consumo"
              className="p-2 rounded-lg border border-white/[0.07] bg-[#141419] text-white/60 hover:text-white transition-colors"
            >
              <Bell className="w-4 h-4" />
            </NavLink>

            <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] bg-[#141419] pl-2 pr-2.5 py-1">
              <div className="w-6 h-6 rounded-full bg-[#8B5CF6] flex items-center justify-center text-[11px] font-semibold text-white">
                {displayName.charAt(0).toUpperCase()}
              </div>
              <span className="hidden md:inline text-xs font-medium text-white/85 max-w-[110px] truncate">
                {displayName}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sair"
                className="p-1 text-white/40 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          className={`flex-1 min-h-0 ${
            location.pathname === '/assistente' ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
