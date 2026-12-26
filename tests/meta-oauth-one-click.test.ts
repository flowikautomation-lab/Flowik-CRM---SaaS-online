import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  META_OAUTH_SCOPES,
  buildMetaAuthUrl,
  parseMetaPagesResponse,
  selectPrimaryMetaPage,
  signMetaOAuthState,
  verifyMetaOAuthState,
} from "@/lib/integrations/meta-oauth";

const ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "META_OAUTH_CONFIG_ID",
  "FACEBOOK_APP_ID",
  "FACEBOOK_APP_SECRET",
  "FACEBOOK_OAUTH_CONFIG_ID",
  "AUTOMATION_SECRETS_MASTER_KEY",
  "NEXT_PUBLIC_APP_URL",
] as const;

describe("Meta 1-click OAuth", () => {
  const backup: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      backup[k] = process.env[k];
    }
    process.env.META_APP_ID = "1234567890";
    process.env.META_APP_SECRET = "super-secret-meta-app-key";
    process.env.AUTOMATION_SECRETS_MASTER_KEY = "test-master-key-for-meta-oauth";
    process.env.NEXT_PUBLIC_APP_URL = "https://flowik.online";
    delete process.env.META_OAUTH_CONFIG_ID;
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

    // Tampered payload
    const [payload, sig] = state.split(".");
    expect(verifyMetaOAuthState(`${payload}x.${sig}`)).toBeNull();
    // Tampered signature
    expect(verifyMetaOAuthState(`${payload}.${sig}x`)).toBeNull();
    // Malformed strings
    expect(verifyMetaOAuthState("invalid")).toBeNull();
    expect(verifyMetaOAuthState("")).toBeNull();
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
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("state")).toBe("signed.state");

    const scopeParam = parsed.searchParams.get("scope") || "";
    for (const requiredScope of META_OAUTH_SCOPES) {
      expect(scopeParam.split(",")).toContain(requiredScope);
    }
  });

  it("uses config_id when META_OAUTH_CONFIG_ID is configured", () => {
    process.env.META_OAUTH_CONFIG_ID = "987654321";
    const authUrl = buildMetaAuthUrl("https://flowik.online", "signed.state");
    const parsed = new URL(authUrl!);
    expect(parsed.searchParams.get("config_id")).toBe("987654321");
    expect(parsed.searchParams.get("override_default_response_type")).toBe("true");
    expect(parsed.searchParams.get("scope")).toBeNull();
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

    // Falls back to first page when none has Instagram linked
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

  it("wires 1-click Meta OAuth routes, global webhook, and Integrações UI", () => {
    const root = process.cwd();
    const startRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta/start/route.ts"),
      "utf8"
    );
    const callbackRoute = fs.readFileSync(
      path.join(root, "src/app/api/integrations/meta/callback/route.ts"),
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
    expect(startRoute).toContain("evaluateIntegrationAccess");
    expect(callbackRoute).toContain("encryptChannelSecrets");
    expect(callbackRoute).toContain("facebook_messenger");
    expect(callbackRoute).toContain("instagram_direct");
    expect(callbackRoute).toContain("subscribeMetaPageWebhooks");
    expect(webhookRoute).toContain("verifyMetaHubSignature");
    expect(webhookRoute).toContain("processMetaCommentWebhook");
    expect(webhookRoute).toContain("public_config->>${idField}");
    expect(integracoesPage).toContain("/api/integrations/meta/start");
    expect(integracoesPage).toContain("Conectar Facebook & Instagram");
    expect(integracoesPage).toContain("flowik:integrations-changed");
  });
});
