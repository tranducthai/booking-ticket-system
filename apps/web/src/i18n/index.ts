import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { AREA } from "../lib/area";
import en from "./en.json";
import ja from "./ja.json";
import ko from "./ko.json";
import zh from "./zh.json";

/**
 * Buyers' site in Vietnamese (default), English, Chinese, Japanese or Korean.
 *
 * The Vietnamese text itself is the key, gettext-style: `tr("Đăng nhập")` shows
 * "Đăng nhập" in Vietnamese (no Vietnamese resource needed) and en.json's
 * "Đăng nhập" → "Log in" in English. A string missing from en.json falls back to
 * the Vietnamese, and `pnpm --filter @booking-ticket-system/web i18n:check` lists
 * every such gap. zh / ja / ko have their own <lang>.json (same keys as en.json) and fall
 * back to English for any key they lack. The organizer / admin / checker sites stay Vietnamese.
 *
 * `tr` is the plain i18next function, not the hook: changing language remounts the
 * app (main.tsx keys it on the language), so every render reads the new language.
 */
export type Lang = "vi" | "en" | "zh" | "ja" | "ko";
export const LANGS: Lang[] = ["vi", "en", "zh", "ja", "ko"];
const LOCALES: Record<Lang, string> = { vi: "vi-VN", en: "en-US", zh: "zh-CN", ja: "ja-JP", ko: "ko-KR" };

function isLang(v: unknown): v is Lang {
  return LANGS.includes(v as Lang);
}
const STORAGE_KEY = "eventpass.lang";

function initialLang(): Lang {
  if (AREA !== "customer") return "vi";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage blocked — fall through */
  }
  // First visit: the browser's language if we have it, Vietnamese if unknown, otherwise English.
  const nav = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "vi";
  if (!nav) return "vi";
  return LANGS.find((l) => nav.startsWith(l)) ?? "en";
}

void i18next.use(initReactI18next).init({
  lng: initialLang(),
  // Vietnamese has no resource (the key is the text); zh/ja/ko fall back to English for a missing key.
  fallbackLng: { zh: ["en"], ja: ["en"], ko: ["en"], default: [] },
  resources: { en: { translation: en }, zh: { translation: zh }, ja: { translation: ja }, ko: { translation: ko } },
  // Keys are whole Vietnamese sentences: ":" and "." are part of the text, not separators.
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  interpolation: { escapeValue: false }, // React escapes
});
document.documentElement.lang = i18next.language;

export const i18n = i18next;

/** Named `tr`, not `t`: plenty of components already use `t` for a ticket or a timer. */
export function tr(key: string, options?: Record<string, unknown>): string {
  return i18next.t(key, options) as string;
}

export function currentLang(): Lang {
  return isLang(i18next.language) ? i18next.language : "vi";
}

/** Locale for Intl / toLocale*String. */
export function currentLocale(): string {
  return LOCALES[currentLang()];
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* not remembered across visits, still switches now */
  }
  void i18next.changeLanguage(lang);
  document.documentElement.lang = lang;
}
