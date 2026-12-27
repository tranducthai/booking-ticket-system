import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "crypto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { vnd } from "../activity-log/format";
import { EventServiceClient, UpstreamHttpError } from "../event-client/event-service.client";
import { OrderStatus } from "../generated/prisma";
import { MetricsService } from "../metrics/metrics.service";
import { PrismaService } from "../prisma/prisma.service";
import { HoldCartDto } from "./dto/hold-cart.dto";

type Acquired = { kind: "ticketType"; ticketTypeId: string; quantity: number };

/**
 * POST /cart/hold (docs/spec/08-api-contracts.md §3) — the write-path entry
 * point of the whole booking Saga (docs/spec/03-system-design.md, step 1).
 * Seat items are acquired in ONE atomic batch call (event-service's
 * SeatLockService.tryAcquireAll — docs/spec/12-resilience-and-failure-design.md
 * "atomic multi-seat hold"): all-or-nothing, no partial-hold rollback
 * needed for seats specifically. GA ticket-type items still go through the
 * sequential reserve-with-rollback path below since each is an independent
 * Postgres atomic UPDATE, not a Redis lock.
 */
@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);
  private readonly holdTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly eventClient: EventServiceClient,
    private readonly metrics: MetricsService,
    config: ConfigService,
  ) {
    this.holdTtlSeconds = Number(config.get<string>("HOLD_TTL_SECONDS") ?? 600);
  }

  async holdCart(userId: string, dto: HoldCartDto, afterQueueCheck?: () => Promise<void>) {
    const seatIds: string[] = [];
    const ticketTypeItems: Array<{ ticketTypeId: string; quantity: number }> = [];
    let requestedQuantity = 0;
    for (const item of dto.items) {
      if (item.seatId && item.ticketTypeId) {
        throw new BadRequestException("An item can't have both seatId and ticketTypeId");
      }
      if (item.seatId) {
        seatIds.push(item.seatId);
        requestedQuantity += 1;
      } else if (item.ticketTypeId) {
        const quantity = item.quantity ?? 1;
        ticketTypeItems.push({ ticketTypeId: item.ticketTypeId, quantity });
        requestedQuantity += quantity;
      } else {
        throw new BadRequestException("Each item needs either seatId or ticketTypeId");
      }
    }

    const { viaWaitingRoom, maxTicketsPerAccount } = await this.assertOnSaleAndWithinAccountLimit(userId, dto.eventId, requestedQuantity, afterQueueCheck);
    // Sales window (with a member's presale) + membership discount — event-service owns both.
    const purchase = await this.eventClient.purchaseCheck(
      dto.eventId,
      userId,
      [...new Set(ticketTypeItems.map((i) => i.ticketTypeId))],
      seatIds.length > 0,
    );

    const orderId = randomUUID();
    const itemsData: { ticketTypeId?: string; seatId?: string; price: number; quantity: number }[] = [];
    let subtotal = 0;
    // Admin promotions (event-service decides what applies and by how much, per ticket).
    let promotionDiscount = 0;
    const promotionNames = new Set<string>();
    const acquiredTicketTypes: Acquired[] = [];

    try {
      // Seats first, as one atomic batch — if any seat in the batch is
      // unavailable this throws immediately, before any GA reservation
      // (which would otherwise need its own rollback) is ever attempted.
      if (seatIds.length > 0) {
        const held = await this.eventClient.holdSeatsBatch(seatIds, orderId, userId, dto.eventId);
        for (const h of held) {
          itemsData.push({ seatId: h.seatId, price: h.price, quantity: 1 });
          subtotal += h.price;
          if (h.discount) {
            promotionDiscount += h.discount;
            if (h.promotionName) promotionNames.add(h.promotionName);
          }
        }
      }

      for (const { ticketTypeId, quantity } of ticketTypeItems) {
        const reserved = await this.eventClient.reserveTicketType(ticketTypeId, quantity);
        acquiredTicketTypes.push({ kind: "ticketType", ticketTypeId, quantity });
        // One item per admission: ticket-service issues one ticket (one QR)
        // per order item, and a customer can cancel tickets one at a time —
        // 3 GA tickets as a single quantity-3 item would be one QR for 3
        // people and only cancelable all together.
        for (let n = 0; n < quantity; n++) {
          itemsData.push({ ticketTypeId, price: reserved.price, quantity: 1 });
        }
        subtotal += reserved.price * quantity;
        if (reserved.discount) {
          promotionDiscount += reserved.discount * quantity;
          if (reserved.promotionName) promotionNames.add(reserved.promotionName);
        }
      }
    } catch (err) {
      await this.rollback(orderId, userId, seatIds, acquiredTicketTypes);
      // Event-service refusals are the buyer's answer, not a gateway fault: sold out is 409 (what a load test counts as
      // "lost the race"), any other 4xx is a plain 400 — only a real outage stays a 5xx.
      if (err instanceof UpstreamHttpError && err.httpStatus === 409) throw new ConflictException(err.message);
      if (err instanceof UpstreamHttpError && err.httpStatus >= 400 && err.httpStatus < 500) throw new BadRequestException(err.message);
      throw err;
    }

    // The promotion comes off first (it is per ticket); a membership discount then applies to what's left.
    const discountAmount = Math.min(subtotal, promotionDiscount);
    const memberDiscountAmount = Math.floor(((subtotal - discountAmount) * purchase.discountPercent) / 100);
    const order = await this.prisma.order.create({
      data: {
        id: orderId,
        userId,
        eventId: dto.eventId,
        subtotal,
        // discountCode carries the promotion's name for the receipt (there are no typed codes).
        discountAmount,
        discountCode: promotionNames.size > 0 ? [...promotionNames].join(", ").slice(0, 200) : null,
        memberDiscountAmount,
        memberPurchase: purchase.discountPercent > 0 || purchase.presale,
        totalAmount: subtotal - discountAmount - memberDiscountAmount,
        expiresAt: new Date(Date.now() + this.holdTtlSeconds * 1000),
        items: { create: itemsData },
      },
      include: { items: true },
    });
    if (maxTicketsPerAccount != null && (await this.ticketsHeld(userId, dto.eventId, order.createdAt)) > maxTicketsPerAccount) {
      // The cap was checked before any inventory was reserved, so parallel requests could all pass it. Counting
      // again over the orders opened up to this one keeps the earliest within the cap and undoes the later ones.
      await this.prisma.$transaction([
        this.prisma.orderItem.deleteMany({ where: { orderId } }),
        this.prisma.order.delete({ where: { id: orderId } }),
      ]);
      await this.rollback(orderId, userId, seatIds, acquiredTicketTypes);
      throw new BadRequestException(`Mỗi tài khoản chỉ được mua tối đa ${maxTicketsPerAccount} vé cho sự kiện này.`);
    }
    this.metrics.ordersCreatedTotal.inc();
    const quantity = order.items.reduce((sum, i) => sum + i.quantity, 0);
    await this.activity.record({
      action: "order.created",
      targetType: "order",
      targetId: order.id,
      eventId: order.eventId,
      subjectUserId: userId,
      summary:
        `Giữ ${quantity} vé, tạm tính ${vnd(order.totalAmount)} (giao dịch #${order.id.slice(0, 8)})` +
        (discountAmount > 0 ? ` — khuyến mãi ${order.discountCode} giảm ${vnd(discountAmount)}` : "") +
        (memberDiscountAmount > 0 ? ` — giảm ${vnd(memberDiscountAmount)} nhờ thẻ thành viên ${purchase.artistName}` : "") +
        (purchase.presale ? " — mua sớm dành cho thành viên" : ""),
      metadata: { quantity, totalAmount: Number(order.totalAmount), discountAmount, memberDiscountAmount, presale: purchase.presale },
    });
    if (viaWaitingRoom) {
      // The buyer's turn is over once they hold tickets — free their slot for the next person in line. Best effort:
      // if this call fails the slot still frees itself when the turn times out.
      await this.eventClient.completeWaitingRoomTurn(dto.eventId, userId).catch((err: Error) => {
        this.logger.warn(`Could not end the waiting-room turn of ${userId} on ${dto.eventId}: ${err.message}`);
      });
    }
    return order;
  }

  /**
   * Checked before any inventory is reserved — the only point with userId +
   * eventId + requested quantity all in hand, so a user who's already at
   * the cap fails fast instead of tying up a seat/GA slot first. Counts
   * every non-terminal-failed order (PENDING_PAYMENT/PAID/TICKET_ISSUED);
   * CANCELED/EXPIRED orders released their inventory and shouldn't count
   * against the cap, and neither do tickets the holder canceled
   * (OrderItem.canceledAt, OrdersService.cancelTicket).
   */
  private async assertOnSaleAndWithinAccountLimit(
    userId: string,
    eventId: string,
    requestedQuantity: number,
    afterQueueCheck?: () => Promise<void>,
  ): Promise<{ viaWaitingRoom: boolean; maxTicketsPerAccount: number | null }> {
    const event = await this.eventClient.getEvent(eventId, { forHold: true });
    // Sales stop the
    // moment the organizer files a cancellation request, not only once an
    // admin approves it.
    if (event.status !== "PUBLISHED" || !event.isPublic || event.cancelRequestedAt) {
      throw new BadRequestException("Sự kiện không còn mở bán");
    }
    // An event selling through the waiting room (highDemand, as event-service reports it for holds) only accepts
    // holds from accounts the queue has let in — otherwise a bot could skip the line and hold here directly.
    const viaWaitingRoom = event.highDemand;
    if (viaWaitingRoom && !(await this.eventClient.isWaitingRoomAdmitted(eventId, userId))) {
      throw new ForbiddenException("Sự kiện đang dùng phòng chờ — vui lòng xếp hàng trước khi giữ vé");
    }
    await afterQueueCheck?.();
    if (event.maxTicketsPerAccount == null) return { viaWaitingRoom, maxTicketsPerAccount: null };

    const alreadyHeld = await this.ticketsHeld(userId, eventId);

    if (alreadyHeld + requestedQuantity > event.maxTicketsPerAccount) {
      const remaining = Math.max(0, event.maxTicketsPerAccount - alreadyHeld);
      throw new BadRequestException(
        `Mỗi tài khoản chỉ được mua tối đa ${event.maxTicketsPerAccount} vé cho sự kiện này (còn lại ${remaining}).`,
      );
    }
    return { viaWaitingRoom, maxTicketsPerAccount: event.maxTicketsPerAccount };
  }

  /**
   * Tickets this account holds for the event: every PENDING_PAYMENT/PAID/TICKET_ISSUED order, minus tickets the
   * holder canceled (they may buy another one). `createdUpTo` limits it to orders opened no later than that moment.
   */
  private async ticketsHeld(userId: string, eventId: string, createdUpTo?: Date): Promise<number> {
    const orders = await this.prisma.order.findMany({
      where: {
        userId,
        eventId,
        status: { in: [OrderStatus.PENDING_PAYMENT, OrderStatus.PAID, OrderStatus.TICKET_ISSUED] },
        ...(createdUpTo ? { createdAt: { lte: createdUpTo } } : {}),
      },
      include: { items: { where: { canceledAt: null } } },
    });
    return orders.reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0);
  }

  /**
   * Best-effort compensating release. Seats: only released if the batch
   * hold itself succeeded before a later GA reservation failed (releasing
   * seats that were never actually acquired is a harmless no-op on
   * event-service's side — releaseIfOwner just finds nothing to release).
   * StaleHoldSweeper (event-service, Phase 8c) reconciles anything missed.
   */
  private async rollback(orderId: string, userId: string, seatIds: string[], ticketTypes: Acquired[]): Promise<void> {
    for (const seatId of seatIds) {
      try {
        await this.eventClient.releaseSeat(seatId, orderId, userId);
      } catch (err) {
        this.logger.error(`Rollback release failed for seat ${seatId}: ${(err as Error).message}`);
      }
    }
    for (const a of ticketTypes) {
      try {
        await this.eventClient.releaseTicketType(a.ticketTypeId, a.quantity);
      } catch (err) {
        this.logger.error(`Rollback release failed for ${JSON.stringify(a)}: ${(err as Error).message}`);
      }
    }
  }
}
