import React, { Component, Suspense, lazy, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { TenantProvider, useTenant } from '@/contexts/TenantContext'
import { AccessProvider } from '@/contexts/AccessContext'
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext'
import { RequirePage } from '@/components/access/RequirePage'
import { AppLayout } from '@/components/layout/AppLayout'
import { MfaChallengeGate } from '@/components/auth/MfaChallengeGate'
import { PageSkeleton, ShellSkeleton } from '@/components/ui/fintech'

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const InboxPage = lazy(() =>
  import('@/pages/InboxPage').then((m) => ({ default: m.InboxPage }))
)
const EmailsPage = lazy(() =>
  import('@/pages/EmailsPage').then((m) => ({ default: m.EmailsPage }))
)
const ContatosPage = lazy(() =>
  import('@/pages/ContatosPage').then((m) => ({ default: m.ContatosPage }))
)
const AgendaPage = lazy(() =>
  import('@/pages/AgendaPage').then((m) => ({ default: m.AgendaPage }))
)
const RoteadoresPage = lazy(() =>
  import('@/pages/RoteadoresPage').then((m) => ({ default: m.RoteadoresPage }))
)
const RelatoriosPage = lazy(() =>
  import('@/pages/RelatoriosPage').then((m) => ({ default: m.RelatoriosPage }))
)
const ConfiguracoesPage = lazy(() =>
  import('@/pages/ConfiguracoesPage').then((m) => ({ default: m.ConfiguracoesPage }))
)
const AdminPage = lazy(() =>
  import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage }))
)
const ConsumoPage = lazy(() =>
  import('@/pages/ConsumoPage').then((m) => ({ default: m.ConsumoPage }))
)
const OSIntelligencePage = lazy(() =>
  import('@/pages/OSIntelligencePage').then((m) => ({ default: m.OSIntelligencePage }))
)
const UsuarioPage = lazy(() =>
  import('@/pages/UsuarioPage').then((m) => ({ default: m.UsuarioPage }))
)
const NotificacoesPage = lazy(() =>
  import('@/pages/NotificacoesPage').then((m) => ({ default: m.NotificacoesPage }))
)
const IntegracoesPage = lazy(() =>
  import('@/pages/IntegracoesPage').then((m) => ({ default: m.IntegracoesPage }))
)
const PipelinePage = lazy(() =>
  import('@/pages/PipelinePage').then((m) => ({ default: m.PipelinePage }))
)
const FunilPage = lazy(() =>
  import('@/pages/FunilPage').then((m) => ({ default: m.FunilPage }))
)
const OfertasPage = lazy(() =>
  import('@/pages/OfertasPage').then((m) => ({ default: m.OfertasPage }))
)
const AutomacoesSociaisPage = lazy(() =>
  import('@/pages/AutomacoesSociaisPage').then((m) => ({ default: m.AutomacoesSociaisPage }))
)
const ActivitiesPage = lazy(() =>
  import('@/pages/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage }))
)
const EquipePage = lazy(() =>
  import('@/pages/EquipePage').then((m) => ({ default: m.EquipePage }))
)
const AssociadosPage = lazy(() =>
  import('@/pages/AssociadosPage').then((m) => ({ default: m.AssociadosPage }))
)
const AssinaturaAtivaPage = lazy(() =>
  import('@/pages/AssinaturaAtivaPage').then((m) => ({ default: m.AssinaturaAtivaPage }))
)
const LembretesPage = lazy(() =>
  import('@/pages/LembretesPage').then((m) => ({ default: m.LembretesPage }))
)
const FollowUpPage = lazy(() =>
  import('@/pages/FollowUpPage').then((m) => ({ default: m.FollowUpPage }))
)
const GoogleMeuNegocioPage = lazy(() =>
  import('@/pages/GoogleMeuNegocioPage').then((m) => ({ default: m.GoogleMeuNegocioPage }))
)

const CHUNK_RELOAD_KEY = 'flowik:chunk-reload-attempted'

function isDynamicChunkError(message: string): boolean {
  const lower = (message || '').toLowerCase()
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('loading chunk') ||
    lower.includes('error loading dynamically imported module')
  )
}

