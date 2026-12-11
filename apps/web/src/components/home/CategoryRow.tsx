import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { EventCard } from "../events/EventCard";
import { CategoryIcon } from "./CategoryIcon";
import { tr } from "../../i18n";

export function CategoryRow({ name, slug, events }: { name: string; slug: string; events: EventItem[] }) {
  if (events.length === 0) return null;

  return (
    <section className="container-page py-8">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="flex items-center gap-3 text-2xl">
          <CategoryIcon slug={slug} />
          {tr(name)}
        </h2>
        <Link to={`/events?category=${slug}`} className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      <div className="flex snap-x gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
        {events.map((e) => (
          <div key={e.id} className="w-[58vw] shrink-0 snap-start sm:w-[220px]">
            <EventCard event={e} />
          </div>
        ))}
      </div>
    </section>
  );
}
