import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { assertSafeExternalUrl } from "@/lib/security/validation";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { signUnsubscribeToken, verifyUnsubscribeToken } from "@/lib/email/provider";

const read = (rel: string) =>
  readFileSync(path.join(process.cwd(), rel), "utf8");

describe("security audit fixes (cloudflare/security-audit-skill)", () => {
  it("blocks IPv4-mapped IPv6, link-local, benchmarking, and trailing-dot SSRF targets", () => {
    const blocked = [
      "https://[::ffff:127.0.0.1]/admin",
      "https://[::ffff:169.254.169.254]/latest/meta-data",
      "https://[::ffff:10.0.0.1]/internal",
      "https://[::ffff:192.168.1.1]/router",
      "https://[fe90::1]/link-local",
      "https://[febf::1]/link-local",
      "https://localhost./api",
      "https://metadata.google.internal./computeMetadata/v1/",
      "https://198.18.0.1/bench",
      "https://192.0.0.1/ietf",
    ];
    for (const url of blocked) {
      expect(() => assertSafeExternalUrl(url), `expected blocked: ${url}`).toThrow();
    }
    expect(assertSafeExternalUrl("https://api.resend.com/domains").hostname).toBe(
      "api.resend.com"
    );
  });

  it("ignores spoofed x-forwarded-host in verifyCsrfOrigin", () => {
    const req = new NextRequest("https://flowik.online/api/email/inbox", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "flowik.online",
        "x-forwarded-host": "evil.example",
      },
    });
    expect(verifyCsrfOrigin(req)).toBe(false);

    const sameOriginReq = new NextRequest("https://flowik.online/api/email/inbox", {
      method: "POST",
      headers: {
        origin: "https://flowik.online",
        host: "flowik.online",
      },
    });
    expect(verifyCsrfOrigin(sameOriginReq)).toBe(true);
  });

  it("pins WAHA audio fetch and disables redirects in ai-fallback.ts", () => {
    const src = read("src/lib/whatsapp/ai-fallback.ts");
    expect(src).toContain("assertPinnedWahaUrl(mediaUrl, config.baseUrl)");
    expect(src).toContain('redirect: "manual"');
  });

  it("disables redirects in testChannelConnectionLive", () => {
    const src = read("src/lib/integrations/channels.ts");
    expect(src).toContain('redirect: "manual"');
    expect(src).toContain("res.status >= 300 && res.status < 400");
  });

  it("checks active membership (ativo !== false) and CSRF across email, birthday, and transcribe routes", () => {
    const routes = [
      "src/app/api/email/campaigns/route.ts",
      "src/app/api/email/inbox/route.ts",
      "src/app/api/email/digest/route.ts",
      "src/app/api/social/birthday-dispatch/route.ts",
      "src/app/api/assistant/transcribe/route.ts",
    ];
    for (const rel of routes) {
      const src = read(rel);
      expect(src, rel).toContain("member.ativo !== false");
      expect(src, rel).toContain("verifyCsrfOrigin(req)");
    }
  });

  it("escapes HTML in outbound email templates and unsubscribe confirmation", () => {
    expect(read("src/app/api/webhooks/email/route.ts")).toContain("escapeEmailHtml(p)");
    expect(read("src/app/api/email/inbox/route.ts")).toContain("escapeEmailHtml(p)");
    expect(read("src/app/api/email/unsubscribe/route.ts")).toContain("escapeEmailHtml(email)");
  });

  it("signs and verifies unsubscribe tokens with HMAC and fails closed in production when unset", () => {
    const sig = signUnsubscribeToken("tenant-1", "lead@example.com");
    expect(verifyUnsubscribeToken("tenant-1", "lead@example.com", sig)).toBe(true);
    expect(verifyUnsubscribeToken("tenant-2", "lead@example.com", sig)).toBe(false);
    expect(verifyUnsubscribeToken("tenant-1", "other@example.com", sig)).toBe(false);

    const providerSrc = read("src/lib/email/provider.ts");
    expect(providerSrc).toContain("UNSUBSCRIBE_HMAC_SECRET_NOT_CONFIGURED");
    expect(providerSrc).not.toContain('readServerEnv("SUPABASE_SERVICE_ROLE_KEY")');
  });

  it("does not trust x-forwarded-host in src/proxy.ts origin checks", () => {
    const proxySrc = read("src/proxy.ts");
    expect(proxySrc).not.toContain("x-forwarded-host");
  });
});
