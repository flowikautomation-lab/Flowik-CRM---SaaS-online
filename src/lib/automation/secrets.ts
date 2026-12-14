import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const PREFIX = "v1";

function deriveAes256Key(masterKey?: string): Buffer {
  const raw = (masterKey ?? process.env.AUTOMATION_SECRETS_MASTER_KEY ?? "").trim();
  if (!raw || raw.length < 16) {
    throw new Error(
      "AUTOMATION_SECRETS_MASTER_KEY is missing or too short (minimum 16 characters required)."
    );
  }
  return createHash("sha256").update(raw, "utf8").digest();
}

/**
 * Encrypts a per-tenant integration secret using AES-256-GCM before storing in Supabase.
 */
export function encryptTenantSecret(plaintext: string, masterKey?: string): string {
  if (!plaintext) {
    throw new Error("Cannot encrypt an empty secret.");
  }
  const key = deriveAes256Key(masterKey);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts a per-tenant integration secret only in server-side memory at execution time.
 */
export function decryptTenantSecret(encryptedPayload: string, masterKey?: string): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Invalid encrypted secret format.");
  }

  const [, ivB64, tagB64, cipherB64] = parts;
  const key = deriveAes256Key(masterKey);
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const ciphertext = Buffer.from(cipherB64, "base64");

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Masks sensitive credentials for safe UI/audit display.
 */
export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (trimmed.length <= 8) {
    return "••••";
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}
