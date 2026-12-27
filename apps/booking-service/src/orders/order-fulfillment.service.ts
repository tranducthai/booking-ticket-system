import { ConflictException, Injectable, Logger } from "@nestjs/common";
import { EXCHANGES, OrderPaidPayload, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { vnd } from "../activity-log/format";
import { EventServiceClient } from "../event-client/event-service.client";
import { Order, OrderItem, OrderKind, OrderStatus } from "../generated/prisma";
import { MetricsService } from "../metrics/metrics.service";
import { HoldsReleaseService } from "./holds-release.service";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";

/**
 * PENDING_PAYMENT -> PAID and everything that goes with it: confirm held
 * seats, publish OrderPaid (ticket-service issues
 * the tickets). Shared by the payment saga (PaymentEventsConsumer, after a
 * gateway confirms money moved) and free orders (OrdersService.confirmFree —
 * a 0đ order never goes through a gateway).
 */
@Injectable()
export class OrderFulfillmentService {
  private readonly logger = new Logger(OrderFulfillmentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly eventClient: EventServiceClient,
    private readonly holdsRelease: HoldsReleaseService,
    private readonly rabbit: RabbitMqService,
    private readonly metrics: MetricsService,
  ) {}

  /** `order` must be PENDING_PAYMENT (callers check). */
  async markPaid(order: Order & { items: OrderItem[] }, meta: { paymentId?: string; method?: string; free?: boolean }): Promise<void> {
    if (order.kind === OrderKind.MEMBERSHIP) return this.activateMembership(order, meta);
    // Ticket resale was removed; its open listings and pending RESALE orders were closed by the
    // 20261211090000_close_resale migration. A RESALE order must never be fulfilled from its items.
    if (order.kind === OrderKind.RESALE) throw new ConflictException("Bán lại vé đã ngừng hoạt động");
    if (!order.eventId) throw new Error(`Ticket order ${order.id} has no eventId`);
    const eventId = order.eventId;

    // Only seats need an explicit confirm — GA quantity was already
    // permanently decremented at reserve time (event-service holds.service.ts).
    let anyHoldLost = false;
    for (const item of order.items) {
      if (item.seatId) {
        const { holdLost } = await this.eventClient.confirmSeat(item.seatId, order.id, order.userId);
        if (holdLost) anyHoldLost = true;
      }
    }

    if (anyHoldLost && meta.free) {
      // Nothing was paid — the buyer just picks again.
      throw new ConflictException("Ghế đã hết thời gian giữ — vui lòng chọn lại");
    }
    if (anyHoldLost) {
      // Payment already succeeded (real money moved) but a seat's hold ran
      // out before confirm — the order must NOT become PAID/ticketed for a
      // seat that's no longer held. A lost hold on ANY item cancels the
      // WHOLE order (never oversells). There is no automatic refund: the
      // payment is left for an admin to settle by hand.
      this.logger.error(`Order ${order.id}: lost hold on confirm — order canceled, payment needs manual handling`);
      await this.holdsRelease.releaseOnce(order);
      await this.prisma.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING_PAYMENT },
        data: { status: OrderStatus.CANCELED, paymentInProgress: false },
      });
      await this.activity.record({
        action: "order.hold_lost",
        targetType: "order",
        targetId: order.id,
        eventId: order.eventId,
        subjectUserId: order.userId,
        summary: `Mất giữ ghế khi xác nhận giao dịch #${order.id.slice(0, 8)} — giao dịch bị hủy, khoản đã thanh toán cần xử lý thủ công`,
      });
      return;
    }

    // Claimed only from PENDING_PAYMENT: two PaymentSucceeded deliveries handled side by side (prefetch > 1) both
    // pass the consumer's status check, and only the one that flips the order may issue its tickets.
    const { count } = await this.prisma.order.updateMany({
      where: { id: order.id, status: OrderStatus.PENDING_PAYMENT },
      data: { status: OrderStatus.PAID },
    });
    if (count === 0) {
      this.logger.warn(`Order ${order.id} was settled concurrently — not paying it twice`);
      return;
    }
    this.metrics.ordersPaidTotal.inc();
    this.metrics.holdToPaidSeconds.observe((Date.now() - order.createdAt.getTime()) / 1000);
    // The organizer's "who bought tickets" trail (docs/spec/14 §2).
    const quantity = order.items.reduce((sum, i) => sum + i.quantity, 0);
    await this.activity.record({
      action: "order.paid",
      targetType: "order",
      targetId: order.id,
      eventId: order.eventId,
      subjectUserId: order.userId,
      summary: meta.free
        ? `Đăng ký miễn phí ${quantity} vé (giao dịch #${order.id.slice(0, 8)})`
        : `Thanh toán thành công ${quantity} vé — ${vnd(order.totalAmount)} (giao dịch #${order.id.slice(0, 8)})`,
      metadata: { quantity, totalAmount: Number(order.totalAmount), paymentId: meta.paymentId, method: meta.method },
    });

    const payload: OrderPaidPayload = {
      orderId: order.id,
      userId: order.userId,
      eventId,
      items: order.items.map((item) => ({
        orderItemId: item.id,
        ticketTypeId: item.ticketTypeId ?? undefined,
        seatId: item.seatId ?? undefined,
        quantity: item.quantity,
        price: Number(item.price),
      })),
    };
    await this.rabbit.publish(EXCHANGES.BOOKING, ROUTING_KEYS.ORDER_PAID, payload);
  }

  /**
   * A paid membership order activates the card in event-service — no tickets,
   * no OrderPaid. The order goes straight to PAID, its final state. If
   * event-service is down this throws: the payment consumer's nack retries it
   * through the DLQ, and activation is idempotent on the order id.
   */
  private async activateMembership(order: Order, meta: { paymentId?: string; method?: string; free?: boolean }): Promise<void> {
    const card = await this.eventClient.activateMembership({
      orderId: order.id,
      planId: order.membershipPlanId!,
      userId: order.userId,
      pricePaid: Number(order.totalAmount),
    });
    await this.prisma.order.update({ where: { id: order.id }, data: { status: OrderStatus.PAID } });
    this.metrics.ordersPaidTotal.inc();
    await this.activity.record({
      action: "membership.activated",
      targetType: "order",
      targetId: order.id,
      subjectUserId: order.userId,
      summary: meta.free
        ? `Đăng ký ${order.itemLabel ?? "thẻ thành viên"} — thẻ ${card.cardNumber}`
        : `Mua ${order.itemLabel ?? "thẻ thành viên"} — ${vnd(order.totalAmount)}, thẻ ${card.cardNumber}`,
      metadata: { cardNumber: card.cardNumber, paymentId: meta.paymentId, method: meta.method },
    });
  }
}
