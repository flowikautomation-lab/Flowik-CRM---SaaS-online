import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import { emitSecurityEvent } from "@/lib/security/audit";
import { reportSystemError } from "@/lib/security/error-logger";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { extractClientIp, verifyCsrfOrigin } from "@/lib/security/session";
import { sendAccountDeletedLgpdEmail } from "@/lib/auth/security-emails";

const NO_STORE = { "Cache-Control": "no-store, private" };

const deleteRequestSchema = z.object({
  currentPassword: z.string().min(1, "Informe sua senha atual para confirmar a exclusão.").max(128).optional(),
  confirmPhrase: z.string().optional(),
  confirm: z.string().optional(),
  reason: z.string().max(500).optional(),
});

const VALID_CONFIRMATIONS = new Set(["EXCLUIR", "DELETE_WORKSPACE", "DELETE_MY_DATA"]);

const LGPD_RETENTION_POLICY = [
  {
    category: "Dados fiscais e de faturamento (notas fiscais, cobranças e pagamentos)",
    legalBasis: "Obrigação legal fiscal (CTN art. 174 / Código Civil art. 206 / LGPD art. 16, I)",
    retentionPeriod: "5 anos",
  },
  {
    category: "Registros mínimos de acesso e segurança anonimizados",
    legalBasis: "Marco Civil da Internet (Lei nº 12.965/2014, art. 15)",
    retentionPeriod: "6 meses",
  },
  {
    category: "Comprovante de exclusão de conta e aceites de termos",
    legalBasis: "Prestação de contas e defesa regular de direitos (LGPD art. 16, I e art. 37)",
    retentionPeriod: "5 anos",
  },
];

const ERASED_CATEGORIES = [
  "Nome completo, e-mail, foto de perfil, telefone e preferências pessoais",
  "CPF/CNPJ, chave PIX, endereço físico e dados bancários de associado",
  "Respostas de onboarding, histórico de chat com IA e códigos de verificação",
  "Sessões ativas, chaves de API, dispositivos conectados e tokens OAuth/WhatsApp",
  "Contatos, leads, mensagens, agendamentos e configurações de workspaces exclusivos do usuário",
];

