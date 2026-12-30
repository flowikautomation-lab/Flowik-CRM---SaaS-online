import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { readServerEnv } from "@/lib/env";

const PROTECTED_PREFIXES = [
  "/onboarding",
  "/dashboard",
  "/inbox",
  "/leads",
  "/pipeline",
  "/activities",
  "/flows",
  "/assistant",
  "/team",
  "/reports",
  "/audit",
  "/hours",
  "/settings",
  "/billing",
  "/crm",
  "/admin",
  "/propostas",
];

const NOINDEX_PREFIXES = ["/api/", "/crm", "/admin", "/dev", "/convite", "/checkout", "/propostas"];

function getAllowedOrigins(request: NextRequest): string[] {
  const configured = (readServerEnv("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const origins = new Set<string>([request.nextUrl.origin, ...configured]);
  if (process.env.NODE_ENV === "production") {
    origins.add("https://flowik.online");
  }
  const host = (request.headers.get("host") || "").split(",")[0].trim();
  if (host) {
    const proto =
      process.env.NODE_ENV === "production"
        ? "https"
        : (request.nextUrl.protocol.replace(/:$/, "") || "http").trim();
    if (
      process.env.NODE_ENV !== "production" ||
      host.toLowerCase() === "flowik.online" ||
      host.toLowerCase() === "www.flowik.online"
    ) {
      origins.add(`${proto}://${host}`);
    }
  }
  return Array.from(origins);
}

function buildCspHeader(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  const supabaseUrl =
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    readServerEnv("SUPABASE_URL") ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  let supabaseOrigin = "https://*.supabase.co";
  let supabaseWs = "wss://*.supabase.co";
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      supabaseOrigin = parsed.origin;
      supabaseWs = parsed.origin.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
    } catch {
      // Keep safe wildcard fallback if env var is malformed
    }
  }

  const appOrigins = new Set<string>(["https://flowik.online"]);
  const configuredAppUrl =
    readServerEnv("NEXT_PUBLIC_APP_URL") ||
    readServerEnv("FLOWIK_APP_URL") ||
    "";
  if (configuredAppUrl) {
    try {
      const parsedApp = new URL(configuredAppUrl);
      if (parsedApp.protocol === "https:") {
        appOrigins.add(parsedApp.origin);
      }
    } catch {
      // Keep default canonical origin
    }
  }
  const appOriginList = Array.from(appOrigins).join(" ");

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' ${appOriginList} https://challenges.cloudflare.com https://js.stripe.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https://fonts.gstatic.com",
    "media-src 'self' blob: data:",
    `connect-src 'self' ${appOriginList} ${supabaseOrigin} ${supabaseWs} https://api.stripe.com https://r.stripe.com https://m.stripe.network https://q.stripe.com https://challenges.cloudflare.com https://*.ingest.sentry.io`,
    "frame-src https://js.stripe.com https://hooks.stripe.com https://m.stripe.network https://challenges.cloudflare.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  ].join("; ");
}

