import type { NextRequest } from "next/server";

export interface SessionPolicyConfig {
  idleTimeoutMinutes: number;
  maxLifetimeHours: number;
  reauthWindowMinutes: number;
}

export function getSessionPolicy(): SessionPolicyConfig {
  const idle = Number(process.env.SESSION_IDLE_TIMEOUT_MINUTES || 30);
  const maxHours = Number(process.env.SESSION_MAX_HOURS || 12);
  const reauth = Number(process.env.SESSION_REAUTH_WINDOW_MINUTES || 10);

  return {
    idleTimeoutMinutes: Number.isFinite(idle) && idle >= 5 ? idle : 30,
    maxLifetimeHours: Number.isFinite(maxHours) && maxHours >= 1 ? maxHours : 12,
    reauthWindowMinutes: Number.isFinite(reauth) && reauth >= 1 ? reauth : 10,
  };
}

export interface SessionFreshnessCheck {
  valid: boolean;
  reason?: "idle_timeout_exceeded" | "absolute_lifetime_exceeded";
}

/**
 * Checks 30m idle expiration and 12h absolute lifetime on user sessions.
 */
export function evaluateSessionFreshness(params: {
  createdAtIso?: string | null;
  lastSignInAtIso?: string | null;
  lastActivityIso?: string | null;
  nowMs?: number;
}): SessionFreshnessCheck {
  const now = params.nowMs ?? Date.now();
  const policy = getSessionPolicy();

  const originTs = params.lastSignInAtIso || params.createdAtIso;
  if (originTs) {
    const startMs = new Date(originTs).getTime();
    if (!Number.isNaN(startMs) && now - startMs > policy.maxLifetimeHours * 3600 * 1000) {
      return { valid: false, reason: "absolute_lifetime_exceeded" };
    }
  }

  if (params.lastActivityIso) {
    const lastMs = new Date(params.lastActivityIso).getTime();
    if (!Number.isNaN(lastMs) && now - lastMs > policy.idleTimeoutMinutes * 60 * 1000) {
      return { valid: false, reason: "idle_timeout_exceeded" };
    }
  }

  return { valid: true };
}

/**
 * Verifies recent reauthentication (default <= 10 min) for high-risk actions
 * such as email change, API key issuance, billing changes, and data export/deletion.
 */
export function hasRecentReauth(lastSignInAtIso?: string | null, nowMs = Date.now()): boolean {
  if (!lastSignInAtIso) return false;
  const signInMs = new Date(lastSignInAtIso).getTime();
  if (Number.isNaN(signInMs)) return false;
  const policy = getSessionPolicy();
  return nowMs - signInMs <= policy.reauthWindowMinutes * 60 * 1000;
}

/**
 * Strong password pre-check (>= 12 chars without forced weak composition traps).
 * Actual hashing uses Supabase Auth (Argon2id/bcrypt) + HIBP leaked password check.
 */
export function validateStrongPassword(password: string): { valid: boolean; reason?: string } {
  if (typeof password !== "string" || password.length < 12) {
    return { valid: false, reason: "Password must be at least 12 characters long." };
  }
  if (password.length > 256) {
    return { valid: false, reason: "Password exceeds maximum length of 256 characters." };
  }
  if (/^(.)\1+$/.test(password)) {
    return { valid: false, reason: "Password cannot consist of a single repeated character." };
  }
  return { valid: true };
}

/**
 * Verifies CSRF Origin / Referer on state-changing cookie-authenticated requests.
 */
export function verifyCsrfOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const origin = req.headers.get("origin");
  if (!origin) {
    // Allow non-browser / server-to-server calls authenticated by Bearer API key or webhook signature
    if (req.headers.get("authorization") || req.headers.get("stripe-signature") || req.headers.get("x-waha-signature")) {
      return true;
    }
    const secFetchSite = req.headers.get("sec-fetch-site");
    return secFetchSite === "same-origin" || secFetchSite === null;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      req.nextUrl.host ||
      req.headers.get("host") ||
      ""
    ).toLowerCase();
    if (requestHost && originHost === requestHost) {
      return true;
    }
    if (originHost === "flowik.online") {
      return true;
    }

    const allowed = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return allowed.some((entry) => {
      try {
        return new URL(entry).host.toLowerCase() === originHost;
      } catch {
        return entry.toLowerCase() === originHost;
      }
    });
  } catch {
    return false;
  }
}

export function extractClientIp(req: NextRequest): string {
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp && cfIp.trim().length > 0) {
    return cfIp.trim();
  }
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") || "0.0.0.0";
}
