import crypto from "node:crypto";
import { getServerEnv } from "@/config/env";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKeyBuffer(): Buffer {
  const env = getServerEnv();
  const rawSecret = env.OTA_CREDENTIALS_ENCRYPTION_KEY ?? env.BETTER_AUTH_SECRET;
  return crypto.createHash("sha256").update(rawSecret, "utf8").digest();
}

/**
 * Encrypts an OTA / Channex API key using AES-256-GCM.
 * Format: `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 */
export function encryptOtaSecret(plaintext: string): string {
  const trimmed = plaintext.trim();
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Decrypts a stored `v1:...` AES-256-GCM secret. Returns null if malformed or unreadable.
 */
export function decryptOtaSecret(ciphertext: string | null | undefined): string | null {
  if (!ciphertext) return null;
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return null;

  try {
    const [, ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKeyBuffer();
    const iv = Buffer.from(ivB64, "base64");
    const authTag = Buffer.from(tagB64, "base64");
    const encrypted = Buffer.from(dataB64, "base64");

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

/**
 * Constant-time comparison for Channex webhook secret header / query token.
 */
export function verifyWebhookSecret(provided: string | null | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
