import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockCreateServerClient = vi.fn();
const mockCreateAdminClient = vi.fn();
const mockEmitSecurityEvent = vi.fn().mockResolvedValue(undefined);

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateServerClient(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mockCreateAdminClient(),
}));

vi.mock("@/lib/security/audit", () => ({
  emitSecurityEvent: (...args: unknown[]) => mockEmitSecurityEvent(...args),
}));

import { authorizeWorkspaceRequest } from "@/lib/security/authorize";

function buildFakeAdmin({
  membership,
  isSuperAdmin,
  orgRow,
}: {
  membership: { organization_id: string; role: string } | null;
  isSuperAdmin: boolean;
  orgRow: { id: string } | null;
}) {
  return {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        order() {
          return this;
        },
        limit() {
          return this;
        },
        async maybeSingle() {
          if (table === "organization_members") return { data: membership, error: null };
          if (table === "profiles") return { data: { is_super_admin: isSuperAdmin }, error: null };
          if (table === "organizations") return { data: orgRow, error: null };
          if (table === "workspace_entitlements") {
            return {
              data: {
                plan_slug: "professional",
                subscription_status: "active",
                effective_limits: { maxWhatsappNumbers: 3 },
                enabled_features: [],
                is_trial: false,
                read_only: false,
                ai_paused: false,
                expires_at: new Date(Date.now() + 3600_000).toISOString(),
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
      };
    },
    async rpc() {
      return { data: null, error: null };
    },
  };
}

describe("Super admin authorization & ConexoesPage migration", () => {
  beforeEach(() => {
    mockCreateServerClient.mockReset();
    mockCreateAdminClient.mockReset();
    mockEmitSecurityEvent.mockClear();

    mockCreateServerClient.mockResolvedValue({
      auth: {
        async getUser() {
          return {
            data: {
              user: {
                id: "user-1",
                email: "admin.temp@flowik.com",
                created_at: new Date().toISOString(),
                last_sign_in_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
            },
            error: null,
          };
        },
        mfa: {
          async getAuthenticatorAssuranceLevel() {
            return { data: { currentLevel: "aal1" } };
          },
        },
      },
    });
  });

  it("allows verified is_super_admin access to an existing requested organization without membership row", async () => {
    mockCreateAdminClient.mockReturnValue(
      buildFakeAdmin({
        membership: null,
        isSuperAdmin: true,
        orgRow: { id: "org-target-1" },
      })
    );

    const req = new NextRequest("https://flowik.online/api/integrations/channels", {
      headers: { "x-organization-id": "org-target-1" },
    });
    const result = await authorizeWorkspaceRequest(req, "api:integrations:read", {
      skipCsrf: true,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ctx.organizationId).toBe("org-target-1");
      expect(result.ctx.role).toBe("owner");
    }
  });

  it("denies non-super-admin users without membership row (anti-IDOR preserved)", async () => {
    mockCreateAdminClient.mockReturnValue(
      buildFakeAdmin({
        membership: null,
        isSuperAdmin: false,
        orgRow: { id: "org-target-1" },
      })
    );

    const req = new NextRequest("https://flowik.online/api/integrations/channels", {
      headers: { "x-organization-id": "org-target-1" },
    });
    const result = await authorizeWorkspaceRequest(req, "api:integrations:read", {
      skipCsrf: true,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(403);
    }
    expect(mockEmitSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "idor_or_missing_membership" })
    );
  });

  it("migrates ConexoesPage from legacy WAHA edge functions to managed WhatsAppQrModal", () => {
    const src = readFileSync(
      path.resolve("CRM - FLOWIK Automation/frontend/src/pages/ConexoesPage.tsx"),
      "utf-8"
    );
    expect(src).toContain("WhatsAppQrModal");
    expect(src).toContain("/api/integrations/whatsapp/status");
    expect(src).not.toContain("'waha-connect'");
    expect(src).not.toContain("'waha-qr'");
    expect(src).not.toContain("'waha-logout'");
    expect(src).not.toContain("URL WAHA opcional");
  });
});
