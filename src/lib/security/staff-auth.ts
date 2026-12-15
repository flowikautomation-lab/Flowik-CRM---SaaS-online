import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { evaluateStaffAccess, type PlatformStaffRole } from "@config/access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emitSecurityEvent } from "@/lib/security/audit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";

export interface AuthenticatedStaffContext {
  requestId: string;
  staffUserId: string;
  email: string;
  staffRole: PlatformStaffRole;
  mfaVerified: boolean;
  ipAddress: string;
}

/**
 * Isolated authentication path for Flowik Platform Staff.
 * Never shares RBAC helpers with tenant `organization_members`.
 */
export async function authorizeStaffRequest(
  req: NextRequest,
  action: "view_metrics" | "view_security_events" | "impersonate_workspace",
  impersonationMeta?: { reason?: string; durationMinutes?: number }
): Promise<
  | { ok: true; staff: AuthenticatedStaffContext }
  | { ok: false; response: NextResponse }
> {
  const requestId = req.headers.get("x-request-id") || crypto.randomUUID();
  const ipAddress = extractClientIp(req);

  if (!verifyCsrfOrigin(req)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "CSRF validation failed" }, { status: 403 }),
    };
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Auth unavailable" }, { status: 503 }),
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Staff authentication required" }, { status: 401 }),
    };
  }

  let mfaVerified = false;
  try {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    mfaVerified = aal?.currentLevel === "aal2";
  } catch {
    mfaVerified = false;
  }

  const { data: staffRow } = await admin
    .from("staff_users")
    .select("user_id, email, staff_role, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!staffRow) {
    await emitSecurityEvent({
      requestId,
      actorUserId: user.id,
      actorType: "staff",
      eventType: "unauthorized_staff_probe",
      resource: action,
      severity: "critical",
      ipAddress,
    });
    return {
      ok: false,
      response: NextResponse.json({ error: "Not authorized as platform staff" }, { status: 403 }),
    };
  }

  const decision = evaluateStaffAccess({
    isAuthenticatedStaff: true,
    staffRole: staffRow.staff_role as PlatformStaffRole,
    mfaVerifiedAal2: mfaVerified,
    action,
    impersonationReason: impersonationMeta?.reason,
    impersonationMinutes: impersonationMeta?.durationMinutes,
  });

  if (!decision.allowed) {
    await emitSecurityEvent({
      requestId,
      actorUserId: user.id,
      actorType: "staff",
      eventType: "staff_access_denied",
      resource: action,
      severity: "warning",
      ipAddress,
      metadata: { reason: decision.reason },
    });
    return {
      ok: false,
      response: NextResponse.json({ error: decision.reason, code: "staff_forbidden" }, { status: 403 }),
    };
  }

  return {
    ok: true,
    staff: {
      requestId,
      staffUserId: staffRow.user_id,
      email: staffRow.email,
      staffRole: staffRow.staff_role as PlatformStaffRole,
      mfaVerified,
      ipAddress,
    },
  };
}
