/**
 * "Sự kiện nổi bật" on the home page: what a buyer can act on now or very soon — not the best sellers
 * (those are often sold out). Per category, in FEATURED_CATEGORIES order:
 *  1. "new":      the event whose tickets went on sale most recently and still has some left;
 *  2. "upcoming": the event whose sale opens soonest.
 * All the "new" picks come first, then the "upcoming" ones, at most FEATURED_LIMIT in all. An event never appears twice.
 */
export const FEATURED_CATEGORIES = ["am-nhac", "the-thao", "san-khau-nghe-thuat", "hoi-thao-workshop"] as const;

/** How many banners the home page shows (one per category on sale, then the soonest opening ones). */
export const FEATURED_LIMIT = 5;

export interface FeaturedCandidate {
  id: string;
  categorySlug: string | null;
  opensAt: Date;
  /** Event-level end of sales (null = until the event). */
  salesEndTime: Date | null;
  endTime: Date;
  hasTicketsLeft: boolean;
}

export type FeaturedKind = "new" | "upcoming";

export function selectFeatured<T extends FeaturedCandidate>(
  events: T[],
  now: Date,
  categories: readonly string[] = FEATURED_CATEGORIES,
  limit: number = FEATURED_LIMIT,
) {
  const live = events.filter((e) => e.endTime > now && e.hasTicketsLeft && !(e.salesEndTime && e.salesEndTime <= now));
  const picked = new Set<string>();
  const out: Array<{ event: T; kind: FeaturedKind }> = [];

  const pick = (kind: FeaturedKind, pool: T[], better: (a: T, b: T) => number) => {
    for (const slug of categories) {
      const best = pool.filter((e) => e.categorySlug === slug && !picked.has(e.id)).sort(better)[0];
      if (best) {
        picked.add(best.id);
        out.push({ event: best, kind });
      }
    }
  };
  pick("new", live.filter((e) => e.opensAt <= now), (a, b) => b.opensAt.getTime() - a.opensAt.getTime());
  pick("upcoming", live.filter((e) => e.opensAt > now), (a, b) => a.opensAt.getTime() - b.opensAt.getTime());
  return out.slice(0, limit);
}
