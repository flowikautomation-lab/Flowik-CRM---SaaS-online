import { NextRequest, NextResponse } from "next/server";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { evaluateIntegrationAccess } from "@config/access";
import {
  CHANNEL_TEST_REQUEST_SCHEMA,
  decryptChannelSecrets,
  parseChannelConfig,
  testChannelConnectionLive,
} from "@/lib/integrations/channels";

export async function POST(req: NextRequest) {
  const auth = await authorizeWorkspaceRequest(req, "api:integrations:manage");
  if (!auth.ok) return auth.response;

  const rl = await checkRateLimit("api", `integrations:test:${auth.ctx.organizationId}`);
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

  const parsed = CHANNEL_TEST_REQUEST_SCHEMA.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Solicitação de teste inválida.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { channel, config } = parsed.data;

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

  const { data: existing } = await admin
    .from("channel_integrations")
    .select("id, public_config, secrets_encrypted")
    .eq("organization_id", auth.ctx.organizationId)
    .eq("channel", channel)
    .maybeSingle();

  let savedPublic: Record<string, string> = {};
  if (existing?.public_config && typeof existing.public_config === "object") {
    for (const [k, v] of Object.entries(existing.public_config as Record<string, unknown>)) {
      if (typeof v === "string") savedPublic[k] = v;
    }
  }

  let savedSecrets: Record<string, string> = {};
  if (existing?.secrets_encrypted) {
    try {
      savedSecrets = decryptChannelSecrets(
        auth.ctx.organizationId,
        channel,
        existing.secrets_encrypted
      );
    } catch {
      return NextResponse.json(
        { error: "Não foi possível descriptografar as credenciais salvas. Reconfigure o canal." },
        { status: 500 }
      );
    }
  }

  let publicToTest = savedPublic;
  let secretsToTest = savedSecrets;

  if (config) {
    try {
      const draft = parseChannelConfig(channel, config);
      publicToTest = { ...savedPublic, ...draft.publicConfig };
      secretsToTest = { ...savedSecrets, ...draft.secrets };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Configuração inválida.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  if (!existing && !config) {
    return NextResponse.json(
      { error: "Nenhuma credencial salva para este canal. Preencha os campos primeiro." },
      { status: 404 }
    );
  }

  const result = await testChannelConnectionLive(channel, publicToTest, secretsToTest);

  // Persist real test result if integration already exists in DB (when testing saved config)
  if (existing && !config) {
    const updatedPublic: Record<string, unknown> = {
      ...(existing.public_config && typeof existing.public_config === "object"
        ? (existing.public_config as Record<string, unknown>)
        : {}),
    };
    if (result.ok && result.identity) {
      updatedPublic.verifiedIdentity = result.identity;
    } else {
      delete updatedPublic.verifiedIdentity;
    }

    await admin
      .from("channel_integrations")
      .update({
        status: result.status,
        public_config: updatedPublic,
        last_tested_at: result.testedAt,
        last_error: result.error ?? null,
        updated_by: auth.ctx.userId,
        updated_at: result.testedAt,
      })
      .eq("id", existing.id);
  }

  await emitSecurityEvent({
    organizationId: auth.ctx.organizationId,
    requestId: auth.ctx.requestId,
    actorUserId: auth.ctx.userId,
    eventType: `integration:${channel}:tested`,
    resource: "api:integrations:manage",
    severity: result.ok ? "info" : "warning",
    ipAddress: auth.ctx.ipAddress,
    metadata: { channel, ok: result.ok, httpStatus: result.httpStatus ?? null },
  });

  return NextResponse.json(result, { status: 200 });
}
