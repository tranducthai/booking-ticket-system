import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  EventApprovedPayload,
  EventCanceledPayload,
  EventPostponedPayload,
  EventRejectedPayload,
  EXCHANGES,
  ROUTING_KEYS,
} from "@booking-ticket-system/event-contracts";
import { EventStatus, Prisma, SeatStatus } from "../generated/prisma";
import { Role } from "../auth/role";
import { eventCacheKey, searchCacheKey, seatMapLayoutKey, seatMapStateKey } from "../common/redis-keys";
import { SingleFlight } from "../common/single-flight";
import { prefixTsQuery, searchWords, TYPO_SIMILARITY, useTrigram } from "../search/search-text";
import { PrismaService } from "../prisma/prisma.service";
import { PromotionsService } from "../promotions/promotions.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { RedisService } from "../redis/redis.service";
import { CreateEventDto } from "./dto/create-event.dto";
import { CancelEventDto, PostponeEventDto, RejectCancelRequestDto, RequestCancelEventDto } from "./dto/event-lifecycle.dto";
import { RejectEventDto } from "./dto/reject-event.dto";
import { SearchEventsDto } from "./dto/search-events.dto";
import { UpdateEventDto } from "./dto/update-event.dto";
import { EventPrivateInfoDto } from "./dto/event-private-info.dto";
import { sanitizeRichText } from "../common/rich-text-sanitizer";
import { MAX_EVENT_DAYS } from "../common/validators";
import { AdminListEventsDto } from "./dto/admin-list-events.dto";
import { saleOpensAt } from "./sale-opening";
import { selectFeatured } from "./featured";
import { assertEditable, canManage, Manager } from "../auth/manager";

const EVENT_CACHE_TTL_SECONDS = 20; // "event:{id} (TTL 15-30s)" — docs/spec/04-deployment-design.md §2a
const SEARCH_CACHE_TTL_SECONDS = 10; // "search:{queryKey} (TTL 10s)"
// Same 3-day notice Ticketbox requires of its organizers.
const MIN_CANCEL_NOTICE_HOURS = 72;

/** What an event list needs to show sales progress — see withSalesTotals. */
const SALES_INCLUDE = {
  category: true,
  ticketTypes: { select: { quantityTotal: true, quantitySold: true } },
  seatMap: { select: { zones: { select: { seats: { select: { status: true } } } } } },
} satisfies Prisma.EventInclude;

/** Tickets sold / available across ticket types, or booked / total seats for a SEATMAP event. */
function withSalesTotals<
  T extends {
    ticketTypes: { quantityTotal: number; quantitySold: number }[];
    seatMap: { zones: { seats: { status: string }[] }[] } | null;
  },
