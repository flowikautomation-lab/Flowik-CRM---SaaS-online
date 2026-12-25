import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { privacyRequestSchema } from "@/lib/security/validation";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:privacy:export", {
    requireMfa: process.env.FLOWIK_ENFORCE_STRICT_MFA === "true",
    requireReauth: process.env.FLOWIK_ENFORCE_STRICT_REAUTH === "true",
  });
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `privacy-export:${authz.ctx.organizationId}`, {
    limit: 5,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Privacy export rate limit reached");
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = privacyRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const orgId = authz.ctx.organizationId;

  const [orgRes, leadsRes, pipelinesRes, dealsRes, activitiesRes, privacyRes] = await Promise.all([
    admin.from("organizations").select("*").eq("id", orgId).single(),
    admin.from("leads").select("*").eq("organization_id", orgId),
    admin.from("pipelines").select("*").eq("organization_id", orgId),
    admin.from("deals").select("*").eq("organization_id", orgId),
    admin.from("activities").select("*").eq("organization_id", orgId),
    admin.from("workspace_privacy_settings").select("*").eq("organization_id", orgId).maybeSingle(),
  ]);

  const { data: reqRow } = await admin
    .from("privacy_requests")
    .insert({
      organization_id: orgId,
      requested_by: authz.ctx.userId,
      request_type: "export",
      status: "completed",
      completed_at: new Date().toISOString(),
    })
    .select("id, created_at")
    .single();

  await emitSecurityEvent({
    organizationId: orgId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "lgpd_gdpr_data_exported",
    resource: "api:privacy:export",
    severity: "warning",
    ipAddress: authz.ctx.ipAddress,
    metadata: { privacyRequestId: reqRow?.id ?? null },
  });

  const exportBundle = {
    exportedAt: new Date().toISOString(),
    privacyRequestId: reqRow?.id ?? null,
    compliance: ["LGPD Art. 18", "GDPR Art. 20"],
    organization: orgRes.data ?? null,
    privacySettings: privacyRes.data ?? null,
    leads: leadsRes.data ?? [],
    pipelines: pipelinesRes.data ?? [],
    deals: dealsRes.data ?? [],
    activities: activitiesRes.data ?? [],
  };

  return new NextResponse(JSON.stringify(exportBundle, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="flowik-workspace-export-${orgId.slice(0, 8)}.json"`,
      "Cache-Control": "no-store, private",
    },
  });
}
