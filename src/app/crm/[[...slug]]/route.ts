import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

async function loadCrmIndexHtml(request: NextRequest): Promise<string | null> {
  const isWorkersOrTest =
    process.env.NODE_ENV === "test" ||
    (typeof navigator !== "undefined" && navigator.userAgent?.includes("Cloudflare-Workers"));

  if (!isWorkersOrTest) {
    // On local Node runtime (`next dev` / `next start`), read fresh public/crm/index.html
    // so a stale local `.open-next/assets/` directory never masks new Vite builds.
    try {
      const indexPath = path.join(process.cwd(), "public", "crm", "index.html");
      return await readFile(indexPath, "utf-8");
    } catch {
      // Fallback to ASSETS binding below
    }
  }

  try {
    const { env } = await getCloudflareContext({ async: true });
    if (env?.ASSETS?.fetch) {
      for (const candidatePath of ["/crm/", "/crm/index.html"]) {
        const assetUrl = new URL(candidatePath, request.url);
        const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString()));
        if (assetRes.ok) {
          return await assetRes.text();
        }
      }
    }
  } catch {
    // Fallback to local filesystem when running outside Cloudflare Workers
  }

  try {
    const indexPath = path.join(process.cwd(), "public", "crm", "index.html");
    return await readFile(indexPath, "utf-8");
  } catch {
    return null;
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug?: string[] }> }
) {
  const { slug = [] } = await context.params;
  const lastSegment = slug[slug.length - 1] ?? "";

  if (slug[0] === "assets" || lastSegment.includes(".")) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const rawHtml = await loadCrmIndexHtml(request);
  if (!rawHtml) {
    return new NextResponse("CRM bundle not found", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const nonce = request.headers.get("x-nonce");
  const html = nonce
    ? rawHtml.replace(/<script>(?!\s*<\/script>)/g, `<script nonce="${nonce}">`)
    : rawHtml;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store, must-revalidate",
    },
  });
}
