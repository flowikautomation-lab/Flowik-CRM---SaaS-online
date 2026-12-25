import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

/**
 * DELETE /api/extensions/devices?id=...&tenant_id=...
 * Revokes an extension device token immediately.
 */
export async function DELETE(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "";
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(tenantId).success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const [{ data: member }, { data: device }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin
      .from("extension_devices")
      .select("id, user_id")
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.is_super_admin !== true) {
    return NextResponse.json(
      { error: "Extensões reservadas exclusivamente ao administrador Flowik." },
      { status: 403 }
    );
  }

  if (!member || member.ativo === false || !device) {
    return NextResponse.json({ error: "Dispositivo não encontrado ou sem permissão." }, { status: 404 });
  }

  const rl = await checkRateLimit("api", `ext-dev:${user.id}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const canRevoke =
    device.user_id === user.id || member.role === "owner" || member.role === "admin";
  if (!canRevoke) {
    return NextResponse.json({ error: "Sem permissão para revogar este dispositivo." }, { status: 403 });
  }

  await admin
    .from("extension_devices")
    .update({
      status: "revogado",
      revoked_at: new Date().toISOString(),
      revoked_by: user.id,
    })
    .eq("id", id)
    .eq("tenant_id", tenantId);

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
