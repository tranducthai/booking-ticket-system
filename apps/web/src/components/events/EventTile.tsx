import { Link } from "react-router-dom";
import { formatVnd } from "../../lib/format";
import { tr, currentLang, currentLocale } from "../../i18n";
import type { PromotionBadge } from "../../api/types";
import { PromoBadge } from "./PromoBadge";

export interface EventTileData {
  id: string;
  title: string;
  bannerUrl: string | null;
  startTime: string;
  /** Lowest ticket price; null hides the price line. */
  minPrice: number | null;
  /** Shown before the date, e.g. "Hồ Chí Minh". */
  place: string | null;
  /** Small grey line under the date (e.g. a recommendation's reason). */
  note?: string | null;
  /** Admin promotion in force (the sale tag). */
  promotion?: PromotionBadge | null;
}

/** Banner card — "Có thể bạn cũng thích" and the event page's "Sự kiện khác của ban tổ chức". */
export function EventTile({ event: e }: { event: EventTileData }) {
  const d = new Date(e.startTime);
  return (
    <Link to={`/events/${e.id}`} className="group block">
      <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-gradient-to-br from-ink-700 to-ink-900">
        {e.promotion && <PromoBadge badge={e.promotion} className="absolute left-2 top-2 z-10 px-2 py-1 text-xs shadow" />}
        {e.bannerUrl ? (
          <img src={e.bannerUrl} alt={e.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center p-3 text-center text-sm font-bold text-white/80">{e.title}</div>
        )}
      </div>
      <p className="mt-2.5 line-clamp-2 text-sm font-bold text-ink-900 group-hover:text-brand-600">{e.title}</p>
      {e.minPrice != null && <p className="mt-1 text-sm font-extrabold text-emerald-600">{e.minPrice === 0 ? tr("Miễn phí") : tr("Từ {{v0}}", { v0: formatVnd(e.minPrice) })}</p>}
      <p className="mt-0.5 flex items-center gap-1 text-xs text-ink-500">
        <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5 shrink-0">
          <path d="M12 21s7-6.5 7-11.5A7 7 0 105 9.5C5 14.5 12 21 12 21Z" stroke="currentColor" strokeWidth="1.8" />
        </svg>
        {e.place ? `${e.place} • ` : ""}
        {currentLang() !== "vi" ? d.toLocaleDateString(currentLocale(), { day: "numeric", month: "short" }) : `${d.getDate()} Th ${d.getMonth() + 1}`}
      </p>
      {e.note && <p className="mt-1 text-[11px] font-semibold text-ink-400">{e.note}</p>}
    </Link>
  );
}
