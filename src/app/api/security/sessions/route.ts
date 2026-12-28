import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

const revokeSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    revokeAll: z.boolean().optional(),
  })
  .strict();

function describeDevice(userAgent: string): string {
  const ua = userAgent || "";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
          ? "Safari"
          : "Navegador Web";
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Mac OS X|Macintosh/i.test(ua)
      ? "macOS"
      : /Android/i.test(ua)
        ? "Android"
        : /iPhone|iPad|iOS/i.test(ua)
          ? "iOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "Dispositivo";
  return `${browser} no ${os}`;
}

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "route:/settings/security", {
    skipCsrf: true,
  });
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `sec-sess:${authz.ctx.userId}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const currentDevice = describeDevice(req.headers.get("user-agent") || "");
  const clientIp = extractClientIp(req);
  const fullLabel =
    clientIp && clientIp !== "unknown" && clientIp !== "0.0.0.0"
      ? `${currentDevice} (${clientIp})`
      : currentDevice;

  // Ensure the active browser session is registered & refreshed in user_sessions
  const { data: existingCurrent } = await admin
    .from("user_sessions")
    .select("id")
    .eq("user_id", authz.ctx.userId)
    .eq("device_label", fullLabel)
    .is("revoked_at", null)
    .limit(1)
    .maybeSingle();

  let currentSessionId: string | null = existingCurrent?.id ?? null;
  if (currentSessionId) {
    await admin
      .from("user_sessions")
      .update({ last_activity_at: nowIso, expires_at: expiresIso })
      .eq("id", currentSessionId);
  } else {
    const { data: inserted } = await admin
      .from("user_sessions")
      .insert({
        user_id: authz.ctx.userId,
        device_label: fullLabel,
        last_activity_at: nowIso,
        expires_at: expiresIso,
      })
      .select("id")
      .maybeSingle();
    currentSessionId = inserted?.id ?? null;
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

  const enriched = (sessions ?? []).map((s) => ({
    ...s,
    isCurrent: s.id === currentSessionId,
  }));

  return NextResponse.json({ sessions: enriched, currentSessionId }, { headers: NO_STORE });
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
    const currentDevice = describeDevice(req.headers.get("user-agent") || "");
    const clientIp = extractClientIp(req);
    const fullLabel =
      clientIp && clientIp !== "unknown" && clientIp !== "0.0.0.0"
        ? `${currentDevice} (${clientIp})`
        : currentDevice;

    // Revoke every other device session while keeping the current active device row alive
    await admin
      .from("user_sessions")
      .update({ revoked_at: nowIso })
      .eq("user_id", authz.ctx.userId)
      .neq("device_label", fullLabel)
      .is("revoked_at", null);

    // Sign out other devices via Supabase Auth without kicking out the current session
    await supabase?.auth.signOut({ scope: "others" }).catch(() => undefined);

    await emitSecurityEvent({
      organizationId: authz.ctx.organizationId,
      requestId: authz.ctx.requestId,
      actorUserId: authz.ctx.userId,
      eventType: "sessions_revoked_others",
      resource: "/settings/security",
      severity: "warning",
      ipAddress: clientIp,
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
