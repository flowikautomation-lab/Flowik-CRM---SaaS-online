import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { reportSystemError } from "@/lib/security/error-logger";

const NO_STORE = { "Cache-Control": "no-store, private" };

const errorReportSchema = z.object({
  source: z
    .enum(["api", "frontend", "edge_function", "billing", "auth", "n8n", "integration", "system"])
    .default("frontend"),
  severity: z.enum(["warning", "error", "critical"]).default("error"),
  route: z.string().max(240).optional().nullable(),
  tenantId: z.string().uuid().optional().nullable(),
  errorCode: z.string().max(80).optional().nullable(),
  message: z.string().min(1).max(1200),
  stack: z.string().max(2000).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

/**
 * POST /api/system-errors
 * Collects sanitized frontend/app runtime errors and 2FA recovery requests
 * into public.system_error_logs so the Super ADM panel is immediately notified.
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403, headers: NO_STORE });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit("api", `sys-err:${clientIp}`, {
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const rawBody = await req.json().catch(() => null);
  const parsed = errorReportSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload de erro inválido." }, { status: 400, headers: NO_STORE });
  }

  let userId: string | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userId = user?.id ?? null;
    }
  } catch {
    // Allow anonymous critical crash reports without blocking
  }

  await reportSystemError({
    source: parsed.data.source,
    severity: parsed.data.severity,
    route: parsed.data.route ?? null,
    tenantId: parsed.data.tenantId ?? null,
    userId,
    errorCode: parsed.data.errorCode ?? null,
    message: parsed.data.message,
    stack: parsed.data.stack ?? null,
    metadata: parsed.data.metadata ?? {},
  });

  return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE });
}
