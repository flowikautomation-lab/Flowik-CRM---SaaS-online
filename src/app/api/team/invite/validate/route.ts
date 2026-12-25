import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hashInviteToken } from "@/lib/auth/team-invites";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp } from "@/lib/security/session";

export async function GET(req: NextRequest) {
  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit("api", `invite-validate:${clientIp}`, {
    limit: 20,
    windowSeconds: 60,
  });
  if (!rl.allowed) return buildRateLimitResponse(rl, "Muitas tentativas. Aguarde instantes.");

  const rawToken = (req.nextUrl.searchParams.get("token") || "").trim();
  if (!rawToken || rawToken.length < 16) {
    return NextResponse.json(
      { valid: false, error: "Link de convite inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { valid: false, error: "Serviço indisponível." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const tokenHash = hashInviteToken(rawToken);
  const { data: invite } = await admin
    .from("workspace_invites")
    .select("id, tenant_id, workspace_id, email, role, status, invited_name, team_ids, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!invite || invite.status !== "pending") {
    return NextResponse.json(
      { valid: false, error: "Convite inválido, já aceito ou revogado." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
    return NextResponse.json(
      { valid: false, error: "Este convite expirou. Peça ao administrador um novo convite." },
      { status: 410, headers: { "Cache-Control": "no-store" } }
    );
  }

  let companyName = "Empresa";
  if (invite.tenant_id) {
    const { data: tRow } = await admin
      .from("tenants")
      .select("nome")
      .eq("id", invite.tenant_id)
      .maybeSingle();
    if (tRow?.nome) companyName = tRow.nome;
  }

  let teamNames: string[] = [];
  if (invite.tenant_id && Array.isArray(invite.team_ids) && invite.team_ids.length > 0) {
    const { data: teams } = await admin
      .from("teams")
      .select("nome")
      .eq("tenant_id", invite.tenant_id)
      .in("id", invite.team_ids);
    teamNames = (teams || []).map((t) => t.nome);
  }

  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .ilike("email", invite.email)
    .limit(1)
    .maybeSingle();

  return NextResponse.json(
    {
      valid: true,
      email: invite.email,
      invitedName: invite.invited_name || null,
      role: invite.role,
      companyName,
      teamNames,
      alreadyRegistered: Boolean(existingProfile?.id),
      expiresAt: invite.expires_at,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
