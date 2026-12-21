import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockExchangeCodeForSession = vi.fn();
const mockGetUser = vi.fn();
const mockRpc = vi.fn();

const mockDbState = {
  tenantRow: { id: "tenant-1", organization_id: "org-1" } as {
    id: string;
    organization_id: string;
  } | null,
  membership: { organization_id: "org-1", role: "owner" } as {
    organization_id: string;
    role: string;
  } | null,
  profile: {
    is_super_admin: false,
    onboarding_passo: 0,
    onboarding_concluido_em: null,
  } as {
    is_super_admin: boolean;
    onboarding_passo: number;
    onboarding_concluido_em: string | null;
  },
  org: { onboarding_completed: false } as { onboarding_completed: boolean },
  existingSub: null as { id: string; status: string } | null,
  startPlan: { id: "plan-starter" } as { id: string } | null,
  subscriptionUpserts: [] as Array<Record<string, unknown>>,
};

function makeAdmin() {
  return {
    from(table: string) {
      if (table === "tenants") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockDbState.tenantRow, error: null }),
            }),
          }),
        };
      }
      if (table === "organization_members") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: mockDbState.membership, error: null }),
                }),
              }),
            }),
          }),
        };
      }
      if (table === "subscriptions") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockDbState.existingSub, error: null }),
            }),
          }),
          upsert: async (payload: Record<string, unknown>) => {
            mockDbState.subscriptionUpserts.push(payload);
            return { data: payload, error: null };
          },
        };
      }
      if (table === "plans") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockDbState.startPlan, error: null }),
            }),
          }),
        };
      }
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockDbState.profile, error: null }),
            }),
          }),
        };
      }
      if (table === "organizations") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: mockDbState.org, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      getUser: mockGetUser,
    },
    rpc: mockRpc,
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => makeAdmin(),
}));

vi.mock("@/lib/env", () => ({
  resolvePublicAppOrigin: (origin: string) => origin || "https://flowik.online",
}));

import { GET as authCallbackGET } from "@/app/auth/callback/route";
import { POST as postLoginPOST } from "@/app/api/auth/post-login/route";

