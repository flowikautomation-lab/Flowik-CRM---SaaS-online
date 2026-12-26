import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  META_ADS_SCOPES,
  META_FACEBOOK_ONLY_SCOPES,
  META_OAUTH_SCOPES,
  buildMetaAuthUrl,
  extractTargetIdsFromDebugToken,
  parseMetaAdAccountsResponse,
  parseMetaPagesResponse,
  selectPrimaryMetaAdAccount,
  selectPrimaryMetaPage,
  signMetaOAuthState,
  verifyMetaOAuthState,
} from "@/lib/integrations/meta-oauth";
import { CHANNEL_KEYS } from "@/lib/integrations/channels";
import { evaluateIntegrationAccess } from "@config/access";
import {
  INSTAGRAM_OAUTH_SCOPES,
  buildInstagramAuthUrl,
  signInstagramOAuthState,
  verifyInstagramOAuthState,
} from "@/lib/integrations/instagram-oauth";
import {
  extractMetaCommentEvents,
  matchesSocialRule,
} from "@/lib/social/meta-automations";

const ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "META_OAUTH_CONFIG_ID",
  "META_IG_OAUTH_CONFIG_ID",
  "META_FB_OAUTH_CONFIG_ID",
  "INSTAGRAM_APP_ID",
  "INSTAGRAM_APP_SECRET",
  "FACEBOOK_APP_ID",
  "FACEBOOK_APP_SECRET",
  "FACEBOOK_OAUTH_CONFIG_ID",
  "AUTOMATION_SECRETS_MASTER_KEY",
  "NEXT_PUBLIC_APP_URL",
] as const;

