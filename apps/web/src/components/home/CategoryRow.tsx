import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { EventCard } from "../events/EventCard";
import { tr } from "../../i18n";
import { SectionTitle } from "../ui/SectionTitle";
import { ScrollRow } from "../ui/ScrollRow";

export function CategoryRow({ name, slug, events }: { name: string; slug: string; events: EventItem[] }) {
  if (events.length === 0) return null;

  return (
    <section className="container-page py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <SectionTitle>{tr(name)}</SectionTitle>
        <Link to={`/events?category=${slug}`} className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      {/* Arrows on the middle of the cards' picture (300px wide, 16:9 → 84px). */}
      <ScrollRow arrowTop="top-[84px]">
        {events.map((e) => (
          <div key={e.id} className="w-[80vw] shrink-0 snap-start sm:w-[300px]">
            <EventCard event={e} />
          </div>
        ))}
      </ScrollRow>
    </section>
  );
}
