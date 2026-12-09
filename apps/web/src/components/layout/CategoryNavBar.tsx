import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router-dom";
import { eventsApi } from "../../api/events";

/**
 * Global secondary nav bar under the header, like Ticketbox's own — always
 * visible (Layout.tsx), not the same as the filter chips on EventsPage
 * (those are page-local and reflect the active filter; this is just quick
 * navigation into a category from anywhere on the site).
 */
export function CategoryNavBar() {
  const { data: categories } = useQuery({ queryKey: ["categories"], queryFn: eventsApi.categories });
  const { pathname, search } = useLocation();
  if (!categories || categories.length === 0) return null;
  const active = pathname === "/events" ? new URLSearchParams(search).get("category") : null;

  return (
    <div className="container-page pt-4">
      <nav className="flex items-center gap-3 overflow-x-auto px-1 py-1.5 text-sm font-semibold">
        {[...categories].reverse().map((c) => {
          const isActive = active === c.slug;
          return (
            <Link
              key={c.id}
              to={`/events?category=${c.slug}`}
              className={`shrink-0 whitespace-nowrap rounded-2xl px-5 py-2.5 shadow-card ring-1 transition-all hover:-translate-y-0.5 ${
                isActive
                  ? "bg-brand-500 text-white ring-brand-500"
                  : "bg-white/90 text-ink-700 ring-ink-100 backdrop-blur-md hover:text-brand-600 hover:ring-brand-200"
              }`}
            >
              {c.name}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
