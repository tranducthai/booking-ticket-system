import { useQueries, useQuery } from "@tanstack/react-query";
import { useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { eventsApi } from "../../api/events";
import type { EventItem } from "../../api/types";

/** Past this many pixels a mouse press is a drag, not a click on the banner. */
const DRAG_THRESHOLD = 6;

/**
 * "Sự kiện nổi bật": the 5 events with the most tickets bought in the last 10 days, as cover banners — two side by
 * side (one on a phone), moved by dragging, swiping, the arrows or the dots.
 */
export function FeaturedEvents() {
  const { data: popular } = useQuery({ queryKey: ["events", "popular"], queryFn: eventsApi.popular, staleTime: 60_000 });
  const queries = useQueries({
    queries: (popular?.eventIds ?? []).map((id) => ({ queryKey: ["event", id], queryFn: () => eventsApi.getById(id), staleTime: 5 * 60_000, retry: false })),
  });
  const events = queries.map((q) => q.data).filter((e): e is EventItem => !!e);

  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);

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
      <h2 className="mb-4 text-2xl">Sự kiện nổi bật</h2>
      <div className="group/featured relative">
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
                className="relative aspect-video w-full shrink-0 snap-start overflow-hidden rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 shadow-card md:w-[calc(50%-0.375rem)]"
              >
                {image ? (
                  <img src={image} alt={event.title} draggable={false} className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center p-6 text-center text-lg font-bold text-white">{event.title}</span>
                )}
                <span className="absolute bottom-4 left-4 rounded-md bg-white px-4 py-2 text-sm font-semibold text-ink-900 shadow">Xem chi tiết</span>
              </Link>
            );
          })}
        </div>

        {events.length > 2 && (
          <>
            <Arrow side="left" onClick={() => step(-1)} />
            <Arrow side="right" onClick={() => step(1)} />
          </>
        )}
      </div>

      {events.length > 2 && (
        <div className="mt-3 flex justify-center gap-1.5">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" onClick={() => goTo(i)} aria-label={`Trang ${i + 1}`} className={`h-1.5 rounded-full transition-all ${i === page ? "w-5 bg-brand-500" : "w-3 bg-ink-300"}`} />
          ))}
        </div>
      )}
    </section>
  );
}

function Arrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Sự kiện trước" : "Sự kiện sau"}
      className={`absolute top-1/2 flex h-11 w-9 -translate-y-1/2 items-center justify-center rounded-md bg-ink-900/50 text-2xl text-white opacity-80 transition hover:bg-ink-900/70 hover:opacity-100 ${
        side === "left" ? "left-0" : "right-0"
      }`}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}
