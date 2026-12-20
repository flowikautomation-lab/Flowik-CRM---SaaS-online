import { NextResponse } from "next/server";
import { readServerEnv } from "@/lib/env";

export type RateLimitBucket =
  | "login_ip"
  | "login_account"
  | "signup"
  | "otp_send"
  | "otp_verify"
  | "password_reset"
  | "mfa"
  | "api"
  | "webhook"
  | "ai"
  | "whatsapp_qr_burst"
  | "whatsapp_qr_minute"
  | "whatsapp_session_mutate"
  | "whatsapp_status_read";

export interface RateLimitPolicy {
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitBucket, RateLimitPolicy> = {
  login_ip: { limit: 5, windowSeconds: 60 },
  login_account: { limit: 5, windowSeconds: 60 },
  signup: { limit: 5, windowSeconds: 900 },
  otp_send: { limit: 3, windowSeconds: 600 },
  otp_verify: { limit: 10, windowSeconds: 900 },
  password_reset: { limit: 3, windowSeconds: 900 },
  mfa: { limit: 5, windowSeconds: 300 },
  api: { limit: 60, windowSeconds: 60 },
  webhook: { limit: 300, windowSeconds: 60 },
  ai: { limit: 60, windowSeconds: 60 },
  whatsapp_qr_burst: { limit: 1, windowSeconds: 3 },
  whatsapp_qr_minute: { limit: 10, windowSeconds: 60 },
  whatsapp_session_mutate: { limit: 6, windowSeconds: 60 },
  whatsapp_status_read: { limit: 60, windowSeconds: 60 },
};

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAtEpochSeconds: number;
  lockedUntilEpochSeconds?: number;
}

interface MemoryBucketEntry {
  timestamps: number[];
}

interface LockoutEntry {
  failures: number;
  lockedUntilMs: number;
}

const memoryBuckets = new Map<string, MemoryBucketEntry>();
const memoryLockouts = new Map<string, LockoutEntry>();
const activeConcurrency = new Map<string, number>();

function hasUpstashConfig(): boolean {
  return Boolean(
    readServerEnv("UPSTASH_REDIS_REST_URL") &&
      readServerEnv("UPSTASH_REDIS_REST_TOKEN") &&
      process.env.NODE_ENV !== "test"
  );
}

