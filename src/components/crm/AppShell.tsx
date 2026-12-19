"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Clock,
  CreditCard,
  FileSearch,
  Kanban,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Plug,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { evaluateWorkspaceAccess, type ResourceKey } from "@config/access";
import type { CanonicalPlanSlug } from "@config/plans";
import { FlowikLogo } from "@/components/brand/FlowikLogo";
import { LanguageSelector } from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { AccessVerificationResult, Organization, OrganizationRole, Subscription } from "@/types/saas";

export interface AppContextData extends AccessVerificationResult {
  user?: { id: string; email?: string; full_name?: string | null };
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.replace("/login");
  };

  const navItems: Array<{
    href: string;
    resource: ResourceKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { href: "/dashboard", resource: "route:/dashboard", label: dict.app.sidebar.dashboard, icon: LayoutDashboard },
    { href: "/inbox", resource: "route:/inbox", label: "Inbox", icon: MessageSquare },
    { href: "/leads", resource: "route:/leads", label: dict.app.sidebar.leads, icon: Users },
    { href: "/pipeline", resource: "route:/pipeline", label: dict.app.sidebar.pipeline, icon: Kanban },
    { href: "/flows", resource: "route:/flows", label: "Fluxos", icon: Workflow },
    { href: "/hours", resource: "route:/hours", label: "Horários", icon: Clock },
    { href: "/assistant", resource: "route:/assistant", label: "Assistente", icon: Bot },
    { href: "/team", resource: "route:/team", label: "Equipe", icon: UserCheck },
    { href: "/reports", resource: "route:/reports", label: "Relatórios", icon: BarChart3 },
    { href: "/audit", resource: "route:/audit", label: "Auditoria", icon: FileSearch },
    { href: "/activities", resource: "route:/activities", label: dict.app.sidebar.activities, icon: Activity },
    { href: "/settings/integrations", resource: "route:/settings/integrations", label: "Integrações", icon: Plug },
    { href: "/billing", resource: "route:/billing", label: dict.app.sidebar.billing, icon: CreditCard },
    { href: "/settings/security", resource: "route:/settings/security", label: "Segurança", icon: ShieldCheck },
    { href: "/settings", resource: "route:/settings/security", label: dict.app.sidebar.settings, icon: Settings },
  ];

  const isNavLocked = (resource: ResourceKey) => {
    if (!ctx?.entitlements || !ctx?.role) {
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
      locked: !decision.allowed,
      minPlan: decision.minimumPlan,
    };
  };

  if (loading) {
    return (
      <div className="crm-theme min-h-screen bg-[#0D0D12] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-[#2563EB] animate-spin" />
      </div>
    );
  }

  const showAccessGate = ctx && !ctx.hasAccess && !allowWithoutActiveSubscription;

  return (
    <div className="crm-theme min-h-screen bg-[#0D0D12] text-[#F8F9FB] flex">
      {/* Sober Figma Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[240px] lg:flex-col border-r border-[#272835] bg-[#090A0F] p-4 justify-between shrink-0">
        <div className="space-y-6">
          <div className="px-1 pt-1">
            <FlowikLogo href="/crm/dashboard" size="sm" />
          </div>

          {ctx?.organization && (
            <div className="rounded-xl border border-[#272835] bg-[#14161F] px-3 py-2.5">
              <p className="text-[10px] uppercase tracking-[0.12em] text-[#808897]">
                Workspace
              </p>
              <p className="text-[13px] font-semibold text-[#F8F9FB] truncate mt-0.5">
                {ctx.organization.name}
              </p>
              <p className="text-[11px] text-[#40C4AA] capitalize mt-0.5">
                {ctx.role ?? "member"}
              </p>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              const gate = isNavLocked(item.resource);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between gap-2 rounded-[10px] px-3 py-2 text-[13px] transition-colors ${
                    active
                      ? "bg-[#F8F9FB] text-[#0D0D12] font-semibold"
                      : gate.locked
                      ? "text-[#808897] hover:text-[#F8F9FB] hover:bg-[#14161F]"
                      : "text-[#A4ABB8] hover:text-[#F8F9FB] hover:bg-[#14161F] font-medium"
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {gate.locked && (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#808897]" aria-label="Plano superior necessário" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-4 border-t border-[#272835]">
          <LanguageSelector align="left" />
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[12px] font-medium text-[#A4ABB8] hover:text-[#ED8296] hover:bg-[#14161F] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{dict.app.sidebar.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0D0D12]">
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-[#272835] bg-[#090A0F]">
          <FlowikLogo href="/crm/dashboard" size="sm" />
          <div className="flex items-center gap-2">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-lg border border-[#272835] bg-[#14161F] text-[#F8F9FB] cursor-pointer"
              aria-label="Toggle app menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-[#272835] bg-[#090A0F] p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13px] ${
                    active ? "bg-[#F8F9FB] text-[#0D0D12] font-semibold" : "text-[#A4ABB8]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        )}

        <main className="flex-1 p-5 sm:p-7 max-w-[1440px] w-full mx-auto">
          {showAccessGate ? (
            <div className="max-w-lg mx-auto mt-12 rounded-2xl border border-[#272835] bg-[#14161F] p-8 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full border border-[rgba(255,189,76,0.3)] bg-[rgba(255,189,76,0.12)] flex items-center justify-center text-[#FFBD4C]">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h1 className="text-[20px] font-semibold text-[#F8F9FB]">
                Assinatura pendente ou expirada
              </h1>
              <p className="text-[13px] text-[#A4ABB8]">
                Seu workspace está em modo somente leitura. Regularize o plano para liberar edições e integrações.
              </p>
              <Link
                href="/billing"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-5 py-2.5 text-[13px] font-semibold text-white transition-colors"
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
    </div>
  );
}
