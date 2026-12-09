import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { eventsApi } from "../../api/events";
import { EventCard } from "../events/EventCard";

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
            className={`rounded-full border px-4 py-1.5 text-base font-bold transition-colors ${
              tab === t.value ? "border-brand-500 bg-brand-500 text-white" : "border-ink-300 bg-white text-ink-600 hover:border-brand-400 hover:text-brand-600"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {events.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-400">{TABS.find((t) => t.value === tab)!.empty}</p>
      ) : (
        <div className="flex snap-x gap-4 overflow-x-auto pb-2 [scrollbar-width:none]">
          {/* Same cards, same widths as the category rows below. */}
          {events.map((e) => (
            <div key={e.id} className="relative w-[45vw] shrink-0 snap-start sm:w-[220px]">
              <EventCard event={e} />
              {tab === "upcoming" && (
                <span className="pointer-events-none absolute right-2 top-2 whitespace-nowrap rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold uppercase text-white shadow-lg">
                  Sắp mở bán
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
