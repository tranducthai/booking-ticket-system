import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { EXCHANGES, OrderCanceledPayload, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { vnd } from "../activity-log/format";
import { Prisma, OrderKind, OrderStatus, RefundRequestStatus } from "../generated/prisma";
import { Role } from "../auth/role";
import { EventServiceClient } from "../event-client/event-service.client";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { PrismaService } from "../prisma/prisma.service";
import { TicketServiceClient } from "../ticket-client/ticket-service.client";
import { UserServiceClient } from "../user-client/user-service.client";
import { GetOrderStatsDto } from "./dto/get-order-stats.dto";
import { PAID_ORDER_WHERE, paidOrderSql } from "../stats/paid-orders";
import { ListOrdersDto } from "./dto/list-orders.dto";
import { HoldsReleaseService } from "./holds-release.service";
import { OrderFulfillmentService } from "./order-fulfillment.service";
import { paidForItem, performanceStart, REFUND_REQUEST_DEADLINE_DAYS, requestDeadline } from "../refunds/refund-requests.service";


@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly eventClient: EventServiceClient,
    private readonly holdsRelease: HoldsReleaseService,
    private readonly fulfillment: OrderFulfillmentService,
    private readonly rabbit: RabbitMqService,
    private readonly ticketClient: TicketServiceClient,
    private readonly users: UserServiceClient,
  ) {}

  /**
   * An event's buyer list (organizer of the event, or admin): every paid ticket order — first sales and past resale
   * purchases — with the buyer's contact and what they bought. The caller hides money from an organizer.
   */
  async eventBuyers(eventId: string, actor: { userId: string; role: Role }) {
    if (actor.role !== Role.ADMIN) {
      const event = await this.eventClient.getEvent(eventId);
      if (event.organizerId !== actor.userId) throw new ForbiddenException("Bạn không sở hữu sự kiện này");
    }
    const orders = await this.prisma.order.findMany({
      where: { AND: [{ eventId, kind: { in: [OrderKind.TICKETS, OrderKind.RESALE] } }, PAID_ORDER_WHERE] },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });
    const contacts = await this.users.contacts([...new Set(orders.map((o) => o.userId))]);
    // Tickets whose holder asked to cancel and is waiting for an admin (refund-requests.service.ts) — still valid.
    const pendingRefunds = await this.prisma.refundRequest.findMany({
      where: { eventId, status: RefundRequestStatus.PENDING },
      select: { orderItemId: true, createdAt: true },
    });
    const refundRequestedAt = new Map(pendingRefunds.map((r) => [r.orderItemId, r.createdAt]));
    return orders.map((o) => {
      const c = contacts.get(o.userId);
      return {
        orderId: o.id,
        kind: o.kind,
        status: o.status,
        createdAt: o.createdAt,
        userId: o.userId,
        fullName: c?.fullName ?? null,
        email: c?.email ?? null,
        phone: c?.phone ?? null,
        totalAmount: Number(o.totalAmount),
        items: o.items.map((i) => ({
          id: i.id,
          ticketTypeId: i.ticketTypeId,
          seatId: i.seatId,
          quantity: i.quantity,
          price: Number(i.price),
          canceledAt: i.canceledAt,
          refundedAt: i.refundedAt,
          transferredAt: i.transferredAt,
          refundRequestedAt: refundRequestedAt.get(i.id) ?? null,
        })),
      };
    });
  }

  async findOwned(orderId: string, userId: string) {
    const order = await this.getOwnedOrder(orderId, userId);
    return order;
  }

  /** Customer's own orders, paginated (docs/spec/08-api-contracts.md §3). */
  async listMine(userId: string, query: ListOrdersDto) {
    return this.paginate({ userId }, query);
  }

  /**
   * Organizer/admin dashboard view — filterable by event/status, not scoped
   * to one user. An organizer must name one of their OWN events: without
   * this, any organizer could page through every customer's orders.
   */
  async listForDashboard(actor: { userId: string; role: Role }, query: ListOrdersDto) {
    if (actor.role !== Role.ADMIN) {
      if (!query.eventId) {
        throw new BadRequestException("eventId is required");
      }
      const event = await this.eventClient.getEvent(query.eventId);
      if (event.organizerId !== actor.userId) {
        throw new ForbiddenException("You do not own this event");
      }
    }
    const where: { userId?: string; eventId?: string; status?: OrderStatus } = {};
    if (query.eventId) where.eventId = query.eventId;
    if (query.userId && actor.role === Role.ADMIN) where.userId = query.userId;
    if (query.status) where.status = query.status;
    return this.paginate(where, query);
  }

  /**
   * Called by Payment Service (via its internal BookingServiceClient) the
   * moment a payment attempt actually starts — docs/spec/12-resilience-and-failure-design.md
   * "hold extension on payment start". Flags the order so the sweeper skips
   * it as a payment in progress. The hold is NOT extended: the countdown the
   * customer sees is the whole window.
   */
  async startPayment(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) {
      throw new NotFoundException("Order not found");
    }
    if (order.userId !== userId) {
      throw new ForbiddenException("You do not own this order");
    }
    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new BadRequestException(`Order is ${order.status}, not payable`);
    }

    // The hold lasts exactly the 10 minutes of the checkout countdown — no extension once a payment starts.
    if (order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("Giao dịch đã hết thời gian giữ vé — vui lòng đặt lại");
    }

    await this.prisma.order.update({ where: { id: order.id }, data: { paymentInProgress: true } });
    return { ok: true };
  }

  /**
   * Customer-initiated cancel before payment. Releases synchronously (rather
   * than via the OrderCanceled broker event, which is reserved for the
   * post-payment path — see cancelTicket()) because
   * nothing downstream has any state yet: no Ticket exists, and the seat map
   * should flip back to Available immediately for anyone watching it.
   */
  async cancel(orderId: string, userId: string) {
    const order = await this.getOwnedOrder(orderId, userId);
    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new BadRequestException("Only a pending order can be canceled this way");
    }

    await this.holdsRelease.releaseOnce(order);

    const canceled = await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.CANCELED },
      include: { items: true },
    });
    await this.activity.record({
      action: "order.canceled",
      targetType: "order",
      targetId: orderId,
      eventId: order.eventId,
      subjectUserId: userId,
      summary: `Hủy giao dịch #${orderId.slice(0, 8)} trước khi thanh toán`,
    });
    return canceled;
  }

  /**
   * The holder cancels one issued FREE ticket (a paid one needs a refund request), until the same deadline as refund
   * requests. ticket-service voids
   * the ticket first (ISSUED only, so a used
   * ticket is refused there); then the order item is marked canceledAt and
   * OrderCanceled (partial) goes out: event-service
   * puts the seat / GA slot back on sale. The order keeps its status and its
   * money; the canceled ticket stops counting against maxTicketsPerAccount
   * (cart.service.ts), so the buyer can get another one.
   * Retrying is safe: both steps are no-ops once done.
   */
  async cancelTicket(ticketId: string, userId: string) {
    // Only a free ticket is canceled straight away; a paid one goes through a refund request (refund-requests.service.ts).
    const held = await this.ticketClient.get(ticketId);
    if (held.userId !== userId) throw new NotFoundException("Không tìm thấy vé của bạn");
    const heldItem = await this.prisma.orderItem.findUnique({ where: { id: held.orderItemId }, include: { order: true } });
    if (heldItem && paidForItem(heldItem, heldItem.order) > 0) {
      throw new BadRequestException("Vé có phí: hãy gửi yêu cầu hủy vé để được hoàn tiền");
    }
    if (heldItem) {
      const event = await this.eventClient.getEvent(held.eventId);
      if (Date.now() >= requestDeadline(performanceStart(event, heldItem.ticketTypeId)).getTime()) {
        throw new BadRequestException(`Đã quá hạn hủy vé (chỉ hủy được đến ${REFUND_REQUEST_DEADLINE_DAYS} ngày trước suất diễn)`);
      }
    }
    const ticket = await this.ticketClient.ownerCancel(ticketId, userId);
    const item = await this.prisma.orderItem.findUnique({ where: { id: ticket.orderItemId }, include: { order: true } });
    if (!item || item.order.userId !== userId || !item.order.eventId) {
      this.logger.error(`Ticket ${ticketId} canceled but its order item ${ticket.orderItemId} isn't one of user ${userId}'s event orders`);
      throw new NotFoundException("Không tìm thấy giao dịch của vé");
    }
    const { count } = await this.prisma.orderItem.updateMany({
      where: { id: item.id, canceledAt: null, refundedAt: null },
      data: { canceledAt: new Date() },
    });
    if (count === 1) {
      await this.activity.record({
        action: "order.ticket_canceled",
        targetType: "order",
        targetId: item.orderId,
        eventId: item.order.eventId,
        subjectUserId: userId,
        summary: `Giao dịch #${item.orderId.slice(0, 8)}: chủ vé hủy vé #${ticketId.slice(0, 8)} (không hoàn tiền)`,
        metadata: { ticketId, orderItemId: item.id },
      });
      const payload: OrderCanceledPayload = {
        orderId: item.orderId,
        userId,
        eventId: item.order.eventId,
        items: [{ orderItemId: item.id, ticketTypeId: item.ticketTypeId ?? undefined, seatId: item.seatId ?? undefined, quantity: item.quantity }],
        partial: true,
      };
      await this.rabbit.publish(EXCHANGES.BOOKING, ROUTING_KEYS.ORDER_CANCELED, payload);
    }
    return { ticketId, orderItemId: item.id, orderId: item.orderId, canceled: true };
  }

  /**
   * A 0đ order (free tickets, or a 100% discount) is never sent to a payment
   * gateway: confirming it here fulfils it directly — same path as a paid
   * order (OrderFulfillmentService), so tickets are issued the same way.
   * The conditional claim on paymentInProgress makes a double click (or two
   * tabs) fulfil it once.
   */
  async confirmFree(orderId: string, userId: string) {
    const order = await this.getOwnedOrder(orderId, userId);
    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new BadRequestException("Giao dịch không ở trạng thái chờ xác nhận");
    }
    if (Number(order.totalAmount) !== 0) {
      throw new BadRequestException("Giao dịch có phí — vui lòng thanh toán");
    }
    if (order.expiresAt && order.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException("Giao dịch giữ chỗ đã hết hạn — vui lòng đăng ký lại");
    }
    const { count } = await this.prisma.order.updateMany({
      where: { id: orderId, status: OrderStatus.PENDING_PAYMENT, paymentInProgress: false },
      data: { paymentInProgress: true },
    });
    if (count === 0) throw new ConflictException("Giao dịch đang được xử lý");
    try {
      await this.fulfillment.markPaid(order, { method: "free", free: true });
    } catch (err) {
      await this.prisma.order.update({ where: { id: orderId }, data: { paymentInProgress: false } });
      throw err;
    }
    return this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  }

  private async getOwnedOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) {
      throw new NotFoundException("Order not found");
    }
    if (order.userId !== userId) {
      throw new ForbiddenException("You do not own this order");
    }
    return order;
  }

  /**
   * docs/spec/01-business-analysis.md §3.2 "Track ticket sales in real time
   * (dashboard)" — organizer-scoped revenue for one of their own events.
   * Ownership is checked here (not left to the frontend) by asking Event
   * Service who owns `eventId`, the same cross-service pattern
   * applyDiscount() above already uses.
   */
  async getEventStats(eventId: string, actor: { userId: string; role: Role }, query: GetOrderStatsDto) {
    const event = await this.eventClient.getEvent(eventId);
    if (actor.role !== Role.ADMIN && event.organizerId !== actor.userId) {
      throw new ForbiddenException("You do not own this event");
    }
    const stats = await this.computeStats({ eventId }, eventId, query.days ?? 30);
    return { eventId, eventTitle: event.title, ...stats };
  }

  /** §3.3 "View system-wide reports & statistics" — admin-only, enforced in the controller (no eventId scope to check ownership against here). */
  async getSystemStats(query: GetOrderStatsDto) {
    const days = query.days ?? 30;
    const [stats, topEvents] = await Promise.all([
      this.computeStats({}, undefined, days),
      this.topEventsByRevenue(days),
    ]);
    return { ...stats, topEvents };
  }

  private async computeStats(where: Prisma.OrderWhereInput, eventId: string | undefined, days: number) {
    // Past resale orders (feature removed) were money between two customers — the ticket was already counted when first sold.
    where = { ...where, kind: { not: OrderKind.RESALE } };
    const paidWhere: Prisma.OrderWhereInput = { AND: [where, PAID_ORDER_WHERE] };
    const [revenueAgg, statusGroups, ticketsAgg, dailyRevenue, paidOrders] = await Promise.all([
      this.prisma.order.aggregate({ where: paidWhere, _sum: { totalAmount: true, refundedAmount: true } }),
      this.prisma.order.groupBy({ by: ["status"], where, _count: { _all: true } }),
      this.prisma.orderItem.aggregate({ where: { order: paidWhere, refundedAt: null }, _sum: { quantity: true } }),
      this.dailyRevenue(eventId, days),
      this.prisma.order.count({ where: paidWhere }),
    ]);

    const byStatus = Object.fromEntries(Object.values(OrderStatus).map((s) => [s, 0])) as Record<OrderStatus, number>;
    for (const g of statusGroups) byStatus[g.status] = g._count._all;

    return {
      totalRevenue: Number(revenueAgg._sum.totalAmount ?? 0) - Number(revenueAgg._sum.refundedAmount ?? 0),
      totalOrders: paidOrders,
      totalTicketsSold: ticketsAgg._sum.quantity ?? 0,
      byStatus,
      dailyRevenue,
    };
  }

  /** Prisma has no date_trunc — raw SQL is the only way to bucket by day without pulling every row into Node. */
  private async dailyRevenue(eventId: string | undefined, days: number) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const paid = paidOrderSql(this.prisma.table("OrderItem"));
    const scope = eventId ? Prisma.sql`o."eventId" = ${eventId}` : Prisma.sql`TRUE`;
    const rows = await this.prisma.$queryRaw<Array<{ day: Date; revenue: Prisma.Decimal; orders: number }>>`
      SELECT date_trunc('day', o."createdAt") AS day, COALESCE(SUM(o."totalAmount" - o."refundedAmount"), 0) AS revenue, COUNT(*)::int AS orders
      FROM ${this.prisma.table("Order")} o
      WHERE ${paid} AND o."kind" <> 'RESALE' AND o."createdAt" >= ${since} AND ${scope}
      GROUP BY day ORDER BY day ASC
    `;
    return rows.map((r) => ({ date: r.day.toISOString().slice(0, 10), revenue: Number(r.revenue), orders: r.orders }));
  }

  /** Admin-only "trending events" proxy — top 5 by revenue in the window. */
  private async topEventsByRevenue(days: number) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.$queryRaw<Array<{ eventId: string; revenue: Prisma.Decimal; orders: number }>>`
      SELECT o."eventId", COALESCE(SUM(o."totalAmount" - o."refundedAmount"), 0) AS revenue, COUNT(*)::int AS orders
      FROM ${this.prisma.table("Order")} o
      WHERE ${paidOrderSql(this.prisma.table("OrderItem"))} AND o."createdAt" >= ${since} AND o."eventId" IS NOT NULL AND o."kind" <> 'RESALE'
      GROUP BY o."eventId" ORDER BY revenue DESC LIMIT 5
    `;
    return rows.map((r) => ({ eventId: r.eventId, revenue: Number(r.revenue), orders: r.orders }));
  }

  private async paginate(where: { userId?: string; eventId?: string; status?: OrderStatus }, query: ListOrdersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return { data, page, limit, total };
  }
}
