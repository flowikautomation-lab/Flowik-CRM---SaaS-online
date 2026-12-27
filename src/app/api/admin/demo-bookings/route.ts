import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Content-Type-Options": "nosniff",
};

const patchSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]),
});

async function requireSuperAdmin(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Serviço indisponível." },
        { status: 503, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Autenticação necessária." },
        { status: 401, headers: NO_STORE_HEADERS }
      ),
    };
  }

  const rl = await checkRateLimit("api", `admin-demo-bookings:${user.id}`, {
    limit: 60,
    windowSeconds: 60,
  });
  if (!rl.allowed) {
    return { ok: false as const, response: buildRateLimitResponse(rl, "Aguarde instantes.") };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_super_admin) {
    await emitSecurityEvent({
      organizationId: null,
      requestId: req.headers.get("x-request-id") || crypto.randomUUID(),
      actorUserId: user.id,
      eventType: "unauthorized_super_admin_access",
      resource: "api:admin:demo-bookings",
      severity: "warning",
      ipAddress: extractClientIp(req),
    }).catch(() => undefined);
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Acesso restrito ao Super Admin." },
        { status: 403, headers: NO_STORE_HEADERS }
      ),
    };
  }

  return { ok: true as const, admin, user };
}

export async function GET(req: NextRequest) {
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;

  const { data, error } = await guard.admin
    .from("demo_bookings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json(
      { error: "Não foi possível carregar agendamentos." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const items = data || [];
  return NextResponse.json(
    {
      items,
      total: items.length,
      scheduledCount: items.filter((i) => i.status === "scheduled").length,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function PATCH(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json(
      { error: "Origem inválida." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }
  const guard = await requireSuperAdmin(req);
  if (!guard.ok) return guard.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json(
      { error: "JSON inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const { error } = await guard.admin
    .from("demo_bookings")
    .update({ status: parsed.data.status })
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json(
      { error: "Não foi possível atualizar status." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
