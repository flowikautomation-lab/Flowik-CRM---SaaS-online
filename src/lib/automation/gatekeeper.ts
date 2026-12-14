import { createHmac, timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptTenantSecret } from "@/lib/automation/secrets";

export type WorkflowCode =
  | "WF-01"
  | "WF-02"
  | "WF-03"
  | "WF-04"
  | "WF-05"
  | "WF-06"
  | "WF-07"
  | "WF-08";

export interface QuotaCheckResult {
  allowed: boolean;
  reason: string;
  leads_processed: number;
  max_leads: number;
  window_requests: number;
  max_rpm: number;
  usage_percent: number;
  hit_80_threshold: boolean;
  hit_100_threshold: boolean;
}

export interface IdempotencyReservation {
  acquired: boolean;
  duplicate: boolean;
  record_id: string;
  status: string;
}

export interface DispatchToN8nInput {
  tenantId: string;
  workflowCode: WorkflowCode;
  idempotencyKey: string;
  webhookPath: string;
  payload: Record<string, unknown>;
  countAsLead?: boolean;
  requiredProviders?: string[];
  lockSeconds?: number;
}

export interface DispatchToN8nResult {
  ok: boolean;
  status:
    | "dispatched"
    | "duplicate"
    | "rate_limited"
    | "quota_exceeded"
    | "n8n_not_configured"
    | "error";
  recordId?: string;
  quota?: QuotaCheckResult;
  httpStatus?: number;
  error?: string;
}

interface TenantSecretRow {
  provider: string;
  label: string;
  config_public: Record<string, unknown> | null;
  secret_encrypted: string;
}

