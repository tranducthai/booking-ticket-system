import { tr } from "../../i18n";

/** The brand-coloured check shown after a verified artist's or organizer's name. */
export function VerifiedMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={`shrink-0 text-brand-500 ${className}`} aria-label={tr("Đã xác minh")} role="img">
      <circle cx="10" cy="10" r="10" fill="currentColor" />
      <path d="m6 10.2 2.6 2.6L14.2 7.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