function applySecurityHeaders(
  response: NextResponse,
  request: NextRequest,
  csp: string,
  requestId: string
): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  response.headers.set("X-Permitted-Cross-Domain-Policies", "none");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(self), geolocation=(), payment=(self), usb=()"
  );
  response.headers.set("x-request-id", requestId);

  if (NOINDEX_PREFIXES.some((prefix) => request.nextUrl.pathname.startsWith(prefix))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  const isPublicOfferEndpoint =
    request.nextUrl.pathname === "/api/offers/events" ||
    request.nextUrl.pathname === "/api/offers/pixel.js";
  if (isPublicOfferEndpoint) {
    response.headers.set("Access-Control-Allow-Origin", "*");
    response.headers.set("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type, x-offer-key");
    if (request.nextUrl.pathname === "/api/offers/pixel.js") {
      response.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
    }
    return response;
  }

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
  const hostHeader = (
    request.headers.get("host") ||
    request.nextUrl.host ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();
  const isReadMethod = request.method === "GET" || request.method === "HEAD";
  if (
    hostHeader === "www.flowik.online" &&
    isReadMethod &&
    !pathname.startsWith("/api/")
  ) {
    const canonicalUrl = new URL(
      `${pathname}${request.nextUrl.search}`,
      "https://flowik.online"
    );
    return NextResponse.redirect(canonicalUrl, 308);
  }

  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCspHeader(nonce);

  // Strictly block /dev/* routes outside local development
  if (
    process.env.NODE_ENV === "production" &&
    (pathname === "/dev" || pathname.startsWith("/dev/"))
  ) {
    return applySecurityHeaders(
      new NextResponse("Not Found", { status: 404 }),
      request,
      csp,
      requestId
    );
  }

  // Enforce CSRF Origin check on mutating browser requests to /api/* (webhooks & public offer endpoints excluded)
  const isWebhook = pathname.startsWith("/api/webhooks/");
  const isPublicOfferEndpoint =
    pathname === "/api/offers/events" || pathname === "/api/offers/pixel.js";
  const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method.toUpperCase());
  if (pathname.startsWith("/api/") && !isWebhook && !isPublicOfferEndpoint && isMutating) {
    const reqOrigin = request.headers.get("origin");
    if (reqOrigin && !getAllowedOrigins(request).includes(reqOrigin)) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Cross-origin state mutation blocked", code: "cors_csrf_blocked" },
          { status: 403 }
        ),
        request,
        csp,
        requestId
      );
    }
  }

  if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
    return applySecurityHeaders(new NextResponse(null, { status: 204 }), request, csp, requestId);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-request-id", requestId);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });

  // Capture affiliate referral cookie (?ref=CODE) on landing pages
  const refParam = request.nextUrl.searchParams.get("ref");
  if (refParam && /^[a-zA-Z0-9_-]{4,24}$/.test(refParam.trim())) {
    response.cookies.set("flowik_ref", refParam.trim().toUpperCase(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 60,
    });
  }

  // Ensure stable first-party device cookie for anti-abuse trial guard
  if (!request.cookies.get("flowik_device_id")?.value && !pathname.startsWith("/api/")) {
    response.cookies.set("flowik_device_id", crypto.randomUUID().replace(/-/g, ""), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  // Strictly isolated local Playwright E2E bypass (never active in production or Vercel)
  if (
    process.env.NODE_ENV !== "production" &&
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
          return applySecurityHeaders(response, request, csp, requestId);
        }
      } catch {
        // Invalid E2E cookie falls through to normal Supabase Auth
      }
    }
  }

  const supabaseUrl =
    readServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    readServerEnv("SUPABASE_URL") ||
    process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    readServerEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readServerEnv("SUPABASE_ANON_KEY") ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    if (isProtected) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("error", "supabase_not_configured");
      return applySecurityHeaders(NextResponse.redirect(loginUrl), request, csp, requestId);
    }
    return applySecurityHeaders(response, request, csp, requestId);
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        const previousCookies = response.cookies.getAll();
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request: { headers: requestHeaders } });
        previousCookies.forEach((c) => {
          response.cookies.set(c);
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    response.cookies.set("flowik_last_activity", String(Date.now()), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 7,
    });
    response.cookies.set("flowik_returning_user", "1", {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 180,
    });
  }

  // Returning user or authenticated user visiting "/" goes straight to CRM or Login
  const stayOnLanding =
    request.nextUrl.searchParams.get("landing") === "1" ||
    request.nextUrl.searchParams.get("home") === "1";
  if (pathname === "/" && !stayOnLanding) {
    if (user) {
      const dashUrl = request.nextUrl.clone();
      dashUrl.pathname = "/crm/dashboard";
      dashUrl.search = "";
      const redirectRes = NextResponse.redirect(dashUrl);
      response.cookies.getAll().forEach((cookie) => {
        redirectRes.cookies.set(cookie);
      });
      return applySecurityHeaders(redirectRes, request, csp, requestId);
    }
    if (request.cookies.get("flowik_returning_user")?.value === "1") {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      return applySecurityHeaders(NextResponse.redirect(loginUrl), request, csp, requestId);
    }
  }

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirect", pathname);
    return applySecurityHeaders(NextResponse.redirect(loginUrl), request, csp, requestId);
  }

  return applySecurityHeaders(response, request, csp, requestId);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
