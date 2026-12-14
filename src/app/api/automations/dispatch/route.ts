import { NextRequest, NextResponse } from "next/server";
import {
  dispatchToN8nWithGuardrails,
  verifySharedSecret,
  type WorkflowCode,
} from "@/lib/automation/gatekeeper";

const VALID_WORKFLOW_CODES = new Set<WorkflowCode>([
  "WF-01",
  "WF-02",
  "WF-03",
  "WF-04",
  "WF-05",
  "WF-06",
  "WF-07",
  "WF-08",
]);

export async function POST(req: NextRequest) {
  const internalSecret = req.headers.get("x-flowik-internal-secret");
  if (!verifySharedSecret(internalSecret, process.env.FLOWIK_INTERNAL_DISPATCH_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const tenantId = typeof body.tenantId === "string" ? body.tenantId.trim() : "";
  const workflowCode =
    typeof body.workflowCode === "string" ? body.workflowCode.trim().toUpperCase() : "";
  const idempotencyKey =
    typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  const webhookPath = typeof body.webhookPath === "string" ? body.webhookPath.trim() : "";

  if (
    !tenantId ||
    !idempotencyKey ||
    !webhookPath ||
    !VALID_WORKFLOW_CODES.has(workflowCode as WorkflowCode)
  ) {
    return NextResponse.json(
      {
        error: "tenantId, valid workflowCode (WF-01..WF-08), idempotencyKey, and webhookPath are required.",
      },
      { status: 400 }
    );
  }

  const result = await dispatchToN8nWithGuardrails({
    tenantId,
    workflowCode: workflowCode as WorkflowCode,
    idempotencyKey,
    webhookPath,
    payload:
      body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
        ? (body.payload as Record<string, unknown>)
        : {},
    countAsLead: Boolean(body.countAsLead),
    requiredProviders: Array.isArray(body.requiredProviders)
      ? body.requiredProviders.filter((p: unknown): p is string => typeof p === "string")
      : undefined,
  });

  if (result.status === "rate_limited") {
    return NextResponse.json(result, { status: 429 });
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
}
