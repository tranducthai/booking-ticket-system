import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { tr } from "../../i18n";

/**
 * Global secondary nav bar under the header, like Ticketbox's own — always
 * visible (Layout.tsx), not the same as the filter chips on EventsPage
 * (those are page-local and reflect the active filter; this is just quick
 * navigation into a category from anywhere on the site).
 */
/** `className` sets the spacing above the chips (the homepage leaves more room under its hero card). */
export function CategoryNavBar({ className = "pt-4" }: { className?: string }) {
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });
  const { pathname, search } = useLocation();
  if (!categories || categories.length === 0) return null;
  const active = pathname === "/events" ? new URLSearchParams(search).get("category") : null;

  return (
    <div className={`container-page ${className}`}>
      <nav className="flex items-center gap-2 overflow-x-auto py-1.5 text-sm font-semibold [scrollbar-width:none]">
        {[...categories].reverse().map((c) => {
          const isActive = active === c.slug;
          return (
            <Link
              key={c.id}
              to={`/events?category=${c.slug}`}
              className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 ring-1 ring-inset transition-colors ${
                isActive
                  ? "bg-night-900 text-white ring-night-900"
                  : "bg-white text-ink-700 ring-ink-200 hover:text-night-900 hover:ring-ink-400"
              }`}
            >
              {tr(c.name)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
