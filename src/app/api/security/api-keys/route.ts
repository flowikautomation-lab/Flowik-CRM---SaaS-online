import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authorizeWorkspaceRequest } from "@/lib/security/authorize";
import { generateWorkspaceApiKey } from "@/lib/security/crypto";
import { createApiKeySchema } from "@/lib/security/validation";
import { emitSecurityEvent } from "@/lib/security/audit";
import { buildRateLimitResponse, checkRateLimit } from "@/lib/security/rate-limit";

const NO_STORE = { "Cache-Control": "no-store, no-cache, must-revalidate, private" };

const revokeKeySchema = z
  .object({
    keyId: z.string().uuid(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:security:manage");
  if (!authz.ok) {
    return authz.response;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  // Never select key_hash back to client
  const { data, error } = await admin
    .from("workspace_api_keys")
    .select("id, label, key_prefix, scopes, expires_at, revoked_at, last_used_at, created_at")
    .eq("organization_id", authz.ctx.organizationId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rl = await checkRateLimit("api", `sec-keys-read:${authz.ctx.userId}`, { limit: 30, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  return NextResponse.json({ keys: data ?? [] }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:security:manage", {
    requireMfa: process.env.FLOWIK_ENFORCE_STRICT_MFA === "true",
    requireReauth: process.env.FLOWIK_ENFORCE_STRICT_REAUTH === "true",
  });
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `sec-keys-mut:${authz.ctx.userId}`, { limit: 15, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const rawBody = await req.json().catch(() => null);
  const parsed = createApiKeySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid API key configuration", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  const { rawKey, prefix, hash } = generateWorkspaceApiKey();
  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data: created, error } = await admin
    .from("workspace_api_keys")
    .insert({
      organization_id: authz.ctx.organizationId,
      created_by: authz.ctx.userId,
      label: parsed.data.label,
      key_prefix: prefix,
      key_hash: hash,
      scopes: parsed.data.scopes,
      expires_at: expiresAt,
    })
    .select("id, label, key_prefix, scopes, expires_at, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await emitSecurityEvent({
    organizationId: authz.ctx.organizationId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "workspace_api_key_created",
    resource: "api:security:keys",
    severity: "warning",
    ipAddress: authz.ctx.ipAddress,
    metadata: { keyId: created.id, prefix, scopes: parsed.data.scopes },
  });

  // Raw secret is returned once upon creation and never persisted or retrievable later
  return NextResponse.json({ key: created, secretTokenOnce: rawKey }, { status: 201, headers: NO_STORE });
}

export async function DELETE(req: NextRequest) {
  const authz = await authorizeWorkspaceRequest(req, "api:security:manage", {
    requireReauth: process.env.FLOWIK_ENFORCE_STRICT_REAUTH === "true",
  });
  if (!authz.ok) {
    return authz.response;
  }

  const rl = await checkRateLimit("api", `sec-keys-del:${authz.ctx.userId}`, { limit: 20, windowSeconds: 60 });
  if (!rl.allowed) return buildRateLimitResponse(rl);

  const rawBody = await req.json().catch(() => null);
  const parsed = revokeKeySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "keyId UUID is required" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }

  await admin
    .from("workspace_api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data.keyId)
    .eq("organization_id", authz.ctx.organizationId);

  await emitSecurityEvent({
    organizationId: authz.ctx.organizationId,
    requestId: authz.ctx.requestId,
    actorUserId: authz.ctx.userId,
    eventType: "workspace_api_key_revoked",
    resource: "api:security:keys",
    severity: "warning",
    ipAddress: authz.ctx.ipAddress,
    metadata: { keyId: parsed.data.keyId },
  });

  return NextResponse.json({ revoked: true, keyId: parsed.data.keyId }, { headers: NO_STORE });
}
