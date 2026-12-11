import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { formatDayMonth, formatVnd } from "../../lib/format";
import { tr, currentLocale } from "../../i18n";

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
  const weekday = new Date(event.startTime).toLocaleDateString(currentLocale(), { weekday: "short" });
  return (
    <Link
      to={`/events/${event.id}`}
      className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100 transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-night-800">
        {event.posterUrl || event.bannerUrl ? (
          <img
            src={event.posterUrl || event.bannerUrl!}
            alt={event.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center">
            <span className="line-clamp-4 text-sm font-bold text-white/90">{event.title}</span>
          </div>
        )}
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
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill={favorited ? "#E8462A" : "none"}>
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

      {/* Tear line between the poster and the stub: dashed rule with a notch cut out of each edge, like a paper ticket. */}
      <div aria-hidden className="relative h-0">
        <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-ink-50 ring-1 ring-inset ring-ink-100 [clip-path:inset(0_0_0_50%)]" />
        <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-ink-50 ring-1 ring-inset ring-ink-100 [clip-path:inset(0_50%_0_0)]" />
        <span className="absolute inset-x-3 top-0 border-t border-dashed border-ink-200" />
      </div>

      <div className="flex flex-1 gap-3 p-4">
        <div className="w-10 shrink-0 text-center">
          <div className="text-[11px] font-semibold leading-none text-ink-400">{weekday}</div>
          <div className="mt-1 text-2xl font-extrabold leading-none tabular-nums text-night-900">{day}</div>
          <div className="mt-1 whitespace-nowrap text-[11px] font-semibold leading-none text-brand-600">{month}</div>
        </div>
        <div className="min-w-0 flex-1 border-l border-ink-100 pl-3">
          <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-ink-900">{event.title}</h3>
          <p className="mt-1 truncate text-xs text-ink-500">{event.venueName}</p>
          {event.ticketMode !== "FREE_ENTRY" && priceFrom && (
            <p className="mt-2 text-sm font-bold text-night-900">{Number(priceFrom) === 0 ? tr("Miễn phí") : tr("Từ {{v0}}", { v0: formatVnd(priceFrom) })}</p>
          )}
        </div>
      </div>
    </Link>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-ink-100">
      <div className="aspect-[4/5] animate-pulse bg-ink-100" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-4/5 animate-pulse rounded bg-ink-100" />
        <div className="h-3 w-3/5 animate-pulse rounded bg-ink-100" />
      </div>
    </div>
  );
}
