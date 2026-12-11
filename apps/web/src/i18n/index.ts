import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { AREA } from "../lib/area";
import en from "./en.json";

/**
 * Buyers' site in Vietnamese (default) or English.
 *
 * The Vietnamese text itself is the key, gettext-style: `tr("Đăng nhập")` shows
 * "Đăng nhập" in Vietnamese (no Vietnamese resource needed) and en.json's
 * "Đăng nhập" → "Log in" in English. A string missing from en.json falls back to
 * the Vietnamese, and `pnpm --filter @booking-ticket-system/web i18n:check` lists
 * every such gap. The organizer / admin / checker sites stay Vietnamese.
 *
 * `tr` is the plain i18next function, not the hook: changing language remounts the
 * app (main.tsx keys it on the language), so every render reads the new language.
 */
export type Lang = "vi" | "en";
export const LANGS: Lang[] = ["vi", "en"];
const STORAGE_KEY = "eventpass.lang";

function initialLang(): Lang {
  if (AREA !== "customer") return "vi";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch {
    /* storage blocked — fall through */
  }
  // First visit: Vietnamese unless the browser clearly prefers another language.
  const nav = typeof navigator !== "undefined" ? navigator.language.toLowerCase() : "vi";
  return nav.startsWith("vi") || !nav ? "vi" : "en";
}

void i18next.use(initReactI18next).init({
  lng: initialLang(),
  fallbackLng: false,
  resources: { en: { translation: en } },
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
  return i18next.language === "en" ? "en" : "vi";
}

/** Locale for Intl / toLocale*String. */
export function currentLocale(): string {
  return currentLang() === "en" ? "en-US" : "vi-VN";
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
