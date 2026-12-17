import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { formatDayMonth, formatVnd } from "../../lib/format";
import { tr, currentLocale } from "../../i18n";
import { PromoBadge } from "./PromoBadge";

export function EventCard({
  event,
  priceFrom,
  favorited,
  onToggleFavorite,
}: {
  event: EventItem;
  priceFrom?: string;
  /** Omit entirely (leave both undefined) to hide the heart button — used when the viewer isn't signed in. */
  favorited?: boolean;
  onToggleFavorite?: () => void;
}) {
  const { day, month } = formatDayMonth(event.startTime);
  const weekday = new Date(event.startTime).toLocaleDateString(
    currentLocale(),
    { weekday: "short" },
  );
  return (
    // The wrapper is the size container the notch mask measures against (56.25cqw = the 16:9 banner's height).
    <div className="h-full [container-type:inline-size]">
      <Link
        to={`/events/${event.id}`}
        style={TICKET_NOTCHES}
        className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100 transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-night-800">
          {/* Landscape card: the banner first, the poster only when there is no banner. */}
          {event.bannerUrl || event.posterUrl ? (
            <img
              src={event.bannerUrl || event.posterUrl!}
              alt={event.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center p-4 text-center">
              <span className="line-clamp-3 text-sm font-bold text-white/90">
                {event.title}
              </span>
            </div>
          )}
          {event.promotion && <PromoBadge badge={event.promotion} className="absolute left-3 top-3 px-2 py-1 text-xs shadow" />}
          {onToggleFavorite && (
            <button
              type="button"
              aria-label={favorited ? tr("Bỏ lưu sự kiện") : tr("Lưu sự kiện")}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggleFavorite();
              }}
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow transition-colors hover:bg-white"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4.5 w-4.5"
                fill={favorited ? "#E8462A" : "none"}
              >
                <path
                  d="M12 20s-7.5-4.6-9.7-9A5.4 5.4 0 0112 6.5 5.4 5.4 0 0121.7 11c-2.2 4.4-9.7 9-9.7 9Z"
                  stroke={favorited ? "#E8462A" : "currentColor"}
                  strokeWidth="1.8"
                  className={favorited ? "" : "text-ink-500"}
                />
              </svg>
            </button>
          )}
        </div>

        {/* Tear line between the poster and the stub; the notches at its ends are cut by TICKET_NOTCHES. */}
        <div aria-hidden className="relative h-0">
          <span className="absolute inset-x-3 top-0 border-t border-dashed border-ink-200" />
        </div>

        <div className="flex flex-1 gap-3 p-4">
          <div className="w-10 shrink-0 text-center">
            <div className="text-[11px] font-semibold leading-none text-ink-400">
              {weekday}
            </div>
            <div className="mt-1 text-2xl font-extrabold leading-none tabular-nums text-night-900">
              {day}
            </div>
            <div className="mt-1 whitespace-nowrap text-[11px] font-semibold leading-none text-brand-600">
              {month}
            </div>
          </div>
          <div className="min-w-0 flex-1 border-l border-ink-100 pl-3">
            {/* Always two lines tall, so the venue sits at the same height on every card of a row. */}
            <h3 className="line-clamp-2 min-h-[2.75em] text-[15px] font-bold leading-snug text-ink-900">
              {event.title}
            </h3>
            <p className="mt-1 flex min-w-0 items-center gap-1 text-xs text-ink-500">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-ink-400">
                <path fill="currentColor" d="M12 2a7.5 7.5 0 0 0-7.5 7.5c0 5.4 6.6 11.8 6.9 12.1a.85.85 0 0 0 1.2 0c.3-.3 6.9-6.7 6.9-12.1A7.5 7.5 0 0 0 12 2Zm0 10.25a2.75 2.75 0 1 1 0-5.5 2.75 2.75 0 0 1 0 5.5Z" />
              </svg>
              <span className="truncate">{event.venueName}</span>
            </p>
            {event.ticketMode !== "FREE_ENTRY" && priceFrom && (
              <p className="mt-2 text-sm font-bold text-night-900">
                {Number(priceFrom) === 0
                  ? tr("Miễn phí")
                  : tr("Từ {{v0}}", { v0: formatVnd(priceFrom) })}
              </p>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}

/**
 * A paper-ticket notch cut out of each side at the tear line, as real transparency (a mask), so
 * the page background — photo or plain — shows through. Browsers without container query units
 * ignore the mask and show the card without notches.
 */
const NOTCH =
  "radial-gradient(circle at {x} 56.25cqw, transparent 8px, #000 8.5px)";
const TICKET_NOTCHES: CSSProperties = {
  maskImage: `${NOTCH.replace("{x}", "0")}, ${NOTCH.replace("{x}", "100%")}`,
  WebkitMaskImage: `${NOTCH.replace("{x}", "0")}, ${NOTCH.replace("{x}", "100%")}`,
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
};

export function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100">
      <div className="aspect-video animate-pulse bg-ink-100" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-4/5 animate-pulse rounded bg-ink-100" />
        <div className="h-3 w-3/5 animate-pulse rounded bg-ink-100" />
      </div>
    </div>
  );
}