export interface AutomationGatekeeperDeps {
  adminClient?: {
    rpc: (
      fn: string,
      params?: Record<string, unknown>
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
    from: (table: string) => {
      select: (columns: string) => {
        eq: (col: string, val: unknown) => {
          eq: (col: string, val: unknown) => {
            in: (
              col: string,
              vals: string[]
            ) => Promise<{ data: TenantSecretRow[] | null; error: { message: string } | null }>;
          };
        };
      };
    };
  } | null;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

/**
 * Normalizes and joins parts into a deterministic tenant-scoped idempotency key.
 */
export function buildIdempotencyKey(parts: string[]): string {
  return parts
    .map((p) => p.trim().replace(/\s+/g, "_").replace(/[^a-zA-Z0-9._:-]/g, ""))
    .filter(Boolean)
    .join(":");
}

/**
 * Signs an outgoing webhook payload sent from the FLOWIK Gatekeeper to n8n.
 */
export function signN8nPayload(rawBody: string, secret: string): string {
  const digest = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return `sha256=${digest}`;
}

/**
 * Constant-time HMAC / shared secret verification helper.
 */
export function verifyHmacSignature(
  rawBody: string,
  signature: string | null,
  secret: string
): boolean {
  if (!signature || !secret) return false;
  const expected = signN8nPayload(rawBody, secret);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Constant-time string comparison for internal headers.
 */
export function verifySharedSecret(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Gatekeeper dispatcher enforcing:
 * 1) Per-tenant quota & burst rate-limit in Supabase BEFORE n8n
 * 2) Atomic pre-send idempotency_key lock in Supabase BEFORE n8n / messaging
 * 3) Runtime AES-256-GCM decryption of tenant credentials (never stored in fixed n8n nodes)
 */
export async function dispatchToN8nWithGuardrails(
  input: DispatchToN8nInput,
  deps?: AutomationGatekeeperDeps
): Promise<DispatchToN8nResult> {
  const admin =
    deps?.adminClient !== undefined
      ? deps.adminClient
      : (createSupabaseAdminClient() as unknown as AutomationGatekeeperDeps["adminClient"]);
  const fetchFn = deps?.fetchImpl ?? fetch;
  const env = deps?.env ?? process.env;

  if (!admin) {
    return {
      ok: false,
      status: "error",
      error: "Supabase admin client is not configured.",
    };
  }

  const normalizedKey = input.idempotencyKey.trim();
  if (!input.tenantId || !normalizedKey) {
    return {
      ok: false,
      status: "error",
      error: "tenantId and idempotencyKey are required.",
    };
  }

  // 1. Enforce per-tenant rate-limit and monthly lead quota BEFORE touching n8n
  const { data: quotaRaw, error: quotaErr } = await admin.rpc(
    "consume_tenant_automation_quota",
    {
      p_tenant_id: input.tenantId,
      p_count_lead: Boolean(input.countAsLead),
    }
  );

  if (quotaErr || !quotaRaw) {
    return {
      ok: false,
      status: "error",
      error: quotaErr?.message ?? "Failed to verify tenant automation quota.",
    };
  }

  const quota = quotaRaw as QuotaCheckResult;
  if (!quota.allowed) {
    return {
      ok: false,
      status: quota.reason === "rate_limit_exceeded" ? "rate_limited" : "quota_exceeded",
      quota,
      error: quota.reason,
    };
  }

  // 2. Reserve idempotency_key atomically BEFORE dispatching to n8n or messaging channels
  const { data: idempRaw, error: idempErr } = await admin.rpc(
    "reserve_automation_idempotency",
    {
      p_tenant_id: input.tenantId,
      p_workflow_code: input.workflowCode,
      p_idempotency_key: normalizedKey,
      p_lock_seconds: input.lockSeconds ?? 300,
    }
  );

  if (idempErr || !idempRaw) {
    return {
      ok: false,
      status: "error",
      quota,
      error: idempErr?.message ?? "Failed to reserve idempotency key.",
    };
  }

  const reservation = idempRaw as IdempotencyReservation;
  if (!reservation.acquired || reservation.duplicate) {
    return {
      ok: true,
      status: "duplicate",
      recordId: reservation.record_id,
      quota,
    };
  }

  // 3. Decrypt only the required tenant credentials in memory at runtime
  const runtimeCredentials: Record<
    string,
    { token: string; config: Record<string, unknown> }
  > = {};

  if (input.requiredProviders && input.requiredProviders.length > 0) {
    try {
      const { data: secretRows, error: secretErr } = await admin
        .from("tenant_integration_secrets")
        .select("provider, label, config_public, secret_encrypted")
        .eq("tenant_id", input.tenantId)
        .eq("is_active", true)
        .in("provider", input.requiredProviders);

      if (secretErr) {
        throw new Error(secretErr.message);
      }

      for (const row of secretRows ?? []) {
        const keyName =
          row.label && row.label !== "default" ? `${row.provider}:${row.label}` : row.provider;
        runtimeCredentials[keyName] = {
          token: decryptTenantSecret(row.secret_encrypted, env.AUTOMATION_SECRETS_MASTER_KEY),
          config: row.config_public ?? {},
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to decrypt tenant credentials.";
      await admin.rpc("complete_automation_idempotency", {
        p_record_id: reservation.record_id,
        p_status: "failed",
        p_external_ref: null,
        p_error_message: msg,
      });
      return {
        ok: false,
        status: "error",
        recordId: reservation.record_id,
        quota,
        error: msg,
      };
    }
  }

  // 4. Verify n8n endpoint configuration
  const baseUrl = (env.N8N_WEBHOOK_BASE_URL ?? "").trim().replace(/\/$/, "");
  if (!baseUrl) {
    await admin.rpc("complete_automation_idempotency", {
      p_record_id: reservation.record_id,
      p_status: "failed",
      p_external_ref: null,
      p_error_message: "n8n_not_configured",
    });
    return {
      ok: false,
      status: "n8n_not_configured",
      recordId: reservation.record_id,
      quota,
      error: "N8N_WEBHOOK_BASE_URL is not configured.",
    };
  }

  const webhookPath = input.webhookPath.replace(/^\//, "");
  const targetUrl = `${baseUrl}/${webhookPath}`;

  const outboundBody = JSON.stringify({
    tenantId: input.tenantId,
    workflowCode: input.workflowCode,
    idempotencyKey: normalizedKey,
    quota: {
      leadsProcessed: quota.leads_processed,
      maxLeads: quota.max_leads,
      usagePercent: quota.usage_percent,
      hit80Threshold: quota.hit_80_threshold,
      hit100Threshold: quota.hit_100_threshold,
    },
    runtimeCredentials,
    payload: input.payload,
  });

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Flowik-Tenant-Id": input.tenantId,
    "X-Flowik-Idempotency-Key": normalizedKey,
    "X-Flowik-Workflow": input.workflowCode,
  };

  const hmacSecret = (env.N8N_WEBHOOK_HMAC_SECRET ?? "").trim();
  if (hmacSecret) {
    headers["X-Flowik-Signature"] = signN8nPayload(outboundBody, hmacSecret);
  }

  // 5. Dispatch to n8n with 15s AbortController timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetchFn(targetUrl, {
      method: "POST",
      headers,
      body: outboundBody,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const errorText = await res.text().catch(() => `HTTP ${res.status}`);
      await admin.rpc("complete_automation_idempotency", {
        p_record_id: reservation.record_id,
        p_status: "failed",
        p_external_ref: null,
        p_error_message: `n8n HTTP ${res.status}: ${errorText.slice(0, 300)}`,
      });
      return {
        ok: false,
        status: "error",
        recordId: reservation.record_id,
        quota,
        httpStatus: res.status,
        error: `n8n returned HTTP ${res.status}`,
      };
    }

    await admin.rpc("complete_automation_idempotency", {
      p_record_id: reservation.record_id,
      p_status: "dispatched",
      p_external_ref: targetUrl,
      p_error_message: null,
    });

    return {
      ok: true,
      status: "dispatched",
      recordId: reservation.record_id,
      quota,
      httpStatus: res.status,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    const msg = err instanceof Error ? err.message : "Network error dispatching to n8n.";
    await admin.rpc("complete_automation_idempotency", {
      p_record_id: reservation.record_id,
      p_status: "failed",
      p_external_ref: null,
      p_error_message: msg,
    });
    return {
      ok: false,
      status: "error",
      recordId: reservation.record_id,
      quota,
      error: msg,
    };
  }
}
