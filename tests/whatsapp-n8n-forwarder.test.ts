import crypto from "node:crypto";
import { describe, it, expect, vi, afterEach } from "vitest";
import { forwardWahaMessageToN8n } from "@/lib/whatsapp/webhook-forwarder";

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
});
