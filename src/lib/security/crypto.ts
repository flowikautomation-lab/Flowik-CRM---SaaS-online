import crypto from "crypto";

const ENVELOPE_PREFIX = "v1";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

interface KeyMaterial {
  kid: string;
  key: Buffer;
}

function deriveAesKey(raw: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  try {
    const b64 = Buffer.from(trimmed, "base64");
    if (b64.length === 32) {
      return b64;
    }
  } catch {
    // Fall back to SHA-256 derivation below
  }
  return crypto.createHash("sha256").update(trimmed, "utf8").digest();
}

function resolveKeyRing(): { active: KeyMaterial; previous?: KeyMaterial } {
  const activeSecret =
    process.env.FLOWIK_ENCRYPTION_MASTER_KEY ||
    process.env.AUTOMATION_SECRETS_MASTER_KEY ||
    (process.env.NODE_ENV === "test"
      ? "flowik-test-only-master-key-32-bytes-minimum"
      : undefined);

  if (!activeSecret || activeSecret.trim().length < 16) {
    throw new Error(
      "FLOWIK_ENCRYPTION_MASTER_KEY is not configured or shorter than 16 characters."
    );
  }

  const activeKid = process.env.FLOWIK_ENCRYPTION_KEY_ID || "k1";
  const previousSecret = process.env.FLOWIK_ENCRYPTION_MASTER_KEY_PREVIOUS;
  const previousKid = process.env.FLOWIK_ENCRYPTION_KEY_ID_PREVIOUS || "k0";

  return {
    active: { kid: activeKid, key: deriveAesKey(activeSecret) },
    previous:
      previousSecret && previousSecret.trim().length >= 16
        ? { kid: previousKid, key: deriveAesKey(previousSecret) }
        : undefined,
  };
}

/**
 * Envelope encryption (AES-256-GCM) with key-versioning (`kid`) for field-level PII/secrets.
 * Format: v1:<kid>:<iv_b64url>:<tag_b64url>:<ciphertext_b64url>
 */
export function encryptField(plaintext: string, aadContext?: string): string {
  const { active } = resolveKeyRing();
  const dataKey = crypto.randomBytes(32);
  const dataIv = crypto.randomBytes(IV_LENGTH);
  const wrapIv = crypto.randomBytes(IV_LENGTH);

  // Wrap data key under active KEK (true envelope encryption)
  const wrapCipher = crypto.createCipheriv("aes-256-gcm", active.key, wrapIv);
  wrapCipher.setAAD(Buffer.from(active.kid, "utf8"));
  const wrappedKey = Buffer.concat([wrapCipher.update(dataKey), wrapCipher.final()]);
  const wrapTag = wrapCipher.getAuthTag();

  // Encrypt payload with single-use DEK
  const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, dataIv);
  if (aadContext) {
    cipher.setAAD(Buffer.from(aadContext, "utf8"));
  }
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const dataTag = cipher.getAuthTag();

  return [
    ENVELOPE_PREFIX,
    active.kid,
    wrapIv.toString("base64url"),
    wrapTag.toString("base64url"),
    wrappedKey.toString("base64url"),
    dataIv.toString("base64url"),
    dataTag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptField(envelope: string, aadContext?: string): string {
  const parts = envelope.split(":");
  if (parts.length !== 8 || parts[0] !== ENVELOPE_PREFIX) {
    throw new Error("Invalid encrypted field envelope format.");
  }

  const [, kid, wrapIvB64, wrapTagB64, wrappedKeyB64, dataIvB64, dataTagB64, cipherB64] = parts;
  const ring = resolveKeyRing();

  const candidateKek =
    kid === ring.active.kid
      ? ring.active.key
      : ring.previous && kid === ring.previous.kid
        ? ring.previous.key
        : ring.active.key;

  const wrapIv = Buffer.from(wrapIvB64, "base64url");
  const wrapTag = Buffer.from(wrapTagB64, "base64url");
  const wrappedKey = Buffer.from(wrappedKeyB64, "base64url");
  const dataIv = Buffer.from(dataIvB64, "base64url");
  const dataTag = Buffer.from(dataTagB64, "base64url");
  const ciphertext = Buffer.from(cipherB64, "base64url");

  if (wrapTag.length !== AUTH_TAG_LENGTH || dataTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Corrupted authentication tag in encrypted envelope.");
  }

  const unwrap = crypto.createDecipheriv("aes-256-gcm", candidateKek, wrapIv);
  unwrap.setAAD(Buffer.from(kid, "utf8"));
  unwrap.setAuthTag(wrapTag);
  const dataKey = Buffer.concat([unwrap.update(wrappedKey), unwrap.final()]);

  const decipher = crypto.createDecipheriv("aes-256-gcm", dataKey, dataIv);
  if (aadContext) {
    decipher.setAAD(Buffer.from(aadContext, "utf8"));
  }
  decipher.setAuthTag(dataTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

/**
 * Re-encrypts an envelope using the active KEK without exposing ciphertext externally.
 */
export function reencryptField(envelope: string, aadContext?: string): string {
  const plaintext = decryptField(envelope, aadContext);
  return encryptField(plaintext, aadContext);
}

/**
 * Deterministic HMAC-SHA256 blind index for searching encrypted columns without storing plaintext.
 */
export function computeBlindIndex(value: string, scope = "global"): string {
  const secret =
    process.env.FLOWIK_BLIND_INDEX_SECRET ||
    process.env.FLOWIK_ENCRYPTION_MASTER_KEY ||
    (process.env.NODE_ENV === "test" ? "flowik-test-blind-index-secret" : undefined);

  if (!secret || secret.length < 16) {
    throw new Error("FLOWIK_BLIND_INDEX_SECRET is not configured.");
  }

  return crypto
    .createHmac("sha256", secret)
    .update(`${scope}:${value.trim().toLowerCase()}`, "utf8")
    .digest("hex");
}

/**
 * Generates a prefixed workspace API key. Only `hash` and `prefix` are persisted.
 */
export function generateWorkspaceApiKey(): {
  rawKey: string;
  prefix: string;
  hash: string;
} {
  const random = crypto.randomBytes(24).toString("base64url");
  const rawKey = `flwk_live_${random}`;
  const prefix = rawKey.slice(0, 16);
  const hash = hashApiKey(rawKey);
  return { rawKey, prefix, hash };
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey, "utf8").digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const SENSITIVE_KEY_PATTERN =
  /^(password|pass|secret|token|authorization|cookie|api_?key|access_?token|refresh_?token|service_role|private_key|signature)$/i;

/**
 * Recursively redacts tokens, secrets, and credential keys before logging.
 */
export function redactSecrets<T>(input: T): T {
  if (typeof input === "string") {
    return input
      .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1[REDACTED]")
      .replace(/\b(sk_live_|sk_test_|whsec_|flwk_live_|ghp_|xoxb-)[A-Za-z0-9_-]+/g, "$1[REDACTED]")
      .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+(@)/gi, "$1[REDACTED]$2") as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => redactSecrets(item)) as T;
  }

  if (input && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSecrets(v);
      }
    }
    return out as T;
  }

  return input;
}
