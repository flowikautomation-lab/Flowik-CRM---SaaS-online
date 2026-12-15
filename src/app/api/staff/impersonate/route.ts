import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeStaffRequest } from "@/lib/security/staff-auth";
import { staffImpersonateSchema } from "@/lib/security/validation";
import { emitSecurityEvent } from "@/lib/security/audit";

export async function POST(req: NextRequest) {
  const rawBody = await req.json().catch(() => null);
  const parsed = staffImpersonateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid impersonation payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const staffAuth = await authorizeStaffRequest(req, "impersonate_workspace", {
    reason: parsed.data.reason,
    durationMinutes: parsed.data.durationMinutes,
  });

  if (!staffAuth.ok) {
    return staffAuth.response;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const expiresAt = new Date(
    Date.now() + parsed.data.durationMinutes * 60 * 1000
  ).toISOString();

  const { data: session, error } = await admin
    .from("staff_impersonation_sessions")
    .insert({
      staff_user_id: staffAuth.staff.staffUserId,
      target_organization_id: parsed.data.targetOrganizationId,
      target_user_id: parsed.data.targetUserId,
      reason: parsed.data.reason,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await emitSecurityEvent({
    organizationId: parsed.data.targetOrganizationId,
    requestId: staffAuth.staff.requestId,
    actorUserId: staffAuth.staff.staffUserId,
    actorType: "staff",
    eventType: "staff_impersonation_started",
    resource: "api:staff:impersonate",
    severity: "critical",
    ipAddress: staffAuth.staff.ipAddress,
    metadata: {
      impersonationId: session.id,
      targetUserId: parsed.data.targetUserId,
      durationMinutes: parsed.data.durationMinutes,
      reason: parsed.data.reason,
    },
  });

  return NextResponse.json({ impersonationSession: session }, { status: 201 });
}
