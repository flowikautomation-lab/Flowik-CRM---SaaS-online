import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const schema = z.object({
  tenant_id: z.string().uuid(),
  extension_slug: z.enum(["meet_assistant", "maps_leads"]),
});

function generatePairingCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += chars[crypto.randomInt(0, chars.length)];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

/**
 * POST /api/extensions/pairing-code
 * Generates a one-time pairing code valid for 10 minutes.
 * Only the SHA-256 hash is persisted in public.pairing_codes.
 */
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

  const [{ data: member }, { data: profile }] = await Promise.all([
    admin
      .from("tenant_members")
      .select("role, ativo")
      .eq("tenant_id", parsed.data.tenant_id)
      .eq("user_id", user.id)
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

  if (!member || member.ativo === false) {
    return NextResponse.json({ error: "Sem permissão neste workspace." }, { status: 403 });
  }

  const rl = await checkRateLimit("api", `ext-pair:${user.id}`, { limit: 15, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const code = generatePairingCode();
  const codeHash = crypto.createHash("sha256").update(code, "utf8").digest("hex");
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { error } = await admin.from("pairing_codes").insert({
    tenant_id: parsed.data.tenant_id,
    user_id: user.id,
    extension_slug: parsed.data.extension_slug,
    code_hash: codeHash,
    expires_at: expiresAt,
  });

  if (error) {
    return NextResponse.json({ error: "Erro ao gerar código de pareamento." }, { status: 500 });
  }

  return NextResponse.json(
    { ok: true, code, expiresAt, extensionSlug: parsed.data.extension_slug },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
