import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { EventItem } from "../api/types";
import { eventsApi } from "../api/events";
import { artistsApi } from "../api/artists";
import { organizersApi } from "../api/organizers";
import { CategoryNavBar } from "../components/layout/CategoryNavBar";
import { CategoryRow } from "../components/home/CategoryRow";
import { HOME_EVENTS_ANCHOR, HomeHero } from "../components/home/HomeHero";
import { FeaturedArtists } from "../components/home/FeaturedArtists";
import { FeaturedEvents } from "../components/home/FeaturedEvents";
import { Destinations } from "../components/home/Destinations";
import { FeaturedOrganizers } from "../components/home/FeaturedOrganizers";
import { SaleTabs } from "../components/home/SaleTabs";
import { notEndedFrom } from "../lib/notEnded";
import { tr } from "../i18n";

// Big enough pool for the hero and the per-category
// rows below to have something to work with, small enough to stay one request.
const HOME_POOL_LIMIT = 60;

// Order of the per-category rows on the homepage; a category not listed here goes after these.
const CATEGORY_ORDER = ["am-nhac", "the-thao", "hoi-thao-workshop", "tham-quan-trai-nghiem"];
const categoryRank = (slug: string) => {
  const i = CATEGORY_ORDER.indexOf(slug);
  return i === -1 ? CATEGORY_ORDER.length : i;
};

export function HomePage() {
  const { data, isLoading } = useQuery({
    queryKey: ["events", "home"],
    queryFn: () => eventsApi.search({ limit: HOME_POOL_LIMIT, endDateFrom: notEndedFrom() }),
  });
  const allEvents = useMemo(() => data?.data ?? [], [data]);

  const categoryRows = useMemo(() => {
    const byCategory = new Map<string, { name: string; slug: string; events: EventItem[] }>();
    for (const e of allEvents) {
      if (!e.category) continue;
      const entry = byCategory.get(e.category.id) ?? { name: e.category.name, slug: e.category.slug, events: [] };
      if (entry.events.length < 8) entry.events.push(e);
      byCategory.set(e.category.id, entry);
    }
    return [...byCategory.values()].sort((a, b) => categoryRank(a.slug) - categoryRank(b.slug));
  }, [allEvents]);

  const { data: artists } = useQuery({
    queryKey: ["artists", "featured"],
    queryFn: artistsApi.featured,
  });

  const { data: organizers } = useQuery({
    queryKey: ["organizers", "featured"],
    queryFn: () => organizersApi.list({ limit: 12 }),
  });

  return (
    <div>
      <HomeHero events={allEvents} />
      <CategoryNavBar className="pt-6" sticky />
      <div id={HOME_EVENTS_ANCHOR} className="scroll-mt-40" />
      <FeaturedEvents />
      {!isLoading && <FeaturedArtists artists={artists ?? []} />}
      <SaleTabs />

      {!isLoading && allEvents.length === 0 && (
        <p className="py-16 text-center text-ink-500">{tr("Chưa có sự kiện nào được công khai — hãy quay lại sau.")}</p>
      )}

      {!isLoading && (
        <>
          {categoryRows.map((row) => (
            <CategoryRow key={row.slug} name={row.name} slug={row.slug} events={row.events} />
          ))}
          <Destinations />
          <FeaturedOrganizers organizers={organizers?.data ?? []} />
        </>
      )}
    </div>
  );
}
