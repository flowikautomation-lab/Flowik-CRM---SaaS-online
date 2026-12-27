import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ shouldShow: false }, { headers: NO_STORE_HEADERS });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ shouldShow: false }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("is_super_admin, advisory_promo_seen_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.is_super_admin || profile.advisory_promo_seen_at) {
    return NextResponse.json(
      { shouldShow: false, seenAt: profile?.advisory_promo_seen_at ?? null },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json({ shouldShow: true, seenAt: null }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: NextRequest) {
  if (!verifyCsrfOrigin(request)) {
    return NextResponse.json(
      { error: "Origem inválida.", code: "csrf_rejected" },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const nowIso = new Date().toISOString();
  await admin
    .from("profiles")
    .update({ advisory_promo_seen_at: nowIso })
    .eq("id", user.id)
    .is("advisory_promo_seen_at", null);

  return NextResponse.json({ ok: true, seenAt: nowIso }, { headers: NO_STORE_HEADERS });
}
