"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileSearch,
  Gauge,
  GitMerge,
  Handshake,
  Headphones,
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
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Target,
  User,
  UserCheck,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { evaluateWorkspaceAccess, type ResourceKey } from "@config/access";
import { getVisibleNavigationGroups, type NavigationIconName } from "@/config/navigation";
import type { CanonicalPlanSlug } from "@config/plans";
import { CrmBrandLogo } from "@/components/crm/CrmBrandLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AccessVerificationResult, Organization, OrganizationRole, Subscription } from "@/types/saas";

export interface AppContextData extends AccessVerificationResult {
  user?: { id: string; email?: string; full_name?: string | null };
  isSuperAdmin?: boolean;
  onboardingStep?: number;
  onboardingCompletedAt?: string | null;
  organization: Organization | null;
  subscription: Subscription | null;
  role: OrganizationRole | null;
  mfaLevel?: "aal1" | "aal2";
  entitlements?: {
    planSlug: CanonicalPlanSlug;
    subscriptionStatus: string;
    effectiveLimits: Record<string, number | boolean | string | null>;
    enabledFeatures: string[];
    isTrial: boolean;
    readOnly: boolean;
    aiPaused: boolean;
    trialEndsAt: string | null;
  } | null;
  usageCounters?: {
    leads_used: number;
    ai_credits_used: number;
    ai_credits_reserved: number;
    active_users: number;
    whatsapp_numbers: number;
  } | null;
}

const NAV_ICON_MAP: Record<NavigationIconName, React.ComponentType<{ className?: string }>> = {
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
  MapPin,
  Target,
  UserCheck,
  BarChart3,
  Gauge,
  FileSearch,
  CreditCard,
  ShieldCheck,
  Settings,
  ShieldAlert,
};

const SLUG_TO_RESOURCE: Partial<Record<string, ResourceKey>> = {
  dashboard: "route:/dashboard",
  inbox: "route:/inbox",
  leads: "route:/leads",
  pipeline: "route:/pipeline",
  assistente: "route:/assistant",
  fluxos: "route:/flows",
  activities: "route:/activities",
  integracoes: "route:/settings/integrations",
  equipe: "route:/team",
  relatorios: "route:/reports",
  auditoria: "route:/audit",
  billing: "route:/billing",
  seguranca: "route:/settings/security",
  configuracoes: "route:/settings/security",
};

