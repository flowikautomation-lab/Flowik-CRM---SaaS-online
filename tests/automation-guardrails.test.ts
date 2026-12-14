import { describe, it, expect, vi } from "vitest";
import {
  encryptTenantSecret,
  decryptTenantSecret,
  maskSecret,
} from "@/lib/automation/secrets";
import {
  buildIdempotencyKey,
  dispatchToN8nWithGuardrails,
  signN8nPayload,
  verifyHmacSignature,
  verifySharedSecret,
} from "@/lib/automation/gatekeeper";

const MASTER_KEY = "test_flowik_master_key_at_least_32_bytes_long";

describe("Automation Secrets Vault (AES-256-GCM)", () => {
  it("encrypts and decrypts per-tenant secrets with unique IVs", () => {
    const plain = "waha_tenant_secret_987654321";
    const enc1 = encryptTenantSecret(plain, MASTER_KEY);
    const enc2 = encryptTenantSecret(plain, MASTER_KEY);

    expect(enc1).toMatch(/^v1:/);
    expect(enc1).not.toEqual(enc2);
    expect(enc1).not.toContain(plain);
    expect(decryptTenantSecret(enc1, MASTER_KEY)).toBe(plain);
    expect(decryptTenantSecret(enc2, MASTER_KEY)).toBe(plain);
  });

  it("rejects tampered ciphertext and short master keys", () => {
    const enc = encryptTenantSecret("secret_token_abc", MASTER_KEY);
    const tampered = `${enc.slice(0, -2)}AA`;
    expect(() => decryptTenantSecret(tampered, MASTER_KEY)).toThrow();
    expect(() => encryptTenantSecret("abc", "short")).toThrow();
  });

  it("masks secrets safely without leaking full value", () => {
    expect(maskSecret("whsec_1234567890abcd")).toBe("whse••••abcd");
    expect(maskSecret("short")).toBe("••••");
  });
});