function tryReloadOnceForStaleChunk(): boolean {
  try {
    if (window.sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1') {
      return false
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    window.location.reload()
    return true
  } catch {
    return false
  }
}

const queryClient = new QueryClient()

function PageLoader() {
  return <PageSkeleton />
}

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error) {
    if (isDynamicChunkError(error.message) && tryReloadOnceForStaleChunk()) {
      return { hasError: false, message: '' }
    }
    return { hasError: true, message: error.message }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (isDynamicChunkError(error.message)) {
      tryReloadOnceForStaleChunk()
      return
    }
    void fetch('/api/system-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        source: 'frontend',
        severity: 'error',
        route: window.location.pathname,
        message: error.message || 'React ErrorBoundary',
        stack: (error.stack || info?.componentStack || '').slice(0, 1500),
      }),
    }).catch(() => undefined)
  }

  render() {
    if (this.state.hasError) {
      const isChunk = isDynamicChunkError(this.state.message)
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--crm-bg)] text-[var(--crm-text)] p-6">
          <div className="max-w-md w-full bg-[var(--crm-surface)] border border-[var(--crm-border)] rounded-2xl p-6 space-y-4 text-center">
            <h2 className="text-lg font-semibold">
              {isChunk ? 'Nova versão disponível' : 'Algo deu errado na interface'}
            </h2>
            <p className="text-xs text-[var(--crm-text-muted)] break-words">
              {isChunk
                ? 'O aplicativo foi atualizado. Recarregue a página para carregar a versão mais recente.'
                : this.state.message}
            </p>
            <button
              onClick={() => {
                try {
                  window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
                } catch {
                  // ignore
                }
                window.location.reload()
              }}
              className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
            >
              Recarregar aplicação
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function RedirectToLandingLogin() {
  useEffect(() => {
    window.location.replace('/login')
  }, [])
  return <ShellSkeleton />
}

function RedirectToNextOnboarding() {
  useEffect(() => {
    window.location.replace('/onboarding')
  }, [])
  return <ShellSkeleton />
}

function RequireOnboarding({ children }: { children: React.ReactNode }) {
  const { user, profile, loading: authLoading } = useAuth()
  const { tenants, currentTenant, subscription, loading: tenantLoading } = useTenant()
  const location = useLocation()

  if (authLoading || tenantLoading) {
    return <ShellSkeleton />
  }

  if (!user) {
    return <RedirectToLandingLogin />
  }

  const isPostCheckoutRoute =
    location.pathname === '/assinatura-ativa' || location.pathname.startsWith('/assinatura-ativa/')
  const hasActivePaidPlan = subscription?.status === 'active'

  if (!profile?.is_super_admin && !isPostCheckoutRoute && !hasActivePaidPlan) {
    const onboardingCompleted = Boolean(
      profile?.onboarding_concluido_em || currentTenant?.onboarding_completed
    )
    if (tenants.length === 0 || !onboardingCompleted) {
      return <RedirectToNextOnboarding />
    }
  }

  // Expired trials are handled per-route by <RequirePage> (allows billing/configuracoes/usuario
  // and renders <TrialExpiredScreen /> on locked pages while keeping the sidebar intact).
  return <>{children}</>
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return <RequireOnboarding>{children}</RequireOnboarding>
}

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { profile, loading } = useAuth()
  if (loading) return null
  if (!profile?.is_super_admin) {
    return <Navigate to="/dashboard" replace />
  }
  return <>{children}</>
}

function OnboardingRoute() {
  const { user, loading } = useAuth()
  const { subscription, loading: tenantLoading } = useTenant()
  if (loading || tenantLoading) {
    return <ShellSkeleton />
  }
  if (!user) return <RedirectToLandingLogin />
  if (subscription?.status === 'active') {
    return <Navigate to="/dashboard" replace />
  }
  return <RedirectToNextOnboarding />
}

function ThemedToaster() {
  const { theme } = useTheme()
  return <Toaster richColors position="top-right" theme={theme} />
}

