import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { checkRateLimit, buildRateLimitResponse } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { sanitizeHtmlServer } from "@/lib/security/validation";

const onboardingUpdateSchema = z
  .object({
    organizationName: z.string().trim().min(2).max(120).optional(),
    businessSegment: z.string().trim().max(120).optional(),
    teamSize: z.string().trim().max(64).optional(),
    pipelineName: z.string().trim().min(2).max(120).optional(),
    step: z.number().int().min(1).max(4).optional(),
    finalize: z.boolean().optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "route:/dashboard");
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `onboarding:${authz.ctx.userId}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = onboardingUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid onboarding input", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (authz.ctx.role !== "owner" && authz.ctx.role !== "admin") {
    return NextResponse.json(
      { error: "Only owners or admins can update workspace onboarding.", code: "forbidden" },
      { status: 403 }
    );
  }

  const { organizationName, businessSegment, teamSize, pipelineName, step = 4, finalize = false } =
    parsed.data;

  if (finalize) {
    const allowedStatus =
      authz.ctx.entitlements.subscriptionStatus === "active" ||
      authz.ctx.entitlements.subscriptionStatus === "trialing";
    if (!allowedStatus || authz.ctx.entitlements.readOnly) {
      return NextResponse.json(
        { error: "An active or valid trialing subscription is required to complete onboarding." },
        { status: 402 }
      );
    }
  }

  const updates: Record<string, unknown> = {
    onboarding_step: Math.min(Math.max(step, 1), 4),
  };
  if (organizationName) updates.name = sanitizeHtmlServer(organizationName);
  if (businessSegment) updates.business_segment = sanitizeHtmlServer(businessSegment);
  if (teamSize) updates.team_size = sanitizeHtmlServer(teamSize);
  if (finalize) updates.onboarding_completed = true;

  const { data: updatedOrg, error } = await admin
    .from("organizations")
    .update(updates)
    .eq("id", authz.ctx.organizationId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (finalize) {
    const { data: existingPipeline } = await admin
      .from("pipelines")
      .select("id")
      .eq("organization_id", authz.ctx.organizationId)
      .limit(1)
      .maybeSingle();

    if (!existingPipeline) {
      await admin.from("pipelines").insert({
        organization_id: authz.ctx.organizationId,
        name: sanitizeHtmlServer(pipelineName || "Main Sales Pipeline"),
      });
    }

    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "workspace_onboarding_completed",
      resource: "/onboarding",
      severity: "info",
      ipAddress: authz.ctx.ipAddress,
    });
  }

  return NextResponse.json({ organization: updatedOrg });
}
