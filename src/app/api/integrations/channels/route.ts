import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readServerEnv } from "@/lib/env";
import {
  INTEGRATION_PLAN_ACCESS,
  evaluateIntegrationAccess,
} from "@config/access";
import {
  CHANNEL_CATALOG,
  CHANNEL_KEYS,
  CHANNEL_SAVE_REQUEST_SCHEMA,
  CHANNEL_TOGGLE_REQUEST_SCHEMA,
  buildMaskedSecrets,
  decryptChannelSecrets,
  encryptChannelSecrets,
  parseChannelConfig,
  testChannelConnectionLive,
  type ChannelKey,
} from "@/lib/integrations/channels";

function buildWebhookUrl(req: NextRequest, channel: ChannelKey, token: string): string {
  const origin = (readServerEnv("NEXT_PUBLIC_APP_URL") || req.nextUrl.origin || "").replace(/\/+$/, "");
  return `${origin}/api/webhooks/channels/${channel}?token=${encodeURIComponent(token)}`;
}

async function resolveTenantId(admin: ReturnType<typeof createSupabaseAdminClient>, orgId: string): Promise<string | null> {
  if (!admin) return null;
  const { data: tenant } = await admin
    .from("tenants")
    .select("id")
    .eq("organization_id", orgId)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  return tenant?.id ?? null;
}

