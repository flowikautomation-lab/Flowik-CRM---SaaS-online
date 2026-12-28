import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type SystemErrorSource =
  | "api"
  | "frontend"
  | "edge_function"
  | "billing"
  | "auth"
  | "n8n"
  | "integration"
  | "system";

export type SystemErrorSeverity = "warning" | "error" | "critical";

const SECRET_PATTERNS: RegExp[] = [
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /(sk_live_|sk_test_|rk_live_|rk_test_|re_|whsec_|ghp_|xoxb-)[A-Za-z0-9_-]{8,}/g,
  /(password|senha|secret|token|api[_-]?key|authorization|cookie)\s*[:=]\s*["']?[^\s"',;}]+/gi,
];

export function sanitizeErrorText(value: unknown, maxLen = 1000): string {
  let text = value instanceof Error ? value.message : String(value ?? "");
  for (const rx of SECRET_PATTERNS) {
    text = text.replace(rx, "[REDACTED]");
  }
  return text.trim().slice(0, maxLen);
}

function sanitizeMetadata(input: unknown, depth = 0): Record<string, unknown> {
  if (!input || typeof input !== "object" || depth > 3) return {};
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input as Record<string, unknown>).slice(0, 25)) {
    if (/password|senha|secret|token|cookie|authorization|api.?key|card|cvv|cpf|cnpj|pix/i.test(key)) {
      out[key] = "[REDACTED]";
      continue;
    }
    if (typeof val === "string") {
      out[key] = sanitizeErrorText(val, 400);
    } else if (typeof val === "number" || typeof val === "boolean" || val === null) {
      out[key] = val;
    } else if (val && typeof val === "object") {
      out[key] = sanitizeMetadata(val, depth + 1);
    }
  }
  return out;
}

/**
 * Persists a sanitized error record into public.system_error_logs so the Super ADM
 * panel is notified in real time without ever leaking secrets or breaking the caller.
 */
export async function reportSystemError(params: {
  source: SystemErrorSource;
  severity?: SystemErrorSeverity;
  route?: string | null;
  tenantId?: string | null;
  userId?: string | null;
  errorCode?: string | null;
  message: unknown;
  stack?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    if (!admin) return;
    const message = sanitizeErrorText(params.message, 1200) || "Erro desconhecido";
    const stackExcerpt = params.stack ? sanitizeErrorText(params.stack, 1800) : null;

    await admin.from("system_error_logs").insert({
      source: params.source,
      severity: params.severity ?? "error",
      route: params.route ? sanitizeErrorText(params.route, 240) : null,
      tenant_id: params.tenantId ?? null,
      user_id: params.userId ?? null,
      error_code: params.errorCode ? sanitizeErrorText(params.errorCode, 80) : null,
      message,
      stack_excerpt: stackExcerpt,
      metadata: sanitizeMetadata(params.metadata ?? {}),
    });
  } catch {
    // Telemetry must never crash the main request path
  }
}