describe("Automation Gatekeeper (Idempotency, Quotas & Runtime Credentials)", () => {
  it("normalizes idempotency keys deterministically and verifies HMAC signatures", () => {
    const key = buildIdempotencyKey(["WF-02", "sess_01", "msg 99/abc"]);
    expect(key).toBe("WF-02:sess_01:msg_99abc");

    const body = JSON.stringify({ hello: "flowik" });
    const sig = signN8nPayload(body, "hmac_secret_123");
    expect(verifyHmacSignature(body, sig, "hmac_secret_123")).toBe(true);
    expect(verifyHmacSignature(body, sig, "wrong_secret")).toBe(false);
    expect(verifySharedSecret("secret_a", "secret_a")).toBe(true);
    expect(verifySharedSecret("secret_a", "secret_b")).toBe(false);
  });

  it("blocks rate-limited tenants BEFORE reserving idempotency or calling n8n", async () => {
    const fetchMock = vi.fn();
    const rpcMock = vi.fn().mockResolvedValueOnce({
      data: {
        allowed: false,
        reason: "rate_limit_exceeded",
        leads_processed: 10,
        max_leads: 500,
        window_requests: 30,
        max_rpm: 30,
        usage_percent: 2,
        hit_80_threshold: false,
        hit_100_threshold: false,
      },
      error: null,
    });

    const result = await dispatchToN8nWithGuardrails(
      {
        tenantId: "tenant-1",
        workflowCode: "WF-01",
        idempotencyKey: "lead:form:evt-1",
        webhookPath: "flowik-lead-capture",
        payload: { name: "Elena" },
      },
      {
        adminClient: { rpc: rpcMock, from: vi.fn() as never },
        fetchImpl: fetchMock as unknown as typeof fetch,
        env: {
          AUTOMATION_SECRETS_MASTER_KEY: MASTER_KEY,
          N8N_WEBHOOK_BASE_URL: "https://n8n.example.com/webhook",
        },
      }
    );

    expect(result.ok).toBe(false);
    expect(result.status).toBe("rate_limited");
    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks tenants over monthly lead quota BEFORE calling n8n", async () => {
    const fetchMock = vi.fn();
    const rpcMock = vi.fn().mockResolvedValueOnce({
      data: {
        allowed: false,
        reason: "monthly_lead_quota_exceeded",
        leads_processed: 500,
        max_leads: 500,
        window_requests: 1,
        max_rpm: 30,
        usage_percent: 100,
        hit_80_threshold: false,
        hit_100_threshold: true,
      },
      error: null,
    });

    const result = await dispatchToN8nWithGuardrails(
      {
        tenantId: "tenant-1",
        workflowCode: "WF-01",
        idempotencyKey: "lead:form:evt-501",
        webhookPath: "flowik-lead-capture",
        payload: { name: "Mateo" },
        countAsLead: true,
      },
      {
        adminClient: { rpc: rpcMock, from: vi.fn() as never },
        fetchImpl: fetchMock as unknown as typeof fetch,
        env: {
          AUTOMATION_SECRETS_MASTER_KEY: MASTER_KEY,
          N8N_WEBHOOK_BASE_URL: "https://n8n.example.com/webhook",
        },
      }
    );

    expect(result.ok).toBe(false);
    expect(result.status).toBe("quota_exceeded");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops duplicate idempotency keys without calling n8n", async () => {
    const fetchMock = vi.fn();
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          allowed: true,
          reason: "ok",
          leads_processed: 5,
          max_leads: 500,
          window_requests: 1,
          max_rpm: 30,
          usage_percent: 1,
          hit_80_threshold: false,
          hit_100_threshold: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          acquired: false,
          duplicate: true,
          record_id: "rec-dup-1",
          status: "dispatched",
        },
        error: null,
      });

    const result = await dispatchToN8nWithGuardrails(
      {
        tenantId: "tenant-1",
        workflowCode: "WF-02",
        idempotencyKey: "waha:sess:msg-1",
        webhookPath: "flowik-whatsapp-inbound",
        payload: { text: "Olá" },
      },
      {
        adminClient: { rpc: rpcMock, from: vi.fn() as never },
        fetchImpl: fetchMock as unknown as typeof fetch,
        env: {
          AUTOMATION_SECRETS_MASTER_KEY: MASTER_KEY,
          N8N_WEBHOOK_BASE_URL: "https://n8n.example.com/webhook",
        },
      }
    );

    expect(result.ok).toBe(true);
    expect(result.status).toBe("duplicate");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("decrypts per-tenant credentials at runtime, signs HMAC, dispatches, and marks dispatched", async () => {
    const encryptedWahaToken = encryptTenantSecret("waha_live_tenant_token_999", MASTER_KEY);
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, status: 200 });

    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          allowed: true,
          reason: "ok",
          leads_processed: 12,
          max_leads: 2000,
          window_requests: 2,
          max_rpm: 90,
          usage_percent: 0.6,
          hit_80_threshold: false,
          hit_100_threshold: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          acquired: true,
          duplicate: false,
          record_id: "rec-123",
          status: "reserved",
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });

    const fromMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: [
                {
                  provider: "waha",
                  label: "default",
                  config_public: { sessionName: "org_abc" },
                  secret_encrypted: encryptedWahaToken,
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    });

    const result = await dispatchToN8nWithGuardrails(
      {
        tenantId: "tenant-1",
        workflowCode: "WF-02",
        idempotencyKey: "waha:org_abc:msg-42",
        webhookPath: "flowik-whatsapp-inbound",
        payload: { message: "Quero saber valores" },
        requiredProviders: ["waha"],
      },
      {
        adminClient: { rpc: rpcMock, from: fromMock as never },
        fetchImpl: fetchMock as unknown as typeof fetch,
        env: {
          AUTOMATION_SECRETS_MASTER_KEY: MASTER_KEY,
          N8N_WEBHOOK_BASE_URL: "https://n8n.example.com/webhook",
          N8N_WEBHOOK_HMAC_SECRET: "flowik_hmac_test",
        },
      }
    );

    expect(result.ok).toBe(true);
    expect(result.status).toBe("dispatched");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, reqInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://n8n.example.com/webhook/flowik-whatsapp-inbound");
    const bodyText = String(reqInit.body);
    const parsedBody = JSON.parse(bodyText);
    expect(parsedBody.runtimeCredentials.waha.token).toBe("waha_live_tenant_token_999");
    expect(parsedBody.runtimeCredentials.waha.config.sessionName).toBe("org_abc");

    const sig = (reqInit.headers as Record<string, string>)["X-Flowik-Signature"];
    expect(verifyHmacSignature(bodyText, sig, "flowik_hmac_test")).toBe(true);

    expect(rpcMock).toHaveBeenLastCalledWith("complete_automation_idempotency", {
      p_record_id: "rec-123",
      p_status: "dispatched",
      p_external_ref: "https://n8n.example.com/webhook/flowik-whatsapp-inbound",
      p_error_message: null,
    });
  });

  it("marks idempotency failed when n8n returns HTTP 500", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => "n8n workflow error",
    });

    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          allowed: true,
          reason: "ok",
          leads_processed: 1,
          max_leads: 500,
          window_requests: 1,
          max_rpm: 30,
          usage_percent: 0.2,
          hit_80_threshold: false,
          hit_100_threshold: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          acquired: true,
          duplicate: false,
          record_id: "rec-fail-1",
          status: "reserved",
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: null });

    const result = await dispatchToN8nWithGuardrails(
      {
        tenantId: "tenant-1",
        workflowCode: "WF-01",
        idempotencyKey: "lead:web:99",
        webhookPath: "flowik-lead-capture",
        payload: { email: "a@b.com" },
      },
      {
        adminClient: { rpc: rpcMock, from: vi.fn() as never },
        fetchImpl: fetchMock as unknown as typeof fetch,
        env: {
          AUTOMATION_SECRETS_MASTER_KEY: MASTER_KEY,
          N8N_WEBHOOK_BASE_URL: "https://n8n.example.com/webhook",
        },
      }
    );

    expect(result.ok).toBe(false);
    expect(result.status).toBe("error");
    expect(result.httpStatus).toBe(500);
    expect(rpcMock).toHaveBeenLastCalledWith("complete_automation_idempotency", {
      p_record_id: "rec-fail-1",
      p_status: "failed",
      p_external_ref: null,
      p_error_message: "n8n HTTP 500: n8n workflow error",
    });
  });
});
