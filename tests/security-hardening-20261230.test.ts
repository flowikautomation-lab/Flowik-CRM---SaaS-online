import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { __resetRateLimitStateForTests } from "@/lib/security/rate-limit";

const mockGetUser = vi.fn();
const mockAdminFrom = vi.fn();
const mockStorageDownload = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
    storage: {
      from: () => ({
        download: mockStorageDownload,
      }),
    },
  })),
}));

vi.mock("@/lib/whatsapp/waha-config", () => ({
  getWahaRuntimeConfig: vi.fn(() => ({
    baseUrl: "https://waha.example.com",
    apiKey: "test-key",
  })),
  assertPinnedWahaUrl: vi.fn((raw: string) => new URL(raw)),
  buildCfAccessHeaders: vi.fn(() => ({})),
}));

vi.mock("@/lib/security/safe-media-url", () => ({
  isSafeExternalMediaUrl: vi.fn(() => true),
}));

function chainableQuery(result: { data: unknown; error?: unknown }) {
  const q: Record<string, unknown> = {};
  const methods = ["select", "eq", "ilike", "or", "order", "limit", "update", "insert", "upsert"];
  for (const m of methods) {
    q[m] = vi.fn(() => q);
  }
  q.maybeSingle = vi.fn(async () => ({ data: result.data, error: result.error ?? null }));
  q.single = vi.fn(async () => ({ data: result.data, error: result.error ?? null }));
  q.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: result.data, error: result.error ?? null }).then(resolve);
  return q;
}

const VALID_MSG_ID = "11111111-1111-4111-8111-111111111111";
const VALID_CONTACT_ID = "22222222-2222-4222-8222-222222222222";
const VALID_TENANT_ID = "33333333-3333-4333-8333-333333333333";

