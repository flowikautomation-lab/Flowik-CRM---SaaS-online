import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { timingSafeEqualHex } from "@/lib/security/crypto";
import { generateDailyEmailDigestForTenant } from "@/lib/email/ai-email-agent";
import { verifyCsrfOrigin } from "@/lib/security/session";

function safeSecretEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  return timingSafeEqualHex(
    Buffer.from(a, "utf8").toString("hex"),
    Buffer.from(b, "utf8").toString("hex")
  );
}

export async function GET(req: NextRequest) {
  const tenantId = (req.nextUrl.searchParams.get("tenant_id") || "").trim();
  if (!tenantId) {
    return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Auth unavailable" }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("user_id, ativo")
      .eq("tenant_id", tenantId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!(member && member.ativo !== false) && !profile?.is_super_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: digests, error } = await admin
    .from("email_daily_digests")
    .select("*")
    .eq("tenant_id", tenantId)
    .order("digest_date", { ascending: false })
    .limit(30);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ digests: digests || [] });
}

export async function POST(req: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const cronHeader = req.headers.get("x-cron-secret") || "";
  const cronSecret =
    readServerEnv("CRON_SECRET") || readServerEnv("AUTOMATION_WEBHOOK_SECRET") || "";
  const isCron = Boolean(cronHeader && cronSecret && safeSecretEqual(cronHeader, cronSecret));

  if (isCron) {
    const { data: domains } = await admin
      .from("email_domains")
      .select("tenant_id")
      .eq("daily_digest_enabled", true);

    const results: Array<{ tenant_id: string; ok: boolean }> = [];
    for (const d of domains || []) {
      const r = await generateDailyEmailDigestForTenant(admin, d.tenant_id);
      results.push({ tenant_id: d.tenant_id, ok: r.ok });
    }
    return NextResponse.json({ ok: true, processed: results.length, results });
  }

  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed." }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Auth unavailable" }, { status: 503 });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { tenant_id?: string } = {};
  try {
    body = (await req.json()) as { tenant_id?: string };
  } catch {
    body = {};
  }
  if (!body.tenant_id) {
    return NextResponse.json({ error: "tenant_id é obrigatório." }, { status: 400 });
  }

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("user_id, ativo")
      .eq("tenant_id", body.tenant_id)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("profiles").select("is_super_admin").eq("id", user.id).maybeSingle(),
  ]);

  if (!(member && member.ativo !== false) && !profile?.is_super_admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const result = await generateDailyEmailDigestForTenant(admin, body.tenant_id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  return NextResponse.json({ ok: true, digest: result.digest });
}
