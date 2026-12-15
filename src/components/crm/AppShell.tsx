"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Kanban,
  Activity,
  CreditCard,
  Settings,
  LogOut,
  Lock,
  AlertTriangle,
  ArrowRight,
  Loader2,
  Menu,
  X,
} from "lucide-react";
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
}

export function AppShell({
  children,
  allowWithoutActiveSubscription = false,
}: {
  children: (ctx: AppContextData, refresh: () => Promise<void>) => React.ReactNode;
  allowWithoutActiveSubscription?: boolean;
}) {
  const { dict } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [ctx, setCtx] = useState<AppContextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);

  const fetchAccess = useCallback(async () => {
    try {
      const res = await fetch("/api/access", { cache: "no-store" });
      if (res.status === 401) {
        router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
        return;
      }
      const data = await res.json();
      setCtx(data);
    } catch {
      setCtx(null);
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    fetchAccess();
  }, [fetchAccess]);

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
  };

  const handleOpenPortal = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = await res.json();
      if (data.portalUrl) {
        window.location.href = data.portalUrl;
      }
    } finally {
      setPortalLoading(false);
    }
  };

  const navItems = [
    { href: "/dashboard", label: dict.app.sidebar.dashboard, icon: LayoutDashboard },
    { href: "/leads", label: dict.app.sidebar.leads, icon: Users },
    { href: "/pipeline", label: dict.app.sidebar.pipeline, icon: Kanban },
    { href: "/activities", label: dict.app.sidebar.activities, icon: Activity },
    { href: "/billing", label: dict.app.sidebar.billing, icon: CreditCard },
    { href: "/settings", label: dict.app.sidebar.settings, icon: Settings },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080A10] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-[#246BFF] animate-spin" />
      </div>
    );
  }

  const showAccessGate =
    ctx && !ctx.hasAccess && !allowWithoutActiveSubscription;

  return (
    <div className="min-h-screen bg-[#080A10] text-[#F5F5F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-white/[0.10] bg-[#0B0B12]/45 backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_-1px_0_0_rgba(255,255,255,0.06)] p-5 justify-between">
        <div className="space-y-8">
          <div className="flex items-center justify-between">
            <FlowikLogo href="/dashboard" size="sm" />
          </div>

          {ctx?.organization && (
            <div className="rounded-xl border border-white/10 bg-[#080A10]/70 px-3.5 py-2.5">
              <p className="text-[10px] font-mono uppercase tracking-wider text-white/40">
                Organization
              </p>
              <p className="text-sm font-medium text-white truncate mt-0.5">
                {ctx.organization.name}
              </p>
              <p className="text-[11px] font-mono text-[#9ec0ff] capitalize mt-0.5">
                {ctx.role ?? "member"}
              </p>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                    active
                      ? "bg-[#246BFF]/15 text-white border border-[#246BFF]/35 font-medium"
                      : "text-white/65 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? "text-[#246BFF]" : "text-white/50"}`} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4 pt-6 border-t border-white/10">
          <LanguageSelector align="left" />
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium text-white/65 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{dict.app.sidebar.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile topbar */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3.5 border-b border-white/[0.10] bg-[#0B0B12]/60 backdrop-blur-2xl">
          <FlowikLogo href="/dashboard" size="sm" />
          <div className="flex items-center gap-2">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-lg border border-white/10 text-white/80"
              aria-label="Toggle app menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-white/[0.10] bg-[#0B0B12]/60 backdrop-blur-2xl p-4 space-y-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/80 hover:bg-white/5"
                >
                  <Icon className="w-4 h-4 text-[#246BFF]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-white/65 hover:bg-white/5"
            >
              <LogOut className="w-4 h-4" />
              <span>{dict.app.sidebar.signOut}</span>
            </button>
          </div>
        )}

        <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
          {showAccessGate && ctx ? (
            <div className="mx-auto max-w-xl my-12 rounded-2xl border border-white/12 bg-[#111214] p-8 text-center shadow-2xl">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#246BFF]/15 border border-[#246BFF]/35 flex items-center justify-center text-[#246BFF]">
                {ctx.requiresBillingRecovery ? (
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                ) : (
                  <Lock className="w-6 h-6" />
                )}
              </div>
              <h1 className="mt-5 text-2xl font-semibold text-white">
                {ctx.requiresBillingRecovery
                  ? dict.app.accessGate.billingRecoveryTitle
                  : dict.app.accessGate.checkoutRequiredTitle}
              </h1>
              <p className="mt-3 text-sm text-white/65 leading-relaxed">
                {ctx.requiresBillingRecovery
                  ? dict.app.accessGate.billingRecoveryBody
                  : dict.app.accessGate.checkoutRequiredBody}
              </p>
              <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                {ctx.requiresBillingRecovery ? (
                  <button
                    type="button"
                    disabled={portalLoading}
                    onClick={handleOpenPortal}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#246BFF] hover:bg-[#1d5be0] px-6 py-3 text-sm font-semibold text-white cursor-pointer"
                  >
                    {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{dict.app.accessGate.openBillingPortal}</span>
                  </button>
                ) : (
                  <Link
                    href="/billing"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#246BFF] hover:bg-[#1d5be0] px-6 py-3 text-sm font-semibold text-white"
                  >
                    <span>{dict.app.accessGate.choosePlan}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </div>
          ) : ctx ? (
            children(ctx, fetchAccess)
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#111214] p-8 text-center">
              <p className="text-sm text-white/70">
                Unable to verify workspace session. Ensure Supabase environment variables are
                configured.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