describe("Meta & Standalone Instagram 1-click OAuth + live_comments", () => {
  const backup: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      backup[k] = process.env[k];
    }
    process.env.META_APP_ID = "1234567890";
    process.env.META_APP_SECRET = "super-secret-meta-app-key";
    process.env.INSTAGRAM_APP_ID = "9988776655";
    process.env.INSTAGRAM_APP_SECRET = "super-secret-ig-app-key";
    process.env.AUTOMATION_SECRETS_MASTER_KEY = "test-master-key-for-meta-oauth";
    process.env.NEXT_PUBLIC_APP_URL = "https://flowik.online";
    delete process.env.META_OAUTH_CONFIG_ID;
    delete process.env.META_IG_OAUTH_CONFIG_ID;
    delete process.env.META_FB_OAUTH_CONFIG_ID;
    delete process.env.FACEBOOK_OAUTH_CONFIG_ID;
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (backup[k] === undefined) delete process.env[k];
      else process.env[k] = backup[k];
    }
  });

  it("signs and verifies Meta OAuth state and rejects tampering or malformed tokens", () => {
    const state = signMetaOAuthState({
      organizationId: "org-123",
      tenantId: "tenant-456",
      userId: "user-789",
      app: "meta_social",
      returnTo: "/crm/integracoes",
    });

    const verified = verifyMetaOAuthState(state);
    expect(verified).not.toBeNull();
    expect(verified?.organizationId).toBe("org-123");
    expect(verified?.tenantId).toBe("tenant-456");
    expect(verified?.userId).toBe("user-789");
    expect(verified?.app).toBe("meta_social");
    expect(verified?.returnTo).toBe("/crm/integracoes");

    const [payload, sig] = state.split(".");
    expect(verifyMetaOAuthState(`${payload}x.${sig}`)).toBeNull();
    expect(verifyMetaOAuthState(`${payload}.${sig}x`)).toBeNull();
    expect(verifyMetaOAuthState("invalid")).toBeNull();
    expect(verifyMetaOAuthState("")).toBeNull();
  });

  it("signs and verifies standalone Instagram OAuth state and rejects tampering", () => {
    const state = signInstagramOAuthState({
      organizationId: "org-ig",
      tenantId: "tenant-ig",
      userId: "user-ig",
      returnTo: "/crm/integracoes",
    });

    const verified = verifyInstagramOAuthState(state);
    expect(verified?.organizationId).toBe("org-ig");
    expect(verified?.tenantId).toBe("tenant-ig");
    expect(verified?.userId).toBe("user-ig");
    const [payload, sig] = state.split(".");
    expect(verifyInstagramOAuthState(`${payload}z.${sig}`)).toBeNull();
  });

  it("builds Meta OAuth dialog URL with callback URI and required scopes", () => {
    const authUrl = buildMetaAuthUrl("https://flowik.online", "signed.state");
    expect(authUrl).not.toBeNull();

    const parsed = new URL(authUrl!);
    expect(parsed.origin).toBe("https://www.facebook.com");
    expect(parsed.pathname).toBe("/v21.0/dialog/oauth");
    expect(parsed.searchParams.get("client_id")).toBe("1234567890");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "https://flowik.online/api/integrations/meta/callback"
    );

    const scopeParam = parsed.searchParams.get("scope") || "";
    for (const requiredScope of META_OAUTH_SCOPES) {
      expect(scopeParam.split(",")).toContain(requiredScope);
    }
  });

  it("uses config_id for meta_social, and Facebook-only scopes for facebook_messenger", () => {
    process.env.META_OAUTH_CONFIG_ID = "987654321";

    const combinedUrl = new URL(
      buildMetaAuthUrl("https://flowik.online", "signed.state", "meta_social")!
    );
    expect(combinedUrl.searchParams.get("config_id")).toBe("987654321");
    expect(combinedUrl.searchParams.get("override_default_response_type")).toBe("true");
    expect(combinedUrl.searchParams.get("scope")).toBeNull();

    // Standalone Facebook Messenger must NOT force META_OAUTH_CONFIG_ID requiring Instagram/Catalog
    const fbOnlyUrl = new URL(
      buildMetaAuthUrl("https://flowik.online", "signed.state", "facebook_messenger")!
    );
    expect(fbOnlyUrl.searchParams.get("config_id")).toBeNull();
    expect(fbOnlyUrl.searchParams.get("scope")?.split(",")).toEqual([
      ...META_FACEBOOK_ONLY_SCOPES,
    ]);
  });

  it("builds standalone Instagram Business Login URL without Facebook", () => {
    const igUrl = buildInstagramAuthUrl("https://flowik.online", "ig.state");
    expect(igUrl).not.toBeNull();
    const parsed = new URL(igUrl!);
    expect(parsed.origin).toBe("https://www.instagram.com");
    expect(parsed.pathname).toBe("/oauth/authorize");
    expect(parsed.searchParams.get("enable_fb_login")).toBe("0");
    expect(parsed.searchParams.get("client_id")).toBe("9988776655");
    expect(parsed.searchParams.get("redirect_uri")).toBe(
      "https://flowik.online/api/integrations/instagram/callback"
    );
    expect(parsed.searchParams.get("scope")?.split(",")).toEqual([
      ...INSTAGRAM_OAUTH_SCOPES,
    ]);
  });

  it("parses Instagram live_comments webhook events and matches keyword comment_to_dm rule", () => {
    const livePayload = {
      object: "instagram",
      entry: [
        {
          id: "17841400000000000",
          changes: [
            {
              field: "live_comments",
              value: {
                id: "live-comment-1",
                text: "QUERO o link agora!",
                from: { id: "user-42", username: "maria_live" },
                media_id: "live-media-99",
              },
            },
          ],
        },
      ],
    };

    const events = extractMetaCommentEvents("instagram_direct", livePayload);
    expect(events).toHaveLength(1);
    expect(events[0].platform).toBe("instagram");
    expect(events[0].isLiveComment).toBe(true);
    expect(events[0].postId).toBe("live-media-99");
    expect(events[0].authorName).toBe("maria_live");

    const matches = matchesSocialRule(
      {
        ativo: true,
        plataforma: "instagram",
        tipo: "comment_to_dm",
        escopo_posts: "all",
        post_ids: [],
        palavras_chave: ["quero"],
      },
      events[0]
    );
    expect(matches).toBe(true);
  });

  it("parses managed Pages + linked IG Business Account and prefers page with IG", () => {
    const pages = parseMetaPagesResponse({
      data: [
        { id: "bad-no-token", name: "Ignored" },
        { id: "page-1", name: "Page Without IG", access_token: "tok-1" },
        {
          id: "page-2",
          name: "Page With IG",
          access_token: "tok-2",
          instagram_business_account: {
            id: "ig-999",
            username: "flowikcrm",
            name: "Flowik CRM",
          },
        },
      ],
    });

    expect(pages).toHaveLength(2);
    const primary = selectPrimaryMetaPage(pages);
    expect(primary?.pageId).toBe("page-2");
    expect(primary?.instagramAccount?.id).toBe("ig-999");
    expect(primary?.instagramAccount?.username).toBe("flowikcrm");

    const fallback = selectPrimaryMetaPage([
      {
        pageId: "page-only",
        pageName: "Only FB",
        pageAccessToken: "tok-only",
        instagramAccount: null,
      },
    ]);
    expect(fallback?.pageId).toBe("page-only");
    expect(selectPrimaryMetaPage([])).toBeNull();
  });

  it("wires Meta, standalone Instagram routes, dual-secret webhook, and Integrações UI", () => {
    const root = process.cwd();
    const startRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta/start/route.ts"),
      "utf8"
    );
    const callbackRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta/callback/route.ts"),
      "utf8"
    );
    const igStartRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/instagram/start/route.ts"),
      "utf8"
    );
    const igCallbackRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/instagram/callback/route.ts"),
      "utf8"
    );
    const webhookRoute = fs.readFileSync(
      path.join(root, "src/app/api/webhooks/meta/route.ts"),
      "utf8"
    );
    const integracoesPage = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/pages/IntegracoesPage.tsx"),
      "utf8"
    );

    expect(startRoute).toContain("buildMetaAuthUrl");
    expect(callbackRoute).toContain("subscribeMetaPageWebhooks");
    expect(igStartRoute).toContain("buildInstagramAuthUrl");
    expect(igCallbackRoute).toContain("graph.instagram.com");
    expect(igCallbackRoute).toContain("subscribeInstagramAccountWebhooks");
    expect(webhookRoute).toContain("getInstagramAppConfig");
    expect(webhookRoute).toContain("candidateSecrets");
    expect(integracoesPage).toContain("/api/integrations/instagram/start");
    expect(integracoesPage).toContain("Conectar Instagram");
    expect(integracoesPage).toContain("Conectar Facebook");
    expect(integracoesPage).toContain("flowik:integrations-changed");
  });

  it("builds Meta Ads 1-click OAuth URL without forcing social config_id and parses ad accounts", () => {
    process.env.META_OAUTH_CONFIG_ID = "987654321";

    const adsUrl = new URL(
      buildMetaAuthUrl("https://flowik.online", "ads.state", "meta_ads")!
    );
    expect(adsUrl.searchParams.get("config_id")).toBeNull();
    expect(adsUrl.searchParams.get("scope")?.split(",")).toEqual([
      ...META_ADS_SCOPES,
    ]);

    const accounts = parseMetaAdAccountsResponse({
      data: [
        { id: "111222", name: "Conta Pausada", currency: "brl", account_status: 2 },
        { id: "act_333444", account_id: "333444", name: "Conta Principal", currency: "BRL", account_status: 1 },
      ],
    });
    expect(accounts).toHaveLength(2);
    expect(accounts[0].id).toBe("act_111222");
    expect(selectPrimaryMetaAdAccount(accounts)?.id).toBe("act_333444");

    expect(CHANNEL_KEYS).toContain("meta_ads");
    expect(
      evaluateIntegrationAccess({
        planSlug: "start",
        role: "owner",
        channel: "meta_ads",
        isMutation: true,
        isTrial: true,
      }).allowed
    ).toBe(true);

    const root = process.cwd();
    const metaAdsRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta-ads/route.ts"),
      "utf8"
    );
    const ofertasPage = fs.readFileSync(
      path.join(root, "CRM - FLOWIK Automation/frontend/src/pages/OfertasPage.tsx"),
      "utf8"
    );
    expect(metaAdsRoute).toContain("campaignNamesById");
    expect(metaAdsRoute).toContain("spendByAdId");
    expect(ofertasPage).toContain("Conectar Meta Ads");
    expect(ofertasPage).toContain("/api/integrations/meta-ads");
  });

  it("supports Meta Unified Login (Instagram Login Compatible) with META_IG_OAUTH_CONFIG_ID", () => {
    process.env.META_OAUTH_CONFIG_ID = "111111111";
    process.env.META_IG_OAUTH_CONFIG_ID = "2532355974280903";

    const igUnifiedUrl = new URL(
      buildMetaAuthUrl("https://flowik.online", "ig.unified", "instagram_direct")!
    );
    expect(igUnifiedUrl.searchParams.get("config_id")).toBe("2532355974280903");
    expect(igUnifiedUrl.searchParams.get("override_default_response_type")).toBe("true");
    expect(igUnifiedUrl.searchParams.get("prompt")).toBe("login");
    expect(igUnifiedUrl.searchParams.get("scope")).toBeNull();

    const extracted = extractTargetIdsFromDebugToken(
      {
        data: {
          granular_scopes: [
            { scope: "instagram_basic", target_ids: ["178414001", "178414002"] },
            { scope: "instagram_manage_messages", target_ids: ["178414001"] },
            { scope: "ads_read", target_ids: ["999999"] },
          ],
        },
      },
      ["instagram_basic", "instagram_manage_messages"]
    );
    expect(extracted).toEqual(["178414001", "178414002"]);

    const root = process.cwd();
    const igStart = fs.readFileSync(
      path.join(root, "src/app/api/integrations/instagram/start/route.ts"),
      "utf8"
    );
    const metaCallback = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta/callback/route.ts"),
      "utf8"
    );
    expect(igStart).toContain("hasUnifiedIg");
    expect(igStart).toContain("signMetaOAuthState");
    expect(metaCallback).toContain("fetchUnifiedInstagramAccounts");
    expect(metaCallback).toContain("subscribeMetaInstagramWebhooks");
    expect(metaCallback).toContain("fbConnected");
  });
});
