import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

const revokeSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    revokeAll: z.boolean().optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "route:/settings/security");
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `sec-sess:${authz.ctx.userId}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { data: sessions, error } = await admin
    .from("user_sessions")
    .select("id, device_label, last_activity_at, expires_at, revoked_at, created_at")
    .eq("user_id", authz.ctx.userId)
    .is("revoked_at", null)
    .order("last_activity_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sessions: sessions ?? [] }, { headers: NO_STORE });
}

export async function DELETE(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "route:/settings/security");
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `sec-sess-del:${authz.ctx.userId}`, { limit: 15, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const body = await req.json().catch(() => ({}));
  const parsed = revokeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const nowIso = new Date().toISOString();

  if (parsed.data.revokeAll) {
    await admin
      .from("user_sessions")
      .update({ revoked_at: nowIso })
      .eq("user_id", authz.ctx.userId)
      .is("revoked_at", null);

    // Revoke refresh tokens across all devices globally via Supabase Auth
    await supabase?.auth.signOut({ scope: "global" }).catch(() => undefined);

    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "sessions_revoked_all",
      resource: "/settings/security",
      severity: "warning",
      ipAddress: authz.ctx.ipAddress,
    });

    return NextResponse.json({ revokedAll: true }, { headers: NO_STORE });
  }

  if (!parsed.data.sessionId) {
    return NextResponse.json({ error: "sessionId or revokeAll=true is required" }, { status: 400 });
  }

  await admin
    .from("user_sessions")
    .update({ revoked_at: nowIso })
    .eq("id", parsed.data.sessionId)
    .eq("user_id", authz.ctx.userId);

  await emitSecurityEvent({
    organizationId: authz.ctx.organizationId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "session_revoked",
    resource: "/settings/security",
    severity: "info",
    ipAddress: authz.ctx.ipAddress,
    metadata: { sessionId: parsed.data.sessionId },
  });

  return NextResponse.json({ revoked: true, sessionId: parsed.data.sessionId }, { headers: NO_STORE });
}
