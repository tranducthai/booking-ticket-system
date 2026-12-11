import { currentLang, setLang, type Lang } from "../../i18n";

const OPTIONS: Array<{ value: Lang; short: string; name: string }> = [
  { value: "vi", short: "VI", name: "Tiếng Việt" },
  { value: "en", short: "EN", name: "English" },
];

/**
 * VI | EN toggle for the buyers' site. Each option is labelled in its own language, so
 * it reads right whichever language the page is in. `tone="dark"` on the navy header/footer.
 */
export function LanguageSwitch({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const lang = currentLang();
  return (
    <div
      role="group"
      aria-label="Ngôn ngữ / Language"
      className={`flex shrink-0 rounded-full p-0.5 text-xs font-bold ${tone === "dark" ? "bg-white/10 ring-1 ring-inset ring-white/15" : "bg-ink-100"}`}
    >
      {OPTIONS.map((o) => {
        const active = o.value === lang;
        return (
          <button
            key={o.value}
            type="button"
            lang={o.value}
            title={o.name}
            aria-label={o.name}
            aria-pressed={active}
            onClick={() => !active && setLang(o.value)}
            className={`rounded-full px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 ${
              active
                ? tone === "dark"
                  ? "bg-white text-night-900"
                  : "bg-white text-ink-900 shadow-sm"
                : tone === "dark"
                  ? "text-white/70 hover:text-white"
                  : "text-ink-500 hover:text-ink-900"
            }`}
          >
            {o.short}
          </button>
        );
      })}
    </div>
  );
}
