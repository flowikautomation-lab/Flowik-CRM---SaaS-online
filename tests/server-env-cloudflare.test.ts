import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockGetCloudflareContext = vi.fn();

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => mockGetCloudflareContext(),
}));

import { readServerEnv } from "@/lib/env";
import { GET } from "@/app/api/health/route";

describe("Cloudflare runtime server env reader", () => {
  beforeEach(() => {
    mockGetCloudflareContext.mockReset();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prefers Cloudflare context env over process.env", () => {
    vi.stubEnv("TEST_RUNTIME_KEY", "node-value");
    mockGetCloudflareContext.mockReturnValue({
      env: { TEST_RUNTIME_KEY: "cf-value" },
    });

    expect(readServerEnv("TEST_RUNTIME_KEY")).toBe("cf-value");
  });

  it("falls back to dynamic process.env when outside Cloudflare context", () => {
    vi.stubEnv("TEST_FALLBACK_KEY", "fallback-val");
    mockGetCloudflareContext.mockImplementation(() => {
      throw new Error("No Cloudflare context");
    });

    expect(readServerEnv("TEST_FALLBACK_KEY")).toBe("fallback-val");
  });

  it("reports configured subsystems in /api/health from Cloudflare context env", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    mockGetCloudflareContext.mockReturnValue({
      env: {
        STRIPE_SECRET_KEY: "sk_test_mock",
        UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
        TURNSTILE_SECRET_KEY: "0x4-secret-mock",
      },
    });

    const res = await GET();
    const json = (await res.json()) as {
      subsystems: {
        database: string;
        billing: string;
        rateLimit: string;
        botProtection: string;
      };
    };

    expect(res.status).toBe(200);
    expect(json.subsystems.database).toBe("unconfigured");
    expect(json.subsystems.billing).toBe("configured");
    expect(json.subsystems.rateLimit).toBe("upstash_redis");
    expect(json.subsystems.botProtection).toBe("turnstile_active");
  });
});