describe("Security hardening 2026-12-30", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetRateLimitStateForTests();
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  });

  describe("GET /api/inbox/media/[messageId]", () => {
    it("sandboxes and forces attachment download for image/svg+xml and text/html", async () => {
      for (const riskyMime of ["image/svg+xml", "text/html"]) {
        mockAdminFrom.mockImplementation((table: string) => {
          if (table === "messages") {
            return chainableQuery({
              data: {
                id: VALID_MSG_ID,
                tenant_id: VALID_TENANT_ID,
                tipo: "imagem",
                media_url: `storage://inbox-media/${VALID_TENANT_ID}/file.svg`,
                media_mimetype: riskyMime,
              },
            });
          }
          if (table === "tenant_members") {
            return chainableQuery({ data: { role: "owner", ativo: true } });
          }
          return chainableQuery({ data: { is_super_admin: false } });
        });
        mockStorageDownload.mockResolvedValue({
          data: new Blob(["<svg onload=alert(1)></svg>"], { type: riskyMime }),
          error: null,
        });

        const { GET } = await import("@/app/api/inbox/media/[messageId]/route");
        const res = await GET(
          new NextRequest(`https://flowik.online/api/inbox/media/${VALID_MSG_ID}`),
          { params: Promise.resolve({ messageId: VALID_MSG_ID }) }
        );

        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toBe("application/octet-stream");
        expect(res.headers.get("content-disposition")).toBe(
          `attachment; filename="media-${VALID_MSG_ID}"`
        );
        expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
        expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
        expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      }
    });

    it("streams image/png inline with sandbox CSP and same-origin CORP", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "messages") {
          return chainableQuery({
            data: {
              id: VALID_MSG_ID,
              tenant_id: VALID_TENANT_ID,
              tipo: "imagem",
              media_url: `storage://inbox-media/${VALID_TENANT_ID}/photo.png`,
              media_mimetype: "image/png",
            },
          });
        }
        if (table === "tenant_members") {
          return chainableQuery({ data: { role: "owner", ativo: true } });
        }
        return chainableQuery({ data: { is_super_admin: false } });
      });
      mockStorageDownload.mockResolvedValue({
        data: new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }),
        error: null,
      });

      const { GET } = await import("@/app/api/inbox/media/[messageId]/route");
      const res = await GET(
        new NextRequest(`https://flowik.online/api/inbox/media/${VALID_MSG_ID}`),
        { params: Promise.resolve({ messageId: VALID_MSG_ID }) }
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("image/png");
      expect(res.headers.get("content-disposition")).toBeNull();
      expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
      expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    });
  });

  describe("GET /api/inbox/avatar/[contactId]", () => {
    it("rejects external image/svg+xml and falls back to sandboxed initials SVG", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "contacts") {
          return chainableQuery({
            data: {
              id: VALID_CONTACT_ID,
              tenant_id: VALID_TENANT_ID,
              nome: "Maria",
              chat_id: "5511999999999@c.us",
              telefone: "5511999999999",
              avatar_url: "https://cdn.example.com/evil.svg",
              session_id: null,
            },
          });
        }
        if (table === "tenant_members") {
          return chainableQuery({ data: { role: "owner", ativo: true } });
        }
        if (table === "whatsapp_sessions") {
          return chainableQuery({ data: null });
        }
        return chainableQuery({ data: { is_super_admin: false } });
      });

      const origFetch = globalThis.fetch;
      globalThis.fetch = vi.fn(async () =>
        new Response("<svg onload=alert(1)></svg>", {
          status: 200,
          headers: { "Content-Type": "image/svg+xml" },
        })
      ) as typeof fetch;

      try {
        const { GET } = await import("@/app/api/inbox/avatar/[contactId]/route");
        const res = await GET(
          new NextRequest(`https://flowik.online/api/inbox/avatar/${VALID_CONTACT_ID}`),
          { params: Promise.resolve({ contactId: VALID_CONTACT_ID }) }
        );

        expect(res.status).toBe(200);
        expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
        expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");
        const body = await res.text();
        expect(body).not.toContain("onload=alert");
        expect(body).toContain('aria-label="Avatar vazio"');
      } finally {
        globalThis.fetch = origFetch;
      }
    });
  });

  describe("POST /api/automations/run", () => {
    it("rejects non-admin tenant members (role=agente) with 403", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "tenant_members") {
          return chainableQuery({ data: { role: "agente", ativo: true } });
        }
        return chainableQuery({ data: { is_super_admin: false } });
      });

      const { POST } = await import("@/app/api/automations/run/route");
      const res = await POST(
        new NextRequest("https://flowik.online/api/automations/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tenantId: VALID_TENANT_ID }),
        })
      );

      expect(res.status).toBe(403);
      expect(res.headers.get("cache-control")).toBe("no-store");
    });

    it("enforces per-user rate limit (429) for tenant admins", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "tenant_members") {
          return chainableQuery({ data: { role: "owner", ativo: true } });
        }
        if (table === "profiles") {
          return chainableQuery({ data: { is_super_admin: false } });
        }
        return chainableQuery({ data: null });
      });

      const { POST } = await import("@/app/api/automations/run/route");
      let lastStatus = 200;
      for (let i = 0; i < 7; i++) {
        const res = await POST(
          new NextRequest("https://flowik.online/api/automations/run", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tenantId: VALID_TENANT_ID }),
          })
        );
        lastStatus = res.status;
      }
      expect(lastStatus).toBe(429);
    });

    it("uses verifySharedSecret instead of plain === for cron auth", () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/api/automations/run/route.ts"),
        "utf8"
      );
      expect(src).toContain("verifySharedSecret(cronHeader, sec)");
      expect(src).not.toContain("sec === cronHeader");
    });
  });

  describe("POST /api/inbox/scan-link", () => {
    it("enforces per-user rate limit (429)", async () => {
      const { POST } = await import("@/app/api/inbox/scan-link/route");
      let lastStatus = 200;
      for (let i = 0; i < 31; i++) {
        const res = await POST(
          new NextRequest("https://flowik.online/api/inbox/scan-link", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: "https://flowik.online" }),
          })
        );
        lastStatus = res.status;
      }
      expect(lastStatus).toBe(429);
    });
  });

  describe("POST /api/webhooks/email", () => {
    const validToken = "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6";

    it("accepts x-webhook-secret header", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "email_domains") {
          return chainableQuery({
            data: {
              tenant_id: VALID_TENANT_ID,
              webhook_secret_token: validToken,
              from_email: "noreply@flowik.online",
              ai_mode: "off",
            },
          });
        }
        return chainableQuery({ data: null });
      });

      const { POST } = await import("@/app/api/webhooks/email/route");
      const res = await POST(
        new NextRequest("https://flowik.online/api/webhooks/email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-webhook-secret": validToken,
          },
          body: JSON.stringify({ type: "email.delivered", data: {} }),
        })
      );
      expect(res.status).toBe(200);
    });

    it("rejects oversized body (>512KB) with 413", async () => {
      mockAdminFrom.mockImplementation((table: string) => {
        if (table === "email_domains") {
          return chainableQuery({
            data: {
              tenant_id: VALID_TENANT_ID,
              webhook_secret_token: validToken,
            },
          });
        }
        return chainableQuery({ data: null });
      });

      const { POST } = await import("@/app/api/webhooks/email/route");
      const bigPayload = JSON.stringify({ data: "x".repeat(520 * 1024) });
      const res = await POST(
        new NextRequest("https://flowik.online/api/webhooks/email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-webhook-secret": validToken,
          },
          body: bigPayload,
        })
      );
      expect(res.status).toBe(413);
    });

    it("enforces IP rate limit (429)", async () => {
      const { POST } = await import("@/app/api/webhooks/email/route");
      let lastStatus = 401;
      for (let i = 0; i < 301; i++) {
        const res = await POST(
          new NextRequest("https://flowik.online/api/webhooks/email", {
            method: "POST",
            headers: {
              "x-forwarded-for": "203.0.113.42",
            },
            body: "{}",
          })
        );
        lastStatus = res.status;
      }
      expect(lastStatus).toBe(429);
    });
  });

  describe("Static security & build invariants", () => {
    it("handles action === 'ping' in root n8n-crm-bridge", () => {
      const src = fs.readFileSync(
        path.resolve(process.cwd(), "supabase/functions/n8n-crm-bridge/index.ts"),
        "utf8"
      );
      expect(src).toContain('if (action === "ping")');
    });

    it("revokes untrusted execute privileges in migration 202612300006", () => {
      const sql = fs.readFileSync(
        path.resolve(
          process.cwd(),
          "supabase/migrations/202612300006_security_rpc_hardening_and_fk_indexes.sql"
        ),
        "utf8"
      );
      expect(sql).toContain(
        "REVOKE ALL ON FUNCTION public.check_and_record_whatsapp_outbound(uuid) FROM PUBLIC, anon, authenticated;"
      );
      expect(sql).toContain(
        "REVOKE ALL ON FUNCTION public.get_ai_monthly_usage(uuid) FROM PUBLIC, anon;"
      );
      expect(sql).toContain("IF auth.uid() IS NOT NULL AND NOT public.is_member(p_tenant_id)");
    });

    it("no longer manually splits vendor-charts in vite.config.ts", () => {
      const cfg = fs.readFileSync(
        path.resolve(process.cwd(), "CRM - FLOWIK Automation/frontend/vite.config.ts"),
        "utf8"
      );
      expect(cfg).not.toContain("vendor-charts");
    });
  });
});
