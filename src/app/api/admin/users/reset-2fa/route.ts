import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin, extractClientIp } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";

const NO_STORE = { "Cache-Control": "no-store, private" };

const reset2faSchema = z.object({
  userId: z.string().uuid("userId inválido."),
});

async function requireSuperAdmin() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return { error: NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE }) };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE }) };
  }
  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();
  if (profile?.is_super_admin !== true) {
    return { error: NextResponse.json({ error: "Acesso exclusivo para Super ADM." }, { status: 403, headers: NO_STORE }) };
  }
  return { user, admin };
}

/**
 * GET /api/admin/users/reset-2fa
 * Lists platform users and their enrolled MFA/2FA factor status (Super ADM only).
 */
export async function GET() {
  const auth = await requireSuperAdmin();
  if ("error" in auth) return auth.error;

  const { admin } = auth;
  const { data: listData, error } = await admin.auth.admin.listUsers({ perPage: 200 });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE });
  }

  const users = await Promise.all(
    (listData.users || []).map(async (u) => {
      const mfaRes = await admin.auth.admin.mfa
        .listFactors({ userId: u.id })
        .catch(() => ({ data: { factors: [] }, error: null }));
      const factors = (mfaRes.data?.factors || []).map((f) => ({
        id: f.id,
        friendly_name: f.friendly_name || "Google Authenticator",
        factor_type: f.factor_type,
        status: f.status,
        created_at: f.created_at,
      }));
      const meta = (u.user_metadata || {}) as Record<string, unknown>;
      return {
        id: u.id,
        email: u.email || "",
        nome:
          (typeof meta.full_name === "string" && meta.full_name) ||
          (typeof meta.nome === "string" && meta.nome) ||
          (u.email ? u.email.split("@")[0] : "Usuário"),
        has_mfa: factors.some((f) => f.status === "verified"),
        factors,
      };
    })
  );

  return NextResponse.json({ users }, { headers: NO_STORE });
}

/**
 * POST /api/admin/users/reset-2fa
 * Removes all enrolled MFA/2FA factors for a given user (Super ADM only).
 */
export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403, headers: NO_STORE });
  }

  const auth = await requireSuperAdmin();
  if ("error" in auth) return auth.error;
  const { user, admin } = auth;

  const rl = await checkRateLimit("api", `admin-reset-2fa:${user.id}`, {
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }

  const parsed = reset2faSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }

  const targetUserId = parsed.data.userId;
  const { data: factorsData, error: listErr } = await admin.auth.admin.mfa.listFactors({
    userId: targetUserId,
  });

  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 500, headers: NO_STORE });
  }

  const factors = factorsData?.factors || [];
  let removedCount = 0;

  for (const factor of factors) {
    const { error: delErr } = await admin.auth.admin.mfa.deleteFactor({
      id: factor.id,
      userId: targetUserId,
    });
    if (!delErr) removedCount += 1;
  }

  await emitSecurityEvent({
    actorUserId: user.id,
    eventType: "admin_reset_user_2fa",
    resource: "api:admin:reset-2fa",
    severity: "warning",
    ipAddress: extractClientIp(req),
    metadata: {
      targetUserId,
      removedCount,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      removedCount,
      message:
        removedCount > 0
          ? `Verificação em dois fatores resetada (${removedCount} fator(es) removido(s)).`
          : "Este usuário não possuía fatores 2FA ativos.",
    },
    { headers: NO_STORE }
  );
}
