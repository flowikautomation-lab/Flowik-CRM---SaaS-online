import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { reportSystemError } from "@/lib/security/error-logger";
import { maskEmailAddress, sendEmailChangedAlertToOldEmail } from "@/lib/auth/security-emails";

const NO_STORE = { "Cache-Control": "no-store, private" };

const changeEmailSchema = z.object({
  currentPassword: z.string().min(1, "Informe sua senha atual para alterar o e-mail.").max(128),
  newEmail: z.string().trim().email("Informe um novo e-mail válido.").max(254),
});

async function verifyCurrentPassword(email: string, password: string): Promise<boolean> {
  const url = readServerEnv("NEXT_PUBLIC_SUPABASE_URL") || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    readServerEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return false;

  const verifier = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await verifier.auth.signInWithPassword({ email, password });
  return !error;
}

export async function POST(req: NextRequest) {
  if (!verifyCsrfOrigin(req)) {
    return NextResponse.json({ error: "Origem não autorizada." }, { status: 403, headers: NO_STORE });
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503, headers: NO_STORE });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }

  const rl = await checkRateLimit("api", `change-email:${user.id}`, {
    limit: 5,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas tentativas de alteração de e-mail. Aguarde alguns minutos.");
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = changeEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400, headers: NO_STORE }
    );
  }

  const oldEmail = user.email.trim().toLowerCase();
  const newEmail = parsed.data.newEmail.trim().toLowerCase();
  const clientIp = extractClientIp(req);

  if (oldEmail === newEmail) {
    return NextResponse.json(
      { error: "O novo e-mail precisa ser diferente do e-mail atual." },
      { status: 400, headers: NO_STORE }
    );
  }

  // Strictly require and verify current password server-side
  const passwordValid = await verifyCurrentPassword(oldEmail, parsed.data.currentPassword);
  if (!passwordValid) {
    await emitSecurityEvent({
      actorUserId: user.id,
      eventType: "email_change_reauth_failed",
      resource: "api:auth:change-email",
      severity: "warning",
      ipAddress: clientIp,
    });
    return NextResponse.json(
      { error: "Senha atual incorreta." },
      { status: 403, headers: NO_STORE }
    );
  }

  const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
    email: newEmail,
    email_confirm: false,
  });

  if (updateErr) {
    await reportSystemError({
      source: "auth",
      severity: "error",
      route: "/api/auth/change-email",
      userId: user.id,
      message: updateErr.message,
    });
    return NextResponse.json(
      { error: "Não foi possível atualizar o e-mail agora. Verifique se o endereço já está em uso." },
      { status: 400, headers: NO_STORE }
    );
  }

  // Keep profile email synchronized
  await admin.from("profiles").update({ email: newEmail }).eq("id", user.id);

  // Send mandatory security alert to the OLD email address via Resend
  const userName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    oldEmail.split("@")[0];
  await sendEmailChangedAlertToOldEmail({
    oldEmail,
    newEmailMasked: maskEmailAddress(newEmail),
    userName,
    ipAddress: clientIp,
  });

  await emitSecurityEvent({
    actorUserId: user.id,
    eventType: "account_email_changed",
    resource: "api:auth:change-email",
    severity: "warning",
    ipAddress: clientIp,
    metadata: {
      oldEmailMasked: maskEmailAddress(oldEmail),
      newEmailMasked: maskEmailAddress(newEmail),
    },
  });

  return NextResponse.json(
    {
      ok: true,
      message:
        "E-mail atualizado! Enviamos um aviso de segurança para o e-mail anterior e um link de confirmação para o novo endereço.",
    },
    { status: 200, headers: NO_STORE }
  );
}
