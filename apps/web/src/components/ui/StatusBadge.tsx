import clsx from "clsx";

const TONES = {
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-600",
  brand: "bg-brand-50 text-brand-600",
  neutral: "bg-ink-100 text-ink-600",
  gold: "bg-gold-400/20 text-amber-800",
} as const;

/** Inside the circle: a tick (done), an "i" (in progress), nothing over a dashed ring (stopped), a dot (the rest). */
function Icon({ tone }: { tone: keyof typeof TONES }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0" aria-hidden>
      <circle cx="8" cy="8" r="6.2" strokeDasharray={tone === "danger" ? "2.6 2.2" : undefined} />
      {tone === "success" && <path d="m5.3 8.2 1.9 1.9 3.6-3.8" />}
      {(tone === "warning" || tone === "gold") && <path d="M8 7.3v3.6M8 5.1v.1" />}
      {(tone === "neutral" || tone === "brand") && <circle cx="8" cy="8" r="1.4" fill="currentColor" />}
    </svg>
  );
}

/** The status cell of a data table: an icon and a word on a soft background. */
export function StatusBadge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium", TONES[tone])}>
      <Icon tone={tone} />
      {children}
    </span>
  );
}
