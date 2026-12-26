import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CHANNEL_CATALOG,
  buildMaskedSecrets,
  encryptChannelSecrets,
} from "@/lib/integrations/channels";
import {
  exchangeInstagramCodeForToken,
  fetchInstagramProfile,
  getInstagramAppConfig,
  subscribeInstagramAccountWebhooks,
  verifyInstagramOAuthState,
} from "@/lib/integrations/instagram-oauth";

/**
 * GET /api/integrations/instagram/callback
 * Exchanges the standalone Instagram Business Login code for a long-lived token,
 * stores it encrypted in `channel_integrations` (`apiHost: "graph.instagram.com"`),
 * and subscribes the account to `comments,live_comments,messages`.
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const rawState = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=cancelled`);
  }
  if (!code || !rawState) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=invalid_state`);
  }

  const state = verifyInstagramOAuthState(rawState);
  if (!state) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=invalid_state`);
  }

  const igConfig = getInstagramAppConfig();
  if (!igConfig) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=not_configured`);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=error`);
  }

  try {
    const token = await exchangeInstagramCodeForToken(code, origin);
    const profile = await fetchInstagramProfile(token.accessToken);
    const webhookSubscribed = await subscribeInstagramAccountWebhooks(
      profile.igAccountId,
      token.accessToken
    );

    const nowIso = new Date().toISOString();
    const { data: existing } = await admin
      .from("channel_integrations")
      .select("id, webhook_token, public_config")
      .eq("organization_id", state.organizationId)
      .eq("channel", "instagram_direct")
      .maybeSingle();

    const existingPublic =
      (existing?.public_config as Record<string, unknown> | undefined) || {};
    const webhookToken =
      existing?.webhook_token || crypto.randomBytes(24).toString("base64url");

    const igSecrets: Record<string, string> = {
      accessToken: token.accessToken,
      appSecret: igConfig.appSecret,
    };
    const nextPublicConfig: Record<string, unknown> = {
      ...existingPublic,
      authMethod: "instagram_oauth",
      apiHost: "graph.instagram.com",
      igAccountId: profile.igAccountId,
      igUsername: profile.username,
      igName: profile.name,
      accountType: profile.accountType,
      connectedAccountName: profile.username
        ? `@${profile.username}`
        : profile.name || profile.igAccountId,
      webhookSubscribed,
    };

    const { error: upsertErr } = await admin.from("channel_integrations").upsert(
      {
        organization_id: state.organizationId,
        tenant_id: state.tenantId,
        channel: "instagram_direct",
        display_name: CHANNEL_CATALOG.instagram_direct.label,
        status: "connected",
        public_config: nextPublicConfig,
        secrets_encrypted: encryptChannelSecrets(
          state.organizationId,
          "instagram_direct",
          igSecrets
        ),
        secrets_masked: buildMaskedSecrets(igSecrets),
        webhook_token: webhookToken,
        sync_enabled: true,
        last_tested_at: nowIso,
        last_error: null,
        updated_by: state.userId,
        updated_at: nowIso,
        ...(existing ? {} : { created_by: state.userId }),
      },
      { onConflict: "organization_id,channel" }
    );

    if (upsertErr) {
      return NextResponse.redirect(
        `${origin}/crm/integracoes?ig_oauth=error&reason=db_save_failed`
      );
    }

    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=connected`);
  } catch {
    return NextResponse.redirect(`${origin}/crm/integracoes?ig_oauth=error`);
  }
}
