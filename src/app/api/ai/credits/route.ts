import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest, invalidateEntitlementsCache } from "@/lib/security/authorize";
import { aiCreditDebitSchema } from "@/lib/security/validation";
import {
  acquireWorkspaceConcurrencySlot,
  buildRateLimitResponse,
  checkRateLimit,
  releaseWorkspaceConcurrencySlot,
} from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:assistant:ask");
  if (!authz.ok) {
    return authz.response;
  }

  const { organizationId, userId, requestId, ipAddress } = authz.ctx;

  const rl = await checkRateLimit("ai", `ai-credits:${organizationId}`);
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Workspace AI rate limit exceeded");
  }

  const slot = acquireWorkspaceConcurrencySlot(`ai:${organizationId}`, 12);
  if (!slot.acquired) {
    return NextResponse.json(
      { error: "Workspace concurrent AI limit reached", code: "concurrency_limit" },
      { status: 429, headers: { "Retry-After": "3" } }
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = aiCreditDebitSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid AI credit request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    }

    const { data, error } = await admin.rpc("reserve_and_debit_ai_credits", {
      p_organization_id: organizationId,
      p_action_type: parsed.data.actionType,
      p_idempotency_key: parsed.data.idempotencyKey,
      p_actor_user_id: userId,
      p_metadata: {
        ...(parsed.data.metadata || {}),
        lead_id: parsed.data.leadId ?? null,
        request_id: requestId,
      },
    });

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Atomic credit debit failed" },
        { status: 500 }
      );
    }

    const result = data as {
      allowed: boolean;
      reason?: string;
      ai_paused?: boolean;
      handoff_to_human?: boolean;
      notify_owner?: boolean;
      plan_slug?: string;
    };

    if (!result.allowed) {
      invalidateEntitlementsCache(organizationId);
      await emitSecurityEvent({
        organizationId,
        requestId,
        actorUserId: userId,
        eventType: "ai_credits_exhausted_handoff",
        resource: "api:ai:credits",
        severity: "warning",
        ipAddress,
        metadata: { ...result, upgradeUrl: "/billing" },
      });

      return NextResponse.json(
        {
          ...result,
          code: "plan_required",
          upgradeSuggested: true,
          upgradeUrl: "/billing",
        },
        { status: 402 }
      );
    }

    return NextResponse.json(result, { status: 200 });
  } finally {
    releaseWorkspaceConcurrencySlot(`ai:${organizationId}`);
  }
}
