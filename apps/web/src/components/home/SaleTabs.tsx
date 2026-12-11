import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { eventsApi } from "../../api/events";
import { EventCard } from "../events/EventCard";
import { tr } from "../../i18n";

type Tab = "upcoming" | "newest";

const TABS: Array<{ value: Tab; label: string; empty: string }> = [
  { value: "upcoming", label: "Sắp mở bán", empty: "Chưa có sự kiện nào sắp mở bán." },
  { value: "newest", label: "Mới mở bán", empty: "Chưa có sự kiện nào mới mở bán." },
];

/** "Sắp mở bán" (public, but no ticket category has reached its sale date) / "Mới mở bán" (opened most recently). */
export function SaleTabs() {
  const { data } = useQuery({ queryKey: ["events", "sale-tabs"], queryFn: eventsApi.saleTabs, staleTime: 60_000 });
  const [picked, setPicked] = useState<Tab | null>(null);
  if (!data || (data.upcoming.length === 0 && data.newest.length === 0)) return null;
  // Opens on "Sắp mở bán", unless there is nothing in it.
  const tab: Tab = picked ?? (data.upcoming.length > 0 ? "upcoming" : "newest");
  const events = data[tab];

  return (
    <section className="container-page py-8">
      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setPicked(t.value)}
            className={`rounded-full px-4 py-2 text-lg font-bold transition-colors ${
              tab === t.value ? "bg-night-900 text-white" : "text-ink-500 hover:bg-white hover:text-ink-900"
            }`}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>

      {events.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-400">{tr(TABS.find((t) => t.value === tab)!.empty)}</p>
      ) : (
        <div className="flex snap-x gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
          {/* Same cards, same widths as the category rows below. */}
          {events.map((e) => (
            <div key={e.id} className="w-[58vw] shrink-0 snap-start sm:w-[220px]">
              <EventCard event={e} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
