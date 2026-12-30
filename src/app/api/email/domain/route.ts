import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { encryptField } from "@/lib/security/crypto";
import { maskSecretValue } from "@/lib/integrations/channels";
import {
  decryptEmailDomainSecrets,
  verifyResendDomain,
} from "@/lib/email/provider";

const saveDomainSchema = z.object({
  provider: z.enum(["resend", "smtp", "custom_http", "gmail_oauth"]).default("resend"),
  domain_name: z.string().trim().min(3).max(255),
  from_email: z.string().trim().email(),
  from_name: z.string().trim().min(1).max(160),
  reply_to_email: z.string().trim().email().optional().nullable().or(z.literal("")),
  signature_html: z.string().max(4000).optional().nullable(),
  api_key: z.string().trim().min(8).max(512).optional().or(z.literal("")),
  smtp_host: z.string().trim().max(255).optional().nullable(),
  smtp_port: z.number().int().min(1).max(65535).optional().nullable(),
  smtp_user: z.string().trim().max(255).optional().nullable(),
  smtp_password: z.string().trim().max(512).optional().or(z.literal("")),
});

const patchSettingsSchema = z.object({
  ai_mode: z.enum(["off", "draft", "autopilot"]).optional(),
  ai_prompt: z.string().max(2000).optional().nullable(),
  ai_tone: z.string().trim().max(200).optional(),
  auto_welcome_form_enabled: z.boolean().optional(),
  auto_welcome_whatsapp_enabled: z.boolean().optional(),
  welcome_subject: z.string().trim().min(1).max(200).optional(),
  welcome_body_html: z.string().min(1).max(10000).optional(),
  daily_digest_enabled: z.boolean().optional(),
  daily_digest_send_whatsapp: z.boolean().optional(),
  daily_digest_hour: z.string().trim().max(10).optional(),
});

