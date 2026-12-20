import { readFileSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateNumericOtp,
  generateOtpSalt,
  hashOtpCode,
  verifyOtpHash,
} from "@/lib/auth/email-otp";
import { __resetRateLimitStateForTests } from "@/lib/security/rate-limit";

const mockAdmin = {
  rpc: vi.fn(),
  from: vi.fn(),
  auth: {
    admin: {
      createUser: vi.fn(),
      updateUserById: vi.fn(),
    },
  },
};

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => mockAdmin,
}));

import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as verifyOtpPost } from "@/app/api/auth/verify-otp/route";
import { POST as resendOtpPost } from "@/app/api/auth/resend-otp/route";

describe("email-otp crypto helpers", () => {
  it("generates 6-digit numeric OTP codes", () => {
    for (let i = 0; i < 20; i++) {
      const code = generateNumericOtp();
      expect(code).toMatch(/^\d{6}$/);
    }
  });

  it("hashes with salt and verifies in constant time", () => {
    const email = "User@Flowik.Online";
    const code = "482913";
    const saltA = generateOtpSalt();
    const saltB = generateOtpSalt();

    const hashA = hashOtpCode(email, code, saltA);
    const hashB = hashOtpCode(email, code, saltB);

    expect(hashA).not.toBe(hashB);
    expect(verifyOtpHash("user@flowik.online", code, saltA, hashA)).toBe(true);
    expect(verifyOtpHash("user@flowik.online", "482914", saltA, hashA)).toBe(false);
    expect(verifyOtpHash("other@flowik.online", code, saltA, hashA)).toBe(false);
    expect(verifyOtpHash("user@flowik.online", code, saltB, hashA)).toBe(false);
  });
});

