import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

describe("Auth redirect loop guards", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (originalAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalAnon;
    else delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });

  it.each(["/onboarding", "/crm/dashboard"])(
    "redirects %s to /login?error=supabase_not_configured when runtime Supabase vars are missing",
    async (protectedPath) => {
      const req = new NextRequest(`https://flowik.online${protectedPath}`);
      const res = await proxy(req);
      expect(res.status).toBe(307);
      const location = new URL(res.headers.get("location") || "");
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("error")).toBe("supabase_not_configured");
      expect(location.searchParams.get("redirect")).toBeNull();
    }
  );

  it("separates UNAUTHENTICATED from missing Supabase config in /onboarding page", () => {
    const onboardingSrc = readFileSync(path.resolve("src/app/onboarding/page.tsx"), "utf-8");
    expect(onboardingSrc).toContain('if (msg === "UNAUTHENTICATED")');
    expect(onboardingSrc).toContain('redirect("/login?redirect=/onboarding")');
    expect(onboardingSrc).toContain('if (msg === "Supabase configuration missing.")');
    expect(onboardingSrc).toContain('redirect("/login?error=supabase_not_configured")');
  });

  it("uses full-page navigation, clears stale plan storage, and guards /login redirect in AuthCard", () => {
    const authCardSrc = readFileSync(path.resolve("src/components/auth/AuthCard.tsx"), "utf-8");
    expect(authCardSrc).toContain("window.location.replace(safeNext)");
    expect(authCardSrc).not.toContain("router.replace(");
    expect(authCardSrc).toContain('window.sessionStorage.removeItem("flowik_selected_plan")');
    expect(authCardSrc).toContain('redirectParam !== "/login"');
    expect(authCardSrc).toContain('!redirectParam.startsWith("/login?")');
    expect(authCardSrc).toContain("hasExplicitUrlPlan && selectedPlan");
    expect(authCardSrc).toContain("supabase_not_configured:");
  });
});