async function verifyPassword(email: string, password: string): Promise<boolean> {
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
    return NextResponse.json({ error: "Banco de dados indisponível." }, { status: 503, headers: NO_STORE });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401, headers: NO_STORE });
  }

  const clientIp = extractClientIp(req);
  const rl = await checkRateLimit("api", `privacy-delete:${user.id}`, {
    limit: 3,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return buildRateLimitResponse(rl, "Limite de solicitações de exclusão atingido.");
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = deleteRequestSchema.safeParse(rawBody);
  const phrase = (parsed.data?.confirmPhrase || parsed.data?.confirm || "").trim().toUpperCase();
  if (!parsed.success || !VALID_CONFIRMATIONS.has(phrase)) {
    return NextResponse.json(
      {
        error: "Confirmação obrigatória. Digite EXCLUIR para prosseguir.",
        code: "confirmation_required",
      },
      { status: 400, headers: NO_STORE }
    );
  }

  // Reauthenticate with current password whenever provided (mandatory for password-based accounts)
  const isPasswordProvider =
    user.app_metadata?.provider === "email" ||
    (Array.isArray(user.app_metadata?.providers) &&
      user.app_metadata.providers.includes("email"));
  if (isPasswordProvider && user.email) {
    if (!parsed.data.currentPassword) {
      return NextResponse.json(
        { error: "Informe sua senha atual para confirmar a exclusão da conta." },
        { status: 403, headers: NO_STORE }
      );
    }
    const ok = await verifyPassword(user.email.trim().toLowerCase(), parsed.data.currentPassword);
    if (!ok) {
      return NextResponse.json(
        { error: "Senha atual incorreta." },
        { status: 403, headers: NO_STORE }
      );
    }
  }

  const originalEmail = user.email || null;
  const originalName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name) ||
    originalEmail?.split("@")[0] ||
    null;
  const anonHash = crypto
    .createHash("sha256")
    .update(`deleted:${user.id}:${Date.now()}`)
    .digest("hex")
    .slice(0, 16);
  const anonEmail = `deleted-${anonHash}@deleted.flowik.invalid`;
  const nowIso = new Date().toISOString();

  // Resolve memberships & orgs owned exclusively by this user
  const [{ data: orgMemberships }, { data: tenantMemberships }] = await Promise.all([
    admin.from("organization_members").select("organization_id, role").eq("user_id", user.id),
    admin.from("tenant_members").select("tenant_id, role").eq("user_id", user.id),
  ]);

  const primaryOrgId = orgMemberships?.[0]?.organization_id || null;
  const soloTenantIds: string[] = [];
  const soloOrgIds: string[] = [];

  for (const tm of tenantMemberships || []) {
    if (tm.role === "owner") {
      const { count } = await admin
        .from("tenant_members")
        .select("user_id", { count: "exact", head: true })
        .eq("tenant_id", tm.tenant_id);
      if ((count ?? 0) <= 1) {
        soloTenantIds.push(tm.tenant_id);
      }
    }
  }

  for (const om of orgMemberships || []) {
    if (om.role === "owner") {
      const { count } = await admin
        .from("organization_members")
        .select("user_id", { count: "exact", head: true })
        .eq("organization_id", om.organization_id);
      if ((count ?? 0) <= 1) {
        soloOrgIds.push(om.organization_id);
      }
    }
  }

  // Record LGPD erasure audit receipt FIRST (mandatory proof under LGPD art. 16 & 37)
  let protocolId = `LGPD-${anonHash.toUpperCase()}`;
  const erasureSummary = {
    erased_at: nowIso,
    erased_categories: ERASED_CATEGORIES,
    retained_by_law: LGPD_RETENTION_POLICY,
    solo_tenants_erased: soloTenantIds.length,
  };

  if (primaryOrgId) {
    const { data: privacyReq } = await admin
      .from("privacy_requests")
      .insert({
        organization_id: primaryOrgId,
        requested_by: user.id,
        request_type: "delete",
        status: "completed",
        completed_at: nowIso,
        erasure_summary: erasureSummary,
      })
      .select("id")
      .maybeSingle();
    if (privacyReq?.id) protocolId = privacyReq.id;
  }

  try {
    // 1. Delete user-level personal/sensitive data immediately
    await Promise.allSettled([
      admin.from("email_verification_codes").delete().eq("user_id", user.id),
      admin.from("user_sessions").delete().eq("user_id", user.id),
      admin.from("extension_devices").delete().eq("user_id", user.id),
      admin.from("pairing_codes").delete().eq("user_id", user.id),
      admin.from("onboarding_responses").delete().eq("user_id", user.id),
      admin.from("onboarding_progress").delete().eq("user_id", user.id),
      admin.from("onboarding_analytics_events").delete().eq("user_id", user.id),
      admin.from("achievements").delete().eq("user_id", user.id),
      admin.from("feature_waitlist").delete().eq("user_id", user.id),
      admin.from("ai_chat_messages").delete().eq("user_id", user.id),
      admin.from("ai_chat_threads").delete().eq("user_id", user.id),
      admin.from("team_members").delete().eq("user_id", user.id),
      // Scrub CPF/CNPJ, PIX, phone, address, legal name from affiliate_profiles
      admin
        .from("affiliate_profiles")
        .update({
          nome_completo: "Usuário removido (LGPD)",
          documento: null,
          telefone: null,
          pix_tipo: null,
          pix_chave: null,
          endereco_cep: null,
          endereco_logradouro: null,
          endereco_numero: null,
          endereco_complemento: null,
          endereco_bairro: null,
          endereco_cidade: null,
          endereco_estado: null,
          status: "encerrado",
        })
        .eq("user_id", user.id),
      // Remove memberships so user loses panel access immediately
      admin.from("tenant_members").delete().eq("user_id", user.id),
      admin.from("organization_members").delete().eq("user_id", user.id),
    ]);

    // 2. For solo workspaces owned solely by this user: wipe sensitive/operational data
    //    while keeping anonymized fiscal records (invoice_records, billing_events) required for 5 years.
    for (const tid of soloTenantIds) {
      await Promise.allSettled([
        admin.from("contacts").delete().eq("tenant_id", tid),
        admin.from("leads").delete().eq("tenant_id", tid),
        admin.from("messages").delete().eq("tenant_id", tid),
        admin.from("deals").delete().eq("tenant_id", tid),
        admin.from("appointments").delete().eq("tenant_id", tid),
        admin.from("meetings").delete().eq("tenant_id", tid),
        admin.from("meeting_reports").delete().eq("tenant_id", tid),
        admin.from("reminders").delete().eq("tenant_id", tid),
        admin.from("activities").delete().eq("tenant_id", tid),
        admin.from("follow_up_queue").delete().eq("tenant_id", tid),
        admin.from("follow_up_rules").delete().eq("tenant_id", tid),
        admin.from("email_messages").delete().eq("tenant_id", tid),
        admin.from("email_threads").delete().eq("tenant_id", tid),
        admin.from("email_campaign_recipients").delete().eq("tenant_id", tid),
        admin.from("email_campaigns").delete().eq("tenant_id", tid),
        admin.from("email_daily_digests").delete().eq("tenant_id", tid),
        admin.from("email_domains").delete().eq("tenant_id", tid),
        admin.from("offer_events").delete().eq("tenant_id", tid),
        admin.from("offer_sessions").delete().eq("tenant_id", tid),
        admin.from("offers").delete().eq("tenant_id", tid),
        admin.from("meta_ads_catalog").delete().eq("tenant_id", tid),
        admin.from("google_business_reviews").delete().eq("tenant_id", tid),
        admin.from("google_business_profiles").delete().eq("tenant_id", tid),
        admin.from("channel_integrations").delete().eq("tenant_id", tid),
        admin.from("whatsapp_session_secrets").delete().eq("tenant_id", tid),
        admin.from("whatsapp_sessions").delete().eq("tenant_id", tid),
        admin.from("tenant_integration_secrets").delete().eq("tenant_id", tid),
        admin.from("agent_knowledge").delete().eq("tenant_id", tid),
        admin.from("agent_skills").delete().eq("tenant_id", tid),
        admin.from("ai_agents").delete().eq("tenant_id", tid),
        admin.from("products").delete().eq("tenant_id", tid),
        admin.from("workspace_invites").delete().eq("tenant_id", tid),
        admin
          .from("tenants")
          .update({
            nome: `Workspace excluído (${anonHash.slice(0, 6)})`,
            ia_ativa: false,
            business_address: null,
            google_maps_url: null,
          })
          .eq("id", tid),
        // Anonymize audit_logs email (keep minimal security trail for 6m per Marco Civil)
        admin.from("audit_logs").update({ user_email: null }).eq("tenant_id", tid),
      ]);
    }

    for (const oid of soloOrgIds) {
      await Promise.allSettled([
        admin.from("workspace_api_keys").update({ revoked_at: nowIso }).eq("organization_id", oid),
        admin
          .from("subscriptions")
          .update({
            read_only_mode: true,
            ai_paused: true,
            ai_paused_reason: "account_deleted_lgpd",
            status: "canceled",
          })
          .eq("organization_id", oid),
        admin
          .from("organizations")
          .update({
            name: `Organização encerrada (${anonHash.slice(0, 6)})`,
            onboarding_completed: false,
          })
          .eq("id", oid),
      ]);
    }

    // 3. Anonymize public.profiles row (removes PII completely)
    await admin
      .from("profiles")
      .update({
        nome: "Usuário excluído",
        full_name: "Usuário excluído",
        email: anonEmail,
        avatar_url: null,
        is_super_admin: false,
        ui_preferences: {},
      })
      .eq("id", user.id);

    // 4. Anonymize & permanently ban auth.users record (keeps FK integrity for 5-year fiscal logs)
    const scrambledPassword = crypto.randomBytes(48).toString("base64url");
    await admin.auth.admin.updateUserById(user.id, {
      email: anonEmail,
      password: scrambledPassword,
      ban_duration: "876000h",
      user_metadata: { deleted_lgpd: true, deleted_at: nowIso },
    });

    // Clear audit_logs user_email across any shared tenant too
    await admin.from("audit_logs").update({ user_email: null }).eq("user_id", user.id);
  } catch (err) {
    await reportSystemError({
      source: "api",
      severity: "critical",
      route: "/api/privacy/delete",
      userId: user.id,
      message: err instanceof Error ? err.message : "Erro ao anonimizar dados LGPD",
    });
    return NextResponse.json(
      { error: "Ocorreu um erro ao concluir a exclusão. Nosso suporte foi notificado." },
      { status: 500, headers: NO_STORE }
    );
  }

  await emitSecurityEvent({
    organizationId: primaryOrgId,
    actorUserId: user.id,
    eventType: "lgpd_account_erased",
    resource: "api:privacy:delete",
    severity: "critical",
    ipAddress: clientIp,
    metadata: {
      protocolId,
      soloTenantsErased: soloTenantIds.length,
      reason: parsed.data.reason ?? null,
    },
  });

  if (originalEmail) {
    await sendAccountDeletedLgpdEmail({
      email: originalEmail,
      userName: originalName,
      protocolId,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      erased: true,
      protocolId,
      erasedCategories: ERASED_CATEGORIES,
      retainedByLaw: LGPD_RETENTION_POLICY,
      message:
        "Conta excluída e dados pessoais removidos/anonimizados conforme a LGPD. Apenas os registros obrigatórios por lei são mantidos pelos prazos legais.",
    },
    { status: 200, headers: NO_STORE }
  );
}
