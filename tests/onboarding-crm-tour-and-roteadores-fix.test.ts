import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

describe("Post-onboarding redirect, RoteadoresPage horarios crash, and one-time advisory promo fixes", () => {
  it("normalizes ai_agents.horarios defensively in RoteadoresPage and never casts raw horarios directly", () => {
    const src = read("CRM - FLOWIK Automation/frontend/src/pages/RoteadoresPage.tsx");
    expect(src).toContain("function normalizeHorarios(raw: unknown): Horario[]");
    expect(src).toContain("const horarios = useMemo(() => normalizeHorarios(agent.horarios), [agent.horarios])");
    expect(src).toContain("horarios: normalizeHorarios(a.horarios)");
    expect(src).toContain("horarios: normalizeHorarios(agentToSave.horarios)");
    expect(src).toContain("const horarios = normalizeHorarios(agent.horarios)");
    expect(src).not.toContain("(agent.horarios as unknown as Horario[]) || []");
  });

  it("writes standard 7-day Horario[] array (never object) from Next.js onboarding backend", () => {
    const serverSrc = read("src/lib/onboarding/server.ts");
    expect(serverSrc).toContain("export const DEFAULT_AGENT_HORARIOS");
    expect(serverSrc).toContain("tenant_members");

    const actionsSrc = read("src/app/onboarding/actions.ts");
    expect(actionsSrc).toContain("DEFAULT_AGENT_HORARIOS");
    expect(actionsSrc).not.toContain("horarios: { business_hours_confirmed");
    expect(actionsSrc).not.toContain("business_hours_confirmed: true,\n            human_handoff_enabled: true");

    const uploadSrc = read("src/app/api/onboarding/upload/route.ts");
    expect(uploadSrc).toContain("DEFAULT_AGENT_HORARIOS");
    expect(uploadSrc).not.toContain("horarios: { business_hours_confirmed");

    const migration = read("supabase/migrations/202612300003_fix_ai_agents_horarios_array.sql");
    expect(migration).toContain("UPDATE public.ai_agents");
    expect(migration).toContain("jsonb_typeof(horarios) <> 'array'");
  });

  it("prevents post-onboarding redirect loop via TenantContext authLoading guard and RequireOnboarding", () => {
    const tenantCtx = read("CRM - FLOWIK Automation/frontend/src/contexts/TenantContext.tsx");
    expect(tenantCtx).toContain("loading: authLoading");
    expect(tenantCtx).toContain("const [loadedUserId, setLoadedUserId] = useState<string | null>(null)");
    expect(tenantCtx).toContain("if (authLoading) return");
    expect(tenantCtx).toContain("effectiveLoading");

    const authCtx = read("CRM - FLOWIK Automation/frontend/src/contexts/AuthContext.tsx");
    expect(authCtx).toContain("hydrateSeqRef");
    expect(authCtx).toContain("supabase.auth.getUser()");

    const app = read("CRM - FLOWIK Automation/frontend/src/App.tsx");
    expect(app).not.toContain("if (tenants.length === 0 || !onboardingCompleted)");
    expect(app).toContain("if (!onboardingCompleted)");

    const proxy = read("src/proxy.ts");
    expect(proxy).toContain("response.cookies.getAll().forEach");

    const shell = read("src/components/onboarding/OnboardingShell.tsx");
    expect(shell).toContain('window.location.replace("/crm/dashboard")');
    expect(shell).toContain('<a\n                href="/crm/dashboard"');
  });

  it("deduplicates the one-time FreeAdvisoryPromoModal check after guided tour completion", () => {
    const layout = read("CRM - FLOWIK Automation/frontend/src/components/layout/AppLayout.tsx");
    expect(layout).toContain("advisoryPromoStorageKey");
    expect(layout).toContain("maybeOpenOneTimeAdvisoryPromo");
    expect(layout).toContain("advisoryPromoCheckedRef.current = true");
    expect(layout).toContain("/api/onboarding/advisory-promo");

    const modal = read(
      "CRM - FLOWIK Automation/frontend/src/components/onboarding/FreeAdvisoryPromoModal.tsx"
    );
    expect(modal).toContain("flowik:advisory-promo-seen:");
  });
});
