import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PROTECTED_PREFIXES = [
  "/onboarding",
  "/dashboard",
  "/inbox",
  "/leads",
  "/pipeline",
  "/activities",
  "/flows",
  "/hours",
  "/assistant",
  "/team",
  "/reports",
  "/audit",
  "/settings",
  "/billing",
  "/crm",
];

function getAllowedOrigins(request: NextRequest): string[] {
  const configured = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const selfOrigin = request.nextUrl.origin;
  return Array.from(new Set([selfOrigin, ...configured]));
}

function applySecurityHeaders(
  response: NextResponse,
  request: NextRequest,
  nonce: string,
  requestId: string
): NextResponse {
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const supabaseOrigin = supabaseUrl ? new URL(supabaseUrl).origin : "https://*.supabase.co";
  const supabaseWs = supabaseUrl
    ? supabaseUrl.replace(/^https:/, "wss:").replace(/^http:/, "ws:")
    : "wss://*.supabase.co";

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://challenges.cloudflare.com https://js.stripe.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    `connect-src 'self' ${supabaseOrigin} ${supabaseWs} https://api.stripe.com https://challenges.cloudflare.com https://*.ingest.sentry.io`,
    "frame-src https://js.stripe.com https://hooks.stripe.com https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  ].join("; ");

  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(self), usb=()"
  );
  response.headers.set("x-request-id", requestId);

  // Strict CORS allowlist for API endpoints
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const reqOrigin = request.headers.get("origin");
    const allowedOrigins = getAllowedOrigins(request);
    if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
      response.headers.set("Access-Control-Allow-Origin", reqOrigin);
      response.headers.set("Vary", "Origin");
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
      response.headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, x-organization-id, x-request-id"
      );
    }
  }

  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const nonce = btoa(crypto.randomUUID());

  // Enforce CSRF Origin check on mutating browser requests to /api/* (webhooks excluded)
  const isWebhook = pathname.startsWith("/api/webhooks/");
  const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase());
  if (pathname.startsWith("/api/") && !isWebhook && isMutating) {
    const reqOrigin = request.headers.get("origin");
    if (reqOrigin && !getAllowedOrigins(request).includes(reqOrigin)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Cross-origin state mutation blocked", code: "cors_csrf_blocked" },
          { status: 403 }
        ),
        request,
        nonce,
        requestId
      );
    }
  }

  if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
    return applySecurityHeaders(new NextResponse(null, { status: 204 }), request, nonce, requestId);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-request-id", requestId);

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Strictly isolated local Playwright E2E bypass (never active on Vercel or without matching runtime secret)
  if (
    process.env.VERCEL !== "1" &&
    process.env.FLOWIK_E2E_SANDBOX === "1" &&
    process.env.FLOWIK_E2E_SANDBOX_SECRET &&
    process.env.FLOWIK_E2E_SANDBOX_SECRET.length >= 16
  ) {
    const rawE2ECookie = request.cookies.get("flowik_e2e_session")?.value;
    if (rawE2ECookie) {
      try {
        const parsed = JSON.parse(decodeURIComponent(rawE2ECookie)) as { secret?: string };
        if (parsed.secret && parsed.secret === process.env.FLOWIK_E2E_SANDBOX_SECRET) {
          return applySecurityHeaders(response, request, nonce, requestId);
        }
      } catch {
        // Invalid E2E cookie falls through to normal Supabase Auth
      }
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isProtected) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("redirect", pathname);
      return applySecurityHeaders(NextResponse.redirect(loginUrl), request, nonce, requestId);
    }
    return applySecurityHeaders(response, request, nonce, requestId);
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirect", pathname);
    return applySecurityHeaders(NextResponse.redirect(loginUrl), request, nonce, requestId);
  }

  return applySecurityHeaders(response, request, nonce, requestId);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
