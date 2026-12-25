/**
 * "Sự kiện nổi bật" on the home page: the FEATURED_LIMIT events on sale right now with the most tickets still
 * available — the ones a buyer can most easily get into. Ties go to the event that starts sooner.
 * "On sale": its sale has opened, hasn't closed, and the event hasn't ended.
 */
export const FEATURED_LIMIT = 5;

export interface FeaturedCandidate {
  id: string;
  startTime: Date;
  endTime: Date;
  opensAt: Date;
  /** Event-level end of sales (null = until the event). */
  salesEndTime: Date | null;
  /** Tickets a buyer can take right now: unsold tickets of visible tiers on sale, plus available seats. */
  ticketsLeft: number;
}

export function selectFeatured<T extends FeaturedCandidate>(events: T[], now: Date, limit: number = FEATURED_LIMIT): T[] {
  return events
    .filter((e) => e.endTime > now && e.opensAt <= now && !(e.salesEndTime && e.salesEndTime <= now) && e.ticketsLeft > 0)
    .sort((a, b) => b.ticketsLeft - a.ticketsLeft || a.startTime.getTime() - b.startTime.getTime())
    .slice(0, limit);
}
