import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { readFileSync, writeFileSync } from "fs";

const ALGORITHM = "aes-256-gcm";
const KEY_HEX = process.env.FILE_ENCRYPTION_KEY ?? "";

function getKey(): Buffer {
  if (KEY_HEX.length === 64) return Buffer.from(KEY_HEX, "hex");
  // Fallback: derive 32 bytes from whatever key is present (dev only)
  const raw = KEY_HEX || "docassist-dev-key-not-for-production";
  const buf = Buffer.alloc(32, 0);
  Buffer.from(raw).copy(buf);
  return buf;
}

/**
 * Encrypts a file in-place, returns the IV as a hex string.
 * The encrypted layout: [16-byte IV][16-byte auth-tag][ciphertext]
 */
export function encryptFile(filePath: string): string {
  const key = getKey();
  const iv = randomBytes(16);
  const plain = readFileSync(filePath);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const enc1 = cipher.update(plain);
  const enc2 = cipher.final();
  const tag = cipher.getAuthTag();

  const out = Buffer.concat([iv, tag, enc1, enc2]);
  writeFileSync(filePath, out);
  return iv.toString("hex");
}

/**
 * Decrypts a file previously encrypted with `encryptFile`.
 * Returns the plaintext buffer.
 */
export function decryptFile(filePath: string, ivHex: string): Buffer {
  const key = getKey();
  const iv = Buffer.from(ivHex, "hex");
  const data = readFileSync(filePath);

  // Layout: [16 IV][16 tag][ciphertext]
  const tag = data.slice(16, 32);
  const ciphertext = data.slice(32);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  const dec1 = decipher.update(ciphertext);
  const dec2 = decipher.final();
  return Buffer.concat([dec1, dec2]);
}

/** True if FILE_ENCRYPTION_KEY is configured. */
export function encryptionEnabled(): boolean {
  return KEY_HEX.length > 0;
}
