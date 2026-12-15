import { Injectable } from "@nestjs/common";
import { EventStatus, Prisma } from "../generated/prisma";
import { MIN_PRICE_INCLUDE, minPrice } from "../events/min-price";
import { PrismaService } from "../prisma/prisma.service";
import { PromotionsService } from "../promotions/promotions.service";

const INCLUDE = { category: true, ...MIN_PRICE_INCLUDE } satisfies Prisma.EventInclude;
type Row = Prisma.EventGetPayload<{ include: typeof INCLUDE }>;

/** The tiers/zones are only read for the "Từ …" price — not sent. */
const toItem = ({ ticketTypes, seatMap, ...event }: Row) => ({ ...event, minPrice: minPrice({ ticketTypes, seatMap }) });

@Injectable()
export class OrganizersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly promotions: PromotionsService,
  ) {}

  /** Same shape and limits as the artist page's "Lịch diễn" (ArtistsService.findById), plus each event's lowest price: listed events only, upcoming soonest first, past newest first. */
  async events(organizerId: string) {
    const now = new Date();
    const listed = { organizerId, status: EventStatus.PUBLISHED, isPublic: true };
    const [upcoming, past] = await Promise.all([
      this.prisma.event.findMany({ where: { ...listed, endTime: { gte: now } }, include: INCLUDE, orderBy: { startTime: "asc" }, take: 20 }),
      this.prisma.event.findMany({ where: { ...listed, endTime: { lt: now } }, include: INCLUDE, orderBy: { startTime: "desc" }, take: 12 }),
    ]);
    return { upcomingEvents: await this.promotions.withBadges(upcoming.map(toItem)), pastEvents: past.map(toItem) };
  }
}
