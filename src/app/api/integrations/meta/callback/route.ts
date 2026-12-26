import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  CHANNEL_CATALOG,
  buildMaskedSecrets,
  encryptChannelSecrets,
} from "@/lib/integrations/channels";
import {
  exchangeMetaCodeForUserToken,
  fetchMetaAdAccounts,
  fetchMetaPagesAndInstagram,
  getMetaAppConfig,
  selectPrimaryMetaAdAccount,
  selectPrimaryMetaPage,
  subscribeMetaPageWebhooks,
  verifyMetaOAuthState,
} from "@/lib/integrations/meta-oauth";

/**
 * GET /api/integrations/meta/callback
 * Handles Meta OAuth callbacks for:
 *  - meta_ads: connects Meta Ad Account for real-time insights on /crm/ofertas
 *  - meta_social / facebook_messenger / instagram_direct: connects Page + IG Direct + webhooks
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const code = req.nextUrl.searchParams.get("code");
  const rawState = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  const state = rawState ? verifyMetaOAuthState(rawState) : null;
  const returnTo = state?.returnTo === "/crm/ofertas" ? "/crm/ofertas" : "/crm/integracoes";
  const paramKey = state?.app === "meta_ads" ? "meta_ads" : "meta_oauth";

  if (oauthError) {
    return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=cancelled`);
  }
  if (!code || !rawState || !state) {
    return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=invalid_state`);
  }

  const metaConfig = getMetaAppConfig();
  if (!metaConfig) {
    return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=not_configured`);
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=error`);
  }

  try {
    const userToken = await exchangeMetaCodeForUserToken(code, origin);
    const nowIso = new Date().toISOString();

    if (state.app === "meta_ads") {
      const accounts = await fetchMetaAdAccounts(userToken.accessToken);
      const selected = selectPrimaryMetaAdAccount(accounts);
      if (!selected) {
        return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=no_ad_accounts`);
      }

      const { data: existingAds } = await admin
        .from("channel_integrations")
        .select("id, webhook_token, public_config")
        .eq("organization_id", state.organizationId)
        .eq("channel", "meta_ads")
        .maybeSingle();

      const webhookToken =
        existingAds?.webhook_token || crypto.randomBytes(24).toString("base64url");
      const adsSecrets: Record<string, string> = {
        accessToken: userToken.accessToken,
        appSecret: metaConfig.appSecret,
      };
      const adsPublicConfig: Record<string, unknown> = {
        ...((existingAds?.public_config as Record<string, unknown> | undefined) || {}),
        authMethod: "oauth",
        adAccountId: selected.id,
        accountId: selected.accountId,
        adAccountName: selected.name,
        currency: selected.currency,
        timezoneName: selected.timezoneName,
        connectedAccountName: selected.name,
        adAccounts: accounts.map((a) => ({
          id: a.id,
          accountId: a.accountId,
          name: a.name,
          currency: a.currency,
          accountStatus: a.accountStatus,
        })),
      };

      const { error: adsErr } = await admin.from("channel_integrations").upsert(
        {
          organization_id: state.organizationId,
          tenant_id: state.tenantId,
          channel: "meta_ads",
          display_name: CHANNEL_CATALOG.meta_ads.label,
          status: "connected",
          public_config: adsPublicConfig,
          secrets_encrypted: encryptChannelSecrets(
            state.organizationId,
            "meta_ads",
            adsSecrets
          ),
          secrets_masked: buildMaskedSecrets(adsSecrets),
          webhook_token: webhookToken,
          sync_enabled: true,
          last_tested_at: nowIso,
          last_error: null,
          updated_by: state.userId,
          updated_at: nowIso,
          ...(existingAds ? {} : { created_by: state.userId }),
        },
        { onConflict: "organization_id,channel" }
      );

      if (adsErr) {
        return NextResponse.redirect(
          `${origin}${returnTo}?${paramKey}=error&reason=db_save_failed`
        );
      }

      return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=connected`);
    }

    const pages = await fetchMetaPagesAndInstagram(userToken.accessToken);
    const selected = selectPrimaryMetaPage(pages);

    if (!selected) {
      return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=no_pages`);
    }

    const webhookSubscribed = await subscribeMetaPageWebhooks(
      selected.pageId,
      selected.pageAccessToken
    );

    const availablePages = pages.map((p) => ({
      pageId: p.pageId,
      pageName: p.pageName,
      igAccountId: p.instagramAccount?.id ?? null,
      igUsername: p.instagramAccount?.username ?? null,
    }));

    const { data: existingRows } = await admin
      .from("channel_integrations")
      .select("id, channel, webhook_token, public_config")
      .eq("organization_id", state.organizationId)
      .in("channel", ["facebook_messenger", "instagram_direct"]);

    const existingFb = existingRows?.find((r) => r.channel === "facebook_messenger");
    const existingIg = existingRows?.find((r) => r.channel === "instagram_direct");

    const fbWebhookToken =
      existingFb?.webhook_token || crypto.randomBytes(24).toString("base64url");
    const fbSecrets: Record<string, string> = {
      pageAccessToken: selected.pageAccessToken,
      appSecret: metaConfig.appSecret,
    };
    const fbPublicConfig: Record<string, unknown> = {
      ...((existingFb?.public_config as Record<string, unknown> | undefined) || {}),
      authMethod: "oauth",
      pageId: selected.pageId,
      pageName: selected.pageName,
      connectedAccountName: selected.pageName,
      webhookSubscribed,
      availablePages,
    };

    const { error: fbErr } = await admin.from("channel_integrations").upsert(
      {
        organization_id: state.organizationId,
        tenant_id: state.tenantId,
        channel: "facebook_messenger",
        display_name: CHANNEL_CATALOG.facebook_messenger.label,
        status: "connected",
        public_config: fbPublicConfig,
        secrets_encrypted: encryptChannelSecrets(
          state.organizationId,
          "facebook_messenger",
          fbSecrets
        ),
        secrets_masked: buildMaskedSecrets(fbSecrets),
        webhook_token: fbWebhookToken,
        sync_enabled: true,
        last_tested_at: nowIso,
        last_error: null,
        updated_by: state.userId,
        updated_at: nowIso,
        ...(existingFb ? {} : { created_by: state.userId }),
      },
      { onConflict: "organization_id,channel" }
    );

    if (fbErr) {
      return NextResponse.redirect(
        `${origin}${returnTo}?${paramKey}=error&reason=db_save_failed`
      );
    }

    let igConnected = false;
    if (selected.instagramAccount) {
      const ig = selected.instagramAccount;
      const igWebhookToken =
        existingIg?.webhook_token || crypto.randomBytes(24).toString("base64url");
      const igSecrets: Record<string, string> = {
        accessToken: selected.pageAccessToken,
        appSecret: metaConfig.appSecret,
      };
      const igPublicConfig: Record<string, unknown> = {
        ...((existingIg?.public_config as Record<string, unknown> | undefined) || {}),
        authMethod: "oauth",
        igAccountId: ig.id,
        igUsername: ig.username,
        igName: ig.name,
        pageId: selected.pageId,
        pageName: selected.pageName,
        connectedAccountName: ig.username ? `@${ig.username}` : ig.name || selected.pageName,
        webhookSubscribed,
      };

      const { error: igErr } = await admin.from("channel_integrations").upsert(
        {
          organization_id: state.organizationId,
          tenant_id: state.tenantId,
          channel: "instagram_direct",
          display_name: CHANNEL_CATALOG.instagram_direct.label,
          status: "connected",
          public_config: igPublicConfig,
          secrets_encrypted: encryptChannelSecrets(
            state.organizationId,
            "instagram_direct",
            igSecrets
          ),
          secrets_masked: buildMaskedSecrets(igSecrets),
          webhook_token: igWebhookToken,
          sync_enabled: true,
          last_tested_at: nowIso,
          last_error: null,
          updated_by: state.userId,
          updated_at: nowIso,
          ...(existingIg ? {} : { created_by: state.userId }),
        },
        { onConflict: "organization_id,channel" }
      );

      if (!igErr) {
        igConnected = true;
      }
    }

    return NextResponse.redirect(
      `${origin}${returnTo}?${paramKey}=connected&fb=1&ig=${igConnected ? "1" : "0"}`
    );
  } catch {
    return NextResponse.redirect(`${origin}${returnTo}?${paramKey}=error`);
  }
}
