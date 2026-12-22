import crypto from "node:crypto";
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  forwardWahaMessageToN8n,
  forwardWahaMessageToN8nDetailed,
} from "@/lib/whatsapp/webhook-forwarder";

describe("WAHA -> n8n inbound webhook forwarder", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("includes session, signs payload with HMAC-SHA256, and redacts nested secrets", async () => {
    const hmacSecret = "test-n8n-hmac-secret-32-chars-minimum";
    const targetUrl = "https://n8n.example.com/webhook/waha-inbound-test";

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("N8N_WAHA_INBOUND_WEBHOOK_URL", targetUrl);
    vi.stubEnv("N8N_WEBHOOK_HMAC_SECRET", hmacSecret);

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const ok = await forwardWahaMessageToN8n(
      {
        event: "message",
        session: "ws_12345678-abcd",
        id: "evt_01",
        payload: {
          id: "msg_01",
          from: "5541999999999@c.us",
          fromMe: false,
          body: "Olá, quero saber mais",
          apiKey: "should-be-redacted",
        },
      },
      {
        workspaceId: "org_1",
        sessionId: "sess_1",
        requestId: "req_1",
      }
    );

    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(targetUrl);
    expect(init.method).toBe("POST");

    const rawBody = String(init.body);
    const parsedBody = JSON.parse(rawBody) as {
      event: string;
      session?: string;
      id: string;
      payload: Record<string, unknown>;
      flowik: Record<string, unknown>;
    };

    expect(parsedBody.event).toBe("message");
    expect(parsedBody.session).toBe("ws_12345678-abcd");
    expect(parsedBody.id).toBe("evt_01");
    expect(parsedBody.payload.body).toBe("Olá, quero saber mais");
    expect(parsedBody.payload.apiKey).not.toBe("should-be-redacted");
    expect(parsedBody.flowik).toEqual({
      workspace_id: "org_1",
      session_id: "sess_1",
      request_id: "req_1",
    });

    const expectedSig =
      "sha256=" + crypto.createHmac("sha256", hmacSecret).update(rawBody, "utf8").digest("hex");
    expect((init.headers as Record<string, string>)["x-flowik-signature"]).toBe(expectedSig);
    expect((init.headers as Record<string, string>)["x-flowik-request-id"]).toBe("req_1");
  });

  it("sends x-flowik-bridge-secret and senha directly when N8N_BRIDGE_SECRET is configured", async () => {
    const targetUrl = "https://n8n.example.com/webhook/waha-inbound-test";
    const bridgeSecret = "test-bridge-secret-value";

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("N8N_WAHA_INBOUND_WEBHOOK_URL", targetUrl);
    vi.stubEnv("N8N_BRIDGE_SECRET", bridgeSecret);

    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await forwardWahaMessageToN8nDetailed(
      {
        event: "message",
        session: "ws_12345678-abcd",
        id: "evt_02",
        payload: { id: "msg_02", body: "Oi" },
      },
      { workspaceId: "org_1", sessionId: "sess_1", requestId: "req_2" }
    );

    expect(res).toEqual({ ok: true, status: 200, via: "direct" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers["x-flowik-bridge-secret"]).toBe(bridgeSecret);
    expect(headers.senha).toBe(bridgeSecret);
  });

  it("falls back to Supabase n8n-crm-bridge relay when direct webhook returns 403", async () => {
    const targetUrl = "https://n8n.example.com/webhook/939cd8dc-test";
    const supabaseUrl = "https://proj.supabase.co";
    const serviceKey = "test-service-role-key";

    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("N8N_WAHA_INBOUND_WEBHOOK_URL", targetUrl);
    vi.stubEnv("N8N_BRIDGE_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseUrl);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", serviceKey);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("Authorization data is wrong!", { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, status: 200 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await forwardWahaMessageToN8nDetailed(
      {
        event: "message",
        session: "ws_abc",
        id: "evt_03",
        payload: { id: "msg_03", body: "Tem pneus?" },
      },
      { workspaceId: "org_1", sessionId: "sess_1", requestId: "req_3" }
    );

    expect(res).toEqual({ ok: true, status: 200, via: "bridge_relay" });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [relayUrl, relayInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(relayUrl).toBe(`${supabaseUrl}/functions/v1/n8n-crm-bridge`);
    expect(relayInit.method).toBe("POST");
    const relayHeaders = relayInit.headers as Record<string, string>;
    expect(relayHeaders.Authorization).toBe(`Bearer ${serviceKey}`);
    expect(relayHeaders.apikey).toBe(serviceKey);

    const relayBody = JSON.parse(String(relayInit.body)) as {
      action: string;
      targetUrl: string;
      requestId: string;
      payload: { event: string; session: string; payload: { body: string } };
    };
    expect(relayBody.action).toBe("forward_waha_to_n8n");
    expect(relayBody.targetUrl).toBe(targetUrl);
    expect(relayBody.requestId).toBe("req_3");
    expect(relayBody.payload.event).toBe("message");
    expect(relayBody.payload.session).toBe("ws_abc");
    expect(relayBody.payload.payload.body).toBe("Tem pneus?");
  });
});