describe("custom Resend OTP API routes", () => {
  const originalResendKey = process.env.RESEND_API_KEY;
  const originalEmailFrom = process.env.EMAIL_FROM_ADDRESS;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    __resetRateLimitStateForTests();
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "re_test_key_1234567890";
    process.env.EMAIL_FROM_ADDRESS = "Flowik CRM <noreply@flowik.online>";
    fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "email_123" }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalResendKey !== undefined) process.env.RESEND_API_KEY = originalResendKey;
    else delete process.env.RESEND_API_KEY;
    if (originalEmailFrom !== undefined) process.env.EMAIL_FROM_ADDRESS = originalEmailFrom;
    else delete process.env.EMAIL_FROM_ADDRESS;
  });

  it("POST /api/auth/register creates unconfirmed user, sends OTP via Resend, and never exposes OTP/hash", async () => {
    let insertedRecord: Record<string, unknown> | null = null;

    mockAdmin.rpc.mockResolvedValueOnce({ data: [], error: null });
    mockAdmin.auth.admin.createUser.mockResolvedValueOnce({
      data: { user: { id: "user-uuid-1" } },
      error: null,
    });
    mockAdmin.from.mockImplementation(() => ({
      update: () => ({
        eq: () => ({
          eq: () => ({
            is: async () => ({ error: null }),
          }),
        }),
      }),
      insert: (payload: Record<string, unknown>) => {
        insertedRecord = payload;
        return {
          select: () => ({
            single: async () => ({ data: { id: "otp-row-1" }, error: null }),
          }),
        };
      },
      delete: () => ({ eq: async () => ({ error: null }) }),
    }));

    const req = new NextRequest("https://flowik.online/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.4" },
      body: JSON.stringify({
        fullName: "Maria Teste",
        email: "Maria@Flowik.Online",
        password: "StrongPassword!123",
      }),
    });

    const res = await registerPost(req);
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(body).toEqual({
      ok: true,
      requiresVerification: true,
      expiresInSeconds: 600,
      resendCooldownSeconds: 60,
    });
    expect(body).not.toHaveProperty("code");
    expect(body).not.toHaveProperty("code_hash");
    expect(body).not.toHaveProperty("code_salt");

    expect(mockAdmin.auth.admin.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "maria@flowik.online",
        email_confirm: false,
      })
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [fetchUrl, fetchOpts] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(fetchUrl).toBe("https://api.resend.com/emails");
    const emailPayload = JSON.parse(String(fetchOpts.body)) as {
      to: string[];
      text: string;
    };
    expect(emailPayload.to).toEqual(["maria@flowik.online"]);
    const codeMatch = emailPayload.text.match(/\b(\d{6})\b/);
    expect(codeMatch).not.toBeNull();

    expect(insertedRecord).not.toBeNull();
    const record = insertedRecord!;
    expect(record.code_hash).not.toBe(codeMatch![1]);
    expect(verifyOtpHash("maria@flowik.online", codeMatch![1], String(record.code_salt), String(record.code_hash))).toBe(true);
  });

  it("POST /api/auth/register returns 409 when email is already confirmed", async () => {
    mockAdmin.rpc.mockResolvedValueOnce({
      data: [{ user_id: "u1", email: "taken@flowik.online", email_confirmed_at: "2026-12-01T00:00:00Z" }],
      error: null,
    });

    const req = new NextRequest("https://flowik.online/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "1.2.3.5" },
      body: JSON.stringify({
        fullName: "Existing User",
        email: "taken@flowik.online",
        password: "StrongPassword!123",
      }),
    });

    const res = await registerPost(req);
    expect(res.status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("POST /api/auth/verify-otp handles wrong, expired, max attempts, valid, and replay cases", async () => {
    const email = "verify@flowik.online";
    const validCode = "123456";
    const salt = generateOtpSalt();
    const hash = hashOtpCode(email, validCode, salt);
    const futureIso = new Date(Date.now() + 600_000).toISOString();
    const pastIso = new Date(Date.now() - 60_000).toISOString();

    // 1. Wrong code -> 400 and attempts incremented
    const updateCalls: Array<Record<string, unknown>> = [];
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "otp-1",
                      user_id: "u-1",
                      email,
                      code_hash: hash,
                      code_salt: salt,
                      attempts: 0,
                      max_attempts: 5,
                      expires_at: futureIso,
                      consumed_at: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }));
    mockAdmin.from.mockImplementationOnce(() => ({
      update: (payload: Record<string, unknown>) => {
        updateCalls.push(payload);
        return { eq: () => ({ is: async () => ({ error: null }) }) };
      },
    }));

    const wrongRes = await verifyOtpPost(
      new NextRequest("https://flowik.online/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "2.2.2.1" },
        body: JSON.stringify({ email, code: "000000" }),
      })
    );
    expect(wrongRes.status).toBe(400);
    expect(updateCalls[0]).toEqual({ attempts: 1 });

    // 2. Expired code -> 400
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "otp-2",
                      user_id: "u-1",
                      email,
                      code_hash: hash,
                      code_salt: salt,
                      attempts: 0,
                      max_attempts: 5,
                      expires_at: pastIso,
                      consumed_at: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }));

    const expiredRes = await verifyOtpPost(
      new NextRequest("https://flowik.online/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "2.2.2.2" },
        body: JSON.stringify({ email, code: validCode }),
      })
    );
    expect(expiredRes.status).toBe(400);

    // 3. Max attempts exceeded -> 429
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "otp-3",
                      user_id: "u-1",
                      email,
                      code_hash: hash,
                      code_salt: salt,
                      attempts: 5,
                      max_attempts: 5,
                      expires_at: futureIso,
                      consumed_at: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }));

    const maxRes = await verifyOtpPost(
      new NextRequest("https://flowik.online/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "2.2.2.3" },
        body: JSON.stringify({ email, code: validCode }),
      })
    );
    expect(maxRes.status).toBe(429);

    // 4. Valid code -> 200 and confirms user in Supabase Auth
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "otp-4",
                      user_id: "u-1",
                      email,
                      code_hash: hash,
                      code_salt: salt,
                      attempts: 0,
                      max_attempts: 5,
                      expires_at: futureIso,
                      consumed_at: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }));
    mockAdmin.from.mockImplementationOnce(() => ({
      update: () => ({
        eq: () => ({
          is: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: "otp-4" }, error: null }),
            }),
          }),
        }),
      }),
    }));
    mockAdmin.auth.admin.updateUserById.mockResolvedValueOnce({ error: null });

    const validRes = await verifyOtpPost(
      new NextRequest("https://flowik.online/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "2.2.2.4" },
        body: JSON.stringify({ email, code: validCode }),
      })
    );
    expect(validRes.status).toBe(200);
    expect(await validRes.json()).toEqual({ ok: true, verified: true });
    expect(mockAdmin.auth.admin.updateUserById).toHaveBeenCalledWith("u-1", {
      email_confirm: true,
    });

    // 5. Concurrent replay -> atomic update returns null -> 400
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            is: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: "otp-5",
                      user_id: "u-1",
                      email,
                      code_hash: hash,
                      code_salt: salt,
                      attempts: 0,
                      max_attempts: 5,
                      expires_at: futureIso,
                      consumed_at: null,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    }));
    mockAdmin.from.mockImplementationOnce(() => ({
      update: () => ({
        eq: () => ({
          is: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        }),
      }),
    }));

    const replayRes = await verifyOtpPost(
      new NextRequest("https://flowik.online/api/auth/verify-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "2.2.2.5" },
        body: JSON.stringify({ email, code: validCode }),
      })
    );
    expect(replayRes.status).toBe(400);
  });

  it("POST /api/auth/resend-otp protects against enumeration and enforces 60s cooldown", async () => {
    // Unknown email -> generic 200 without sending email
    mockAdmin.rpc.mockResolvedValueOnce({ data: [], error: null });
    const unknownRes = await resendOtpPost(
      new NextRequest("https://flowik.online/api/auth/resend-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "3.3.3.1" },
        body: JSON.stringify({ email: "ghost@flowik.online" }),
      })
    );
    expect(unknownRes.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();

    // Confirmed email -> generic 200 without sending email
    mockAdmin.rpc.mockResolvedValueOnce({
      data: [{ user_id: "u-conf", email: "conf@flowik.online", email_confirmed_at: "2026-12-01T00:00:00Z" }],
      error: null,
    });
    const confRes = await resendOtpPost(
      new NextRequest("https://flowik.online/api/auth/resend-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "3.3.3.2" },
        body: JSON.stringify({ email: "conf@flowik.online" }),
      })
    );
    expect(confRes.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();

    // Unconfirmed email inside 60s cooldown -> 429
    mockAdmin.rpc.mockResolvedValueOnce({
      data: [{ user_id: "u-pend", email: "pend@flowik.online", email_confirmed_at: null }],
      error: null,
    });
    mockAdmin.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({
                  data: { created_at: new Date(Date.now() - 15_000).toISOString() },
                  error: null,
                }),
              }),
            }),
          }),
        }),
      }),
    }));
    const cooldownRes = await resendOtpPost(
      new NextRequest("https://flowik.online/api/auth/resend-otp", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": "3.3.3.3" },
        body: JSON.stringify({ email: "pend@flowik.online" }),
      })
    );
    expect(cooldownRes.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("enforces migration RLS/revokes and AuthCard server-side OTP wiring", () => {
    const migrationSql = readFileSync(
      path.resolve("supabase/migrations/202612200001_email_verification_codes.sql"),
      "utf-8"
    );
    expect(migrationSql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(migrationSql).toContain("FORCE ROW LEVEL SECURITY");
    expect(migrationSql).toContain(
      "REVOKE ALL ON TABLE public.email_verification_codes FROM PUBLIC, anon, authenticated;"
    );
    expect(migrationSql).toContain(
      "REVOKE ALL ON FUNCTION public.find_unconfirmed_auth_user_by_email(text) FROM PUBLIC, anon, authenticated;"
    );

    const authCardSrc = readFileSync(
      path.resolve("src/components/auth/AuthCard.tsx"),
      "utf-8"
    );
    expect(authCardSrc).toContain('fetch("/api/auth/register"');
    expect(authCardSrc).toContain('fetch("/api/auth/verify-otp"');
    expect(authCardSrc).toContain('fetch("/api/auth/resend-otp"');
    expect(authCardSrc).not.toContain("supabase.auth.signUp(");
  });
});