export function App() {
  useEffect(() => {
    const reportClientCrash = (message: string, stack?: string) => {
      if (!message || isDynamicChunkError(message)) return
      void fetch('/api/system-errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          source: 'frontend',
          severity: 'error',
          route: window.location.pathname,
          message: message.slice(0, 1000),
          stack: stack ? stack.slice(0, 1500) : null,
        }),
      }).catch(() => undefined)
    }
    const onPreloadError = (event: Event) => {
      event.preventDefault()
      tryReloadOnceForStaleChunk()
    }
    const onWindowError = (event: ErrorEvent) => {
      reportClientCrash(event.message || 'Erro de execução no navegador', event.error?.stack)
    }
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      const msg = reason instanceof Error ? reason.message : String(reason || '')
      const stack = reason instanceof Error ? reason.stack : undefined
      if (msg && !/abort|cancelled/i.test(msg)) {
        reportClientCrash(`UnhandledPromise: ${msg}`, stack)
      }
    }
    window.addEventListener('vite:preloadError', onPreloadError)
    window.addEventListener('error', onWindowError)
    window.addEventListener('unhandledrejection', onRejection)
    const clearTimer = window.setTimeout(() => {
      try {
        window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
      } catch {
        // ignore
      }
    }, 8000)
    return () => {
      window.removeEventListener('vite:preloadError', onPreloadError)
      window.removeEventListener('error', onWindowError)
      window.removeEventListener('unhandledrejection', onRejection)
      window.clearTimeout(clearTimer)
    }
  }, [])

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TenantProvider>
              <AccessProvider>
              <BrowserRouter basename="/crm">
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<RedirectToLandingLogin />} />
                  <Route path="/onboarding" element={<OnboardingRoute />} />
                  <Route
                    element={
                      <ProtectedRoute>
                        <MfaChallengeGate>
                          <AppLayout />
                        </MfaChallengeGate>
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/dashboard" element={<RequirePage slug="dashboard"><DashboardPage /></RequirePage>} />
                    <Route path="/inbox" element={<RequirePage slug="inbox"><InboxPage /></RequirePage>} />
                    <Route path="/emails" element={<RequirePage slug="emails"><EmailsPage /></RequirePage>} />
                    <Route path="/leads" element={<RequirePage slug="leads"><ContatosPage /></RequirePage>} />
                    <Route path="/contatos" element={<RequirePage slug="leads"><ContatosPage /></RequirePage>} />
                    <Route path="/pipeline" element={<RequirePage slug="pipeline"><PipelinePage /></RequirePage>} />
                    <Route path="/funil" element={<RequirePage slug="funil"><FunilPage /></RequirePage>} />
                    <Route path="/ofertas" element={<RequirePage slug="ofertas"><OfertasPage /></RequirePage>} />
                    <Route path="/agenda" element={<RequirePage slug="agenda"><AgendaPage /></RequirePage>} />
                    <Route path="/lembretes" element={<RequirePage slug="lembretes"><LembretesPage /></RequirePage>} />
                    <Route path="/followup" element={<RequirePage slug="followup"><FollowUpPage /></RequirePage>} />
                    <Route path="/fluxos" element={<Navigate to="/followup" replace />} />
                    <Route path="/automacoes-sociais" element={<RequirePage slug="automacoes-sociais"><AutomacoesSociaisPage /></RequirePage>} />
                    <Route path="/google-meu-negocio" element={<RequirePage slug="google-meu-negocio"><GoogleMeuNegocioPage /></RequirePage>} />
                    <Route path="/horarios" element={<Navigate to="/roteadores" replace />} />
                    <Route path="/activities" element={<RequirePage slug="activities"><ActivitiesPage /></RequirePage>} />
                    <Route path="/conexoes" element={<Navigate to="/integracoes?open=whatsapp" replace />} />
                    <Route path="/produtos" element={<Navigate to="/roteadores?tab=produtos" replace />} />
                    <Route path="/roteadores" element={<RequirePage slug="agentes"><RoteadoresPage /></RequirePage>} />
                    <Route path="/equipe" element={<RequirePage slug="equipe"><EquipePage /></RequirePage>} />
                    <Route path="/associados" element={<RequirePage slug="associados"><AssociadosPage /></RequirePage>} />
                    <Route path="/relatorios" element={<RequirePage slug="relatorios"><RelatoriosPage /></RequirePage>} />
                    <Route path="/auditoria" element={<Navigate to="/configuracoes?tab=auditoria" replace />} />
                    <Route path="/billing" element={<Navigate to="/configuracoes?tab=billing" replace />} />
                    <Route path="/seguranca" element={<Navigate to="/configuracoes?tab=seguranca" replace />} />
                    <Route path="/integracoes" element={<RequirePage slug="integracoes"><IntegracoesPage /></RequirePage>} />
                    <Route path="/usuario" element={<RequirePage slug="usuario"><UsuarioPage /></RequirePage>} />
                    <Route path="/notificacoes" element={<RequirePage slug="notificacoes"><NotificacoesPage /></RequirePage>} />
                    <Route path="/chamadas" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/campanhas" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/consumo" element={<RequirePage slug="consumo"><ConsumoPage /></RequirePage>} />
                    <Route path="/assistente" element={<RequirePage slug="assistente"><OSIntelligencePage /></RequirePage>} />
                    <Route path="/assinatura-ativa" element={<AssinaturaAtivaPage />} />
                    <Route path="/configuracoes" element={<RequirePage slug="configuracoes"><ConfiguracoesPage /></RequirePage>} />
                    <Route
                      path="/admin"
                      element={
                        <SuperAdminRoute>
                          <AdminPage />
                        </SuperAdminRoute>
                      }
                    />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
            <ThemedToaster />
              </AccessProvider>
          </TenantProvider>
        </AuthProvider>
      </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
