const DEFAULT_ALERT_WINDOW_MS = 5 * 60 * 1000;
const DEFAULT_ALERT_THRESHOLD = 5;
const DEFAULT_ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_REASONABLE_CONNECT_MS = 24 * 60 * 60 * 1000;

interface FailureWindowEntry {
  timestamps: number[];
  lastAlertAtMs: number;
}

const webhookFailureWindows = new Map<string, FailureWindowEntry>();

function resolveWebhookAlertThreshold(override?: number): number {
  if (typeof override === "number" && Number.isInteger(override) && override > 0) {
    return override;
  }
  const envVal = Number(process.env.WAHA_WEBHOOK_ALERT_THRESHOLD ?? DEFAULT_ALERT_THRESHOLD);
  return Number.isInteger(envVal) && envVal > 0 ? envVal : DEFAULT_ALERT_THRESHOLD;
}

/**
 * Tracks repeated WAHA webhook failures inside a sliding time window and signals
 * when a single critical spike alert should be dispatched (throttled per cooldown).
 */
export function recordWebhookFailureAndCheckAlert(params: {
  scope?: string;
  threshold?: number;
  windowMs?: number;
  cooldownMs?: number;
  nowMs?: number;
}): { count: number; thresholdReached: boolean; shouldAlert: boolean } {
  const scope = params.scope || "waha_webhook";
  const threshold = resolveWebhookAlertThreshold(params.threshold);
  const windowMs = params.windowMs ?? DEFAULT_ALERT_WINDOW_MS;
  const cooldownMs = params.cooldownMs ?? DEFAULT_ALERT_COOLDOWN_MS;
  const nowMs = params.nowMs ?? Date.now();
  const cutoffMs = nowMs - windowMs;

  const entry = webhookFailureWindows.get(scope) ?? { timestamps: [], lastAlertAtMs: 0 };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoffMs);
  entry.timestamps.push(nowMs);

  const count = entry.timestamps.length;
  const thresholdReached = count >= threshold;
  const cooldownExpired = nowMs - entry.lastAlertAtMs >= cooldownMs;
  const shouldAlert = thresholdReached && cooldownExpired;

  if (shouldAlert) {
    entry.lastAlertAtMs = nowMs;
  }

  webhookFailureWindows.set(scope, entry);
  return { count, thresholdReached, shouldAlert };
}

/**
 * Computes elapsed milliseconds between session initiation (risk ack) and connection.
 * Returns null if timestamps are missing/invalid or exceed a sane 24h ceiling.
 */
export function computeTimeToConnectMs(params: {
  startedAtIso?: string | null;
  connectedAtIso?: string | null;
}): number | null {
  if (!params.startedAtIso) return null;
  const startMs = new Date(params.startedAtIso).getTime();
  const connectedMs = params.connectedAtIso
    ? new Date(params.connectedAtIso).getTime()
    : Date.now();

  if (Number.isNaN(startMs) || Number.isNaN(connectedMs)) return null;
  const diff = Math.round(connectedMs - startMs);
  if (diff < 0 || diff > MAX_REASONABLE_CONNECT_MS) return null;
  return diff;
}

export interface ObservabilityEventRow {
  event_type: string;
  metadata?: Record<string, unknown> | null;
}

export interface WhatsAppObservabilityMetrics {
  sessionsCreated: number;
  sessionsConnected: number;
  sessionsDropped: number;
  qrGenerated: number;
  qrExpired: number;
  webhookFailures: number;
  successRate: number;
  qrExpiredRate: number;
  avgTimeToConnectMs: number | null;
  p95TimeToConnectMs: number | null;
}

const WEBHOOK_FAILURE_EVENT_TYPES = new Set([
  "waha_webhook_invalid_signature",
  "waha_webhook_replay_rejected",
  "waha_webhook_secret_in_url_rejected",
  "waha_webhook_unknown_session",
  "waha_webhook_enqueue_failed",
]);

/**
 * Pure metrics aggregator over `security_events` rows for WhatsApp QR onboarding & health.
 */
export function computeWhatsAppMetrics(
  events: ObservabilityEventRow[]
): WhatsAppObservabilityMetrics {
  let sessionsCreated = 0;
  let sessionsConnected = 0;
  let sessionsDropped = 0;
  let qrGenerated = 0;
  let qrExpired = 0;
  let webhookFailures = 0;
  const connectTimes: number[] = [];

  for (const ev of events) {
    switch (ev.event_type) {
      case "whatsapp_session_created":
        sessionsCreated += 1;
        break;
      case "whatsapp_session_connected": {
        sessionsConnected += 1;
        const ms = ev.metadata?.timeToConnectMs;
        if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) {
          connectTimes.push(ms);
        }
        break;
      }
      case "whatsapp_session_failed":
        sessionsDropped += 1;
        break;
      case "whatsapp_session_disconnected":
        if (ev.metadata?.unexpectedDrop === true) {
          sessionsDropped += 1;
        }
        break;
      case "whatsapp_qr_generated":
        qrGenerated += 1;
        break;
      case "whatsapp_qr_expired":
        qrExpired += 1;
        break;
      default:
        if (WEBHOOK_FAILURE_EVENT_TYPES.has(ev.event_type)) {
          webhookFailures += 1;
        }
        break;
    }
  }

  let avgTimeToConnectMs: number | null = null;
  let p95TimeToConnectMs: number | null = null;
  if (connectTimes.length > 0) {
    const sorted = [...connectTimes].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    avgTimeToConnectMs = Math.round(sum / sorted.length);
    const p95Idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
    p95TimeToConnectMs = Math.round(sorted[p95Idx]);
  }

  return {
    sessionsCreated,
    sessionsConnected,
    sessionsDropped,
    qrGenerated,
    qrExpired,
    webhookFailures,
    successRate: sessionsCreated > 0 ? Number((sessionsConnected / sessionsCreated).toFixed(4)) : 0,
    qrExpiredRate: qrGenerated > 0 ? Number((qrExpired / qrGenerated).toFixed(4)) : 0,
    avgTimeToConnectMs,
    p95TimeToConnectMs,
  };
}

export function __resetWhatsAppObservabilityForTests(): void {
  webhookFailureWindows.clear();
}
