import { decryptField } from "@/lib/security/crypto";
import { buildIsolatedAgentPrompt, validateAgentOutput } from "@/lib/security/validation";

export type LlmProvider = "openai" | "anthropic" | "google";

export interface LlmCompletionRequest {
  organizationId: string;
  systemPolicy: string;
  untrustedLeadMessage: string;
  allowedTools?: string[];
  preferredProvider?: LlmProvider;
  maxTokens?: number;
  byokEncryptedKey?: string | null;
  byokExpiresAt?: string | null;
  byokRevokedAt?: string | null;
}

export interface LlmCompletionResult {
  provider: LlmProvider;
  keySlot: "primary" | "secondary" | "byok";
  text: string;
  fallbackUsed: boolean;
}

interface CircuitState {
  failures: number;
  openUntilMs: number;
}

const circuits = new Map<LlmProvider, CircuitState>();
const workspaceMonthlySpendCents = new Map<string, number>();

const FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 60_000;

export function isProviderKilled(provider: LlmProvider): boolean {
  const key = `LLM_KILL_SWITCH_${provider.toUpperCase()}`;
  return process.env[key]?.toLowerCase() === "true" || process.env.LLM_GLOBAL_KILL_SWITCH?.toLowerCase() === "true";
}

export function isCircuitOpen(provider: LlmProvider, nowMs = Date.now()): boolean {
  const state = circuits.get(provider);
  if (!state) return false;
  if (state.openUntilMs > nowMs) return true;
  // Half-open reset after cooldown
  circuits.delete(provider);
  return false;
}

export function recordProviderFailure(provider: LlmProvider, nowMs = Date.now()): void {
  const prev = circuits.get(provider) ?? { failures: 0, openUntilMs: 0 };
  const failures = prev.failures + 1;
  circuits.set(provider, {
    failures,
    openUntilMs: failures >= FAILURE_THRESHOLD ? nowMs + CIRCUIT_OPEN_MS : 0,
  });
}

export function recordProviderSuccess(provider: LlmProvider): void {
  circuits.delete(provider);
}

/**
 * Dual-key zero-downtime 90-day key resolver (PRIMARY + SECONDARY slots).
 */
export function resolveProviderApiKey(provider: LlmProvider): { apiKey: string; slot: "primary" | "secondary" } | null {
  const prefix = provider.toUpperCase();
  const primary = process.env[`LLM_${prefix}_API_KEY_PRIMARY`] || process.env[`${prefix}_API_KEY`];
  if (primary && primary.trim().length > 8) {
    return { apiKey: primary.trim(), slot: "primary" };
  }
  const secondary = process.env[`LLM_${prefix}_API_KEY_SECONDARY`];
  if (secondary && secondary.trim().length > 8) {
    return { apiKey: secondary.trim(), slot: "secondary" };
  }
  return null;
}

export function resolveTenantByokKey(params: {
  organizationId: string;
  encryptedKey?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
}): string | null {
  if (!params.encryptedKey || params.revokedAt) return null;
  if (params.expiresAt && new Date(params.expiresAt).getTime() <= Date.now()) {
    return null;
  }
  return decryptField(params.encryptedKey, `byok:${params.organizationId}`);
}

export function checkWorkspaceLlmBudget(organizationId: string, maxCentsPerMonth: number): boolean {
  const spent = workspaceMonthlySpendCents.get(organizationId) ?? 0;
  return spent < maxCentsPerMonth;
}

export function addWorkspaceLlmSpend(organizationId: string, cents: number): number {
  const next = (workspaceMonthlySpendCents.get(organizationId) ?? 0) + Math.max(0, cents);
  workspaceMonthlySpendCents.set(organizationId, next);
  return next;
}

export type ProviderInvoker = (args: {
  provider: LlmProvider;
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens: number;
}) => Promise<string>;

const PROVIDER_ORDER: LlmProvider[] = ["openai", "anthropic", "google"];

/**
 * Resilient multi-provider LLM router with kill switches, circuit breakers,
 * prompt-injection isolation, dual-key rotation, and automatic fallback.
 */
export async function routeLlmCompletion(
  req: LlmCompletionRequest,
  invoker: ProviderInvoker
): Promise<LlmCompletionResult> {
  const maxBudgetCents = Number(process.env.LLM_WORKSPACE_MONTHLY_BUDGET_CENTS || 25000);
  if (!checkWorkspaceLlmBudget(req.organizationId, maxBudgetCents)) {
    throw new Error("Workspace LLM monthly spend budget exceeded.");
  }

  const { systemPrompt, userPrompt } = buildIsolatedAgentPrompt({
    tenantId: req.organizationId,
    systemPolicy: req.systemPolicy,
    untrustedLeadMessage: req.untrustedLeadMessage,
    allowedTools: req.allowedTools ?? ["qualify_lead", "handoff_human"],
  });

  const preferred = req.preferredProvider || "openai";
  const order = [preferred, ...PROVIDER_ORDER.filter((p) => p !== preferred)];
  const byok = resolveTenantByokKey({
    organizationId: req.organizationId,
    encryptedKey: req.byokEncryptedKey,
    expiresAt: req.byokExpiresAt,
    revokedAt: req.byokRevokedAt,
  });

  let lastError: Error | null = null;
  let attempts = 0;

  for (const provider of order) {
    if (isProviderKilled(provider) || isCircuitOpen(provider)) {
      continue;
    }

    const keyInfo =
      byok && provider === preferred
        ? { apiKey: byok, slot: "byok" as const }
        : resolveProviderApiKey(provider);

    if (!keyInfo) {
      continue;
    }

    attempts += 1;
    try {
      const output = await invoker({
        provider,
        apiKey: keyInfo.apiKey,
        systemPrompt,
        userPrompt,
        maxTokens: req.maxTokens ?? 500,
      });

      const validation = validateAgentOutput(output, req.organizationId);
      if (!validation.safe) {
        throw new Error(validation.reason || "Unsafe LLM output blocked.");
      }

      recordProviderSuccess(provider);
      addWorkspaceLlmSpend(req.organizationId, 1);

      return {
        provider,
        keySlot: keyInfo.slot,
        text: output,
        fallbackUsed: provider !== preferred || attempts > 1,
      };
    } catch (err) {
      recordProviderFailure(provider);
      lastError = err instanceof Error ? err : new Error("LLM provider failed");
    }
  }

  throw lastError ?? new Error("All LLM providers are unavailable or disabled by kill switch.");
}

export function __resetLlmRouterForTests(): void {
  circuits.clear();
  workspaceMonthlySpendCents.clear();
}
