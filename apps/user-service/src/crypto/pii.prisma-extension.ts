import { Prisma } from "../generated/prisma";
import { PiiCipher, toIsoDate } from "./pii-cipher";

/**
 * The columns stored encrypted, per model. Email and full name stay plain on
 * purpose: login, OAuth linking, password reset and admin search look users
 * up by them, and the name is shown on every page and email.
 */
export const PII_FIELDS: Readonly<Record<string, readonly string[]>> = {
  User: ["phone", "nationalId", "dateOfBirth"],
  SignupRequest: ["phone", "nationalId", "dateOfBirth"],
  PartnerInvite: ["phone"],
};

/** Models whose phone also gets the HMAC blind index (User.phoneHash, @unique) — the uniqueness/lookup key. */
const PHONE_INDEXED = new Set(["User"]);
const READ_KEYS = new Set(["phone", "nationalId", "dateOfBirth"]);
/** JSON columns: free-form payloads, not model fields — never rewritten on read. */
const SKIP_KEYS = new Set(["metadata"]);
const WRITE_OPS = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert"]);

/**
 * Encrypts PII_FIELDS on every write and decrypts them on every read, for
 * the whole client — so no service method can forget to, and the rest of
 * user-service keeps reading/writing plain values.
 *
 * - Writes: `data` (and upsert's `create`/`update`) is rewritten in place;
 *   a phone write also sets `phoneHash`. A date of birth is stored as the
 *   encrypted "YYYY-MM-DD".
 * - Reads: any `phone` / `nationalId` / `dateOfBirth` string anywhere in the
 *   result (nested includes too) is decrypted; a date of birth comes back as
 *   "YYYY-MM-DDT00:00:00.000Z" — the exact JSON the API returned when the
 *   column was a DATE.
 * - `where` is NOT rewritten: filtering on an encrypted column can't match.
 *   Look a phone up by `phoneHash: cipher.phoneIndex(phone)` instead.
 */
export function piiExtension(cipher: PiiCipher) {
  return Prisma.defineExtension({
    name: "pii-encryption",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const fields = PII_FIELDS[model];
          if (fields && WRITE_OPS.has(operation)) encryptArgs(args, fields, PHONE_INDEXED.has(model), cipher);
          return decryptResult(await query(args), cipher);
        },
      },
    },
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function encryptArgs(args: unknown, fields: readonly string[], phoneIndexed: boolean, cipher: PiiCipher): void {
  if (!isPlainObject(args)) return;
  for (const key of ["data", "create", "update"]) {
    const data = args[key];
    if (Array.isArray(data)) data.forEach((row) => isPlainObject(row) && encryptData(row, fields, phoneIndexed, cipher));
    else if (isPlainObject(data)) encryptData(data, fields, phoneIndexed, cipher);
  }
}

function encryptData(data: Record<string, unknown>, fields: readonly string[], phoneIndexed: boolean, cipher: PiiCipher): void {
  for (const field of fields) {
    if (!(field in data)) continue;
    let value = data[field];
    if (isPlainObject(value) && "set" in value) value = value.set; // update's `{ set: x }` form
    if (value === undefined) continue;

    if (value === null) {
      data[field] = null;
      if (field === "phone" && phoneIndexed) data.phoneHash = null;
      continue;
    }

    // decrypt() first: a value read back from the DB (already plaintext here) or, defensively, still encrypted.
    const raw = value instanceof Date ? value : cipher.decrypt(String(value));
    const plain = field === "dateOfBirth" ? toIsoDate(raw) : String(raw);
    data[field] = cipher.encrypt(plain);
    if (field === "phone" && phoneIndexed) data.phoneHash = cipher.phoneIndex(plain);
  }
}

function decryptResult<T>(value: T, cipher: PiiCipher): T {
  if (Array.isArray(value)) {
    value.forEach((item) => decryptResult(item, cipher));
    return value;
  }
  if (!isPlainObject(value)) return value;
  // Rewritten in place: Prisma hands back fresh objects, nothing else holds them yet.
  const row: Record<string, unknown> = value;
  for (const [key, field] of Object.entries(row)) {
    if (SKIP_KEYS.has(key)) continue;
    if (READ_KEYS.has(key) && typeof field === "string") {
      const plain = cipher.decrypt(field);
      row[key] = key === "dateOfBirth" ? `${plain.slice(0, 10)}T00:00:00.000Z` : plain;
    } else if (field !== null && typeof field === "object") {
      decryptResult(field, cipher);
    }
  }
  return value;
}
