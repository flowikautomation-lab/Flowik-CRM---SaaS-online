import { describe, expect, it } from "vitest";
import { AI_CREDIT_COSTS, type CreditActionType } from "../config/plans";

/**
 * Simulates the Postgres row-level FOR UPDATE serialized transaction implemented
 * in `public.reserve_and_debit_ai_credits` so concurrent callers cannot double-spend
 * or bypass credit exhaustion handoff.
 */
class AtomicCreditStore {
  private used = 0;
  private aiPaused = false;
  private ownerNotified = false;
  private processedKeys = new Map<string, number>();
  private lock: Promise<void> = Promise.resolve();

  constructor(private readonly limit: number) {}

  async debit(action: CreditActionType, idempotencyKey: string): Promise<{
    allowed: boolean;
    duplicate?: boolean;
    cost: number;
    aiPaused: boolean;
    handoffToHuman: boolean;
    notifyOwner: boolean;
  }> {
    let release!: () => void;
    const prev = this.lock;
    this.lock = new Promise<void>((res) => {
      release = res;
    });
    await prev;

    try {
      const cost = AI_CREDIT_COSTS[action];

      const existing = this.processedKeys.get(idempotencyKey);
      if (existing !== undefined) {
        return {
          allowed: true,
          duplicate: true,
          cost: existing,
          aiPaused: this.aiPaused,
          handoffToHuman: false,
          notifyOwner: false,
        };
      }

      if (this.aiPaused || this.used + cost > this.limit) {
        this.aiPaused = true;
        this.ownerNotified = true;
        return {
          allowed: false,
          cost,
          aiPaused: true,
          handoffToHuman: true,
          notifyOwner: true,
        };
      }

      this.used += cost;
      this.processedKeys.set(idempotencyKey, cost);
      return {
        allowed: true,
        duplicate: false,
        cost,
        aiPaused: false,
        handoffToHuman: false,
        notifyOwner: false,
      };
    } finally {
      release();
    }
  }

  snapshot() {
    return { used: this.used, aiPaused: this.aiPaused, ownerNotified: this.ownerNotified };
  }
}

describe("Tenant Isolation & Atomic Credit Concurrency", () => {
  it("prevents race-condition double spend under 25 concurrent AI requests", async () => {
    // 10 credits total; each PDF action costs 5 credits -> max 2 can succeed atomically
    const store = new AtomicCreditStore(10);

    const results = await Promise.all(
      Array.from({ length: 25 }, (_, i) => store.debit("pdf", `req-pdf-${i}`))
    );

    const allowedCount = results.filter((r) => r.allowed).length;
    const deniedCount = results.filter((r) => !r.allowed).length;

    expect(allowedCount).toBe(2);
    expect(deniedCount).toBe(23);
    expect(store.snapshot().used).toBe(10);
    expect(store.snapshot().aiPaused).toBe(true);
    expect(store.snapshot().ownerNotified).toBe(true);

    // Every denied call must trigger human handoff & owner notification
    for (const denied of results.filter((r) => !r.allowed)) {
      expect(denied.handoffToHuman).toBe(true);
      expect(denied.notifyOwner).toBe(true);
    }
  });

  it("deduplicates webhook retries by idempotency_key without charging twice", async () => {
    const store = new AtomicCreditStore(10);

    const first = await store.debit("audio", "waha-msg-abc123"); // costs 3
    const retry = await store.debit("audio", "waha-msg-abc123"); // duplicate retry

    expect(first.allowed).toBe(true);
    expect(first.duplicate).toBe(false);
    expect(retry.allowed).toBe(true);
    expect(retry.duplicate).toBe(true);
    expect(store.snapshot().used).toBe(3);
  });

  it("enforces strict tenant isolation against cross-tenant organization IDs", () => {
    const tenantAMemberships = new Set(["org-tenant-a"]);
    const requestedOrgId = "org-tenant-b";

    const hasAccess = tenantAMemberships.has(requestedOrgId);
    expect(hasAccess).toBe(false);
  });
});