interface NavGroup {
  title: string;
  items: Array<{
    href: string;
    resource?: ResourceKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

const SUPPORT_EMAIL = "support@flowik.online";
const SUPPORT_EMAIL_URL = "mailto:support@flowik.online?subject=Suporte%20Flowik%20CRM";
const SUPPORT_WHATSAPP_LABEL = "+55 41 9885-0821";
const SUPPORT_WHATSAPP_URL =
  "https://wa.me/554198850821?text=Ol%C3%A1%2C%20preciso%20de%20suporte%20no%20Flowik%20CRM";

function ShellSkeleton() {
  return (
    <div
      className="crm-theme flex min-h-screen bg-[var(--crm-bg)] text-[var(--crm-text)]"
      aria-busy="true"
      aria-label="Carregando workspace"
    >
      <aside className="hidden lg:flex w-[240px] shrink-0 flex-col border-r border-[var(--crm-border)] bg-[var(--crm-sidebar)] p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 h-9 px-1">
            <div className="crm-skeleton h-6 w-8 rounded-md" />
            <div className="space-y-1.5">
              <div className="crm-skeleton h-3.5 w-16 rounded" />
              <div className="crm-skeleton h-2.5 w-9 rounded" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="crm-skeleton h-3 w-16 rounded mx-2" />
            <div className="crm-skeleton h-10 w-full rounded-[10px]" />
            <div className="crm-skeleton h-10 w-full rounded-[10px]" />
            <div className="crm-skeleton h-10 w-full rounded-[10px]" />
            <div className="crm-skeleton h-10 w-full rounded-[10px]" />
          </div>
        </div>
        <div className="space-y-3">
          <div className="crm-skeleton h-[116px] w-full rounded-xl" />
          <div className="flex items-center justify-between gap-2.5 px-1">
            <div className="flex items-center gap-2.5">
              <div className="crm-skeleton w-9 h-9 rounded-full" />
              <div className="space-y-1.5">
                <div className="crm-skeleton h-3 w-20 rounded" />
                <div className="crm-skeleton h-2.5 w-28 rounded" />
              </div>
            </div>
            <div className="crm-skeleton w-7 h-7 rounded-full" />
          </div>
        </div>
      </aside>
      <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto space-y-6">
        <div className="space-y-2">
          <div className="crm-skeleton h-8 w-48 rounded-lg" />
          <div className="crm-skeleton h-5 w-72 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="crm-skeleton h-[220px] rounded-2xl" />
          <div className="crm-skeleton h-[220px] rounded-2xl" />
          <div className="crm-skeleton h-[220px] rounded-2xl" />
        </div>
        <div className="crm-skeleton h-[300px] rounded-2xl" />
      </main>
    </div>
  );
}

export function AppShell({
  children,
  allowWithoutActiveSubscription = false,
}: {
  children: (ctx: AppContextData) => React.ReactNode;
  allowWithoutActiveSubscription?: boolean;
}) {
  const { dict } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [ctx, setCtx] = useState<AppContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportDismissed, setSupportDismissed] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    try {
      return window.localStorage.getItem("flowik:crm-theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  const userMenuRef = useRef<HTMLDivElement>(null);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem("flowik:crm-theme", next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const loadContext = useCallback(async () => {
    try {
      const res = await fetch("/api/access", { cache: "no-store" });
      if (res.status === 401) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
        return;
      }
      const data = (await res.json()) as AppContextData;
      setCtx(data);
    } catch {
      setCtx(null);
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem("sidebar-collapsed") === "true");
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const key = `flowik:support-card-dismissed:${ctx?.user?.id || "anonymous"}`;
    try {
      setSupportDismissed(window.localStorage.getItem(key) === "true");
    } catch {
      setSupportDismissed(false);
    }
  }, [ctx?.user?.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setUserMenuOpen(false);
        setSupportModalOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("sidebar-collapsed", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const dismissSupport = () => {
    setSupportDismissed(true);
    const key = `flowik:support-card-dismissed:${ctx?.user?.id || "anonymous"}`;
    try {
      window.localStorage.setItem(key, "true");
    } catch {
      // ignore storage errors
    }
  };

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.replace("/login");
  };

  const navGroups: NavGroup[] = getVisibleNavigationGroups(Boolean(ctx?.isSuperAdmin)).map(
    (group) => ({
      title: group.title,
      items: group.items.map((item) => ({
        href:
          item.slug === "billing"
            ? "/billing"
            : item.slug === "seguranca"
            ? "/settings/security"
            : item.slug === "configuracoes"
            ? "/settings"
            : item.nextPath,
        resource: SLUG_TO_RESOURCE[item.slug],
        label: item.label,
        icon: NAV_ICON_MAP[item.icon],
      })),
    })
  );

  const isNavLocked = (resource?: ResourceKey) => {
    if (ctx?.isSuperAdmin || !resource || !ctx?.entitlements || !ctx?.role) {
      return { locked: false, minPlan: undefined as CanonicalPlanSlug | undefined };
    }
    const decision = evaluateWorkspaceAccess({
      isAuthenticated: true,
      planSlug: ctx.entitlements.planSlug,
      role: ctx.role,
      resource,
      subscriptionStatus: ctx.subscription?.status ?? "active",
      readOnlyMode: false,
      mfaVerifiedAal2: true,
      recentReauthVerified: true,
    });
    return {
      locked: decision.code === "plan_required",
      minPlan: decision.minimumPlan,
    };
  };

  const needsOnboardingRedirect = Boolean(
    !loading &&
      ctx &&
      !ctx.isSuperAdmin &&
      ctx.requiresOnboarding &&
      !["/onboarding", "/login", "/auth/callback", "/billing"].some((p) =>
        pathname.startsWith(p)
      )
  );

  useEffect(() => {
    if (needsOnboardingRedirect) {
      window.location.replace("/onboarding");
    }
  }, [needsOnboardingRedirect]);

  if (loading || needsOnboardingRedirect) {
    return <ShellSkeleton />;
  }

  const showAccessGate = ctx && !ctx.hasAccess && !allowWithoutActiveSubscription;
  const displayName = ctx?.user?.full_name || ctx?.user?.email?.split("@")[0] || "Usuário";
  const displayEmail = ctx?.user?.email || ctx?.organization?.name || "";

  return (
    <div
      data-crm-theme={theme}
      className="crm-theme min-h-screen bg-[var(--crm-bg)] text-[var(--crm-text)] flex"
    >
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 border-r border-[var(--crm-sidebar-border)] bg-[var(--crm-sidebar)] text-[var(--crm-sidebar-text)] relative transition-[width] duration-200 ${
          collapsed ? "w-[72px]" : "w-[240px]"
        }`}
      >
        <div
          className={`h-[72px] flex items-center shrink-0 ${
            collapsed ? "justify-center px-2" : "justify-between px-5"
          }`}
        >
          <CrmBrandLogo href="/crm/dashboard" collapsed={collapsed} />
        </div>

        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expandir barra lateral" : "Recolher barra lateral"}
          className="flex absolute -right-3.5 top-[22px] z-20 w-7 h-7 rounded-full border border-[var(--crm-inverse-border)] bg-[var(--crm-inverse-surface)] hover:bg-[var(--crm-inverse-surface-2)] text-[var(--crm-inverse-text)] items-center justify-center transition-colors cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5 stroke-[2.25]" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5 stroke-[2.25]" />
          )}
        </button>

        <nav className={`flex-1 overflow-y-auto ${collapsed ? "px-2.5 py-2 space-y-3" : "px-3 py-2 space-y-5"}`}>
          {navGroups.map((group, idx) => (
            <div key={group.title}>
              {!collapsed ? (
                <p className="px-3 mb-2 text-[11px] leading-[16px] font-medium tracking-[0.04em] text-[var(--crm-sidebar-text-subtle)] select-none">
                  {group.title}
                </p>
              ) : (
                idx > 0 && <div className="mx-2 my-2 border-t border-[var(--crm-sidebar-border)]" />
              )}

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  const gate = isNavLocked(item.resource);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      className={`flex items-center justify-between gap-2 h-10 rounded-[10px] text-[14px] leading-[20px] transition-colors ${
                        collapsed ? "justify-center px-0" : "px-3"
                      } ${
                        active
                          ? "bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] font-semibold"
                          : gate.locked
                          ? "text-[var(--crm-sidebar-text-subtle)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)]"
                          : "text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-[18px] h-[18px] stroke-[1.75] shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && gate.locked && (
                        <Lock className="w-3.5 h-3.5 shrink-0 text-[var(--crm-sidebar-text-subtle)]" aria-label="Plano superior necessário" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`shrink-0 ${collapsed ? "p-2.5 space-y-2" : "p-3 space-y-3"}`}>
          {!collapsed && (
            <div className="px-1">
              <LanguageSelector align="left" />
            </div>
          )}

          {!supportDismissed &&
            (!collapsed ? (
              <div className="rounded-[12px] bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] p-3.5 space-y-2.5 border border-[var(--crm-inverse-border)]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Headphones className="w-4 h-4 text-[var(--crm-inverse-text)] shrink-0 stroke-[1.75]" />
                    <span className="text-[13px] leading-[18px] font-semibold text-[var(--crm-inverse-text)] truncate">
                      Precisa de ajuda?
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={dismissSupport}
                    aria-label="Dispensar cartão de suporte"
                    className="p-0.5 rounded-md text-[var(--crm-inverse-text-muted)] hover:text-[var(--crm-inverse-text)] hover:bg-[var(--crm-inverse-surface-2)] cursor-pointer"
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
                  className="w-full inline-flex items-center justify-center rounded-[8px] border border-[var(--crm-inverse-border)] bg-[var(--crm-inverse-surface)] hover:bg-[var(--crm-inverse-surface-2)] py-2 text-[12px] font-semibold text-[var(--crm-inverse-text)] transition-colors cursor-pointer"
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

          <div ref={userMenuRef} className="relative">
            {!collapsed ? (
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="w-full flex items-center justify-between gap-2.5 px-1 py-1.5 rounded-[10px] hover:bg-[var(--crm-sidebar-hover)] transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[var(--crm-sidebar-hover)] border border-[var(--crm-sidebar-border)] text-[var(--crm-sidebar-text)] flex items-center justify-center text-[13px] font-semibold shrink-0">
                    {displayName.charAt(0).toUpperCase()}
                  </div>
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
                onClick={() => setUserMenuOpen((v) => !v)}
                title={displayName}
                aria-label="Abrir menu da conta"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                className="flex items-center justify-center h-10 w-full rounded-[10px] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[var(--crm-sidebar-hover)] border border-[var(--crm-sidebar-border)] text-[var(--crm-sidebar-text)] flex items-center justify-center text-[12px] font-semibold">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              </button>
            )}

            {userMenuOpen && (
              <div
                role="menu"
                className={`absolute z-40 rounded-xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-1.5 min-w-[200px] ${
                  collapsed ? "left-full bottom-0 ml-2" : "left-0 right-0 bottom-full mb-2"
                }`}
              >
                <Link
                  href="/crm/usuario"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)]"
                >
                  <User className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  <span>Meu perfil</span>
                </Link>
                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setUserMenuOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)]"
                >
                  <Settings className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  <span>Configurações</span>
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    toggleTheme();
                    setUserMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-text)] hover:bg-[var(--crm-surface-2)] cursor-pointer"
                >
                  {theme === "light" ? (
                    <Moon className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  ) : (
                    <Sun className="w-4 h-4 text-[var(--crm-text-muted)]" />
                  )}
                  <span>{theme === "light" ? "Tema escuro" : "Tema claro"}</span>
                </button>
                <div className="my-1 border-t border-[var(--crm-border)]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--crm-danger-text)] hover:bg-[var(--crm-danger-soft)] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{dict.app.sidebar.signOut}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[var(--crm-bg)]">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-[var(--crm-sidebar-border)] bg-[var(--crm-sidebar)] text-[var(--crm-sidebar-text)]">
          <CrmBrandLogo href="/crm/dashboard" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}
              className="p-2 rounded-lg text-[var(--crm-sidebar-text-muted)] hover:text-[var(--crm-sidebar-text)] hover:bg-[var(--crm-sidebar-hover)] cursor-pointer"
            >
              {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-lg border border-[var(--crm-border)] bg-[var(--crm-surface)] text-[var(--crm-text)] cursor-pointer"
              aria-label="Toggle app menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-[var(--crm-border)] bg-[var(--crm-sidebar)] p-4 space-y-4">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="px-3 text-[11px] font-medium tracking-[0.04em] text-[var(--crm-text-subtle)]">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-[10px] px-3 h-10 text-[14px] ${
                        active
                          ? "bg-[var(--crm-inverse-surface)] text-[var(--crm-inverse-text)] font-semibold"
                          : "text-[var(--crm-text-muted)]"
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto">
          {showAccessGate ? (
            <div className="max-w-lg mx-auto mt-12 rounded-2xl border border-[var(--crm-border)] bg-[var(--crm-surface)] p-8 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full border border-[rgba(255,189,76,0.3)] bg-[var(--crm-warning-soft)] flex items-center justify-center text-[var(--crm-warning)]">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h1 className="text-[20px] font-semibold text-[var(--crm-text)]">
                Assinatura pendente ou expirada
              </h1>
              <p className="text-[14px] text-[var(--crm-text-muted)]">
                Seu workspace está em modo somente leitura. Regularize o plano para liberar edições e integrações.
              </p>
              <Link
                href="/billing"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--crm-accent)] hover:bg-[var(--crm-accent-hover)] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors"
              >
                <span>Gerenciar Plano</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            ctx && children(ctx)
          )}
        </main>
      </div>
      {supportModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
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
                <p className="text-[13px] text-[var(--crm-text-muted)]">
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
    </div>
  );
}
