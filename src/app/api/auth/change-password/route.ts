import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { emitSecurityEvent } from "@/lib/security/audit";
import { sendPasswordChangedAlert } from "@/lib/auth/security-emails";

const NO_STORE = { "Cache-Control": "no-store, private" };

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Informe sua senha atual.").max(128),
  newPassword: z
    .string()
    .min(10, "A nova senha deve ter no mínimo 10 caracteres.")
    .max(128)
    .regex(/[A-Z]/, "Inclua pelo menos uma letra maiúscula.")
    .regex(/[a-z]/, "Inclua pelo menos uma letra minúscula.")
    .regex(/\d/, "Inclua pelo menos um número."),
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

  const rl = await checkRateLimit("api", `change-password:${user.id}`, {
    limit: 5,
    windowSeconds: 900,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Muitas tentativas de alteração de senha. Aguarde alguns minutos.");
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Verifique os campos da senha." },
      { status: 400, headers: NO_STORE }
    );
  }

  const clientIp = extractClientIp(req);
  const valid = await verifyCurrentPassword(user.email.trim().toLowerCase(), parsed.data.currentPassword);
  if (!valid) {
    await emitSecurityEvent({
      actorUserId: user.id,
      eventType: "password_change_reauth_failed",
      resource: "api:auth:change-password",
      severity: "warning",
      ipAddress: clientIp,
    });
    return NextResponse.json({ error: "Senha atual incorreta." }, { status: 403, headers: NO_STORE });
  }

  const { error: updateErr } = await admin.auth.admin.updateUserById(user.id, {
    password: parsed.data.newPassword,
  });
  if (updateErr) {
    return NextResponse.json(
      { error: "Não foi possível alterar a senha agora." },
      { status: 500, headers: NO_STORE }
    );
  }

  const userName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    user.email.split("@")[0];
  await sendPasswordChangedAlert({
    email: user.email,
    userName,
    ipAddress: clientIp,
  });

  await emitSecurityEvent({
    actorUserId: user.id,
    eventType: "account_password_changed",
    resource: "api:auth:change-password",
    severity: "info",
    ipAddress: clientIp,
  });

  return NextResponse.json(
    { ok: true, message: "Senha alterada com sucesso e aviso enviado ao seu e-mail." },
    { status: 200, headers: NO_STORE }
  );
}