>({ ticketTypes, seatMap, ...event }: T) {
  const seats = seatMap?.zones.flatMap((z) => z.seats) ?? [];
  const ticketsTotal = ticketTypes.reduce((n, t) => n + t.quantityTotal, 0) + seats.length;
  const ticketsSold = ticketTypes.reduce((n, t) => n + t.quantitySold, 0) + seats.filter((seat) => seat.status === "BOOKED").length;
  return { ...event, ticketsSold, ticketsTotal };
}

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly singleFlight = new SingleFlight();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly rabbit: RabbitMqService,
    private readonly promotions: PromotionsService,
  ) {}

  /**
   * Badges are attached after the cache: a promotion that starts, ends or is switched off shows
   * up on the next request, not when the cached page expires.
   */
  async search(query: SearchEventsDto) {
    const result = await this.searchCached(query);
    return { ...result, data: await this.promotions.withBadges(result.data) };
  }

  /**
   * docs/spec/04-deployment-design.md §2a: "Redis read-through cache module
   * — search:{queryKey} (TTL 10s)". No explicit bust on writes — with this
   * many possible query combinations, tracking which cached searches a
   * given event mutation could affect isn't worth it; a 10s TTL is the
   * documented tradeoff (a just-approved event can take up to 10s to show
   * up in someone's already-cached search results).
   */
  private async searchCached(query: SearchEventsDto): Promise<{ data: Array<{ id: string } & Record<string, unknown>>; limit: number; nextCursor: string | null; hasMore: boolean }> {
    const cacheKey = searchCacheKey(this.stableQueryKey(query));
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached) return JSON.parse(cached);

    const limit = query.limit ?? 20;
    const cursor = decodeSearchCursor(query.cursor);

    const filters: Prisma.EventWhereInput[] = [{ status: EventStatus.PUBLISHED, isPublic: true }];
    if (query.categoryId) filters.push({ categoryId: query.categoryId });
    const matches = query.keyword ? await this.keywordMatches(query.keyword) : null;
    if (matches) filters.push({ id: { in: [...matches.keys()] } });
    const byRelevance = !!matches && query.sort === "relevance";
    if (query.location) {
      filters.push({
        OR: [
          { venueName: { contains: query.location, mode: "insensitive" } },
          { venueAddress: { contains: query.location, mode: "insensitive" } },
        ],
      });
    }
    if (query.province) {
      // Events created before the structured address have province = null, so fall back to the
      // name (minus the "Thành phố"/"Tỉnh" prefix) appearing in the display address.
      const shortName = query.province.replace(/^(Thành phố|Tỉnh) /, "");
      filters.push({
        OR: [{ province: query.province }, { province: null, venueAddress: { contains: shortName, mode: "insensitive" } }],
      });
    }
    if (query.startDateFrom) filters.push({ startTime: { gte: new Date(query.startDateFrom) } });
    if (query.endDateFrom) filters.push({ endTime: { gte: new Date(query.endDateFrom) } });
    if (query.startDateTo) filters.push({ startTime: { lte: new Date(query.startDateTo) } });
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      // Price lives on TicketType (General Admission) or SeatZone (Seat Map), never on Event
      // itself — "in range" means at least one tier/zone falls in [minPrice, maxPrice].
      const priceRange: Prisma.DecimalFilter = {};
      if (query.minPrice !== undefined) priceRange.gte = query.minPrice;
      if (query.maxPrice !== undefined) priceRange.lte = query.maxPrice;
      filters.push({
        OR: [
          { ticketTypes: { some: { price: priceRange, isHidden: false } } },
          { seatMap: { zones: { some: { price: priceRange } } } },
        ],
      });
    }
    // Keyset pagination on (startTime, id) — the same ordering the query
    // sorts by, so this is a plain indexed range scan, not an OFFSET the
    // database has to walk past every time. See decodeSearchCursor's doc
    // comment for why (startTime, id) specifically.
    if (cursor && !byRelevance) {
      filters.push({
        OR: [{ startTime: { gt: cursor.startTime } }, { startTime: cursor.startTime, id: { gt: cursor.id } }],
      });
    }

    // docs/spec/12-resilience-and-failure-design.md "events.search: drop
    // COUNT(*)" — no total count query. Fetch one extra row to know
    // whether there's a next page without a second round trip.
    if (byRelevance) {
      // Every match passing the filters (keywordMatches caps them), best first; ties go to the sooner show.
      const all = await this.prisma.event.findMany({ where: { AND: filters }, include: { category: true } });
      all.sort((a, b) => matches!.get(b.id)! - matches!.get(a.id)! || a.startTime.getTime() - b.startTime.getTime());
      const result = { data: all.slice(0, limit), limit, nextCursor: null, hasMore: false };
      await this.redis.set(cacheKey, JSON.stringify(result), "EX", SEARCH_CACHE_TTL_SECONDS).catch(() => undefined);
      return result;
    }

    const rows = await this.prisma.event.findMany({
      where: { AND: filters },
      include: { category: true },
      orderBy: [{ startTime: "asc" }, { id: "asc" }],
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const data = hasMore ? rows.slice(0, limit) : rows;
    const last = data[data.length - 1];
    const nextCursor = hasMore && last ? encodeSearchCursor(last.startTime, last.id) : null;

    const result = { data, limit, nextCursor, hasMore };
    await this.redis.set(cacheKey, JSON.stringify(result), "EX", SEARCH_CACHE_TTL_SECONDS).catch((err) => {
      this.logger.warn(`Failed to cache search result: ${(err as Error).message}`); // cache is an optimization, not a dependency — a Redis hiccup shouldn't break search
    });
    return result;
  }

  /**
   * Public events that haven't ended, split by when their sales open (sale-opening.ts): "upcoming" = no ticket
   * category on sale yet (soonest opening first), "newest" = on sale, most recently opened first.
   */
  async saleTabs(limit = 8) {
    const now = new Date();
    const events = await this.prisma.event.findMany({
      where: { status: EventStatus.PUBLISHED, isPublic: true, endTime: { gt: now } },
      include: { category: true, ticketTypes: { select: { salesStart: true, isHidden: true } } },
    });
    const withOpening = events.map(({ ticketTypes, ...event }) => ({ event, opensAt: saleOpensAt({ ...event, ticketTypes }) }));
    const upcoming = withOpening.filter((e) => e.opensAt > now).sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime());
    const newest = withOpening
      .filter((e) => e.opensAt <= now && !(e.event.salesEndTime && e.event.salesEndTime <= now))
      .sort((a, b) => b.opensAt.getTime() - a.opensAt.getTime());
    const out = (list: typeof withOpening) => this.promotions.withBadges(list.slice(0, limit).map((e) => ({ ...e.event, salesOpenAt: e.opensAt })));
    return { upcoming: await out(upcoming), newest: await out(newest) };
  }

  /**
   * Home page "Sự kiện nổi bật" (featured.ts): per category, the newest sale with tickets left, then the sale opening
   * soonest. "Tickets left": a visible ticket category with unsold tickets, an available seat, or free entry.
   */
  async featured() {
    const now = new Date();
    const events = await this.prisma.event.findMany({
      where: { status: EventStatus.PUBLISHED, isPublic: true, endTime: { gt: now } },
      include: {
        category: true,
        ticketTypes: { select: { salesStart: true, isHidden: true, quantityTotal: true, quantitySold: true } },
        seatMap: { select: { zones: { select: { _count: { select: { seats: { where: { status: SeatStatus.AVAILABLE } } } } } } } },
      },
    });
    const candidates = events.map(({ ticketTypes, seatMap, ...event }) => ({
      ...event,
      categorySlug: event.category?.slug ?? null,
      opensAt: saleOpensAt({ ...event, ticketTypes }),
      hasTicketsLeft:
        event.ticketMode === "FREE_ENTRY" ||
        ticketTypes.some((t) => !t.isHidden && t.quantitySold < t.quantityTotal) ||
        (seatMap?.zones.some((z) => z._count.seats > 0) ?? false),
    }));
    const picked = selectFeatured(candidates, now);
    const withBadges = await this.promotions.withBadges(
      picked.map(({ event: { categorySlug: _c, opensAt, hasTicketsLeft: _h, ...event }, kind }) => ({ ...event, featuredKind: kind, salesOpenAt: opensAt })),
    );
    return withBadges;
  }

  /**
   * Organizer's own events across every status (search() above always
   * filters to PUBLISHED, so a DRAFT/PENDING_APPROVAL/REJECTED event would
   * never show up there for its own owner). Not in the original API
   * contract table; added alongside the organizer dashboard (Phase 7b) —
   * without it there was no way for an organizer to see their own drafts.
   */
  async findMineByOrganizer(organizerId: string, page: number, limit: number) {
    const where: Prisma.EventWhereInput = { organizerId };
    const [rows, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        include: SALES_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);
    return { data: rows.map(withSalesTotals), page, limit, total };
  }

  /**
   * search() above hard-filters to PUBLISHED, so there was no way for an
   * admin to see the moderation queue at all. Not in the original API
   * contract table; added alongside the admin panel (Phase 7b).
   */
  async findPendingApproval(page: number, limit: number) {
    const where: Prisma.EventWhereInput = { status: EventStatus.PENDING_APPROVAL };
    const [data, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        include: { category: true },
        orderBy: { createdAt: "asc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  /**
   * Admin console's "all events" view — every status, filterable, with sales
   * totals per event (sum over its ticket types, or its seat map's booked
   * seats for SEATMAP events) so the list shows how each one is selling.
   */
  async findAllForAdmin(query: AdminListEventsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const q = query.q?.trim();
    const where: Prisma.EventWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.view === "public" ? { status: EventStatus.PUBLISHED, isPublic: true } : {}),
      // AND, so it doesn't collide with the search box's own OR below.
      ...(query.view === "draft" ? { AND: [{ OR: [{ status: EventStatus.DRAFT }, { status: EventStatus.PUBLISHED, isPublic: false }] }] } : {}),
      ...(query.organizerId ? { organizerId: query.organizerId } : {}),
      ...(q
        ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { venueName: { contains: q, mode: "insensitive" } }] }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        include: SALES_INCLUDE,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);
    return { data: rows.map(withSalesTotals), page, limit, total };
  }

  /** A published event must be buyable: at least one visible ticket type, or a seat map — unless entry is free and open. */
  private async assertSellable(event: { id: string; ticketMode: string; ticketTypes: { isHidden: boolean }[] }) {
    if (event.ticketMode === "FREE_ENTRY") return;
    if (event.ticketMode === "SEATMAP") {
      const seatMap = await this.prisma.seatMap.findUnique({ where: { eventId: event.id }, select: { id: true } });
      if (!seatMap) throw new BadRequestException("Sự kiện chưa có sơ đồ chỗ ngồi — không thể đăng bán");
    } else if (!event.ticketTypes.some((t) => !t.isHidden)) {
      throw new BadRequestException("Sự kiện chưa có hạng vé đang mở bán — không thể đăng bán");
    }
  }

  /** Fresh read — used internally by mutations, which must never act on a stale cached copy. */
  async findById(id: string) {
    const event = await this.prisma.event.findUnique({
      where: { id },
      include: {
        category: true,
        ticketTypes: { orderBy: { price: "desc" } },
        showtimes: { orderBy: { startTime: "asc" } },
        lineup: { include: { artist: true }, orderBy: { order: "asc" } },
      },
    });
    if (!event) {
      throw new NotFoundException("Event not found");
    }
    return event;
  }

  /**
   * The public `GET /events/:id` read-through cache — docs/spec/04-deployment-design.md
   * §2a: "event:{id} (TTL 15-30s)... Postgres gốc chỉ thấy < 50 req/s dù
   * đám đông lớn cỡ nào". Separate from findById() specifically so mutation
   * paths never read a stale cached copy of the row they're about to act on.
   */
  async findByIdCached(id: string) {
    const cacheKey = eventCacheKey(id);
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached) return JSON.parse(cached);

    // single-flight: N concurrent misses on the same id -> 1 Postgres read.
    return this.singleFlight.run(cacheKey, async () => {
      const cachedAgain = await this.redis.get(cacheKey).catch(() => null); // a sibling call may have just filled it
      if (cachedAgain) return JSON.parse(cachedAgain);

      const event = await this.findById(id);
      await this.redis.set(cacheKey, JSON.stringify(event), "EX", EVENT_CACHE_TTL_SECONDS).catch((err) => {
        this.logger.warn(`Failed to cache event ${id}: ${(err as Error).message}`);
      });
      return event;
    });
  }

  /**
   * Public GET /events/:id. Drafts, events awaiting approval and rejected
   * ones are the organizer's (and admins') business only — answered as 404
   * to everyone else so their existence doesn't leak either. Canceled
   * events stay visible: buyers need to see what happened.
   */
  async findVisible(id: string, actor: { userId: string | null; role: string | null }) {
    const event = await this.findByIdCached(id);
    // Visible to everyone only once made public (an approved event is not shown until its organizer / an admin publishes it).
    const isPublic = event.isPublic && (event.status === EventStatus.PUBLISHED || event.status === EventStatus.CANCELED);
    const isManager = actor.role === "ADMIN" || event.organizerId === actor.userId;
    if (!isPublic && !isManager) {
      throw new NotFoundException("Event not found");
    }
    // Promotions in force are attached after the cache (see search()).
    const priced = await this.promotions.withPromotions(event);
    // Hidden tiers (TicketType.isHidden) stay in the shared cached body — only
    // the organizer/admin see them; everyone else gets them filtered out here.
    if (!isManager && Array.isArray(priced.ticketTypes)) {
      return { ...priced, ticketTypes: priced.ticketTypes.filter((t: { isHidden?: boolean }) => !t.isHidden) };
    }
    return priced;
  }

  /** GET /events/:id/private-info — organizer (owner) or admin only; empty fields when nothing was saved yet. */
  async getPrivateInfo(id: string, actor: Manager) {
    await this.assertOwner(id, actor);
    const info = await this.prisma.eventPrivateInfo.findUnique({ where: { eventId: id } });
    return info ?? { eventId: id };
  }

  /** PUT /events/:id/private-info — partial upsert; "" clears a field. */
  async updatePrivateInfo(id: string, actor: Manager, dto: EventPrivateInfoDto) {
    assertEditable(await this.assertOwner(id, actor), actor);
    const data = Object.fromEntries(
      Object.entries(dto)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v]),
    );
    return this.prisma.eventPrivateInfo.upsert({ where: { eventId: id }, create: { eventId: id, ...data }, update: data });
  }

  /** Internal, for ticket-service: the join link it shows on a holder's ticket page. */
  async findOnlineAccess(id: string) {
    const event = await this.prisma.event.findUnique({ where: { id }, select: { isOnline: true, privateInfo: { select: { onlineUrl: true } } } });
    if (!event) throw new NotFoundException("Event not found");
    return { isOnline: event.isOnline, onlineUrl: event.isOnline ? (event.privateInfo?.onlineUrl ?? null) : null };
  }

  create(organizerId: string, dto: CreateEventDto) {
    const { organizerId: _requestedOwner, ...rest } = dto;
    assertEventSchedule(rest.startTime, rest.endTime, rest.salesEndTime);
    if (rest.description !== undefined) rest.description = sanitizeRichText(rest.description);
    return this.prisma.event.create({
      data: { ...rest, organizerId, status: EventStatus.DRAFT },
    });
  }

  async update(id: string, actor: Manager, dto: UpdateEventDto) {
    const event = await this.assertOwner(id, actor);
    assertEditable(event, actor);
    const rest = { ...dto };
    // The "Giới thiệu" is organizer-written HTML shown to every visitor — stored only after the allow-list pass.
    if (rest.description !== undefined) rest.description = sanitizeRichText(rest.description);
    if (event.status === EventStatus.CANCELED) {
      throw new BadRequestException("Sự kiện đã hủy, không thể chỉnh sửa");
    }
    // A multi-showtime event's dates are derived from its showtimes (showtimes.service.ts syncEventSpan).
    if (event.showtimes.length > 0 && (rest.startTime !== undefined || rest.endTime !== undefined)) {
      throw new BadRequestException("Sự kiện có nhiều buổi — thời gian được tính từ lịch diễn, hãy sửa từng buổi");
    }
    // Once on sale, the date and the venue are what buyers paid for: an organizer moves
    // the date through postpone() (which notifies every ticket holder) and cannot touch
    // the venue. An admin may correct both directly.
    if (event.status === EventStatus.PUBLISHED) {
      const venueKeys = ["venueName", "venueAddress", "isOnline", "province", "ward", "streetAddress"] as const;
      const timeKeys = ["startTime", "endTime"] as const;
      const locked = ([...(actor.role === Role.ADMIN ? [] : [...timeKeys, ...venueKeys])] as const).filter((k) => rest[k] !== undefined);
      if (locked.length > 0) {
        throw new BadRequestException(
          `Sự kiện đang mở bán — không sửa trực tiếp ${locked.join(", ")}. Dùng chức năng "Dời lịch" để đổi thời gian, hoặc liên hệ quản trị viên để đổi địa điểm.`,
        );
      }
    }
    // After the lock checks above. Only one of the pair may be sent — check the resulting schedule, not just the DTO.
    if (rest.startTime !== undefined || rest.endTime !== undefined || rest.salesEndTime !== undefined) {
      assertEventSchedule(rest.startTime ?? event.startTime, rest.endTime ?? event.endTime, rest.salesEndTime ?? event.salesEndTime ?? undefined);
    }
    const modeChange = rest.ticketMode !== undefined && rest.ticketMode !== event.ticketMode;
    if (modeChange) await this.assertTicketModeChangeable(event);
    else delete rest.ticketMode;
    const data = {
      ...rest,
      // A new start date means the T-24h reminder has to fire again.
      ...(rest.startTime !== undefined && rest.startTime.getTime() !== event.startTime.getTime() ? { reminderSentAt: null } : {}),
    };
    const updated = modeChange
      ? await this.prisma.$transaction(async (tx) => {
          // The old mode's setup means nothing under the new one: GENERAL tiers/showtimes, or the
          // SEATMAP hall (its zones and seats cascade; standing-zone tiers are ticket types too).
          await tx.ticketType.deleteMany({ where: { eventId: id } });
          await tx.showtime.deleteMany({ where: { eventId: id } });
          await tx.seatMap.deleteMany({ where: { eventId: id } });
          return tx.event.update({ where: { id }, data });
        })
      : await this.prisma.event.update({ where: { id }, data });
    if (modeChange) await this.redis.del(seatMapLayoutKey(id), seatMapStateKey(id)).catch(() => undefined);
    await this.bustEventCache(id);
    return updated;
  }

  /**
   * Who may switch follows assertEditable (an organizer until submitting, an admin at any time).
   * Whatever the status, a held or sold ticket blocks it: buyers' orders and holds point at the
   * ticket types / seats a switch deletes.
   */
  private async assertTicketModeChangeable(event: { id: string }) {
    const [tiersTaken, seatsTaken] = await Promise.all([
      this.prisma.ticketType.count({ where: { eventId: event.id, quantitySold: { gt: 0 } } }),
      this.prisma.seat.count({ where: { zone: { seatMap: { eventId: event.id } }, status: { in: [SeatStatus.HELD, SeatStatus.BOOKED] } } }),
    ]);
    if (tiersTaken + seatsTaken > 0) {
      throw new BadRequestException("Sự kiện đã có vé được giữ hoặc đã bán — không đổi được hình thức bán vé");
    }
  }

  async submit(id: string, organizerId: string) {
    const event = await this.assertOwner(id, { userId: organizerId });
    if (event.status !== EventStatus.DRAFT && event.status !== EventStatus.REJECTED) {
      throw new BadRequestException(`Cannot submit an event in status ${event.status}`);
    }
    const updated = await this.prisma.event.update({
      where: { id },
      data: { status: EventStatus.PENDING_APPROVAL, rejectedReason: null },
    });
    await this.bustEventCache(id);
    return updated;
  }

  /**
   * PENDING_APPROVAL -> PUBLISHED is the normal moderation path; an admin may
   * also publish a DRAFT/REJECTED event directly — e.g. one they created on
   * a partner's behalf (create() with organizerId). Either way it must have
   * something to sell first, or buyers land on an event with no tickets.
   */
  async approve(id: string) {
    const event = await this.findById(id);
    const publishable: EventStatus[] = [EventStatus.PENDING_APPROVAL, EventStatus.DRAFT, EventStatus.REJECTED];
    if (!publishable.includes(event.status)) {
      throw new BadRequestException(`Cannot approve an event in status ${event.status}`);
    }
    await this.assertSellable(event);
    const updated = await this.prisma.event.update({ where: { id }, data: { status: EventStatus.PUBLISHED } });
    await this.bustEventCache(id);
    const payload: EventApprovedPayload = { eventId: updated.id, organizerId: updated.organizerId, title: updated.title };
    await this.rabbit.publish(EXCHANGES.EVENT, ROUTING_KEYS.EVENT_APPROVED, payload);
    return updated;
  }

  async reject(id: string, dto: RejectEventDto) {
    const event = await this.findById(id);
    if (event.status !== EventStatus.PENDING_APPROVAL) {
      throw new BadRequestException(`Cannot reject an event in status ${event.status}`);
    }
    const updated = await this.prisma.event.update({
      where: { id },
      data: { status: EventStatus.REJECTED, rejectedReason: dto.reason },
    });
    await this.bustEventCache(id);
    const payload: EventRejectedPayload = {
      eventId: updated.id,
      organizerId: updated.organizerId,
      title: updated.title,
      reason: dto.reason,
    };
    await this.rabbit.publish(EXCHANGES.EVENT, ROUTING_KEYS.EVENT_REJECTED, payload);
    return updated;
  }

  /**
   * The organizer can't cancel unilaterally (payouts and every ticket
   * holder hang off this), they file
   * a request that an admin approves. Sales stop the moment it's filed.
   */
  async requestCancel(id: string, organizerId: string, dto: RequestCancelEventDto) {
    const event = await this.assertOwner(id, { userId: organizerId });
    assertEditable(event, { userId: organizerId }); // approved events are the admin's: organizers can't ask for a cancel either
    if (event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException(`Không thể yêu cầu hủy sự kiện ở trạng thái ${event.status}`);
    }
    if (event.cancelRequestedAt) {
      throw new BadRequestException("Sự kiện đã có yêu cầu hủy đang chờ duyệt");
    }
    const hoursUntilStart = (event.startTime.getTime() - Date.now()) / 3_600_000;
    if (hoursUntilStart < MIN_CANCEL_NOTICE_HOURS) {
      throw new BadRequestException(
        `Phải gửi yêu cầu hủy trước giờ diễn ít nhất ${MIN_CANCEL_NOTICE_HOURS} giờ — liên hệ quản trị viên để xử lý khẩn cấp`,
      );
    }
    const updated = await this.prisma.event.update({
      where: { id },
      data: { cancelRequestedAt: new Date(), cancelRequestReason: dto.reason },
    });
    await this.bustEventCache(id);
    return updated;
  }

  async findCancelRequests(page: number, limit: number) {
    const where: Prisma.EventWhereInput = { status: EventStatus.PUBLISHED, cancelRequestedAt: { not: null } };
    const [data, total] = await Promise.all([
      this.prisma.event.findMany({ where, orderBy: { cancelRequestedAt: "asc" }, skip: (page - 1) * limit, take: limit }),
      this.prisma.event.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  async rejectCancelRequest(id: string, dto: RejectCancelRequestDto) {
    const event = await this.findById(id);
    if (!event.cancelRequestedAt || event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException("Sự kiện không có yêu cầu hủy đang chờ duyệt");
    }
    const updated = await this.prisma.event.update({
      where: { id },
      data: { cancelRequestedAt: null, cancelRequestReason: null },
    });
    await this.bustEventCache(id);
    this.logger.log(`Cancel request for event ${id} rejected: ${dto.reason}`);
    return updated;
  }

  /**
   * Admin-only. Either approves a pending organizer request or cancels
   * outright (force majeure, organizer gone dark). Publishes EventCanceled:
   * ticket-service voids every ticket (no refund), booking-service cancels
   * unpaid orders, notification-service
   * tells every holder.
   */
  /**
   * Admin undoes a cancellation: the event comes back as a "Nháp" (approved, not public), so nothing sells until
   * someone publishes it again. Only the event comes back — what the cancellation did to buyers stands: their
   * tickets stay void (other services acted on EventCanceled).
   */
  async restore(id: string) {
    // Conditional update: only a canceled event, and only once.
    const { count } = await this.prisma.event.updateMany({
      where: { id, status: EventStatus.CANCELED },
      data: { status: EventStatus.PUBLISHED, isPublic: false, canceledAt: null, cancelReason: null, cancelRequestedAt: null, cancelRequestReason: null },
    });
    const event = await this.findById(id);
    if (count === 0) throw new BadRequestException("Chỉ hoàn tác được sự kiện đang ở trạng thái đã hủy");
    await this.bustEventCache(id);
    return event;
  }

  async cancel(id: string, dto: CancelEventDto) {
    const event = await this.findById(id);
    if (event.status !== EventStatus.PUBLISHED && event.status !== EventStatus.PENDING_APPROVAL) {
      throw new BadRequestException(`Không thể hủy sự kiện ở trạng thái ${event.status}`);
    }
    const reason = dto.reason ?? event.cancelRequestReason;
    if (!reason) {
      throw new BadRequestException("Cần nêu lý do hủy sự kiện");
    }
    // Conditional update: two admins clicking at once publish EventCanceled once, not twice.
    const { count } = await this.prisma.event.updateMany({
      where: { id, status: event.status },
      data: { status: EventStatus.CANCELED, canceledAt: new Date(), cancelReason: reason },
    });
    if (count === 0) {
      throw new BadRequestException("Sự kiện vừa được cập nhật bởi người khác — tải lại và thử lại");
    }
    await this.bustEventCache(id);
    const updated = await this.findById(id);
    const payload: EventCanceledPayload = {
      eventId: id,
      organizerId: updated.organizerId,
      title: updated.title,
      reason,
      canceledAt: updated.canceledAt!.toISOString(),
    };
    await this.rabbit.publish(EXCHANGES.EVENT, ROUTING_KEYS.EVENT_CANCELED, payload);
    return updated;
  }

  /** Owner or admin. Tickets stay valid for the new date; every holder is notified. */
  async postpone(id: string, actor: { userId: string; role: string }, dto: PostponeEventDto) {
    const event = await this.findById(id);
    if (actor.role !== "ADMIN" && event.organizerId !== actor.userId) {
      throw new ForbiddenException("You do not own this event");
    }
    assertEditable(event, actor);
    if (event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException(`Không thể dời sự kiện ở trạng thái ${event.status}`);
    }
    if (event.showtimes.length > 0) {
      throw new BadRequestException("Sự kiện có nhiều buổi — không dời cả sự kiện; hãy xử lý từng buổi");
    }
    if (dto.startTime <= event.startTime) {
      throw new BadRequestException("Ngày diễn mới phải sau ngày diễn hiện tại");
    }
    if (dto.endTime <= dto.startTime) {
      throw new BadRequestException("Giờ kết thúc phải sau giờ bắt đầu");
    }
    const now = new Date();
    const updated = await this.prisma.event.update({
      where: { id },
      data: {
        startTime: dto.startTime,
        endTime: dto.endTime,
        postponedAt: now,
        reminderSentAt: null, // the T-24h reminder must fire again for the new date
      },
    });
    await this.bustEventCache(id);
    const payload: EventPostponedPayload = {
      eventId: id,
      organizerId: updated.organizerId,
      title: updated.title,
      previousStartTime: event.startTime.toISOString(),
      newStartTime: dto.startTime.toISOString(),
    };
    await this.rabbit.publish(EXCHANGES.EVENT, ROUTING_KEYS.EVENT_POSTPONED, payload);
    return updated;
  }

  async findIdsByOrganizer(organizerId: string): Promise<string[]> {
    const rows = await this.prisma.event.findMany({ where: { organizerId }, select: { id: true } });
    return rows.map((r) => r.id);
  }

  async setHighDemand(id: string, actor: { userId: string; role: string }, enabled: boolean) {
    const event = await this.findById(id);
    if (actor.role !== "ADMIN" && event.organizerId !== actor.userId) {
      throw new ForbiddenException("You do not own this event");
    }
    assertEditable(event, actor);
    const updated = await this.prisma.event.update({ where: { id }, data: { highDemand: enabled } });
    await this.bustEventCache(id);
    return updated;
  }

  /**
   * Events starting in the [hoursBefore, hoursBefore + bandHours) window
   * from now that haven't had a reminder sent yet — polled by
   * notification-service's event-reminder loop
   * (internal/events/needing-reminder).
   */
  async findNeedingReminder(hoursBefore: number, bandHours: number) {
    const now = new Date();
    const from = new Date(now.getTime() + hoursBefore * 60 * 60 * 1000);
    const to = new Date(from.getTime() + bandHours * 60 * 60 * 1000);
    return this.prisma.event.findMany({
      where: {
        status: EventStatus.PUBLISHED,
        reminderSentAt: null,
        startTime: { gte: from, lt: to },
      },
    });
  }

  async markReminderSent(id: string): Promise<void> {
    await this.prisma.event.update({ where: { id }, data: { reminderSentAt: new Date() } });
  }

  /** Loads the event and throws unless `actor` owns it (or is an admin — see auth/manager.ts). */
  /**
   * Make an approved event visible on the buyers' site ("công khai"), or hide it again. Only an event that is on sale
   * (PUBLISHED) can be made public; hiding never touches tickets already sold.
   */
  async setPublic(id: string, actor: Manager, isPublic: boolean) {
    const event = await this.assertOwner(id, actor);
    assertEditable(event, actor);
    if (isPublic && event.status !== EventStatus.PUBLISHED) {
      throw new BadRequestException("Chỉ công khai được sự kiện đã được duyệt và đang mở bán");
    }
    const updated = await this.prisma.event.update({ where: { id }, data: { isPublic } });
    await this.bustEventCache(id);
    return updated;
  }

  private async assertOwner(id: string, actor: Manager) {
    const event = await this.findById(id);
    if (!canManage(event.organizerId, actor)) {
      throw new ForbiddenException("You do not own this event");
    }
    return event;
  }

  private async bustEventCache(id: string): Promise<void> {
    await this.redis.del(eventCacheKey(id)).catch((err) => {
      this.logger.warn(`Failed to bust event cache for ${id}: ${(err as Error).message}`);
    });
  }

  /**
   * Public events matching a keyword, with a relevance score (higher = better). Two ways to match, in one query:
   *  - full text: every word of the query, the last one as a prefix, against the weighted searchVector
   *    (title > artists/organizer > venue/category > description); scored by ts_rank_cd, normalized to 0..1;
   *  - typos: from 4 characters, the folded query's word similarity to the title/artists/organizer text (pg_trgm),
   *    so "marathom" or "tuan hung" still find something. Adds half its similarity to the score.
   * Both columns are kept by database triggers (migration 20261217150000_event_search). Capped at 500 matches.
   */
  private async keywordMatches(keyword: string): Promise<Map<string, number>> {
    const tsq = prefixTsQuery(keyword);
    if (!tsq) return new Map();
    const folded = searchWords(keyword).join(" ");
    const trigram = useTrigram(keyword);
    const rows = await this.prisma.$queryRaw<Array<{ id: string; rank: number }>>`
      SELECT e.id,
             (ts_rank_cd(e."searchVector", q, 32) + ${trigram ? Prisma.sql`0.5 * word_similarity(${folded}, coalesce(e."searchText", ''))` : Prisma.sql`0`})::float8 AS rank
        FROM ${this.prisma.table("Event")} e, to_tsquery('simple', ${tsq}) q
       WHERE e.status = 'PUBLISHED' AND e."isPublic"
         AND (e."searchVector" @@ q ${trigram ? Prisma.sql`OR word_similarity(${folded}, coalesce(e."searchText", '')) >= ${TYPO_SIMILARITY}` : Prisma.empty})
       ORDER BY rank DESC
       LIMIT 500`;
    return new Map(rows.map((r) => [r.id, Number(r.rank)]));
  }

  private stableQueryKey(query: SearchEventsDto): string {
    return JSON.stringify(
      Object.keys(query)
        .sort()
        .reduce((acc: Record<string, unknown>, k) => ({ ...acc, [k]: (query as unknown as Record<string, unknown>)[k] }), {}),
    );
  }
}

/**
 * (startTime, id) rather than just an offset or a single id: startTime
 * alone isn't unique (two events can start at the same instant), so id is
 * the tie-breaker that makes the pair a stable sort key — without it two
 * same-startTime events could be skipped or repeated across pages.
 */
function encodeSearchCursor(startTime: Date, id: string): string {
  return Buffer.from(`${startTime.toISOString()}|${id}`, "utf-8").toString("base64url");
}

function decodeSearchCursor(cursor?: string): { startTime: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const [iso, id] = Buffer.from(cursor, "base64url").toString("utf-8").split("|");
    const startTime = new Date(iso);
    if (!id || Number.isNaN(startTime.getTime())) return null;
    return { startTime, id };
  } catch {
    return null; // a malformed cursor just falls back to page 1 instead of erroring
  }
}

/** End after start, at most MAX_EVENT_DAYS long, ticket sales closing by the time the event ends. */
function assertEventSchedule(start: Date, end: Date, salesEnd?: Date) {
  if (end.getTime() <= start.getTime()) {
    throw new BadRequestException("Thời gian kết thúc phải sau thời gian bắt đầu");
  }
  if (end.getTime() - start.getTime() > MAX_EVENT_DAYS * 86_400_000) {
    throw new BadRequestException(`Sự kiện kéo dài tối đa ${MAX_EVENT_DAYS} ngày`);
  }
  if (salesEnd && salesEnd.getTime() > end.getTime()) {
    throw new BadRequestException("Thời gian đóng bán vé không được sau thời gian kết thúc sự kiện");
  }
}
