import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "crypto";

/** Every encrypted value starts with this — what tells it apart from a not-yet-backfilled plaintext one. */
export const ENCRYPTED_PREFIX = "enc:v1:";

const IV_BYTES = 12; // GCM's standard nonce size
const DEV_SECRET = "ticketbox-dev-only-pii-key — set PII_ENCRYPTION_KEY outside local dev";

/**
 * Field-level encryption for the personal data user-service keeps at rest
 * (phone, CCCD, date of birth — see PII_FIELDS in pii.prisma-extension.ts).
 *
 * - Values: AES-256-GCM, a fresh random IV per value, stored as
 *   `enc:v1:<iv>.<ciphertext>.<tag>` (base64url). GCM's tag means a
 *   tampered value fails to decrypt instead of decrypting to garbage.
 * - Lookups: an encrypted column can't be searched or kept unique, so the
 *   phone also gets a "blind index" — HMAC-SHA256 of the normalized number
 *   under a separate key (User.phoneHash, @unique). Equal numbers give equal
 *   hashes; the hash alone doesn't give the number back without the key.
 *
 * Both keys are derived (HKDF-SHA256) from one secret, PII_ENCRYPTION_KEY.
 * Losing or changing that secret makes every stored value unreadable — it
 * must be backed up like the database itself, and never rotated by simply
 * editing the env var.
 */
export class PiiCipher {
  private readonly encKey: Buffer;
  private readonly indexKey: Buffer;

  constructor(secret: string) {
    const ikm = Buffer.from(secret, "utf8");
    this.encKey = Buffer.from(hkdfSync("sha256", ikm, Buffer.alloc(0), "ticketbox-pii-aes-256-gcm", 32));
    this.indexKey = Buffer.from(hkdfSync("sha256", ikm, Buffer.alloc(0), "ticketbox-pii-blind-index", 32));
  }

  /** PII_ENCRYPTION_KEY, or — outside production only — a fixed dev key so `pnpm start:dev` needs no setup. */
  static fromEnv(secret: string | undefined, production: boolean, warn: (msg: string) => void): PiiCipher {
    if (secret) return new PiiCipher(secret);
    if (production) throw new Error("PII_ENCRYPTION_KEY is not set — refusing to start user-service without it");
    warn("PII_ENCRYPTION_KEY not set — using a fixed dev-only key. Never run real data like this.");
    return new PiiCipher(DEV_SECRET);
  }

  isEncrypted(value: string): boolean {
    return value.startsWith(ENCRYPTED_PREFIX);
  }

  encrypt(plain: string): string {
    if (this.isEncrypted(plain)) return plain;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv("aes-256-gcm", this.encKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENCRYPTED_PREFIX}${iv.toString("base64url")}.${ciphertext.toString("base64url")}.${tag.toString("base64url")}`;
  }

  /** Plaintext passes through unchanged — rows written before encryption existed, until the backfill reaches them. */
  decrypt(value: string): string {
    if (!this.isEncrypted(value)) return value;
    const [iv, ciphertext, tag] = value.slice(ENCRYPTED_PREFIX.length).split(".");
    if (!iv || ciphertext === undefined || !tag) throw new Error("Malformed encrypted value");
    const decipher = createDecipheriv("aes-256-gcm", this.encKey, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  }

  /** Blind index of a phone number: same number (in any of the accepted spellings) → same hash. */
  phoneIndex(phone: string): string {
    return createHmac("sha256", this.indexKey).update(normalizePhone(phone)).digest("hex");
  }
}

/** "+84 912.345.678" / "0912 345 678" → "0912345678": how a number is compared for uniqueness. */
export function normalizePhone(phone: string): string {
  return phone.replace(/[\s.\-()]/g, "").replace(/^\+84/, "0");
}

/** A Date (from a DTO) or a date string → "YYYY-MM-DD", the plaintext form a date of birth is encrypted in. */
export function toIsoDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}
