import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetCloudflareContext = vi.fn();

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => mockGetCloudflareContext(),
}));

import { GET } from "@/app/crm/[[...slug]]/route";

describe("CRM SPA App Router handler (/crm/[[...slug]])", () => {
  beforeEach(() => {
    mockGetCloudflareContext.mockReset();
    mockGetCloudflareContext.mockRejectedValue(new Error("Not in Cloudflare runtime"));
  });

  it("serves public/crm/index.html for /crm and /crm/dashboard with nonce injection", async () => {
    for (const [pathname, slug] of [
      ["/crm", []],
      ["/crm/dashboard", ["dashboard"]],
    ] as const) {
      const req = new NextRequest(`https://flowik.online${pathname}`, {
        headers: { "x-nonce": "test-nonce-123" },
      });
      const res = await GET(req, { params: Promise.resolve({ slug: [...slug] }) });
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
      expect(res.headers.get("cache-control")).toBe("private, no-store, must-revalidate");
      const body = await res.text();
      expect(body).toContain('<div id="root"></div>');
      expect(body).toContain('<script nonce="test-nonce-123">');
    }
  });

  it("returns 404 for missing static assets and dotted filenames", async () => {
    const assetsReq = new NextRequest("https://flowik.online/crm/assets/missing.js");
    const assetsRes = await GET(assetsReq, {
      params: Promise.resolve({ slug: ["assets", "missing.js"] }),
    });
    expect(assetsRes.status).toBe(404);

    const fileReq = new NextRequest("https://flowik.online/crm/missing.png");
    const fileRes = await GET(fileReq, {
      params: Promise.resolve({ slug: ["missing.png"] }),
    });
    expect(fileRes.status).toBe(404);
  });

  it("serves HTML from Cloudflare env.ASSETS /crm/ even when /crm/index.html would 307", async () => {
    const mockFetch = vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      if (url.pathname === "/crm/") {
        return new Response(
          '<!doctype html><html><head><script>window.__CRM=1;</script></head><body><div id="root"></div></body></html>',
          { status: 200, headers: { "Content-Type": "text/html" } }
        );
      }
      return new Response("", { status: 307, headers: { Location: "/crm/" } });
    });

    mockGetCloudflareContext.mockResolvedValue({
      env: { ASSETS: { fetch: mockFetch } },
    });

    const req = new NextRequest("https://flowik.online/crm/dashboard", {
      headers: { "x-nonce": "cf-nonce-456" },
    });
    const res = await GET(req, { params: Promise.resolve({ slug: ["dashboard"] }) });
    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(new URL(mockFetch.mock.calls[0][0].url).pathname).toBe("/crm/");
    const html = await res.text();
    expect(html).toContain('<script nonce="cf-nonce-456">');
    expect(html).toContain('<div id="root"></div>');
  });
});
