import { z } from "zod";
import { ONBOARDING_STEPS, type OnboardingStepKey } from "@config/onboarding";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { emitSecurityEvent } from "@/lib/security/audit";
import {
  resolveOnboardingExperiments,
  type OnboardingCopyVariant,
  type OnboardingOrderVariant,
} from "./experiments";

export type OnboardingAnalyticsEventName =
  | "onboarding_started"
  | "step_viewed"
  | "step_completed"
  | "step_skipped"
  | "time_per_step"
  | "drop_off"
  | "whatsapp_connected"
  | "ai_trained"
  | "first_real_lead_qualified"
  | "onboarding_completed"
  | "web_vital_recorded";

export const CLIENT_ANALYTICS_EVENTS = new Set<OnboardingAnalyticsEventName>([
  "step_viewed",
  "time_per_step",
  "drop_off",
  "web_vital_recorded",
]);

export const clientAnalyticsPayloadSchema = z
  .object({
    eventName: z.enum(["step_viewed", "time_per_step", "drop_off", "web_vital_recorded"]),
    stepKey: z.string().trim().max(40).optional(),
    durationMs: z.number().int().min(0).max(3_600_000).optional(),
    qualityTier: z.enum(["high", "medium", "low"]).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

export interface StoredAnalyticsRow {
  event_name: OnboardingAnalyticsEventName;
  step_key: string | null;
  duration_ms: number | null;
  ab_copy_variant: OnboardingCopyVariant;
  ab_order_variant: OnboardingOrderVariant;
  quality_tier: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

// Ephemeral in-memory fallback store used exclusively during isolated E2E runs
const e2eAnalyticsStore = new Map<string, StoredAnalyticsRow[]>();

export function recordE2EAnalyticsEvent(workspaceId: string, row: StoredAnalyticsRow): void {
  const arr = e2eAnalyticsStore.get(workspaceId) ?? [];
  arr.push(row);
  e2eAnalyticsStore.set(workspaceId, arr);
}

export function getE2EAnalyticsEvents(workspaceId: string): StoredAnalyticsRow[] {
  return e2eAnalyticsStore.get(workspaceId) ?? [];
}

export async function recordServerOnboardingAnalytics(params: {
  workspaceId: string;
  userId?: string | null;
  eventName: OnboardingAnalyticsEventName;
  stepKey?: string | null;
  durationMs?: number | null;
  qualityTier?: string | null;
  metadata?: Record<string, unknown>;
  e2eMode?: boolean;
}): Promise<void> {
  const experiments = resolveOnboardingExperiments(params.workspaceId);
  const row: StoredAnalyticsRow = {
    event_name: params.eventName,
    step_key: params.stepKey ?? null,
    duration_ms: params.durationMs ?? null,
    ab_copy_variant: experiments.copyVariant,
    ab_order_variant: experiments.orderVariant,
    quality_tier: params.qualityTier ?? null,
    metadata: params.metadata ?? {},
    created_at: new Date().toISOString(),
  };

  if (params.e2eMode) {
    recordE2EAnalyticsEvent(params.workspaceId, row);
    return;
  }

  try {
    const admin = createSupabaseAdminClient();
    if (!admin) return;
    await admin.from("onboarding_analytics_events").insert({
      workspace_id: params.workspaceId,
      user_id: params.userId ?? null,
      event_name: row.event_name,
      step_key: row.step_key,
      duration_ms: row.duration_ms,
      ab_copy_variant: row.ab_copy_variant,
      ab_order_variant: row.ab_order_variant,
      quality_tier: row.quality_tier,
      metadata: row.metadata,
    });
  } catch {
    // Non-blocking telemetry
  }
}

/**
 * Idempotent activation milestone: records `first_real_lead_qualified` the first time
 * a live inbound WhatsApp lead is qualified after onboarding.
 */
export async function recordFirstRealLeadQualified(params: {
  workspaceId: string;
  leadId?: string | null;
  source?: string;
}): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  if (!admin) return false;

  const { data: existing } = await admin
    .from("onboarding_analytics_events")
    .select("id")
    .eq("workspace_id", params.workspaceId)
    .eq("event_name", "first_real_lead_qualified")
    .limit(1)
    .maybeSingle();

  if (existing?.id) return false;

  await recordServerOnboardingAnalytics({
    workspaceId: params.workspaceId,
    eventName: "first_real_lead_qualified",
    stepKey: "launch",
    metadata: {
      leadId: params.leadId ?? null,
      source: params.source ?? "whatsapp_waha",
    },
  });

  await emitSecurityEvent({
    organizationId: params.workspaceId,
    actorType: "system",
    eventType: "activation_milestone:first_real_lead_qualified",
    resource: "route:/onboarding",
    severity: "info",
    metadata: { leadId: params.leadId ?? null, source: params.source ?? "whatsapp_waha" },
  });

  return true;
}

export interface FunnelStepMetric {
  stepKey: OnboardingStepKey;
  viewed: number;
  completed: number;
  skipped: number;
  dropOffs: number;
  completionRatePct: number;
  avgTimeSeconds: number;
}

export interface OnboardingFunnelSummary {
  startedCount: number;
  completedCount: number;
  whatsappConnectedCount: number;
  aiTrainedCount: number;
  firstRealLeadQualifiedCount: number;
  overallCompletionRatePct: number;
  steps: FunnelStepMetric[];
  webVitals: {
    clsAvg: number | null;
    lcpMsAvg: number | null;
    inpMsAvg: number | null;
  };
  experiments: {
    controlStarted: number;
    controlCompleted: number;
    actionFocusedStarted: number;
    actionFocusedCompleted: number;
  };
}

export function aggregateOnboardingFunnel(
  events: readonly StoredAnalyticsRow[]
): OnboardingFunnelSummary {
  const startedCount = events.filter((e) => e.event_name === "onboarding_started").length;
  const completedCount = events.filter((e) => e.event_name === "onboarding_completed").length;
  const whatsappConnectedCount = events.filter((e) => e.event_name === "whatsapp_connected").length;
  const aiTrainedCount = events.filter((e) => e.event_name === "ai_trained").length;
  const firstRealLeadQualifiedCount = events.filter(
    (e) => e.event_name === "first_real_lead_qualified"
  ).length;

  const steps: FunnelStepMetric[] = ONBOARDING_STEPS.filter((s) => !s.isBonus).map((def) => {
    const viewed = events.filter(
      (e) => e.event_name === "step_viewed" && e.step_key === def.key
    ).length;
    const completed = events.filter(
      (e) => e.event_name === "step_completed" && e.step_key === def.key
    ).length;
    const skipped = events.filter(
      (e) => e.event_name === "step_skipped" && e.step_key === def.key
    ).length;
    const dropOffs = events.filter(
      (e) => e.event_name === "drop_off" && e.step_key === def.key
    ).length;

    const durations = events
      .filter(
        (e) =>
          e.event_name === "time_per_step" &&
          e.step_key === def.key &&
          typeof e.duration_ms === "number"
      )
      .map((e) => Number(e.duration_ms));

    const avgTimeSeconds =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length / 100) / 10
        : 0;

    const denom = Math.max(viewed, completed + skipped);
    const completionRatePct = denom > 0 ? Math.round((completed / denom) * 100) : 0;

    return {
      stepKey: def.key,
      viewed,
      completed,
      skipped,
      dropOffs,
      completionRatePct,
      avgTimeSeconds,
    };
  });

  const vitalsEvents = events.filter((e) => e.event_name === "web_vital_recorded");
  const avgMetric = (metricName: string) => {
    const vals = vitalsEvents
      .filter((e) => e.metadata?.name === metricName && typeof e.metadata?.value === "number")
      .map((e) => Number(e.metadata.value));
    if (vals.length === 0) return null;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    return metricName === "CLS" ? Math.round(avg * 1000) / 1000 : Math.round(avg);
  };

  return {
    startedCount,
    completedCount,
    whatsappConnectedCount,
    aiTrainedCount,
    firstRealLeadQualifiedCount,
    overallCompletionRatePct:
      startedCount > 0 ? Math.round((completedCount / startedCount) * 100) : 0,
    steps,
    webVitals: {
      clsAvg: avgMetric("CLS"),
      lcpMsAvg: avgMetric("LCP"),
      inpMsAvg: avgMetric("INP"),
    },
    experiments: {
      controlStarted: events.filter(
        (e) => e.event_name === "onboarding_started" && e.ab_copy_variant === "control"
      ).length,
      controlCompleted: events.filter(
        (e) => e.event_name === "onboarding_completed" && e.ab_copy_variant === "control"
      ).length,
      actionFocusedStarted: events.filter(
        (e) => e.event_name === "onboarding_started" && e.ab_copy_variant === "action_focused"
      ).length,
      actionFocusedCompleted: events.filter(
        (e) => e.event_name === "onboarding_completed" && e.ab_copy_variant === "action_focused"
      ).length,
    },
  };
}
