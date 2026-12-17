import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { EventStatus, Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { PromotionsService } from "../promotions/promotions.service";
import { RedisService } from "../redis/redis.service";
import { cityOf, RecItem, recommend } from "./recommender";
import { MIN_PRICE_INCLUDE, minPrice } from "../events/min-price";

const CANDIDATE_POOL = 300; // newest-starting upcoming events considered per request — plenty at this scale
const CACHE_TTL_SECONDS = 600; // recommendations drift slowly; a new favorite showing up 10 min late is fine

const EVENT_FOR_RECS = {
  category: true,
  ...MIN_PRICE_INCLUDE,
  lineup: { select: { artist: { select: { id: true, name: true } } } },
} satisfies Prisma.EventInclude;
type EventRow = Prisma.EventGetPayload<{ include: typeof EVENT_FOR_RECS }>;

/** minPrice() for ranking: 0 when every visible tier/zone is free (minPrice() reports that as null, same as "not priced yet"). */
function priceForRanking(e: EventRow): number | null {
  const p = minPrice(e);
  if (p !== null) return p;
  const visible = [...e.ticketTypes.filter((t) => !t.isHidden), ...(e.seatMap?.zones ?? [])];
  return visible.length > 0 ? 0 : null;
}

/**
 * Why an event was suggested — the strongest signal that actually applies. A code plus the
 * name it needs, so the web app words it in the buyer's language.
 */
export type RecReason =
  | { code: "artist"; artist: string }
  | { code: "collab" }
  | { code: "category"; category: string }
  | { code: "city" };

function toRecItem(e: EventRow): RecItem {
  return {
    id: e.id,
    title: e.title,
    description: e.description,
    categorySlug: e.category?.slug ?? null,
    organizerId: e.organizerId,
    artistIds: e.lineup.map((l) => l.artist.id),
    city: cityOf(e.venueAddress),
    minPrice: priceForRanking(e),
    startTime: e.startTime,
  };
}

/** GET /events/:id/recommendations — "Có thể bạn cũng thích" (see recommender.ts for the scoring). */
@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly promotions: PromotionsService,
  ) {}

  /** Badges go on after the cache (see EventsService.search). */
  async forEvent(eventId: string, limit: number) {
    return this.promotions.withBadges(await this.forEventCached(eventId, limit));
  }

  private async forEventCached(eventId: string, limit: number): Promise<Array<{ id: string } & Record<string, unknown>>> {
    // v2: reason became { code, … } (the web app words it) — old cached strings must not be served.
    const cacheKey = `recs:v2:${eventId}:${limit}`;
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached) return JSON.parse(cached);

    const anchorRow = await this.prisma.event.findUnique({ where: { id: eventId }, include: EVENT_FOR_RECS });
    if (!anchorRow) throw new NotFoundException("Event not found");

    const rows = await this.prisma.event.findMany({
      where: { status: EventStatus.PUBLISHED, isPublic: true, endTime: { gt: new Date() }, id: { not: eventId } },
      include: EVENT_FOR_RECS,
      orderBy: { startTime: "asc" },
      take: CANDIDATE_POOL,
    });

    const ids = [eventId, ...rows.map((r) => r.id)];
    const favorites = await this.prisma.eventFavorite.findMany({ where: { eventId: { in: ids } }, select: { eventId: true, userId: true } });
    const fans = new Map<string, Set<string>>();
    for (const f of favorites) {
      if (!fans.has(f.eventId)) fans.set(f.eventId, new Set());
      fans.get(f.eventId)!.add(f.userId);
    }

    const anchor = toRecItem(anchorRow);
    const ranked = recommend(anchor, rows.map(toRecItem), fans, { limit });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const anchorArtistIds = new Set(anchor.artistIds);

    const result = ranked.map(({ id, score, parts }) => {
      const e = byId.get(id)!;
      const sharedArtist = e.lineup.find((l) => anchorArtistIds.has(l.artist.id))?.artist.name;
      const reason: RecReason | null = sharedArtist
        ? { code: "artist", artist: sharedArtist }
        : parts.collab >= 0.2
          ? { code: "collab" }
          : parts.category && e.category
            ? { code: "category", category: e.category.name }
            : parts.city
              ? { code: "city" }
              : null;
      return {
        id: e.id,
        title: e.title,
        bannerUrl: e.bannerUrl,
        startTime: e.startTime,
        endTime: e.endTime,
        venueName: e.venueName,
        venueAddress: e.venueAddress,
        city: e.venueAddress.split(",").pop()!.trim(),
        category: e.category,
        minPrice: minPrice(e),
        score: Math.round(score * 1000) / 1000,
        reason,
      };
    });

    await this.redis.set(cacheKey, JSON.stringify(result), "EX", CACHE_TTL_SECONDS).catch((err) => {
      this.logger.warn(`Failed to cache recommendations for ${eventId}: ${(err as Error).message}`);
    });
    return result;
  }
}
