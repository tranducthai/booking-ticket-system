import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { eventsApi } from "../../api/events";
import { EventCard } from "../events/EventCard";
import { tr } from "../../i18n";
import { ScrollRow } from "../ui/ScrollRow";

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
      {/* Two section titles side by side (same look as SectionTitle); the picked one has the bar and the dark text. */}
      <div role="tablist" className="mb-5 flex flex-wrap gap-x-8 gap-y-2">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPicked(t.value)}
              className="group text-left focus-visible:outline-none"
            >
              <span aria-hidden className={`block h-1 w-8 rounded-full transition-colors ${active ? "bg-ink-900" : "bg-transparent group-hover:bg-ink-300"}`} />
              <span
                className={`mt-2.5 block text-xl font-extrabold uppercase tracking-wide transition-colors group-focus-visible:underline ${
                  active ? "text-ink-900" : "text-ink-400 group-hover:text-ink-700"
                }`}
              >
                {tr(t.label)}
              </span>
            </button>
          );
        })}
      </div>

      {events.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-400">{tr(TABS.find((t) => t.value === tab)!.empty)}</p>
      ) : (
        // Same cards, same widths (and arrows) as the category rows below.
        <ScrollRow key={tab} arrowTop="top-[84px]">
          {events.map((e) => (
            <div key={e.id} className="w-[80vw] shrink-0 snap-start sm:w-[300px]">
              <EventCard event={e} />
            </div>
          ))}
        </ScrollRow>
      )}
    </section>
  );
}
