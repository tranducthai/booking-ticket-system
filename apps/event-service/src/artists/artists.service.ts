import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { assertEditable, canManage, Manager } from "../auth/manager";
import { ArtistStatus, EventStatus, Prisma, MembershipStatus } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { rankFeaturedArtists } from "./featured-artists";
import { searchWords, TYPO_SIMILARITY, useTrigram } from "../search/search-text";
import { CreateArtistDto } from "./dto/create-artist.dto";
import { ListArtistsDto } from "./dto/list-artists.dto";
import { UpdateArtistDto } from "./dto/update-artist.dto";
import { RejectArtistDto } from "./dto/reject-artist.dto";

/** An artist counts as assigned to an event from the moment it is in the lineup until the event ends (or is canceled). */
const stillRunning = (now: Date): Prisma.EventWhereInput => ({ endTime: { gt: now }, status: { not: EventStatus.CANCELED } });

@Injectable()
export class ArtistsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Any organizer can add a new artist — this is a shared directory (like Category). `isVerified` always starts false; only an admin can flip it (verify()). The creator is remembered so they can manage it. */
  create(dto: CreateArtistDto, actor: Manager) {
    // An organizer's artist is a request to the admins (PENDING); an admin's is approved on the spot.
    const admin = canManage("", actor);
    const { organizerId, ...fields } = dto;
    // An admin creates on behalf of a partner organizer, who then owns the artist like one they created themselves.
    if (admin && !organizerId) throw new BadRequestException("Chọn ban tổ chức cho nghệ sĩ");
    return this.prisma.artist.create({
      data: { ...fields, createdById: admin ? organizerId! : actor.userId, status: admin ? ArtistStatus.APPROVED : ArtistStatus.PENDING, isVerified: admin ? true : false },
    });
  }

  /** Admin queue: artists waiting for approval, oldest first. */
  async listPending(page = 1, limit = 20) {
    const where = { status: ArtistStatus.PENDING };
    const [data, total] = await Promise.all([
      this.prisma.artist.findMany({ where, orderBy: { createdAt: "asc" }, skip: (page - 1) * limit, take: limit }),
      this.prisma.artist.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  async approve(id: string) {
    await this.findById(id, { userId: "", role: "ADMIN" });
    return this.prisma.artist.update({ where: { id }, data: { status: ArtistStatus.APPROVED, isVerified: true, rejectedReason: null } });
  }

  async reject(id: string, dto: RejectArtistDto) {
    await this.findById(id, { userId: "", role: "ADMIN" });
    return this.prisma.artist.update({ where: { id }, data: { status: ArtistStatus.REJECTED, isVerified: false, rejectedReason: dto.reason } });
  }

  /**
   * "Quản lý nghệ sĩ" for an organizer, and their lineup picker: only the artists they created — an artist belongs to
   * one organizer (attachToEvent keeps lineups to the event organizer's own artists). `canEdit` = an admin hasn't
   * approved it yet (after that, only an admin edits it).
   */
  async listMine(actor: Manager) {
    const now = new Date();
    const rows = await this.prisma.artist.findMany({
      where: { createdById: actor.userId },
      include: {
        events: { select: { event: { select: { organizerId: true, endTime: true, status: true } } } },
        // Membership cards running now (not canceled, started, not expired).
        _count: { select: { memberships: { where: { status: MembershipStatus.ACTIVE, startsAt: { lte: now }, expiresAt: { gt: now } } } } },
      },
      orderBy: { name: "asc" },
    });
    return rows.map(({ events, _count, ...artist }) => ({
      ...artist,
      eventCount: events.filter((e) => e.event.organizerId === actor.userId).length,
      assignedEventCount: events.filter((e) => e.event.endTime > now && e.event.status !== EventStatus.CANCELED).length,
      // Card figures are only for whoever manages the artist (same rule as GET artists/:id/membership-stats).
      activeCards: artist.createdById === actor.userId ? _count.memberships : null,
      canEdit: artist.createdById === actor.userId && artist.status !== ArtistStatus.APPROVED,
    }));
  }

  async search(query: ListArtistsDto, actor?: Manager) {
    const manager = canManage("", actor ?? { userId: "" });
    const where: Prisma.ArtistWhereInput = manager ? {} : { status: ArtistStatus.APPROVED, isPaused: false };
    if (manager && query.status) where.status = query.status;
    if (query.verified !== undefined) where.isVerified = query.verified === "true";

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (query.q) {
      // Best name matches first (see nameMatches); the other filters still apply.
      const ranked = await this.nameMatches(query.q);
      const rank = new Map(ranked.map((id, i) => [id, i]));
      const all = await this.prisma.artist.findMany({ where: { ...where, id: { in: ranked } } });
      all.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
      return { data: all.slice((page - 1) * limit, page * limit), page, limit, total: all.length };
    }
    const [data, total] = await Promise.all([
      this.prisma.artist.findMany({
        where,
        orderBy: query.verified === "true" ? { updatedAt: "desc" } : { name: "asc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.artist.count({ where }),
    ]);
    return { data, page, limit, total };
  }

  /**
   * Home page "Nghệ sĩ nổi bật" (featured-artists.ts): verified, active artists — those with a public upcoming show that
   * still has tickets first (soonest first), then the most followed. Each comes with that next show's id and start.
   */
  async featured(limit = 12) {
    const now = new Date();
    const artists = await this.prisma.artist.findMany({
      where: { status: ArtistStatus.APPROVED, isVerified: true, isPaused: false },
      include: {
        _count: { select: { follows: true } },
        events: {
          where: { event: { status: EventStatus.PUBLISHED, isPublic: true, endTime: { gt: now } } },
          select: {
            event: {
              select: {
                id: true,
                startTime: true,
                ticketMode: true,
                salesEndTime: true,
                ticketTypes: { select: { isHidden: true, quantityTotal: true, quantitySold: true } },
                seatMap: { select: { zones: { select: { _count: { select: { seats: { where: { status: "AVAILABLE" } } } } } } } },
              },
            },
          },
        },
      },
    });
    const ranked = rankFeaturedArtists(
      artists.map(({ events, _count, ...artist }) => {
        const buyable = events
          .map((l) => l.event)
          .filter(
            (e) =>
              !(e.salesEndTime && e.salesEndTime <= now) &&
              (e.ticketMode === "FREE_ENTRY" ||
                e.ticketTypes.some((t) => !t.isHidden && t.quantitySold < t.quantityTotal) ||
                (e.seatMap?.zones.some((z) => z._count.seats > 0) ?? false)),
          )
          .sort((x, y) => x.startTime.getTime() - y.startTime.getTime());
        return { ...artist, followers: _count.follows, nextShowAt: buyable[0]?.startTime ?? null, nextEventId: buyable[0]?.id ?? null };
      }),
      limit,
    );
    return ranked;
  }

  /**
   * Artist ids whose name matches, best first: accents optional ("den vau" → "Đen Vâu"), the query may be any part
   * of the name, and from 4 characters small typos still match (pg_trgm word similarity). Ranked: name starts with
   * the query, then contains it, then by similarity. searchName is kept by a trigger (migration 20261217150000_event_search).
   */
  private async nameMatches(q: string): Promise<string[]> {
    const folded = searchWords(q).join(" ");
    if (!folded) return [];
    const typo = useTrigram(q);
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM ${this.prisma.table("Artist")}
       WHERE "searchName" LIKE ${"%" + folded + "%"} ${typo ? Prisma.sql`OR word_similarity(${folded}, coalesce("searchName", '')) >= ${TYPO_SIMILARITY}` : Prisma.empty}
       ORDER BY ("searchName" LIKE ${folded + "%"}) DESC, ("searchName" LIKE ${"%" + folded + "%"}) DESC,
                word_similarity(${folded}, coalesce("searchName", '')) DESC, name
       LIMIT 200`;
    return rows.map((r) => r.id);
  }

  async findById(id: string, actor?: Manager) {
    const artist = await this.prisma.artist.findUnique({ where: { id }, include: { membershipPlan: true } });
    if (!artist) {
      throw new NotFoundException("Artist not found");
    }
    if (artist.status !== ArtistStatus.APPROVED && !(actor && (canManage("", actor) || artist.createdById === actor.userId))) {
      throw new NotFoundException("Artist not found");
    }
    // "Lịch diễn": upcoming shows, plus the most recent past ones (sold/held events stay PUBLISHED).
    const now = new Date();
    const lineup = { status: EventStatus.PUBLISHED, isPublic: true, lineup: { some: { artistId: id } } };
    const [upcomingEvents, pastEvents] = await Promise.all([
      this.prisma.event.findMany({ where: { ...lineup, endTime: { gte: now } }, include: { category: true }, orderBy: { startTime: "asc" }, take: 20 }),
      this.prisma.event.findMany({ where: { ...lineup, endTime: { lt: now } }, include: { category: true }, orderBy: { startTime: "desc" }, take: 12 }),
    ]);
    // A paused artist sells no new cards: the page shows the card as closed to sign-ups.
    const membershipPlan = artist.membershipPlan && artist.isPaused ? { ...artist.membershipPlan, isActive: false } : artist.membershipPlan;
    return { ...artist, membershipPlan, upcomingEvents, pastEvents };
  }

  /** Pause / resume — whoever manages the artist (their organizer, or an admin). Existing cards keep working. */
  async setPaused(id: string, paused: boolean, actor: Manager) {
    await this.assertManages(id, actor);
    return this.prisma.artist.update({ where: { id }, data: { isPaused: paused } });
  }

  /**
   * Delete for good — only an artist nothing depends on: no membership card still valid (a renewal not started yet
   * counts too) and not assigned to an event
   * that is still running (see stillRunning). Expired or canceled cards, and the lineup entry of finished events, go with the artist.
   */
  async remove(id: string, actor: Manager) {
    const artist = await this.assertManages(id, actor);
    const [validCards, lineups] = await Promise.all([
      this.prisma.artistMembership.count({ where: { artistId: id, status: MembershipStatus.ACTIVE, expiresAt: { gt: new Date() } } }),
      this.prisma.eventArtist.count({ where: { artistId: id, event: stillRunning(new Date()) } }),
    ]);
    const blockers = [validCards > 0 ? `còn ${validCards} thẻ hội viên đang hiệu lực` : null, lineups > 0 ? `đang được gán vào ${lineups} sự kiện` : null].filter(Boolean);
    if (blockers.length > 0) throw new BadRequestException(`Không xoá được: nghệ sĩ ${blockers.join(" và ")}`);
    // The cards must go first (the database keeps an artist that still has any).
    await this.prisma.$transaction([this.prisma.artistMembership.deleteMany({ where: { artistId: id } }), this.prisma.artist.delete({ where: { id } })]);
    return { id, name: artist.name };
  }

  private async assertManages(id: string, actor: Manager) {
    const artist = await this.prisma.artist.findUnique({ where: { id }, select: { name: true, createdById: true } });
    if (!artist) throw new NotFoundException("Artist not found");
    if (!canManage(artist.createdById ?? "", actor)) throw new ForbiddenException("Bạn không quản lý nghệ sĩ này");
    return artist;
  }

  /** Admin: any artist. Organizer: only one they created that an admin hasn't approved; editing a rejected one sends it back for review. */
  async update(id: string, dto: UpdateArtistDto, actor: Manager) {
    const artist = await this.prisma.artist.findUnique({ where: { id }, select: { createdById: true, status: true } });
    if (!artist) throw new NotFoundException("Artist not found");
    const admin = canManage("", actor);
    if (!admin && !(artist.createdById === actor.userId && artist.status !== ArtistStatus.APPROVED)) {
      throw new ForbiddenException(artist.status === ArtistStatus.APPROVED ? "Nghệ sĩ đã được duyệt — liên hệ quản trị viên để chỉnh sửa" : "Bạn chỉ sửa được nghệ sĩ do mình tạo");
    }
    const resubmit = !admin && artist.status === ArtistStatus.REJECTED;
    return this.prisma.artist.update({ where: { id }, data: { ...dto, ...(resubmit ? { status: ArtistStatus.PENDING, rejectedReason: null } : {}) } });
  }

  async verify(id: string, verified: boolean) {
    await this.findById(id);
    return this.prisma.artist.update({ where: { id }, data: { isVerified: verified } });
  }

  /** Appends to the end of the lineup — see EventArtist's doc comment on why there's no reorder endpoint yet. */
  async attachToEvent(eventId: string, artistId: string, actor: Manager) {
    const event = await this.assertEventOwner(eventId, actor);
    const artist = await this.prisma.artist.findUnique({ where: { id: artistId } });
    if (!artist) {
      throw new NotFoundException("Artist not found");
    }
    // An event's lineup holds only its organizer's own artists — an admin editing the event is held to the same rule.
    if (artist.createdById !== event.organizerId) {
      throw new ForbiddenException("Nghệ sĩ này không thuộc ban tổ chức của sự kiện");
    }
    if (artist.isPaused) {
      throw new ForbiddenException("Nghệ sĩ đang tạm dừng — mở lại trước khi thêm vào sự kiện");
    }
    if (artist.status !== ArtistStatus.APPROVED) {
      throw new ForbiddenException(
        artist.status === ArtistStatus.PENDING ? "Nghệ sĩ đang chờ quản trị viên duyệt — thêm vào sự kiện sau khi được duyệt" : "Nghệ sĩ này đã bị từ chối nên không thể thêm vào sự kiện",
      );
    }
    const maxOrder = await this.prisma.eventArtist.aggregate({ where: { eventId }, _max: { order: true } });
    return this.prisma.eventArtist.upsert({
      where: { eventId_artistId: { eventId, artistId } },
      create: { eventId, artistId, order: (maxOrder._max.order ?? -1) + 1 },
      update: {},
      include: { artist: true },
    });
  }

  async detachFromEvent(eventId: string, artistId: string, actor: Manager) {
    await this.assertEventOwner(eventId, actor);
    await this.prisma.eventArtist.deleteMany({ where: { eventId, artistId } });
  }

  private async assertEventOwner(eventId: string, actor: Manager) {
    const event = await this.prisma.event.findUnique({ where: { id: eventId } });
    if (!event) {
      throw new NotFoundException("Event not found");
    }
    if (!canManage(event.organizerId, actor)) {
      throw new ForbiddenException("You do not own this event");
    }
    assertEditable(event, actor); // the lineup is part of the event
    return event;
  }
}
