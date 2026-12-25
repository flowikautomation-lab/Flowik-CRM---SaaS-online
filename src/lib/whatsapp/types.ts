import crypto from "crypto";

export const WHATSAPP_SESSION_STATUSES = [
  "pending",
  "scan_qr",
  "connecting",
  "connected",
  "failed",
  "disconnected",
] as const;

export type WhatsAppSessionStatus = (typeof WHATSAPP_SESSION_STATUSES)[number];
export type LegacySessaoStatus = "STOPPED" | "STARTING" | "SCAN_QR_CODE" | "WORKING" | "FAILED";

export const ACTIVE_WHATSAPP_STATUSES: readonly WhatsAppSessionStatus[] = [
  "pending",
  "scan_qr",
  "connecting",
  "connected",
];

export const CURRENT_RISK_ACK_VERSION = "2026-12-19.v1";

export const RISK_ACK_STATEMENT =
  "Entendo que a conexão por QR code não é oficial do WhatsApp/Meta e pode levar à restrição ou ao bloqueio do número. Vou usar um número dedicado e só enviar mensagens a quem me procurou ou autorizou.";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
} as const;

/**
 * Internal DB row shape. NEVER serialize directly to HTTP responses because
 * it contains `waha_session_name` (and potentially legacy columns).
 */
export interface WhatsAppSessionRecord {
  id: string;
  workspace_id: string | null;
  tenant_id: string;
  user_id?: string | null;
  display_name?: string | null;
  assigned_team_id?: string | null;
  assigned_user_id?: string | null;
  created_by_user_id?: string | null;
  waha_session_name: string;
  connection_status: WhatsAppSessionStatus;
  phone_last4: string | null;
  connected_at: string | null;
  last_seen_at: string | null;
  risk_ack_version: string | null;
  risk_ack_by: string | null;
  risk_ack_at: string | null;
  created_at: string;
}

/**
 * Strictly allowlisted DTO returned to authenticated owner/admin browsers.
 * Never includes WAHA URLs, API keys, session names, or full phone numbers.
 */
export interface SafeWhatsAppSessionDTO {
  id: string;
  displayName: string | null;
  assignedTeamId: string | null;
  assignedTeamName?: string | null;
  assignedUserId: string | null;
  assignedUserName?: string | null;
  createdByUserId?: string | null;
  status: WhatsAppSessionStatus;
  phoneMasked: string | null;
  phoneLast4: string | null;
  connectedAt: string | null;
  lastSeenAt: string | null;
  riskAckVersion: string | null;
  riskAckAt: string | null;
  createdAt: string;
}

export function formatMaskedPhone(last4: string | null | undefined): string | null {
  if (!last4 || !/^[0-9]{4}$/.test(last4)) return null;
  return `+55 ** *****-${last4}`;
}

export function extractPhoneLast4(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const cleaned = String(raw).replace(/@.*$/, "").replace(/\D/g, "");
  if (cleaned.length < 4) return null;
  return cleaned.slice(-4);
}

export function toSafeWhatsAppSessionDTO(
  row: WhatsAppSessionRecord,
  extra?: { assignedTeamName?: string | null; assignedUserName?: string | null }
): SafeWhatsAppSessionDTO {
  const safeLast4 =
    row.phone_last4 && /^[0-9]{4}$/.test(row.phone_last4) ? row.phone_last4 : null;
  return {
    id: row.id,
    displayName: row.display_name ?? null,
    assignedTeamId: row.assigned_team_id ?? null,
    assignedTeamName: extra?.assignedTeamName ?? null,
    assignedUserId: row.assigned_user_id ?? null,
    assignedUserName: extra?.assignedUserName ?? null,
    createdByUserId: row.created_by_user_id ?? row.user_id ?? null,
    status: row.connection_status,
    phoneMasked: formatMaskedPhone(safeLast4),
    phoneLast4: safeLast4,
    connectedAt: row.connected_at ?? null,
    lastSeenAt: row.last_seen_at ?? null,
    riskAckVersion: row.risk_ack_version ?? null,
    riskAckAt: row.risk_ack_at ?? null,
    createdAt: row.created_at,
  };
}

export function generateManagedSessionName(): string {
  return `ws_${crypto.randomUUID().replace(/-/g, "")}`;
}

export function mapWahaStatusToManagedStatus(raw: unknown): WhatsAppSessionStatus {
  const normalized = String(raw ?? "").trim().toUpperCase();
  switch (normalized) {
    case "WORKING":
    case "CONNECTED":
      return "connected";
    case "SCAN_QR_CODE":
    case "SCAN_QR":
    case "QR":
      return "scan_qr";
    case "STARTING":
    case "CONNECTING":
    case "AUTHENTICATED":
    case "OPENING":
      return "connecting";
    case "PENDING":
      return "pending";
    case "FAILED":
    case "ERROR":
    case "CRASHED":
      return "failed";
    case "STOPPED":
    case "DISCONNECTED":
    case "LOGGED_OUT":
    case "LOGOUT":
    default:
      return "disconnected";
  }
}

export function mapManagedStatusToLegacyEnum(status: WhatsAppSessionStatus): LegacySessaoStatus {
  switch (status) {
    case "connected":
      return "WORKING";
    case "scan_qr":
      return "SCAN_QR_CODE";
    case "pending":
    case "connecting":
      return "STARTING";
    case "failed":
      return "FAILED";
    case "disconnected":
    default:
      return "STOPPED";
  }
}

export function isActiveWhatsAppStatus(status: WhatsAppSessionStatus): boolean {
  return ACTIVE_WHATSAPP_STATUSES.includes(status);
}

/**
 * Resolves the canonical outbound WAHA chatId so WhatsApp GOWS delivers messages reliably
 * even when inbound webhooks arrived with an @lid identifier.
 */
export function resolveWahaOutboundChatId(
  chatId?: string | null,
  telefone?: string | null
): string {
  const cleanChatId = String(chatId ?? "").trim();
  if (cleanChatId.endsWith("@g.us")) {
    return cleanChatId;
  }

  const digits = String(telefone ?? "").replace(/\D/g, "");
  if ((!cleanChatId || cleanChatId.endsWith("@lid")) && digits.length >= 8) {
    return `${digits}@c.us`;
  }

  if (cleanChatId.endsWith("@s.whatsapp.net") || cleanChatId.endsWith("@c.us")) {
    const jidDigits = cleanChatId.split("@")[0].split(":")[0].replace(/\D/g, "");
    if (jidDigits.length >= 8) {
      return `${jidDigits}@c.us`;
    }
  }

  if (digits.length >= 8) {
    return `${digits}@c.us`;
  }

  return cleanChatId;
}
