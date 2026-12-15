import { isURL, registerDecorator, ValidationOptions } from "class-validator";
/**
 * Input rules for account fields, shared by register / profile / partner
 * DTOs and mirrored in apps/web/src/lib/validation.ts (the server is the one
 * that counts — the web only shows the message earlier).
 */

/** Vietnamese mobile number after normalizePhone: 0 or +84, then a 3/5/7/8/9 carrier prefix and 8 digits. */
export const VN_PHONE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
export const VN_PHONE_MESSAGE = "Số điện thoại không hợp lệ";

/** A person's name: letters (any language, with diacritics), spaces and . ' - — no digits or symbols. */
export const PERSON_NAME = /^\p{L}[\p{L}\s.'-]*$/u;
export const PERSON_NAME_MESSAGE = "Họ tên chỉ gồm chữ cái và khoảng trắng";

/** 12-72 chars (bcrypt ignores bytes past 72), at least one uppercase letter and one digit. Only checked when a password is set — existing accounts still sign in. */
export const PASSWORD = /^(?=.*\p{Lu})(?=.*\d).{12,72}$/u;
export const PASSWORD_MESSAGE = "Mật khẩu ít nhất 12 ký tự, có chữ hoa và số";

/** class-transformer: "091 234.5678" -> "0912345678"; "" -> undefined so an emptied optional field isn't rejected. */
export const normalizePhone = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const cleaned = value.replace(/[\s.\-()]/g, "");
  return cleaned === "" ? undefined : cleaned;
};

/** class-transformer: trim and collapse inner whitespace. */
export const normalizeText = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : value);

/** A birth date: a real past day, no earlier than 1900. */
export const isBirthDate = (d: unknown) =>
  d instanceof Date && !Number.isNaN(d.getTime()) && d.getTime() < Date.now() && d.getUTCFullYear() >= 1900;
export const BIRTH_DATE_MESSAGE = "Ngày sinh không hợp lệ";

/**
 * An image URL: absolute http(s) (Supabase CDN, http://localhost:* in dev) or a path on this system's own
 * media store — `/event/media/files/...`. In production event-service stores uploads on the server's disk
 * and hands back that relative path on purpose, so the same image works on every site's origin
 * (infra/docker-compose.prod.yml MEDIA_LOCAL_BASE_URL); a plain @IsUrl refused it.
 */
export const MEDIA_PATH = /^\/event\/media\/files\/[A-Za-z0-9._\-/]+$/;

export function IsImageUrl(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isImageUrl",
      target: object.constructor,
      propertyName,
      options: { message: "Đường dẫn ảnh không hợp lệ", ...options },
      validator: {
        validate: (value: unknown) =>
          typeof value === "string" &&
          value.length <= 2048 &&
          ((MEDIA_PATH.test(value) && !value.includes("..")) || isURL(value, { require_tld: false, require_protocol: true, protocols: ["http", "https"] })),
      },
    });
}