export async function GET(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:read", { skipCsrf: true });
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `integrations:read:${auth.ctx.userId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }

  const [{ data: rows }, { data: events }, { data: org }] = await Promise.all([
    admin
      .from("channel_integrations")
      .select(
        "id, organization_id, tenant_id, channel, display_name, status, public_config, secrets_masked, webhook_token, sync_enabled, last_tested_at, last_synced_at, last_error, updated_at"
      )
      .eq("organization_id", auth.ctx.organizationId),
    admin
      .from("channel_webhook_events")
      .select("id, channel, event_type, external_event_id, status, lead_id, error_message, payload_summary, created_at")
      .eq("organization_id", auth.ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(25),
    admin
      .from("organizations")
      .select("id, name, is_active, plan_status, stripe_customer_id")
      .eq("id", auth.ctx.organizationId)
      .maybeSingle(),
  ]);

  const byChannel = new Map((rows ?? []).map((r) => [r.channel as ChannelKey, r]));

  const channels = CHANNEL_KEYS.map((key) => {
    const meta = CHANNEL_CATALOG[key];
    const row = byChannel.get(key);
    const planRule = INTEGRATION_PLAN_ACCESS[key];
    const decision = evaluateIntegrationAccess({
      planSlug: auth.ctx.entitlements.planSlug,
      role: auth.ctx.role,
      channel: key,
      isMutation: false,
      isTrial: auth.ctx.entitlements.isTrial,
    });
    return {
      channel: key,
      group: meta.group,
      label: meta.label,
      providerLabel: meta.providerLabel,
      supportsMetaChallenge: meta.supportsMetaChallenge,
      minimumPlan: planRule.minimumPlan,
      availability: planRule.availability,
      allowedOnCurrentPlan: decision.allowed,
      configured: Boolean(row),
      status: (row?.status ?? "disconnected") as "connected" | "disconnected" | "error",
      publicConfig: (row?.public_config as Record<string, unknown>) ?? {},
      secretsMasked: (row?.secrets_masked as Record<string, string>) ?? {},
      webhookToken: row?.webhook_token ?? null,
      webhookUrl: row?.webhook_token ? buildWebhookUrl(req, key, row.webhook_token) : null,
      syncEnabled: Boolean(row?.sync_enabled ?? false),
      lastTestedAt: row?.last_tested_at ?? null,
      lastSyncedAt: row?.last_synced_at ?? null,
      lastError: row?.last_error ?? null,
      updatedAt: row?.updated_at ?? null,
    };
  });

  return NextResponse.json({
    channels,
    planSlug: auth.ctx.entitlements.planSlug,
    isTrial: auth.ctx.entitlements.isTrial,
    recentEvents: events ?? [],
    billing: org
      ? {
          isActive: Boolean(org.is_active),
          planStatus: String(org.plan_status ?? "pending"),
          hasStripeCustomer: Boolean(org.stripe_customer_id),
        }
      : null,
    permissions: {
      canManage: auth.ctx.role === "owner" || auth.ctx.role === "admin",
      role: auth.ctx.role,
      readOnlyWorkspace: auth.ctx.entitlements.readOnly,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `integrations:manage:${auth.ctx.organizationId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsedReq = CHANNEL_SAVE_REQUEST_SCHEMA.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      { error: "Dados de integração inválidos.", details: parsedReq.error.flatten() },
      { status: 400 }
    );
  }

  const { channel, syncEnabled, validateNow, config } = parsedReq.data;

  const planDecision = evaluateIntegrationAccess({
    planSlug: auth.ctx.entitlements.planSlug,
    role: auth.ctx.role,
    channel,
    isMutation: true,
    isTrial: auth.ctx.entitlements.isTrial,
  });
  if (!planDecision.allowed) {
    return NextResponse.json(
      { error: planDecision.reason, code: planDecision.code, minimumPlan: planDecision.minimumPlan },
      { status: planDecision.httpStatus }
    );
  }

  let publicConfig: Record<string, string>;
  let incomingSecrets: Record<string, string>;
  try {
    const parsedCfg = parseChannelConfig(channel, config);
    publicConfig = parsedCfg.publicConfig;
    incomingSecrets = parsedCfg.secrets;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Configuração inválida.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // Merge existing secrets when admin leaves unchanged secret input blank during edit
  const { data: existing } = await admin
    .from("channel_integrations")
    .select("id, secrets_encrypted, public_config, webhook_token")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", channel)
    .maybeSingle();

  let existingSecrets: Record<string, string> = {};
  if (existing?.secrets_encrypted) {
    try {
      existingSecrets = decryptChannelSecrets(
        auth.ctx.organizationId,
        channel,
        existing.secrets_encrypted
      );
    } catch {
      existingSecrets = {};
    }
  }

  const mergedSecrets: Record<string, string> = { ...existingSecrets, ...incomingSecrets };
  const maskedSecrets = buildMaskedSecrets(mergedSecrets);
  const secretsEncrypted =
    Object.keys(mergedSecrets).length > 0
      ? encryptChannelSecrets(auth.ctx.organizationId, channel, mergedSecrets)
      : null;

  const tenantId = await resolveTenantId(admin, auth.ctx.organizationId);
  const webhookToken = existing?.webhook_token ?? crypto.randomBytes(24).toString("hex");

  let status: "connected" | "disconnected" | "error" = "disconnected";
  let lastTestedAt: string | null = null;
  let lastError: string | null = null;
  let liveTest = null;
  const enrichedPublicConfig: Record<string, unknown> = {
    ...(existing?.public_config && typeof existing.public_config === "object"
      ? (existing.public_config as Record<string, unknown>)
      : {}),
    ...publicConfig,
  };

  if (validateNow) {
    liveTest = await testChannelConnectionLive(channel, publicConfig, mergedSecrets);
    status = liveTest.status;
    lastTestedAt = liveTest.testedAt;
    lastError = liveTest.error ?? null;
    if (liveTest.ok && liveTest.identity) {
      enrichedPublicConfig.verifiedIdentity = liveTest.identity;
    } else {
      delete enrichedPublicConfig.verifiedIdentity;
    }
  }

  const nowIso = new Date().toISOString();
  const { data: saved, error: saveErr } = await admin
    .from("channel_integrations")
    .upsert(
      {
        organization_id: auth.ctx.organizationId,
        tenant_id: tenantId,
        channel,
        display_name: CHANNEL_CATALOG[channel].label,
        status,
        public_config: enrichedPublicConfig,
        secrets_encrypted: secretsEncrypted,
        secrets_masked: maskedSecrets,
        webhook_token: webhookToken,
        sync_enabled: syncEnabled,
        last_tested_at: lastTestedAt,
        last_error: lastError,
        created_by: auth.ctx.userId,
        updated_by: auth.ctx.userId,
        updated_at: nowIso,
      },
      { onConflict: "organization_id,channel" }
    )
    .select(
      "id, channel, display_name, status, public_config, secrets_masked, webhook_token, sync_enabled, last_tested_at, last_synced_at, last_error, updated_at"
    )
    .single();

  if (saveErr || !saved) {
    return NextResponse.json(
      { error: saveErr?.message || "Erro ao salvar integração no Supabase." },
      { status: 500 }
    );
  }

  // Mirror verified WAHA config into whatsapp_sessions / whatsapp_api_configs when tenant exists
  if (channel === "whatsapp_waha" && tenantId && status === "connected") {
    await admin.from("whatsapp_sessions").upsert(
      {
        tenant_id: tenantId,
        session_name: publicConfig.sessionName,
        atualizado_em: nowIso,
      },
      { onConflict: "tenant_id,session_name" }
    );
  }

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: `integration:${channel}:saved`,
    resource: "api:integrations:manage",
    severity: status === "error" ? "warning" : "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: { channel, status, syncEnabled, validatedLive: validateNow },
  });

  return NextResponse.json({
    integration: {
      channel: saved.channel,
      label: CHANNEL_CATALOG[channel].label,
      status: saved.status,
      publicConfig: saved.public_config,
      secretsMasked: saved.secrets_masked,
      webhookToken: saved.webhook_token,
      webhookUrl: buildWebhookUrl(req, channel, saved.webhook_token),
      syncEnabled: saved.sync_enabled,
      lastTestedAt: saved.last_tested_at,
      lastSyncedAt: saved.last_synced_at,
      lastError: saved.last_error,
      updatedAt: saved.updated_at,
    },
    liveTest,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `integrations:manage:${auth.ctx.organizationId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = CHANNEL_TOGGLE_REQUEST_SCHEMA.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  const { channel, syncEnabled } = parsed.data;
  const planDecision = evaluateIntegrationAccess({
    planSlug: auth.ctx.entitlements.planSlug,
    role: auth.ctx.role,
    channel,
    isMutation: true,
    isTrial: auth.ctx.entitlements.isTrial,
  });
  if (!planDecision.allowed) {
    return NextResponse.json(
      { error: planDecision.reason, code: planDecision.code, minimumPlan: planDecision.minimumPlan },
      { status: planDecision.httpStatus }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }

  const nowIso = new Date().toISOString();
  const { error } = await admin
    .from("channel_integrations")
    .update({
      sync_enabled: syncEnabled,
      updated_by: auth.ctx.userId,
      updated_at: nowIso,
    })
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", channel);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: `integration:${channel}:toggled`,
    resource: "api:integrations:manage",
    severity: "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: { channel, syncEnabled },
  });

  return NextResponse.json({ ok: true, channel, syncEnabled });
}

export async function DELETE(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `integrations:manage:${auth.ctx.organizationId}`);
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const channelParam = req.nextUrl.searchParams.get("channel") as ChannelKey | null;
  if (!channelParam || !CHANNEL_KEYS.includes(channelParam)) {
    return NextResponse.json({ error: "Parâmetro channel inválido." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database service unavailable" }, { status: 503 });
  }

  const nowIso = new Date().toISOString();
  const { error } = await admin
    .from("channel_integrations")
    .update({
      status: "disconnected",
      secrets_encrypted: null,
      secrets_masked: {},
      sync_enabled: false,
      last_error: null,
      updated_by: auth.ctx.userId,
      updated_at: nowIso,
    })
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", channelParam);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Keep email_domains in sync when disconnecting custom_email / Gmail OAuth
  if (channelParam === "custom_email") {
    await admin
      .from("email_domains")
      .delete()
      .eq("organization_id", auth.ctx.organizationId);
  }

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: `integration:${channelParam}:disconnected`,
    resource: "api:integrations:manage",
    severity: "info",
    ipAddress: auth.ctx.ipAddress,
    metadata: { channel: channelParam },
  });

  return NextResponse.json({ ok: true, channel: channelParam, status: "disconnected" });
}
