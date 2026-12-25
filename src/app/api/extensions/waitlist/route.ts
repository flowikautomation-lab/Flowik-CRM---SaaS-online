import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const schema = z.object({
  tenant_id: z.string().uuid(),
  feature_slug: z.string().trim().min(2).max(60),
});

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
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

  const { data: member } = await admin
    .from("tenant_members")
    .select("role, ativo")
    .eq("tenant_id", parsed.data.tenant_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member || member.ativo === false) {
    return NextResponse.json({ error: "Sem permissão." }, { status: 403 });
  }

  const rl = await checkRateLimit("api", `ext-waitlist:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  await admin.from("feature_waitlist").upsert(
    {
      tenant_id: parsed.data.tenant_id,
      user_id: user.id,
      email: user.email ?? null,
      feature_slug: parsed.data.feature_slug,
    },
    { onConflict: "tenant_id,user_id,feature_slug" }
  );

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
