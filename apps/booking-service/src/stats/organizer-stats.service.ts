import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma";
import { EventServiceClient } from "../event-client/event-service.client";
import { Role } from "../auth/role";
import { PrismaService } from "../prisma/prisma.service";
import { OrganizerStatsQueryDto } from "./dto/organizer-stats-query.dto";
import { paidOrderSql } from "./paid-orders";

const TZ = "Asia/Ho_Chi_Minh";
const BUCKETS = { hour: "hour", day: "day", month: "month" } as const;

/**
 * The organizer's statistics page: revenue / orders / buyers / tickets over a time range. Counts ticket sales and
 * membership-card sales (a card belongs to the organizer who manages its artist); resale orders don't count (money
 * between two customers). Choosing one event leaves only its tickets — a card isn't sold per event.
 * Revenue is net of completed refunds (see paid-orders.ts). Orders are placed in the range by createdAt,
 * bucketed in Vietnam time.
 */
@Injectable()
export class OrganizerStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventClient: EventServiceClient,
  ) {}

  /** An admin sees the whole system, or one organizer's / one event's share of it; an organizer only their own sales. */
  async stats(actor: { userId: string; role: Role }, q: OrganizerStatsQueryDto) {
    const admin = actor.role === Role.ADMIN;
    // null = no organizer restriction (admin looking at everyone).
    const organizerId = admin ? (q.organizerId ?? null) : actor.userId;
    let eventIds: string[] = [];
    let planIds: string[] = [];
    if (organizerId) {
      [eventIds, planIds] = await Promise.all([this.eventClient.organizerEventIds(organizerId), this.eventClient.organizerMembershipPlanIds(organizerId)]);
      if (q.eventId && !eventIds.includes(q.eventId)) {
        if (admin) throw new BadRequestException("Sự kiện không thuộc ban tổ chức đã chọn");
        throw new ForbiddenException("Bạn không sở hữu sự kiện này");
      }
    }

    const from = q.from ?? new Date(0);
    const to = q.to ?? new Date(Date.now() + 86_400_000);
    if (to.getTime() <= from.getTime()) throw new BadRequestException("Khoảng thời gian không hợp lệ");
    const bucket = BUCKETS[q.bucket ?? "day"];

    if (organizerId && !q.eventId && eventIds.length === 0 && planIds.length === 0) return this.empty(bucket);

    const O = this.prisma.table("Order");
    const I = this.prisma.table("OrderItem");
    const anyOf = (column: Prisma.Sql, ids: string[]) => (ids.length > 0 ? Prisma.sql`${column} IN (${Prisma.join(ids)})` : Prisma.sql`FALSE`);
    const scope = q.eventId
      ? Prisma.sql`o."eventId" = ${q.eventId}`
      : organizerId
        ? Prisma.sql`(${anyOf(Prisma.sql`o."eventId"`, eventIds)} OR (o."kind" = 'MEMBERSHIP' AND ${anyOf(Prisma.sql`o."membershipPlanId"`, planIds)}))`
        : Prisma.sql`TRUE`;
    const inRange = Prisma.sql`o."kind" <> 'RESALE' AND ${scope} AND o."createdAt" >= ${from} AND o."createdAt" < ${to}`;
    const paid = Prisma.sql`${inRange} AND ${paidOrderSql(I)}`;
    // A ticket still held: not refunded and not given up by its holder. A canceled one — a free ticket canceled by its
    // holder, or a paid one whose refund request was approved (ticketsRefunded) — is counted apart, not as sold; per
    // event / tier both kinds land in "canceled".
    const live = Prisma.sql`i."refundedAt" IS NULL AND i."canceledAt" IS NULL`;
    const bucketSql = Prisma.sql`to_char(date_trunc(${Prisma.raw(`'${bucket}'`)}, o."createdAt" AT TIME ZONE ${TZ}), 'YYYY-MM-DD"T"HH24:MI')`;

    const [summary, tickets, statuses, series, ticketSeries, perEvent, perEventTickets, types, repeat] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{ gross: Prisma.Decimal; refunded: Prisma.Decimal; discounts: Prisma.Decimal; orders: number; buyers: number; membership: Prisma.Decimal; membershipOrders: number; refundedOrders: number }>
      >`
        SELECT COALESCE(SUM(o."totalAmount"), 0) AS gross, COALESCE(SUM(o."refundedAmount"), 0) AS refunded,
               COALESCE(SUM(o."discountAmount" + o."memberDiscountAmount"), 0) AS discounts,
               COUNT(*)::int AS orders, COUNT(DISTINCT o."userId")::int AS buyers,
               COALESCE(SUM(o."totalAmount" - o."refundedAmount") FILTER (WHERE o."kind" = 'MEMBERSHIP'), 0) AS membership,
               (COUNT(*) FILTER (WHERE o."kind" = 'MEMBERSHIP'))::int AS "membershipOrders",
               (COUNT(*) FILTER (WHERE o."refundedAmount" > 0))::int AS "refundedOrders"
        FROM ${O} o WHERE ${paid}`,
      this.prisma.$queryRaw<Array<{ sold: number; refunded: number; canceled: number; member: number }>>`
        SELECT COALESCE(SUM(i."quantity"), 0)::int AS sold,
               COALESCE(SUM(i."quantity") FILTER (WHERE o."memberPurchase" AND ${live}), 0)::int AS member,
               COALESCE(SUM(CASE WHEN i."refundedAt" IS NOT NULL THEN i."quantity" ELSE 0 END), 0)::int AS refunded,
               COALESCE(SUM(CASE WHEN i."canceledAt" IS NOT NULL AND i."refundedAt" IS NULL THEN i."quantity" ELSE 0 END), 0)::int AS canceled
        FROM ${I} i JOIN ${O} o ON o."id" = i."orderId" WHERE ${paid}`,
      this.prisma.$queryRaw<Array<{ status: string; n: number }>>`
        SELECT o."status"::text AS status, COUNT(*)::int AS n FROM ${O} o WHERE ${inRange} GROUP BY o."status"`,
      this.prisma.$queryRaw<Array<{ bucket: string; revenue: Prisma.Decimal; orders: number }>>`
        SELECT ${bucketSql} AS bucket, COALESCE(SUM(o."totalAmount" - o."refundedAmount"), 0) AS revenue, COUNT(*)::int AS orders
        FROM ${O} o WHERE ${paid} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<Array<{ bucket: string; tickets: number }>>`
        SELECT ${bucketSql} AS bucket, COALESCE(SUM(i."quantity"), 0)::int AS tickets
        FROM ${I} i JOIN ${O} o ON o."id" = i."orderId" WHERE ${paid} AND ${live} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<Array<{ eventId: string; revenue: Prisma.Decimal; orders: number; buyers: number }>>`
        SELECT o."eventId", COALESCE(SUM(o."totalAmount" - o."refundedAmount"), 0) AS revenue, COUNT(*)::int AS orders, COUNT(DISTINCT o."userId")::int AS buyers
        FROM ${O} o WHERE ${paid} AND o."eventId" IS NOT NULL GROUP BY o."eventId"`,
      this.prisma.$queryRaw<Array<{ eventId: string; tickets: number; canceled: number }>>`
        SELECT o."eventId", COALESCE(SUM(i."quantity") FILTER (WHERE ${live}), 0)::int AS tickets,
               COALESCE(SUM(i."quantity") FILTER (WHERE NOT (${live})), 0)::int AS canceled
        FROM ${I} i JOIN ${O} o ON o."id" = i."orderId" WHERE ${paid} GROUP BY o."eventId"`,
      this.prisma.$queryRaw<Array<{ ticketTypeId: string | null; seat: boolean; quantity: number; canceled: number; revenue: Prisma.Decimal }>>`
        SELECT i."ticketTypeId", (i."seatId" IS NOT NULL) AS seat,
               COALESCE(SUM(i."quantity") FILTER (WHERE ${live}), 0)::int AS quantity,
               COALESCE(SUM(i."quantity") FILTER (WHERE NOT (${live})), 0)::int AS canceled,
               COALESCE(SUM(i."price" * i."quantity") FILTER (WHERE i."refundedAt" IS NULL), 0) AS revenue
        FROM ${I} i JOIN ${O} o ON o."id" = i."orderId" WHERE ${paid} GROUP BY i."ticketTypeId", (i."seatId" IS NOT NULL)`,
      this.prisma.$queryRaw<Array<{ n: number }>>`
        SELECT COUNT(*)::int AS n FROM (SELECT o."userId" FROM ${O} o WHERE ${paid} GROUP BY o."userId" HAVING COUNT(*) > 1) r`,
    ]);

    const s = summary[0];
    const gross = Number(s.gross);
    const refunded = Number(s.refunded);
    const statusCounts: Record<string, number> = {};
    for (const r of statuses) statusCounts[r.status] = r.n;
    const allOrders = Object.values(statusCounts).reduce((a, b) => a + b, 0);
    const ticketsByBucket = new Map(ticketSeries.map((t) => [t.bucket, t.tickets]));
    const ticketsByEvent = new Map(perEventTickets.map((t) => [t.eventId, t]));

    return {
      bucket,
      totals: {
        revenue: gross - refunded,
        ticketRevenue: gross - refunded - Number(s.membership),
        membershipRevenue: Number(s.membership),
        membershipOrders: s.membershipOrders,
        refundedOrders: s.refundedOrders,
        grossRevenue: gross,
        refundedAmount: refunded,
        discountAmount: Number(s.discounts),
        orders: s.orders,
        buyers: s.buyers,
        repeatBuyers: repeat[0]?.n ?? 0,
        ticketsSold: tickets[0].sold - tickets[0].refunded - tickets[0].canceled,
        ticketsRefunded: tickets[0].refunded,
        ticketsCanceled: tickets[0].canceled,
        // Of ticketsSold, those bought with a membership card (its discount or presale).
        ticketsViaMembership: tickets[0].member,
        averageOrderValue: s.orders > 0 ? Math.round((gross - refunded) / s.orders) : 0,
        conversionRate: allOrders > 0 ? Math.round((s.orders / allOrders) * 1000) / 10 : 0,
      },
      series: series.map((r) => ({ bucket: r.bucket, revenue: Number(r.revenue), orders: r.orders, tickets: ticketsByBucket.get(r.bucket) ?? 0 })),
      byEvent: perEvent
        .map((r) => ({ eventId: r.eventId, revenue: Number(r.revenue), orders: r.orders, buyers: r.buyers, tickets: ticketsByEvent.get(r.eventId)?.tickets ?? 0, canceled: ticketsByEvent.get(r.eventId)?.canceled ?? 0 }))
        .sort((a, b) => b.revenue - a.revenue),
      byTicketType: types.map((r) => ({ ticketTypeId: r.ticketTypeId, seat: r.seat, quantity: r.quantity, canceled: r.canceled, revenue: Number(r.revenue) })).sort((a, b) => b.revenue - a.revenue),
      byStatus: statusCounts,
    };
  }

  private empty(bucket: string) {
    return {
      bucket,
      totals: { revenue: 0, ticketRevenue: 0, membershipRevenue: 0, membershipOrders: 0, refundedOrders: 0, grossRevenue: 0, refundedAmount: 0, discountAmount: 0, orders: 0, buyers: 0, repeatBuyers: 0, ticketsSold: 0, ticketsRefunded: 0, ticketsCanceled: 0, ticketsViaMembership: 0, averageOrderValue: 0, conversionRate: 0 },
      series: [],
      byEvent: [],
      byTicketType: [],
      byStatus: {},
    };
  }
}