describe("Fase 2 — Matrix A4: Google/Email Onboarding, /auth/callback & RequireOnboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: "tenant-1", error: null });
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: "u-google-1",
          email: "novo@empresa.com",
          user_metadata: { full_name: "Maria Silva" },
        },
      },
      error: null,
    });
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "u-email-1",
          email: "email@empresa.com",
          user_metadata: { nome: "João Costa" },
        },
      },
      error: null,
    });
    mockDbState.tenantRow = { id: "tenant-1", organization_id: "org-1" };
    mockDbState.membership = { organization_id: "org-1", role: "owner" };
    mockDbState.profile = {
      is_super_admin: false,
      onboarding_passo: 0,
      onboarding_concluido_em: null,
    };
    mockDbState.org = { onboarding_completed: false };
    mockDbState.existingSub = null;
    mockDbState.subscriptionUpserts = [];
  });

  it("A4.1 — new Google OAuth callback calls ensure_workspace, starts 3-day trial, and redirects to /onboarding", async () => {
    const req = new NextRequest("https://flowik.online/auth/callback?code=pkce-code-123");
    const res = await authCallbackGET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://flowik.online/onboarding");
    expect(mockRpc).toHaveBeenCalledWith("ensure_workspace", {
      p_nome: "Maria Silva's Workspace",
    });
    expect(mockDbState.subscriptionUpserts).toHaveLength(1);
    expect(mockDbState.subscriptionUpserts[0]).toMatchObject({
      organization_id: "org-1",
      plan_id: "plan-starter",
      status: "trialing",
      read_only_mode: false,
      ai_paused: false,
    });
  });

  it("A4.2 — returning Google user with incomplete onboarding resumes at /onboarding with saved step", async () => {
    mockDbState.profile.onboarding_passo = 3;
    mockDbState.existingSub = { id: "sub-1", status: "trialing" };

    const req = new NextRequest("https://flowik.online/api/auth/post-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await postLoginPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.nextPath).toBe("/onboarding");
    expect(json.onboardingCompleted).toBe(false);
    expect(json.onboardingStep).toBe(3);
    // Existing trial is never overwritten
    expect(mockDbState.subscriptionUpserts).toHaveLength(0);
  });

  it("A4.3 — new email signup post-login routes to /onboarding and preserves valid plan query", async () => {
    const req = new NextRequest("https://flowik.online/api/auth/post-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan: "professional" }),
    });
    const res = await postLoginPOST(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.nextPath).toBe("/onboarding?plan=professional");
    expect(mockRpc).toHaveBeenCalledWith("ensure_workspace", {
      p_nome: "João Costa's Workspace",
    });
  });

  it("A4.4 — completed user goes straight to /crm/dashboard without onboarding", async () => {
    mockDbState.profile.onboarding_concluido_em = "2026-12-20T10:00:00.000Z";
    mockDbState.org.onboarding_completed = true;
    mockDbState.existingSub = { id: "sub-1", status: "active" };

    const req = new NextRequest("https://flowik.online/auth/callback?code=pkce-code-456");
    const res = await authCallbackGET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://flowik.online/crm/dashboard");
  });

  it("A4.5 — super admin bypasses onboarding and lands on dashboard or requested path", async () => {
    mockDbState.profile.is_super_admin = true;
    mockDbState.profile.onboarding_concluido_em = null;
    mockDbState.org.onboarding_completed = false;

    const req = new NextRequest(
      "https://flowik.online/auth/callback?code=pkce-admin&redirect=/crm/admin"
    );
    const res = await authCallbackGET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://flowik.online/crm/admin");
  });

  it("A4.6 — double concurrent post-login requests rely on idempotent ensure_workspace RPC", async () => {
    const req1 = new NextRequest("https://flowik.online/api/auth/post-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    const req2 = new NextRequest("https://flowik.online/api/auth/post-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });

    const [r1, r2] = await Promise.all([postLoginPOST(req1), postLoginPOST(req2)]);
    const [j1, j2] = await Promise.all([r1.json(), r2.json()]);

    expect(j1.tenantId).toBe("tenant-1");
    expect(j2.tenantId).toBe("tenant-1");
    expect(j1.organizationId).toBe("org-1");
    expect(j2.organizationId).toBe("org-1");
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc).toHaveBeenNthCalledWith(1, "ensure_workspace", expect.any(Object));
    expect(mockRpc).toHaveBeenNthCalledWith(2, "ensure_workspace", expect.any(Object));
  });

  it("A4.7 — global RequireOnboarding guards, unified /onboarding and Framer Motion stay wired", () => {
    const spaApp = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/App.tsx"),
      "utf-8"
    );
    expect(spaApp).toContain("function RequireOnboarding");
    expect(spaApp).toContain("window.location.replace('/onboarding')");
    expect(spaApp).toContain("profile?.onboarding_concluido_em || currentTenant?.onboarding_completed");
    expect(spaApp).toContain("if (tenants.length === 0 || !onboardingCompleted)");
    expect(spaApp).toContain("<RequirePage slug=");
    expect(spaApp).not.toContain("return <SubscriptionGateScreen />");
    expect(spaApp).not.toContain("return <OnboardingPage />");

    const nextShell = readFileSync(path.resolve("src/components/crm/AppShell.tsx"), "utf-8");
    expect(nextShell).toContain("needsOnboardingRedirect");
    expect(nextShell).toContain('window.location.replace("/onboarding")');

    const shellSrc = readFileSync(
      path.resolve("src/components/onboarding/OnboardingShell.tsx"),
      "utf-8"
    );
    expect(shellSrc).toContain("min-h-dvh");
    expect(shellSrc).toContain("<OnboardingMotionProvider");

    const transitionSrc = readFileSync(
      path.resolve("src/components/onboarding/motion/StepTransition.tsx"),
      "utf-8"
    );
    expect(transitionSrc).toContain('<AnimatePresence mode="wait"');
    expect(transitionSrc).toContain("key={stepKey}");

    const actionsSrc = readFileSync(path.resolve("src/app/onboarding/actions.ts"), "utf-8");
    expect(actionsSrc).toContain("onboarding_concluido_em: nowIso");
    expect(actionsSrc).toContain("onboarding_passo: targetDef.index");
  });
});
