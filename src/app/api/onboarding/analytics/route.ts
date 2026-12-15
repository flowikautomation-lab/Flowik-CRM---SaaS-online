import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import {
  CLIENT_ANALYTICS_EVENTS,
  aggregateOnboardingFunnel,
  clientAnalyticsPayloadSchema,
  getE2EAnalyticsEvents,
  recordServerOnboardingAnalytics,
  type StoredAnalyticsRow,
} from "@/lib/onboarding/analytics";
import { E2E_COOKIE_NAME, verifyE2ECookieString } from "@/lib/onboarding/e2e-harness";

export async function POST(req: NextRequest) {
  const e2eSession = verifyE2ECookieString(req.cookies.get(E2E_COOKIE_NAME)?.value);

  const rawBody = await req.json().catch(() => null);
  const parsed = clientAnalyticsPayloadSchema.safeParse(rawBody);
  if (!parsed.success || !CLIENT_ANALYTICS_EVENTS.has(parsed.data.eventName)) {
    return NextResponse.json(
      { error: "Invalid or forbidden analytics event", code: "invalid_analytics_event" },
      { status: 400 }
    );
  }

  if (e2eSession) {
    await recordServerOnboardingAnalytics({
      workspaceId: e2eSession.workspaceId,
      userId: `user-${e2eSession.workspaceId}`,
      eventName: parsed.data.eventName,
      stepKey: parsed.data.stepKey,
      durationMs: parsed.data.durationMs,
      qualityTier: parsed.data.qualityTier,
      metadata: parsed.data.metadata,
      e2eMode: true,
    });
    return NextResponse.json({ recorded: true });
  }

  const authz = await authorizeWorkspaceRequest(req, "route:/onboarding");
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `onb-analytics:${authz.ctx.userId}`, {
    limit: 90,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl);
  }

  await recordServerOnboardingAnalytics({
    workspaceId: authz.ctx.organizationId,
    userId: authz.ctx.userId,
    eventName: parsed.data.eventName,
    stepKey: parsed.data.stepKey,
    durationMs: parsed.data.durationMs,
    qualityTier: parsed.data.qualityTier,
    metadata: parsed.data.metadata,
  });

  return NextResponse.json({ recorded: true });
}

export async function GET(req: NextRequest) {
  const e2eSession = verifyE2ECookieString(req.cookies.get(E2E_COOKIE_NAME)?.value);
  if (e2eSession) {
    if (e2eSession.role && e2eSession.role !== "owner" && e2eSession.role !== "admin") {
      return NextResponse.json({ error: "Forbidden", code: "role_forbidden" }, { status: 403 });
    }
    const rows = getE2EAnalyticsEvents(e2eSession.workspaceId);
    return NextResponse.json({ funnel: aggregateOnboardingFunnel(rows) });
  }

  const authz = await authorizeWorkspaceRequest(req, "api:onboarding:manage");
  if (!authz.ok) {
    return authz.response;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data, error } = await admin
    .from("onboarding_analytics_events")
    .select(
      "event_name, step_key, duration_ms, ab_copy_variant, ab_order_variant, quality_tier, metadata, created_at"
    )
    .eq("workspace_id", authz.ctx.organizationId)
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    funnel: aggregateOnboardingFunnel((data ?? []) as StoredAnalyticsRow[]),
  });
}
