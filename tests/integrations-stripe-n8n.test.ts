import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { evaluateWorkspaceAccess } from "@config/access";
import {
  buildMaskedSecrets,
  decryptChannelSecrets,
  encryptChannelSecrets,
  maskSecretValue,
  normalizeInboundLeadPayload,
  parseChannelConfig,
  verifyMetaHubSignature,
} from "@/lib/integrations/channels";

describe("Channel integrations validation, security & SSRF", () => {
  it("parses valid configs for all 6 channel types", () => {
    const waha = parseChannelConfig("whatsapp_waha", {
      instanceUrl: "https://waha.example.com",
      sessionName: "comercial",
      apiKey: "waha_secret_123456",
    });
    expect(waha.publicConfig.instanceUrl).toBe("https://waha.example.com");
    expect(waha.secrets.apiKey).toBe("waha_secret_123456");

    const metaWa = parseChannelConfig("whatsapp_meta", {
      phoneNumberId: "104293847561029",
      wabaId: "192837465564738",
      accessToken: "EAAG_meta_token_123456",
    });
    expect(metaWa.publicConfig.phoneNumberId).toBe("104293847561029");
    expect(metaWa.secrets.accessToken).toBe("EAAG_meta_token_123456");

    const ig = parseChannelConfig("instagram_direct", {
      igAccountId: "17841400000000000",
      accessToken: "EAAG_ig_token_123456",
    });
    expect(ig.publicConfig.igAccountId).toBe("17841400000000000");

    const fb = parseChannelConfig("facebook_messenger", {
      pageId: "1029384756",
      pageAccessToken: "EAAG_fb_token_123456",
    });
    expect(fb.publicConfig.pageId).toBe("1029384756");

    const olx = parseChannelConfig("olx", {
      apiBaseUrl: "https://apps.olx.com.br",
      clientId: "olx-client-id-001",
      accessToken: "olx_bearer_123456",
    });
    expect(olx.publicConfig.clientId).toBe("olx-client-id-001");

    const wm = parseChannelConfig("webmotors", {
      apiBaseUrl: "https://portal.webmotors.com.br",
      dealerId: "998877",
      apiKey: "wm_api_key_123456",
    });
    expect(wm.publicConfig.dealerId).toBe("998877");
  });

  it("blocks SSRF private/loopback/insecure URLs on WAHA, OLX, and Webmotors", () => {
    const blockedUrls = [
      "http://waha.example.com",
      "https://localhost:3000",
      "https://127.0.0.1/api",
      "https://169.254.169.254/latest/meta-data",
      "https://10.0.0.5",
      "https://192.168.1.1",
    ];
    for (const url of blockedUrls) {
      expect(() =>
        parseChannelConfig("whatsapp_waha", { instanceUrl: url, sessionName: "s1", apiKey: "key12345" })
      ).toThrow();
      expect(() =>
        parseChannelConfig("olx", { apiBaseUrl: url, clientId: "cid", accessToken: "token123456" })
      ).toThrow();
      expect(() =>
        parseChannelConfig("webmotors", { apiBaseUrl: url, dealerId: "d1", apiKey: "key123456" })
      ).toThrow();
    }
  });

  it("encrypts and decrypts channel secrets with tenant+channel AAD isolation", () => {
    const orgA = "11111111-1111-1111-1111-111111111111";
    const orgB = "22222222-2222-2222-2222-222222222222";
    const secrets = { apiKey: "super-secret-waha-key-9876" };
    const env = encryptChannelSecrets(orgA, "whatsapp_waha", secrets);

    expect(env).not.toContain("super-secret-waha-key-9876");
    expect(decryptChannelSecrets(orgA, "whatsapp_waha", env)).toEqual(secrets);
    expect(() => decryptChannelSecrets(orgB, "whatsapp_waha", env)).toThrow();
    expect(() => decryptChannelSecrets(orgA, "olx", env)).toThrow();

    expect(maskSecretValue("super-secret-waha-key-9876")).toBe("••••9876");
    expect(buildMaskedSecrets(secrets)).toEqual({ apiKey: "••••9876" });
  });

  it("verifies Meta X-Hub-Signature-256 HMAC and rejects tampered payloads", () => {
    const appSecret = "meta_app_secret_xyz";
    const rawBody = JSON.stringify({ object: "instagram", entry: [] });
    const goodSig =
      "sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");

    expect(verifyMetaHubSignature(rawBody, goodSig, appSecret)).toBe(true);
    expect(verifyMetaHubSignature(rawBody + " ", goodSig, appSecret)).toBe(false);
    expect(verifyMetaHubSignature(rawBody, "sha256=deadbeef", appSecret)).toBe(false);
    expect(verifyMetaHubSignature(rawBody, null, appSecret)).toBe(false);
  });

  it("normalizes real inbound lead payloads from Meta, OLX, and Webmotors", () => {
    const metaLead = normalizeInboundLeadPayload("whatsapp_meta", {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: "5511999990000", profile: { name: "Ana Silva" } }],
                messages: [{ id: "wamid.1", from: "5511999990000", text: { body: "Quero orçamento" } }],
              },
            },
          ],
        },
      ],
    });
    expect(metaLead?.name).toBe("Ana Silva");
    expect(metaLead?.phone).toBe("5511999990000");
    expect(metaLead?.message).toBe("Quero orçamento");

    const olxLead = normalizeInboundLeadPayload("olx", {
      id: "olx-900",
      buyer: { name: "Carlos Souza", email: "carlos@test.com", phone: "5521988887777" },
      message: "Interesse no anúncio Corolla 2024",
    });
    expect(olxLead?.externalId).toBe("olx-900");
    expect(olxLead?.email).toBe("carlos@test.com");

    const wmLead = normalizeInboundLeadPayload("webmotors", {
      data: {
        id: 5544,
        nome: "Marina Costa",
        telefone: "5511977776666",
        mensagem: "Ainda disponível?",
      },
    });
    expect(wmLead?.externalId).toBe("5544");
    expect(wmLead?.name).toBe("Marina Costa");
  });

  it("enforces RBAC and read-only mode for /settings/integrations and api:integrations:manage", () => {
    expect(
      evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "start",
        role: "owner",
        subscriptionStatus: "active",
        resource: "api:integrations:manage",
      }).allowed
    ).toBe(true);

    expect(
      evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "professional",
        role: "admin",
        subscriptionStatus: "active",
        resource: "api:integrations:manage",
      }).allowed
    ).toBe(true);

    expect(
      evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "professional",
        role: "agent",
        subscriptionStatus: "active",
        resource: "api:integrations:manage",
      }).allowed
    ).toBe(false);

    expect(
      evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "start",
        role: "owner",
        subscriptionStatus: "past_due",
        readOnlyMode: true,
        resource: "api:integrations:manage",
      }).allowed
    ).toBe(false);

    expect(
      evaluateWorkspaceAccess({
        isAuthenticated: true,
        planSlug: "start",
        role: "member",
        subscriptionStatus: "active",
        resource: "route:/settings/integrations",
      }).allowed
    ).toBe(true);
  });
});