async function upstashPipeline(commands: Array<Array<string | number>>): Promise<unknown[]> {
  const url = readServerEnv("UPSTASH_REDIS_REST_URL")!.replace(/\/$/, "");
  const token = readServerEnv("UPSTASH_REDIS_REST_TOKEN")!;

  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commands),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Upstash pipeline error: ${res.status}`);
  }
  const json = (await res.json()) as Array<{ result: unknown }>;
  return json.map((item) => item.result);
}

/**
 * Sliding-window rate limit using Upstash Redis ZSET in production or an atomic
 * in-memory sliding window in local development / unit tests.
 */
export async function checkRateLimit(
  bucket: RateLimitBucket,
  identifier: string,
  overridePolicy?: Partial<RateLimitPolicy>
): Promise<RateLimitResult> {
  const base = RATE_LIMIT_POLICIES[bucket];
  const limit = overridePolicy?.limit ?? base.limit;
  const windowSeconds = overridePolicy?.windowSeconds ?? base.windowSeconds;

  const nowMs = Date.now();
  const windowStartMs = nowMs - windowSeconds * 1000;
  const key = `rl:${bucket}:${identifier}`;

  if (hasUpstashConfig()) {
    try {
      const member = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;
      const results = await upstashPipeline([
        ["ZREMRANGEBYSCORE", key, 0, windowStartMs],
        ["ZCARD", key],
        ["ZADD", key, nowMs, member],
        ["EXPIRE", key, windowSeconds + 5],
      ]);
      const currentCount = Number(results[1] ?? 0);
      if (currentCount >= limit) {
        await upstashPipeline([["ZREM", key, member]]);
        return {
          allowed: false,
          limit,
          remaining: 0,
          retryAfterSeconds: windowSeconds,
          resetAtEpochSeconds: Math.ceil((nowMs + windowSeconds * 1000) / 1000),
        };
      }
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - (currentCount + 1)),
        retryAfterSeconds: 0,
        resetAtEpochSeconds: Math.ceil((nowMs + windowSeconds * 1000) / 1000),
      };
    } catch {
      // Fail open to memory limiter rather than crashing auth if Redis blips
    }
  }

  const existing = memoryBuckets.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > windowStartMs);

  if (existing.timestamps.length >= limit) {
    const oldest = existing.timestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowSeconds * 1000 - nowMs) / 1000));
    memoryBuckets.set(key, existing);
    return {
      allowed: false,
      limit,
      remaining: 0,
      retryAfterSeconds,
      resetAtEpochSeconds: Math.ceil((oldest + windowSeconds * 1000) / 1000),
    };
  }

  existing.timestamps.push(nowMs);
  memoryBuckets.set(key, existing);

  return {
    allowed: true,
    limit,
    remaining: Math.max(0, limit - existing.timestamps.length),
    retryAfterSeconds: 0,
    resetAtEpochSeconds: Math.ceil((nowMs + windowSeconds * 1000) / 1000),
  };
}

/**
 * Progressive account lockout after repeated authentication/MFA failures:
 * 5+ failures -> 5 min, 10+ -> 15 min, 15+ -> 60 min.
 */
export function recordAuthFailure(accountKey: string): LockoutEntry {
  const now = Date.now();
  const prev = memoryLockouts.get(accountKey) ?? { failures: 0, lockedUntilMs: 0 };
  const failures = prev.failures + 1;

  let lockoutMs = 0;
  if (failures >= 15) lockoutMs = 60 * 60 * 1000;
  else if (failures >= 10) lockoutMs = 15 * 60 * 1000;
  else if (failures >= 5) lockoutMs = 5 * 60 * 1000;

  const entry: LockoutEntry = {
    failures,
    lockedUntilMs: lockoutMs > 0 ? Math.max(prev.lockedUntilMs, now + lockoutMs) : prev.lockedUntilMs,
  };
  memoryLockouts.set(accountKey, entry);
  return entry;
}

export function clearAuthFailures(accountKey: string): void {
  memoryLockouts.delete(accountKey);
}

export function isAccountLocked(accountKey: string): { locked: boolean; retryAfterSeconds: number } {
  const entry = memoryLockouts.get(accountKey);
  if (!entry) return { locked: false, retryAfterSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntilMs > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntilMs - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

/**
 * Prevents one tenant's traffic spike from exhausting server workers (noisy neighbor guard).
 */
export function acquireWorkspaceConcurrencySlot(
  organizationId: string,
  maxConcurrent = 10
): { acquired: boolean; active: number } {
  const current = activeConcurrency.get(organizationId) ?? 0;
  if (current >= maxConcurrent) {
    return { acquired: false, active: current };
  }
  activeConcurrency.set(organizationId, current + 1);
  return { acquired: true, active: current + 1 };
}

export function releaseWorkspaceConcurrencySlot(organizationId: string): void {
  const current = activeConcurrency.get(organizationId) ?? 0;
  if (current <= 1) {
    activeConcurrency.delete(organizationId);
  } else {
    activeConcurrency.set(organizationId, current - 1);
  }
}

export function buildRateLimitResponse(result: RateLimitResult, message = "Too many requests"): NextResponse {
  return NextResponse.json(
    {
      error: message,
      code: "rate_limit_exceeded",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(Math.max(1, result.retryAfterSeconds)),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "X-RateLimit-Reset": String(result.resetAtEpochSeconds),
      },
    }
  );
}

export function __resetRateLimitStateForTests(): void {
  memoryBuckets.clear();
  memoryLockouts.clear();
  activeConcurrency.clear();
}
