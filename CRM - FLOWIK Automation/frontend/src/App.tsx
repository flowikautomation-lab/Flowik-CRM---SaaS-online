import React, { Component, Suspense, lazy, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { TenantProvider, useTenant } from '@/contexts/TenantContext'
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext'
import { AppLayout } from '@/components/layout/AppLayout'
import { BrandLogo } from '@/components/BrandLogo'
import { PageSkeleton, ShellSkeleton } from '@/components/ui/fintech'
import { LANDING_URL } from '@/lib/supabase'
import { Lock, ArrowRight } from 'lucide-react'

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
)
const InboxPage = lazy(() =>
  import('@/pages/InboxPage').then((m) => ({ default: m.InboxPage }))
)
const ContatosPage = lazy(() =>
  import('@/pages/ContatosPage').then((m) => ({ default: m.ContatosPage }))
)
const AgendaPage = lazy(() =>
  import('@/pages/AgendaPage').then((m) => ({ default: m.AgendaPage }))
)
const ConexoesPage = lazy(() =>
  import('@/pages/ConexoesPage').then((m) => ({ default: m.ConexoesPage }))
)
const ProdutosPage = lazy(() =>
  import('@/pages/ProdutosPage').then((m) => ({ default: m.ProdutosPage }))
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
const IntegracoesPage = lazy(() =>
  import('@/pages/IntegracoesPage').then((m) => ({ default: m.IntegracoesPage }))
)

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
    return { hasError: true, message: error.message }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[var(--crm-bg)] text-[var(--crm-text)] p-6">
          <div className="max-w-md w-full bg-[var(--crm-surface)] border border-[var(--crm-border)] rounded-2xl p-6 space-y-4 text-center">
            <h2 className="text-lg font-semibold">Algo deu errado na interface</h2>
            <p className="text-xs text-[var(--crm-text-muted)] break-words">{this.state.message}</p>
            <button
              onClick={() => window.location.assign('/login')}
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

function SubscriptionGateScreen() {
  const { signOut } = useAuth()
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-[var(--crm-bg)] text-[var(--crm-text)] p-4">
      <div className="max-w-md w-full rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 text-center space-y-5">
        <BrandLogo layout="vertical" surface="canvas" />
        <div className="mx-auto w-11 h-11 rounded-full bg-[var(--crm-surface-2)] border border-[var(--crm-border)] flex items-center justify-center text-[var(--crm-text)]">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-xl font-semibold text-[var(--crm-text)]">Assinatura necessária para acessar o CRM</h1>
        <p className="text-sm text-[var(--crm-text-muted)] leading-relaxed">
          Sua conta está autenticada, mas o acesso ao ambiente FLOWIK CRM requer uma assinatura
          mensal ativa. Conclua o checkout ou regularize sua cobrança para liberar o workspace.
        </p>
        <div className="flex flex-col gap-2.5 pt-2">
          <a
            href={`${LANDING_URL}/billing`}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 px-4 text-sm font-semibold text-white transition-colors"
          >
            <span>Gerenciar Assinatura / Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={() => signOut()}
            className="w-full rounded-lg border border-[#272835] bg-[#1A1B25] hover:bg-[#272835] py-2.5 text-xs text-[#A4ABB8] hover:text-[#F8F9FB] cursor-pointer"
          >
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  )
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
  const { tenants, currentTenant, hasActiveSubscription, loading: tenantLoading } = useTenant()

  if (authLoading || tenantLoading) {
    return <ShellSkeleton />
  }

  if (!user) {
    return <RedirectToLandingLogin />
  }

  if (!profile?.is_super_admin) {
    const onboardingCompleted = Boolean(
      profile?.onboarding_concluido_em || currentTenant?.onboarding_completed
    )
    if (tenants.length === 0 || !onboardingCompleted) {
      return <RedirectToNextOnboarding />
    }
  }

  if (!hasActiveSubscription) {
    return <SubscriptionGateScreen />
  }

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
  if (loading) {
    return <ShellSkeleton />
  }
  if (!user) return <RedirectToLandingLogin />
  return <RedirectToNextOnboarding />
}

function ThemedToaster() {
  const { theme } = useTheme()
  return <Toaster richColors position="top-right" theme={theme} />
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <TenantProvider>
              <BrowserRouter basename="/crm">
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<RedirectToLandingLogin />} />
                  <Route path="/onboarding" element={<OnboardingRoute />} />
                  <Route
                    element={
                      <ProtectedRoute>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/inbox" element={<InboxPage />} />
                    <Route path="/contatos" element={<ContatosPage />} />
                    <Route path="/agenda" element={<AgendaPage />} />
                    <Route path="/conexoes" element={<ConexoesPage />} />
                    <Route path="/produtos" element={<ProdutosPage />} />
                    <Route path="/roteadores" element={<RoteadoresPage />} />
                    <Route path="/relatorios" element={<RelatoriosPage />} />
                    <Route path="/integracoes" element={<IntegracoesPage />} />
                    <Route path="/usuario" element={<UsuarioPage />} />
                    <Route path="/chamadas" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/campanhas" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/consumo" element={<ConsumoPage />} />
                    <Route path="/assistente" element={<OSIntelligencePage />} />
                    <Route path="/configuracoes" element={<ConfiguracoesPage />} />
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
          </TenantProvider>
        </AuthProvider>
      </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App
