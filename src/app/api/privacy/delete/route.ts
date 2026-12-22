import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { privacyRequestSchema } from "@/lib/security/validation";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:privacy:delete", {
    requireMfa: process.env.FLOWIK_ENFORCE_STRICT_MFA === "true",
    requireReauth: process.env.FLOWIK_ENFORCE_STRICT_REAUTH === "true",
  });
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `privacy-delete:${authz.ctx.organizationId}`, {
    limit: 3,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Privacy deletion request rate limit reached");
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = privacyRequestSchema.safeParse(rawBody);
  if (!parsed.success || parsed.data.confirmPhrase !== "DELETE_WORKSPACE") {
    return NextResponse.json(
      {
        error: "Confirmation phrase 'DELETE_WORKSPACE' is required.",
        code: "confirmation_required",
      },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: privacyReq, error } = await admin
    .from("privacy_requests")
    .insert({
      organization_id: authz.ctx.organizationId,
      requested_by: authz.ctx.userId,
      request_type: "delete",
      status: "pending",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Place workspace in read-only and pause AI immediately upon LGPD/GDPR erasure request
  await admin
    .from("subscriptions")
    .update({
      read_only_mode: true,
      ai_paused: true,
      ai_paused_reason: "lgpd_gdpr_erasure_pending",
    })
    .eq("organization_id", authz.ctx.organizationId);

  await emitSecurityEvent({
    organizationId: authz.ctx.organizationId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "lgpd_gdpr_erasure_requested",
    resource: "api:privacy:delete",
    severity: "critical",
    ipAddress: authz.ctx.ipAddress,
    metadata: {
      privacyRequestId: privacyReq.id,
      reason: parsed.data.reason ?? null,
    },
  });

  return NextResponse.json(
    {
      accepted: true,
      privacyRequest: privacyReq,
      message:
        "Deletion request recorded. Workspace locked in read-only mode pending verified erasure SLA.",
    },
    { status: 202 }
  );
}
