import { useState, type ReactElement } from "react";
import { currentLang, setLang, type Lang } from "../../i18n";

type FlagProps = { className?: string };

function VnFlag({ className = "" }: FlagProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#DA251D" />
      <path d="M16 7.5l2.47 7.6h7.99l-6.46 4.7 2.47 7.6L16 22.7l-6.47 4.7 2.47-7.6-6.46-4.7h7.99z" fill="#FFFF00" />
    </svg>
  );
}

function GbFlag({ className = "" }: FlagProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <clipPath id="flag-gb-clip">
          <circle cx="16" cy="16" r="16" />
        </clipPath>
      </defs>
      <g clipPath="url(#flag-gb-clip)">
        <rect width="32" height="32" fill="#012169" />
        <path d="M0 0L32 32M32 0L0 32" stroke="#FFF" strokeWidth="6" />
        <path d="M0 0L32 32M32 0L0 32" stroke="#C8102E" strokeWidth="2.5" />
        <path d="M16 0V32M0 16H32" stroke="#FFF" strokeWidth="10" />
        <path d="M16 0V32M0 16H32" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

const STAR = "M0-1l.294.905h.951l-.769.559.294.905L0 1.81l-.77.559.294-.905-.769-.559h.951z";

function CnFlag({ className = "" }: FlagProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#EE1C25" />
      <path d={STAR} fill="#FFFF00" transform="translate(10 11) scale(4.2)" />
      {[
        [17, 6, 23],
        [20, 9, 45],
        [20, 13.5, 70],
        [17, 16.5, 20],
      ].map(([x, y, r]) => (
        <path key={`${x}-${y}`} d={STAR} fill="#FFFF00" transform={`translate(${x} ${y}) rotate(${r}) scale(1.4)`} />
      ))}
    </svg>
  );
}

function JpFlag({ className = "" }: FlagProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="15.5" fill="#FFF" stroke="#E5E7EB" />
      <circle cx="16" cy="16" r="7" fill="#BC002D" />
    </svg>
  );
}

/** Simplified Taegukgi: the taegeuk plus the four trigrams as short bars (solid / broken). */
function KrFlag({ className = "" }: FlagProps) {
  const trigram = (x: number, y: number, rot: number, broken: [boolean, boolean, boolean]) =>
    broken.map((b, i) => (
      <g key={`${x}-${y}-${i}`} transform={`translate(${x} ${y}) rotate(${rot}) translate(0 ${(i - 1) * 1.6})`}>
        {b ? (
          <>
            <rect x="-2.6" y="-0.5" width="2.2" height="1" fill="#000" />
            <rect x="0.4" y="-0.5" width="2.2" height="1" fill="#000" />
          </>
        ) : (
          <rect x="-2.6" y="-0.5" width="5.2" height="1" fill="#000" />
        )}
      </g>
    ));
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="15.5" fill="#FFF" stroke="#E5E7EB" />
      <g transform="rotate(33.7 16 16)">
        <path d="M10 16a6 6 0 0112 0z" fill="#CD2E3A" />
        <path d="M10 16a6 6 0 0012 0z" fill="#0047A0" />
        <circle cx="13" cy="16" r="3" fill="#CD2E3A" />
        <circle cx="19" cy="16" r="3" fill="#0047A0" />
      </g>
      {trigram(7.5, 9, -56.3, [false, false, false])}
      {trigram(24.5, 23, -56.3, [true, true, true])}
      {trigram(24.5, 9, 56.3, [true, false, true])}
      {trigram(7.5, 23, 56.3, [false, true, false])}
    </svg>
  );
}

/** Each option is labelled in its own language, so it reads right whichever language the page is in. */
const OPTIONS: Array<{ value: Lang; name: string; Flag: (p: FlagProps) => ReactElement }> = [
  { value: "vi", name: "Tiếng Việt", Flag: VnFlag },
  { value: "en", name: "English", Flag: GbFlag },
  { value: "zh", name: "中文", Flag: CnFlag },
  { value: "ja", name: "日本語", Flag: JpFlag },
  { value: "ko", name: "한국어", Flag: KrFlag },
];

/**
 * Language picker for the buyers' site: the current language's flag + a caret; the list of
 * languages drops down on click. `tone="dark"` on the navy header/footer; `placement="up"`
 * where the button sits at the bottom of the page (footer).
 */
export function LanguageSwitch({ tone = "dark", placement = "down" }: { tone?: "dark" | "light"; placement?: "down" | "up" }) {
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((o) => o.value === lang) ?? OPTIONS[0];

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Ngôn ngữ / Language: ${current.name}`}
        title={current.name}
        className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 ${
          tone === "dark" ? "text-white hover:bg-white/10" : "text-ink-700 hover:bg-ink-100"
        }`}
      >
        <current.Flag className="h-7 w-7 shrink-0" />
        <svg viewBox="0 0 12 12" className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="M1.5 3.5h9L6 9z" fill="currentColor" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Ngôn ngữ / Language"
          className={`absolute right-0 z-40 w-44 overflow-hidden rounded-xl border border-ink-100 bg-white py-1 text-left shadow-card ${
            placement === "up" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
          // Keep focus on the trigger while pressing an option, so its onBlur doesn't unmount the list mid-click.
          onMouseDown={(e) => e.preventDefault()}
        >
          {OPTIONS.map(({ value, name, Flag }) => {
            const active = value === lang;
            return (
              <li key={value}>
                <button
                  type="button"
                  role="option"
                  lang={value}
                  aria-selected={active}
                  onClick={() => {
                    setOpen(false);
                    if (!active) setLang(value);
                  }}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-sm hover:bg-ink-50 ${
                    active ? "font-semibold text-ink-900" : "text-ink-700"
                  }`}
                >
                  <Flag className="h-6 w-6 shrink-0" />
                  {name}
                  {active && (
                    <svg viewBox="0 0 16 16" className="ml-auto h-4 w-4 text-gold-500" aria-hidden>
                      <path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
