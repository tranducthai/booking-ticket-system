import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { EventCard } from "../events/EventCard";
import { tr } from "../../i18n";

export function CategoryRow({ name, slug, events }: { name: string; slug: string; events: EventItem[] }) {
  if (events.length === 0) return null;

  return (
    <section className="container-page py-8">
      {/* Heading: a short bar over the name in capitals (no per-category icon). */}
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <span aria-hidden className="block h-1 w-8 rounded-full bg-ink-900" />
          <h2 className="mt-2.5 text-xl font-extrabold uppercase tracking-wide text-ink-900">{tr(name)}</h2>
        </div>
        <Link to={`/events?category=${slug}`} className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      <div className="flex snap-x gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
        {events.map((e) => (
          <div key={e.id} className="w-[80vw] shrink-0 snap-start sm:w-[300px]">
            <EventCard event={e} />
          </div>
        ))}
      </div>
    </section>
  );
}