async function resolveTenantId(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  orgId: string
): Promise<string | null> {
  const { data } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", orgId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

function sanitizeDomainRow(row: Record<string, unknown> | null, origin: string) {
  if (!row) return null;
  const { secrets_encrypted: _ignored, ...safe } = row;
  void _ignored;
  const token = String(row.webhook_secret_token || "");
  return {
    ...safe,
    webhook_url: token
      ? `${origin.replace(/\/+$/, "")}/api/webhooks/email?token=${encodeURIComponent(token)}`
      : null,
  };
}

export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  const { data: row } = await admin
    .from("email_domains")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (row && row.provider === "gmail_oauth") {
    const { data: ch } = await admin
      .from("channel_integrations")
      .select("status, secrets_encrypted")
      .eq("organization_id", auth.ctx.organizationId)
      .eq("channel", "custom_email")
      .maybeSingle();
    if (!ch || ch.status !== "connected" || !ch.secrets_encrypted) {
      await admin
        .from("email_domains")
        .delete()
        .eq("tenant_id", tenantId)
        .eq("provider", "gmail_oauth");
      return NextResponse.json({ domain: null });
    }
  }

  return NextResponse.json({
    domain: sanitizeDomainRow(row as Record<string, unknown> | null, req.nextUrl.origin),
  });
}

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = saveDomainSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados do domínio inválidos.", details: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.provider === "smtp") {
    const trimmedUser = (input.smtp_user || "").trim();
    if (
      trimmedUser &&
      !trimmedUser.includes("@") &&
      (trimmedUser.toLowerCase().startsWith("smtp.") ||
        trimmedUser.toLowerCase().startsWith("imap.") ||
        trimmedUser.toLowerCase().startsWith("mail."))
    ) {
      return NextResponse.json(
        {
          error: `No campo "Usuário SMTP", informe seu endereço de e-mail completo (ex.: ${input.from_email}) em vez do servidor (${trimmedUser}).`,
        },
        { status: 400 }
      );
    }
  }
  const { data: existing } = await admin
    .from("email_domains")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const prevSecrets = decryptEmailDomainSecrets(tenantId, existing?.secrets_encrypted);
  const nextSecrets: Record<string, string> = { ...prevSecrets };
  if (input.api_key && input.api_key.trim().length > 0) {
    nextSecrets.apiKey = input.api_key.trim();
  }
  if (input.smtp_password && input.smtp_password.trim().length > 0) {
    nextSecrets.smtpPassword = input.smtp_password.trim();
  }

  const secretsMasked: Record<string, string> = {};
  for (const [k, v] of Object.entries(nextSecrets)) {
    if (v) secretsMasked[k] = maskSecretValue(v);
  }
  const secretsEncrypted =
    Object.keys(nextSecrets).length > 0
      ? encryptField(JSON.stringify(nextSecrets), `email_domain:${tenantId}`)
      : null;

  let resendDomainId = existing?.resend_domain_id || null;
  let spfStatus = existing?.spf_status || "pending";
  let dkimStatus = existing?.dkim_status || "pending";
  let dmarcStatus = existing?.dmarc_status || "pending";
  let dnsRecords = existing?.dns_records || [];
  let verified = Boolean(existing?.verified);
  let verifyError: string | undefined;

  if (input.provider === "resend" && nextSecrets.apiKey) {
    const verification = await verifyResendDomain({
      apiKey: nextSecrets.apiKey,
      domainName: input.domain_name,
      existingResendDomainId:
        existing?.domain_name === input.domain_name.toLowerCase()
          ? existing?.resend_domain_id
          : null,
    });
    resendDomainId = verification.resendDomainId;
    spfStatus = verification.spfStatus;
    dkimStatus = verification.dkimStatus;
    dmarcStatus = verification.dmarcStatus;
    dnsRecords = verification.dnsRecords;
    verified = verification.verified;
    verifyError = verification.error;
  } else if (input.provider === "smtp") {
    verified = Boolean(input.smtp_host && input.smtp_user && nextSecrets.smtpPassword);
    spfStatus = verified ? "manual" : "pending";
    dkimStatus = verified ? "manual" : "pending";
    dmarcStatus = "recommended";
  }

  const nowIso = new Date().toISOString();
  const { data: saved, error } = await admin
    .from("email_domains")
    .upsert(
      {
        tenant_id: tenantId,
        organization_id: auth.ctx.organizationId,
        provider: input.provider,
        domain_name: input.domain_name.toLowerCase(),
        from_email: input.from_email.toLowerCase(),
        from_name: input.from_name,
        reply_to_email: input.reply_to_email || null,
        signature_html: input.signature_html || null,
        resend_domain_id: resendDomainId,
        spf_status: spfStatus,
        dkim_status: dkimStatus,
        dmarc_status: dmarcStatus,
        dns_records: dnsRecords,
        verified,
        secrets_encrypted: secretsEncrypted,
        secrets_masked: secretsMasked,
        smtp_host: input.smtp_host || null,
        smtp_port: input.smtp_port || null,
        smtp_user: input.smtp_user || null,
        updated_at: nowIso,
      },
      { onConflict: "tenant_id" }
    )
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Mirror connection status inside channel_integrations so Integrations card reflects live state
  await admin
    .from("channel_integrations")
    .upsert(
      {
        organization_id: auth.ctx.organizationId,
        tenant_id: tenantId,
        channel: "custom_email",
        display_name: "E-mail Personalizado",
        status: verified || Boolean(nextSecrets.apiKey) ? "connected" : "disconnected",
        public_config: {
          domainName: input.domain_name.toLowerCase(),
          fromEmail: input.from_email.toLowerCase(),
          fromName: input.from_name,
          provider: input.provider,
          verified,
        },
        secrets_masked: secretsMasked,
        sync_enabled: true,
        last_tested_at: nowIso,
        last_error: verifyError || null,
        updated_by: auth.ctx.userId,
        updated_at: nowIso,
      },
      { onConflict: "organization_id,channel" }
    )
    .then(() => undefined, () => undefined);

  return NextResponse.json({
    ok: true,
    domain: sanitizeDomainRow(saved as Record<string, unknown>, req.nextUrl.origin),
    verifyError: verifyError || null,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Configurações inválidas." }, { status: 400 });
  }

  const { data: saved, error } = await admin
    .from("email_domains")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenantId)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!saved) {
    return NextResponse.json(
      { error: "Configure primeiro seu domínio de e-mail em Integrações." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    domain: sanitizeDomainRow(saved as Record<string, unknown>, req.nextUrl.origin),
  });
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  if (!tenantId) return NextResponse.json({ error: "Tenant não encontrado" }, { status: 404 });

  await admin.from("email_domains").delete().eq("tenant_id", tenantId);
  await admin
    .from("channel_integrations")
    .delete()
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", "custom_email");

  return NextResponse.json({ ok: true });
}
