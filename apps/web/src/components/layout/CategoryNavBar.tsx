import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { tr } from "../../i18n";

/**
 * Global secondary nav bar under the header, like Ticketbox's own — always
 * visible (Layout.tsx), not the same as the filter chips on EventsPage
 * (those are page-local and reflect the active filter; this is just quick
 * navigation into a category from anywhere on the site).
 */
/** Height of the sticky site header (Header.tsx: 68px + its 1px border) — a sticky bar sits right under it. */
const HEADER_HEIGHT = 69;

/**
 * `className` sets the spacing above the chips (the homepage leaves more room under its hero card).
 * `sticky`: the bar follows the page under the header once it scrolls up to it, on a frosted strip like the header's.
 */
export function CategoryNavBar({ className = "pt-4", sticky = false }: { className?: string; sticky?: boolean }) {
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });
  const { pathname, search } = useLocation();
  const sentinel = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // The spacer above the bar scrolls out from under the header exactly when the bar starts sticking.
  useEffect(() => {
    const el = sentinel.current;
    if (!sticky || !el) return;
    const io = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < HEADER_HEIGHT), {
      rootMargin: `-${HEADER_HEIGHT}px 0px 0px 0px`,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [sticky, categories]);

  if (!categories || categories.length === 0) return null;
  const active = pathname === "/events" ? new URLSearchParams(search).get("category") : null;

  const nav = (
    <nav className="flex items-center gap-2 overflow-x-auto py-1.5 text-sm font-semibold [scrollbar-width:none]">
      {[...categories].reverse().map((c) => {
        const isActive = active === c.slug;
        return (
          <Link
            key={c.id}
            to={`/events?category=${c.slug}`}
            className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 ring-1 ring-inset transition-colors ${
              isActive ? "bg-night-900 text-white ring-night-900" : "bg-white text-ink-700 ring-ink-200 hover:text-night-900 hover:ring-ink-400"
            }`}
          >
            {tr(c.name)}
          </Link>
        );
      })}
    </nav>
  );

  if (!sticky) return <div className={`container-page ${className}`}>{nav}</div>;
  return (
    <>
      <div ref={sentinel} className={className} aria-hidden />
      <div
        className={`sticky z-20 transition-[background-color,box-shadow] duration-200 ${
          stuck ? "border-b border-white/70 bg-white/70 py-1.5 shadow-[0_1px_12px_-6px_rgba(9,58,53,.25)] backdrop-blur-md" : "border-b border-transparent"
        }`}
        style={{ top: HEADER_HEIGHT }}
      >
        <div className="container-page">{nav}</div>
      </div>
    </>
  );
}
