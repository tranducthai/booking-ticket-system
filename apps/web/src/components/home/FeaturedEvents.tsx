import { useQuery } from "@tanstack/react-query";
import { useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { formatDateTime } from "../../lib/format";
import { tr } from "../../i18n";
import { SectionTitle } from "../ui/SectionTitle";
import { useAutoAdvance } from "../../hooks/useAutoAdvance";
import { RowArrow } from "../ui/ScrollRow";

/** Past this many pixels a mouse press is a drag, not a click on the banner. */
const DRAG_THRESHOLD = 6;

/**
 * "Sự kiện nổi bật": what can be bought now or very soon — per category the newest sale that still has tickets, then
 * the sale opening soonest (event-service featured.ts) — as cover banners with a "Mới mở bán" / "Mở bán …" tag; two
 * side by side (one on a phone), moved by dragging, swiping, the arrows or the dots, and by itself one banner every 5 s.
 */
export function FeaturedEvents() {
  const { data } = useQuery({ queryKey: ["events", "featured"], queryFn: eventsApi.featured, staleTime: 60_000 });
  const events = data ?? [];

  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);

  // Every 5 s it moves on by one banner, back to the first after the last; paused while hovered, focused,
  // dragged, in a background tab or with reduced motion (useAutoAdvance).
  const autoplay = useAutoAdvance(
    () => {
      const el = scroller.current;
      const first = el?.firstElementChild as HTMLElement | null;
      if (!el || !first) return;
      const end = el.scrollWidth - el.clientWidth;
      const next = el.scrollLeft >= end - 4 ? 0 : Math.min(end, el.scrollLeft + first.offsetWidth + 12); // 12 = gap-3
      el.scrollTo({ left: next, behavior: "smooth" });
    },
    { enabled: events.length > 1 && !dragging },
  );

  if (events.length === 0) return null;

  const measure = (el: HTMLDivElement) => {
    const count = Math.max(1, Math.ceil((el.scrollWidth - 4) / el.clientWidth));
    setPages(count);
    const end = el.scrollWidth - el.clientWidth;
    setPage(el.scrollLeft >= end - 4 ? count - 1 : Math.round(el.scrollLeft / el.clientWidth));
  };
  const goTo = (target: number) => {
    const el = scroller.current;
    if (el) el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" });
  };
  const count = Math.max(pages, Math.ceil(events.length / 2));
  const step = (by: number) => goTo((page + by + count) % count);

  // Touch screens swipe natively; this adds the same drag for a mouse.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !scroller.current) return;
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !scroller.current) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) < DRAG_THRESHOLD) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      scroller.current.setPointerCapture(e.pointerId);
    }
    scroller.current.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    if (drag.current?.moved) setDragging(false);
    // Kept until the click that follows the release has been swallowed (onClickCapture).
    setTimeout(() => (drag.current = null), 0);
  };

  return (
    <section className="container-page py-8">
      <div className="mb-5">
        <SectionTitle>{tr("Sự kiện nổi bật")}</SectionTitle>
      </div>
      <div className="group/featured relative" {...autoplay}>
        <div
          ref={(el) => {
            (scroller as { current: HTMLDivElement | null }).current = el;
          }}
          onScroll={(e) => measure(e.currentTarget)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => !dragging && (drag.current = null)}
          onClickCapture={(e) => {
            if (drag.current?.moved) e.preventDefault();
          }}
          className={`flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] ${dragging ? "cursor-grabbing select-none" : "snap-x snap-mandatory scroll-smooth"}`}
        >
          {events.map((event) => {
            const image = event.bannerUrl || event.posterUrl;
            return (
              <Link
                key={event.id}
                to={`/events/${event.id}`}
                draggable={false}
                aria-label={event.title}
                className="group relative aspect-video w-full shrink-0 snap-start overflow-hidden rounded-2xl bg-night-800 md:w-[calc(50%-0.375rem)]"
              >
                {image ? (
                  <img src={image} alt="" draggable={false} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none" />
                ) : null}
                {/* Title over the picture, on a dark fade so it stays readable whatever the banner looks like. */}
                <span
                  className={`absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-bold shadow-sm ${
                    event.featuredKind === "new" ? "bg-brand-600 text-white" : "bg-white/95 text-night-900"
                  }`}
                >
                  {event.featuredKind === "new" ? tr("Mới mở bán") : tr("Mở bán {{time}}", { time: formatDateTime(event.salesOpenAt) })}
                </span>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night-900/90 via-night-900/50 to-transparent px-5 pb-4 pt-16 text-white">
                  <span className="block text-sm font-semibold text-gold-400">{formatDateTime(event.startTime)}</span>
                  <span className="mt-1 line-clamp-2 block text-lg font-bold leading-snug sm:text-xl">{event.title}</span>
                  <span className="mt-0.5 block truncate text-sm text-white/70">{event.venueName}</span>
                </span>
              </Link>
            );
          })}
        </div>

        {events.length > 2 && (
          <>
            <RowArrow side="left" onClick={() => step(-1)} label={tr("Sự kiện trước")} />
            <RowArrow side="right" onClick={() => step(1)} label={tr("Sự kiện sau")} />
          </>
        )}
      </div>

      {events.length > 2 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" onClick={() => goTo(i)} aria-label={`Trang ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === page ? "w-5 bg-night-900" : "w-3 bg-ink-300"}`} />
          ))}
        </div>
      )}
    </section>
  );
}

