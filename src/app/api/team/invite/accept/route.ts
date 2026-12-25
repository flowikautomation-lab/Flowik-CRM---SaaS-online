import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { verifyCsrfOrigin } from "@/lib/security/session";
import {
  extractClientIp,
  issueEmailVerificationOtp,
  normalizeEmail,
  OTP_LENGTH,
  verifyOtpHash,
} from "@/lib/auth/email-otp";
import { hashInviteToken } from "@/lib/auth/team-invites";

const sendCodeSchema = z.object({
  action: z.literal("send_code"),
  token: z.string().min(16),
  fullName: z.string().trim().min(2, "Informe seu nome completo.").max(100),
  password: z.string().min(12, "A senha deve ter no mínimo 12 caracteres.").max(128),
});

const verifyJoinSchema = z.object({
  action: z.literal("verify_and_join"),
  token: z.string().min(16),
  code: z.string().trim().regex(new RegExp(`^\\d{${OTP_LENGTH}}$`), `Digite os ${OTP_LENGTH} dígitos.`),
});

const acceptExistingSchema = z.object({
  action: z.literal("accept_existing"),
  token: z.string().min(16),
});

const NO_STORE = { "Cache-Control": "no-store" };

async function attachMemberToInvite(params: {
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>;
  invite: {
    id: string;
    tenant_id: string | null;
    workspace_id: string;
    email: string;
    role: string;
    team_ids: string[] | null;
    allowed_pages: string[] | null;
  };
  userId: string;
  fullName?: string;
}) {
  const { admin, invite, userId, fullName } = params;
  const tenantId = invite.tenant_id;
  if (!tenantId) throw new Error("INVITE_TENANT_MISSING");

  const { data: tenantRow } = await admin
    .from("tenants")
    .select("id, organization_id")
    .eq("id", tenantId)
    .maybeSingle();

  const roleValue =
    invite.role === "owner" || invite.role === "admin" ? invite.role : "agente";

  await admin
    .from("profiles")
    .update({
      onboarding_concluido_em: new Date().toISOString(),
      ...(fullName ? { full_name: fullName, nome: fullName } : {}),
    })
    .eq("id", userId);

  const { error: tmErr } = await admin.from("tenant_members").upsert(
    {
      tenant_id: tenantId,
      user_id: userId,
      role: roleValue,
      allowed_pages: invite.allowed_pages ?? null,
      ativo: true,
      recebe_leads: true,
    },
    { onConflict: "tenant_id,user_id" }
  );
  if (tmErr) throw tmErr;

  if (tenantRow?.organization_id) {
    await admin.from("organization_members").upsert(
      {
        organization_id: tenantRow.organization_id,
        user_id: userId,
        role: roleValue === "agente" ? "member" : roleValue,
      },
      { onConflict: "organization_id,user_id" }
    );
  }

  if (Array.isArray(invite.team_ids) && invite.team_ids.length > 0) {
    const uniqueTeamIds = Array.from(new Set(invite.team_ids));
    const { data: validTeams } = await admin
      .from("teams")
      .select("id")
      .eq("tenant_id", tenantId)
      .in("id", uniqueTeamIds);
    const validTeamIds = (validTeams || []).map((t) => t.id);
    if (validTeamIds.length > 0) {
      await admin.from("team_members").upsert(
        validTeamIds.map((teamId) => ({
          team_id: teamId,
          tenant_id: tenantId,
          user_id: userId,
          recebe_leads: true,
        })),
        { onConflict: "team_id,user_id" }
      );
    }
  }

  await admin
    .from("workspace_invites")
    .update({ status: "accepted", accepted_at: new Date().toISOString() })
    .eq("id", invite.id);

  await admin.from("audit_logs").insert({
    tenant_id: tenantId,
    user_id: userId,
    user_email: invite.email,
    acao: "INVITE_ACCEPTED",
    tabela: "tenant_members",
    registro_id: userId,
    detalhes: { invite_id: invite.id, role: roleValue, team_ids: invite.team_ids || [] },
  });
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "CSRF validation failed" }, { status: 403, headers: NO_STORE });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400, headers: NO_STORE });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit("signup", `invite:${clientIp}`);
  if (!rl.allowed) return buildRateLimitResponse(rl, "Muitas tentativas. Aguarde alguns minutos.");

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }

  const action = typeof body === "object" && body !== null ? (body as { action?: string }).action : "";

  if (action === "send_code") {
    const parsed = sendCodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dados inválidos." },
        { status: 400, headers: NO_STORE }
      );
    }
    const tokenHash = hashInviteToken(parsed.data.token);
    const { data: invite } = await admin
      .from("workspace_invites")
      .select("id, tenant_id, workspace_id, email, role, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invite || invite.status !== "pending") {
      return NextResponse.json({ error: "Convite inválido ou revogado." }, { status: 404, headers: NO_STORE });
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Convite expirado." }, { status: 410, headers: NO_STORE });
    }

    const email = normalizeEmail(invite.email);
    const { data: existingRows } = await admin.rpc("find_unconfirmed_auth_user_by_email", {
      p_email: email,
    });
    const existing = (Array.isArray(existingRows) ? existingRows[0] : existingRows) as
      | { user_id: string; email_confirmed_at: string | null }
      | undefined;

    let userId: string;
    if (existing?.user_id) {
      if (existing.email_confirmed_at) {
        return NextResponse.json(
          { error: "Esta conta já está ativa. Faça login com sua senha para aceitar o convite.", code: "already_confirmed" },
          { status: 409, headers: NO_STORE }
        );
      }
      const { error: updErr } = await admin.auth.admin.updateUserById(existing.user_id, {
        password: parsed.data.password,
        user_metadata: { full_name: parsed.data.fullName, invited_tenant_id: invite.tenant_id },
      });
      if (updErr) {
        return NextResponse.json({ error: "Erro ao preparar conta." }, { status: 500, headers: NO_STORE });
      }
      userId = existing.user_id;
    } else {
      const { data: created, error: crErr } = await admin.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: false,
        user_metadata: { full_name: parsed.data.fullName, invited_tenant_id: invite.tenant_id },
      });
      if (crErr || !created?.user?.id) {
        return NextResponse.json({ error: "Não foi possível criar sua conta." }, { status: 500, headers: NO_STORE });
      }
      userId = created.user.id;
    }

    const { expiresInSeconds } = await issueEmailVerificationOtp({
      admin,
      userId,
      email,
      fullName: parsed.data.fullName,
      clientIp,
    });

    return NextResponse.json(
      { ok: true, email, expiresInSeconds },
      { headers: NO_STORE }
    );
  }

  if (action === "verify_and_join") {
    const parsed = verifyJoinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Código inválido." },
        { status: 400, headers: NO_STORE }
      );
    }
    const tokenHash = hashInviteToken(parsed.data.token);
    const { data: invite } = await admin
      .from("workspace_invites")
      .select("id, tenant_id, workspace_id, email, role, status, invited_name, team_ids, allowed_pages, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invite || invite.status !== "pending") {
      return NextResponse.json({ error: "Convite inválido ou revogado." }, { status: 404, headers: NO_STORE });
    }
    if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Convite expirado." }, { status: 410, headers: NO_STORE });
    }

    const email = normalizeEmail(invite.email);
    const { data: otpRow } = await admin
      .from("email_verification_codes")
      .select("id, user_id, email, code_hash, code_salt, attempts, max_attempts, expires_at, consumed_at")
      .eq("email", email)
      .eq("purpose", "email_verification")
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otpRow || new Date(otpRow.expires_at).getTime() <= Date.now()) {
      return NextResponse.json({ error: "Código inválido ou expirado." }, { status: 400, headers: NO_STORE });
    }
    if (otpRow.attempts >= otpRow.max_attempts) {
      return NextResponse.json({ error: "Limite de tentativas excedido. Reenvie o código." }, { status: 429, headers: NO_STORE });
    }

    const isValid = verifyOtpHash(email, parsed.data.code, otpRow.code_salt, otpRow.code_hash);
    if (!isValid) {
      await admin
        .from("email_verification_codes")
        .update({ attempts: otpRow.attempts + 1 })
        .eq("id", otpRow.id);
      return NextResponse.json({ error: "Código incorreto." }, { status: 400, headers: NO_STORE });
    }

    await admin
      .from("email_verification_codes")
      .update({ consumed_at: new Date().toISOString() })
      .eq("id", otpRow.id);

    await admin.auth.admin.updateUserById(otpRow.user_id, { email_confirm: true });

    await attachMemberToInvite({
      admin,
      invite,
      userId: otpRow.user_id,
      fullName: invite.invited_name || undefined,
    });

    return NextResponse.json({ ok: true, email }, { headers: NO_STORE });
  }

  if (action === "accept_existing") {
    const parsed = acceptExistingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Token inválido." }, { status: 400, headers: NO_STORE });
    }
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase indisponível." }, { status: 503, headers: NO_STORE });
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) {
      return NextResponse.json({ error: "Faça login primeiro." }, { status: 401, headers: NO_STORE });
    }
    const tokenHash = hashInviteToken(parsed.data.token);
    const { data: invite } = await admin
      .from("workspace_invites")
      .select("id, tenant_id, workspace_id, email, role, status, invited_name, team_ids, allowed_pages, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();
    if (!invite || invite.status !== "pending") {
      return NextResponse.json({ error: "Convite inválido ou revogado." }, { status: 404, headers: NO_STORE });
    }
    if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
      return NextResponse.json(
        { error: "Entre com o mesmo e-mail para o qual o convite foi enviado." },
        { status: 403, headers: NO_STORE }
      );
    }
    await attachMemberToInvite({ admin, invite, userId: user.id });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  return NextResponse.json({ error: "Ação inválida." }, { status: 400, headers: NO_STORE });
}
