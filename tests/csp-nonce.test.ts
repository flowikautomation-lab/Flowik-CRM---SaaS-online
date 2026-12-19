import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";

describe("CSP nonce propagation", () => {
  it.each(["/", "/login"])("propagates matching CSP nonce on request and response for %s", async (path) => {
    const req = new NextRequest(`https://crmsaas-sigma.vercel.app${path}`);
    const res = await proxy(req);

    const responseCsp = res.headers.get("content-security-policy");
    const requestCsp = res.headers.get("x-middleware-request-content-security-policy");
    const requestNonce = res.headers.get("x-middleware-request-x-nonce");

    expect(responseCsp).toBeTruthy();
    expect(requestCsp).toBe(responseCsp);
    expect(requestNonce).toBeTruthy();

    const match = responseCsp?.match(/'nonce-([^']+)'/);
    expect(match?.[1]).toBe(requestNonce);
  });
});
