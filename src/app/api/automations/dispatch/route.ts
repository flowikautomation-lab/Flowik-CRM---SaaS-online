import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  dispatchToN8nWithGuardrails,
  verifySharedSecret,
  type WorkflowCode,
} from "@/lib/automation/gatekeeper";
import {
  acquireWorkspaceConcurrencySlot,
  buildRateLimitResponse,
  checkRateLimit,
  releaseWorkspaceConcurrencySlot,
} from "@/lib/security/rate-limit";
import { getServerWorkspaceEntitlements } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/session";

const dispatchSchema = z
  .object({
    tenantId: z.string().uuid(),
    workflowCode: z.enum([
      "WF-01",
      "WF-02",
      "WF-03",
      "WF-04",
      "WF-05",
      "WF-06",
      "WF-07",
      "WF-08",
    ]),
    idempotencyKey: z.string().trim().min(6).max(128),
    webhookPath: z
      .string()
      .trim()
      .min(1)
      .max(128)
      .refine((v) => !v.includes("..") && !v.startsWith("http"), {
        message: "webhookPath must be a relative n8n webhook slug (SSRF blocked)",
      }),
    payload: z.record(z.string(), z.unknown()).default({}),
    countAsLead: z.boolean().optional(),
    requiredProviders: z.array(z.string().trim().min(1).max(32)).max(5).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);
  const internalSecret = req.headers.get("x-flowik-internal-secret");

  if (!verifySharedSecret(internalSecret, process.env.FLOWIK_INTERNAL_DISPATCH_SECRET)) {
    await emitSecurityEvent({
      requestId,
      actorType: "system",
      eventType: "automation_dispatch_unauthorized",
      resource: "api:automations:dispatch",
      severity: "warning",
      ipAddress,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = dispatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid automation dispatch payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { tenantId, workflowCode, idempotencyKey, webhookPath, payload, countAsLead, requiredProviders } =
    parsed.data;

  // Enforce plan & read-only check before dispatching to n8n
  const entitlements = await getServerWorkspaceEntitlements(tenantId);
  if (entitlements.readOnly || entitlements.aiPaused) {
    return NextResponse.json(
      {
        error: "Workspace is read-only or AI is paused; automation dispatch blocked.",
        code: entitlements.readOnly ? "read_only_workspace" : "ai_paused",
      },
      { status: 403 }
    );
  }

  // Qualification flow workflows require Professional+ plan
  if (
    ["WF-02", "WF-03", "WF-04"].includes(workflowCode) &&
    !entitlements.enabledFeatures.includes("qualification_flows")
  ) {
    return NextResponse.json(
      {
        error: "Automated qualification workflows require Professional plan or higher.",
        code: "plan_required",
        requiredPlan: "professional",
      },
      { status: 403 }
    );
  }

  const rl = await checkRateLimit("webhook", `dispatch:${tenantId}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Workspace automation rate limit exceeded");
  }

  const slot = acquireWorkspaceConcurrencySlot(`dispatch:${tenantId}`, 8);
  if (!slot.acquired) {
    return NextResponse.json(
      { error: "Too many concurrent automations for this workspace", code: "concurrency_limit" },
      { status: 429, headers: { "Retry-After": "5" } }
    );
  }

  try {
    const result = await dispatchToN8nWithGuardrails({
      tenantId,
      workflowCode: workflowCode as WorkflowCode,
      idempotencyKey,
      webhookPath,
      payload,
      countAsLead: Boolean(countAsLead),
      requiredProviders,
    });

    if (result.status === "rate_limited") {
      return NextResponse.json(result, { status: 429, headers: { "Retry-After": "10" } });
    }
    if (result.status === "quota_exceeded") {
      return NextResponse.json(result, { status: 402 });
    }
    if (result.status === "n8n_not_configured") {
      return NextResponse.json(result, { status: 503 });
    }
    if (!result.ok) {
      return NextResponse.json(result, { status: 502 });
    }

    return NextResponse.json(result, { status: 200 });
  } finally {
    releaseWorkspaceConcurrencySlot(`dispatch:${tenantId}`);
  }
}
