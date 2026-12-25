import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { EXCHANGES, OrderCanceledPayload, RefundRequestDecidedPayload, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { vnd } from "../activity-log/format";
import { EventServiceClient } from "../event-client/event-service.client";
import { OrderStatus, Prisma, RefundRequest, RefundRequestStatus } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { TicketServiceClient } from "../ticket-client/ticket-service.client";
import { UserServiceClient } from "../user-client/user-service.client";
import { CreateRefundRequestDto } from "./dto/create-refund-request.dto";
import { ListRefundRequestsDto } from "./dto/list-refund-requests.dto";

/** A ticket can be canceled (and refunded) until this many days before its performance starts. */
export const REFUND_REQUEST_DEADLINE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** "HT-1A2B3C4D" — the short code buyers and admins quote. */
export const refundCode = (id: string) => `HT-${id.slice(0, 8).toUpperCase()}`;

/** What one item cost its buyer: its price share of the order total, so order-level discounts are shared out. */
export function paidForItem(item: { price: Prisma.Decimal | number; quantity: number }, order: { subtotal: Prisma.Decimal | number; totalAmount: Prisma.Decimal | number }): number {
  const line = Number(item.price) * item.quantity;
  const subtotal = Number(order.subtotal);
  if (subtotal <= 0 || line <= 0) return 0;
  return Math.round((line * Number(order.totalAmount)) / subtotal);
}

/** When the ticket's performance starts: its tier's showtime on a multi-date event, else the event's start. */
export function performanceStart(event: { startTime: string; ticketTypes?: { id: string; showtimeId: string | null }[]; showtimes?: { id: string; startTime: string }[] }, ticketTypeId: string | null): Date {
  const showtimeId = ticketTypeId ? event.ticketTypes?.find((t) => t.id === ticketTypeId)?.showtimeId : null;
  const showtime = showtimeId ? event.showtimes?.find((s) => s.id === showtimeId) : undefined;
  return new Date(showtime?.startTime ?? event.startTime);
}

export const requestDeadline = (startsAt: Date) => new Date(startsAt.getTime() - REFUND_REQUEST_DEADLINE_DAYS * DAY_MS);

/**
 * Refund requests: the buyer asks to cancel a ticket and get the full price back. There is no automatic refund — an
 * admin transfers the money to the bank account the buyer gave, then approves; approving cancels the ticket (seat or
 * slot back on sale) and emails the buyer. While the request waits the ticket stays usable; a rejection leaves it as it
 * was. Requests are taken until REFUND_REQUEST_DEADLINE_DAYS before the ticket's performance.
 */
@Injectable()
export class RefundRequestsService {
  private readonly logger = new Logger(RefundRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly eventClient: EventServiceClient,
    private readonly ticketClient: TicketServiceClient,
    private readonly users: UserServiceClient,
    private readonly rabbit: RabbitMqService,
  ) {}

  /**
   * What the buyer sees before (and after) asking: the amount they'd get back, the deadline, whether they can still
   * ask, and their latest request for this ticket.
   */
  async forTicket(ticketId: string, userId: string) {
    const { ticket, item, startsAt } = await this.loadTicket(ticketId, userId);
    const amount = paidForItem(item, item.order);
    const deadline = requestDeadline(startsAt);
    const latest = await this.prisma.refundRequest.findFirst({ where: { ticketId }, orderBy: { createdAt: "desc" } });
    const open = latest?.status === RefundRequestStatus.PENDING;
    const canRequest = !open && ticket.status === "ISSUED" && !item.canceledAt && !item.refundedAt && Date.now() < deadline.getTime();
    return {
      ticketId,
      amount,
      performanceStartsAt: startsAt.toISOString(),
      deadline: deadline.toISOString(),
      deadlinePassed: Date.now() >= deadline.getTime(),
      canRequest,
      request: latest ? this.buyerView(latest) : null,
    };
  }

  async create(ticketId: string, userId: string, dto: CreateRefundRequestDto) {
    const { ticket, item, event, startsAt } = await this.loadTicket(ticketId, userId);
    if (ticket.status !== "ISSUED" || item.canceledAt || item.refundedAt) throw new ConflictException("Vé này không còn hủy được");
    if (Date.now() >= requestDeadline(startsAt).getTime()) {
      throw new BadRequestException(`Đã quá hạn hủy vé (chỉ hủy được đến ${REFUND_REQUEST_DEADLINE_DAYS} ngày trước suất diễn)`);
    }
    const amount = paidForItem(item, item.order);
    if (amount <= 0) throw new BadRequestException("Vé miễn phí không cần hoàn tiền — bạn có thể hủy vé trực tiếp");
    const reasonNote = dto.reasonNote?.trim() || null;
    if (dto.reason === "Lý do khác" && !reasonNote) throw new BadRequestException("Vui lòng cho biết lý do hủy vé");

    const ticketLabel = await this.ticketLabel(event, item);
    let created: RefundRequest;
    try {
      created = await this.prisma.refundRequest.create({
        data: {
          ticketId,
          orderId: item.orderId,
          orderItemId: item.id,
          eventId: ticket.eventId,
          userId,
          amount,
          ticketLabel,
          performanceStartsAt: startsAt,
          reason: dto.reason,
          reasonNote,
          bankCode: dto.bankCode,
          bankName: dto.bankName.trim(),
          accountNumber: dto.accountNumber.replace(/\s+/g, ""),
          accountName: dto.accountName.trim().toUpperCase(),
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Vé này đang có yêu cầu hoàn tiền chờ duyệt");
      throw err;
    }
    await this.activity.record({
      action: "refund_request.created",
      targetType: "refund_request",
      targetId: created.id,
      eventId: ticket.eventId,
      subjectUserId: userId,
      summary: `Yêu cầu hủy vé ${refundCode(created.id)} (${ticketLabel}): hoàn ${vnd(amount)}`,
      metadata: { ticketId, orderId: item.orderId },
    });
    return this.buyerView(created);
  }

  /** The buyer's own requests waiting for an admin, newest first. */
  async minePending(userId: string) {
    const rows = await this.prisma.refundRequest.findMany({ where: { userId, status: RefundRequestStatus.PENDING }, orderBy: { createdAt: "desc" } });
    return rows.map((r) => this.buyerView(r));
  }

  /** The buyer takes back a request nobody decided yet — the ticket was never touched, so nothing else changes. */
  async withdraw(id: string, userId: string) {
    const request = await this.prisma.refundRequest.findUnique({ where: { id } });
    if (!request || request.userId !== userId) throw new NotFoundException("Không tìm thấy yêu cầu");
    if (request.status === RefundRequestStatus.WITHDRAWN) return this.buyerView(request);
    const { count } = await this.prisma.refundRequest.updateMany({ where: { id, status: RefundRequestStatus.PENDING }, data: { status: RefundRequestStatus.WITHDRAWN } });
    if (count === 0) throw new ConflictException("Yêu cầu đã được xử lý, không rút lại được");
    await this.activity.record({
      action: "refund_request.withdrawn",
      targetType: "refund_request",
      targetId: id,
      eventId: request.eventId,
      subjectUserId: userId,
      summary: `Rút yêu cầu hủy vé ${refundCode(id)}`,
    });
    return this.buyerView({ ...request, status: RefundRequestStatus.WITHDRAWN });
  }

  /** Admin queue: one status at a time, newest first (oldest first while pending — those are the ones waiting). */
  async list(query: ListRefundRequestsDto) {
    // The queue opens on what's waiting; one buyer's page lists all of theirs.
    const status = query.status ?? (query.userId ? undefined : RefundRequestStatus.PENDING);
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const where: Prisma.RefundRequestWhereInput = { ...(status ? { status } : {}), ...(query.userId ? { userId: query.userId } : {}) };
    const q = query.q?.trim();
    if (q) {
      const code = q.replace(/^HT-?/i, "").toLowerCase();
      where.OR = [{ id: { startsWith: code } }, { accountName: { contains: q, mode: "insensitive" } }, { ticketLabel: { contains: q, mode: "insensitive" } }];
    }
    const [rows, total, counts] = await Promise.all([
      this.prisma.refundRequest.findMany({
        where,
        orderBy: { createdAt: status === RefundRequestStatus.PENDING ? "asc" : "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.refundRequest.count({ where }),
      this.prisma.refundRequest.groupBy({ by: ["status"], where: query.userId ? { userId: query.userId } : {}, _count: { _all: true } }),
    ]);
    const contacts = await this.users.contacts([...new Set(rows.map((r) => r.userId))]);
    const titles = new Map<string, string>();
    await Promise.all(
      [...new Set(rows.map((r) => r.eventId))].map(async (eventId) => {
        const event = await this.eventClient.getEvent(eventId).catch(() => null);
        if (event) titles.set(eventId, event.title);
      }),
    );
    return {
      data: rows.map((r) => {
        const c = contacts.get(r.userId);
        return {
          ...this.adminView(r),
          buyer: { fullName: c?.fullName ?? null, email: c?.email ?? null, phone: c?.phone ?? null },
          eventTitle: titles.get(r.eventId) ?? null,
        };
      }),
      total,
      page,
      limit,
      counts: Object.fromEntries(Object.values(RefundRequestStatus).map((s) => [s, counts.find((c) => c.status === s)?._count._all ?? 0])) as Record<RefundRequestStatus, number>,
    };
  }

  /**
   * The admin has transferred the money: the request is claimed (PENDING -> APPROVED) first so two admins can't both
   * approve, then the ticket is canceled in ticket-service. A ticket that can't be canceled any more (checked in)
   * puts the request back to PENDING and the admin gets the reason — reject it instead.
   */
  async approve(id: string, adminId: string) {
    const request = await this.prisma.refundRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Không tìm thấy yêu cầu");
    const claimed = await this.prisma.refundRequest.updateMany({
      where: { id, status: RefundRequestStatus.PENDING },
      data: { status: RefundRequestStatus.APPROVED, decidedBy: adminId, decidedAt: new Date() },
    });
    if (claimed.count === 0) throw new ConflictException("Yêu cầu đã được xử lý");

    try {
      await this.ticketClient.ownerCancel(request.ticketId, request.userId);
    } catch (err) {
      await this.prisma.refundRequest.update({ where: { id }, data: { status: RefundRequestStatus.PENDING, decidedBy: null, decidedAt: null } });
      throw err;
    }

    const item = await this.prisma.orderItem.findUnique({ where: { id: request.orderItemId }, include: { order: true } });
    if (!item) throw new NotFoundException("Không tìm thấy giao dịch của vé");
    const now = new Date();
    const marked = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.orderItem.updateMany({ where: { id: item.id, refundedAt: null }, data: { refundedAt: now, canceledAt: item.canceledAt ?? now } });
      if (count === 0) return false;
      await tx.order.update({ where: { id: item.orderId }, data: { refundedAmount: { increment: request.amount } } });
      const left = await tx.orderItem.count({ where: { orderId: item.orderId, refundedAt: null, canceledAt: null } });
      if (left === 0 && item.order.status !== OrderStatus.CANCELED) await tx.order.update({ where: { id: item.orderId }, data: { status: OrderStatus.CANCELED } });
      return true;
    });

    if (marked && !item.canceledAt) {
      const payload: OrderCanceledPayload = {
        orderId: item.orderId,
        userId: request.userId,
        eventId: request.eventId,
        items: [{ orderItemId: item.id, ticketTypeId: item.ticketTypeId ?? undefined, seatId: item.seatId ?? undefined, quantity: item.quantity }],
        partial: true,
      };
      await this.rabbit.publish(EXCHANGES.BOOKING, ROUTING_KEYS.ORDER_CANCELED, payload);
    }
    await this.activity.record({
      action: "refund_request.approved",
      targetType: "refund_request",
      targetId: id,
      eventId: request.eventId,
      subjectUserId: request.userId,
      summary: `Duyệt yêu cầu ${refundCode(id)}: đã hoàn ${vnd(request.amount)}, vé đã hủy`,
      metadata: { ticketId: request.ticketId, orderId: request.orderId },
    });
    await this.rabbit.publish(EXCHANGES.BOOKING, ROUTING_KEYS.REFUND_REQUEST_APPROVED, this.decidedPayload(request));
    return this.adminView({ ...request, status: RefundRequestStatus.APPROVED, decidedBy: adminId, decidedAt: now });
  }

  /** The ticket stays as it was; the buyer gets the reason by email and may ask again before the deadline. */
  async reject(id: string, adminId: string, reason: string) {
    const request = await this.prisma.refundRequest.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Không tìm thấy yêu cầu");
    const now = new Date();
    const rejectReason = reason.trim();
    const { count } = await this.prisma.refundRequest.updateMany({
      where: { id, status: RefundRequestStatus.PENDING },
      data: { status: RefundRequestStatus.REJECTED, rejectReason, decidedBy: adminId, decidedAt: now },
    });
    if (count === 0) throw new ConflictException("Yêu cầu đã được xử lý");
    await this.activity.record({
      action: "refund_request.rejected",
      targetType: "refund_request",
      targetId: id,
      eventId: request.eventId,
      subjectUserId: request.userId,
      summary: `Từ chối yêu cầu ${refundCode(id)}: ${rejectReason}`,
    });
    await this.rabbit.publish(EXCHANGES.BOOKING, ROUTING_KEYS.REFUND_REQUEST_REJECTED, { ...this.decidedPayload(request), rejectReason });
    return this.adminView({ ...request, status: RefundRequestStatus.REJECTED, rejectReason, decidedBy: adminId, decidedAt: now });
  }

  private async loadTicket(ticketId: string, userId: string) {
    const ticket = await this.ticketClient.get(ticketId);
    if (ticket.userId !== userId) throw new ForbiddenException("Đây không phải vé của bạn");
    const item = await this.prisma.orderItem.findUnique({ where: { id: ticket.orderItemId }, include: { order: true } });
    if (!item || item.order.userId !== userId) throw new NotFoundException("Không tìm thấy giao dịch của vé");
    const event = await this.eventClient.getEvent(ticket.eventId);
    return { ticket, item, event, startsAt: performanceStart(event, item.ticketTypeId) };
  }

  private async ticketLabel(event: { id: string; ticketTypes?: { id: string; name: string }[] }, item: { seatId: string | null; ticketTypeId: string | null }) {
    if (item.seatId) return (await this.eventClient.seatLabel(event.id, item.seatId)) ?? "Ghế ngồi";
    return event.ticketTypes?.find((t) => t.id === item.ticketTypeId)?.name ?? "Vé";
  }

  private decidedPayload(r: RefundRequest): RefundRequestDecidedPayload {
    return {
      refundRequestId: r.id,
      code: refundCode(r.id),
      userId: r.userId,
      eventId: r.eventId,
      ticketId: r.ticketId,
      orderId: r.orderId,
      amount: Number(r.amount),
      ticketLabel: r.ticketLabel,
      performanceStartsAt: r.performanceStartsAt.toISOString(),
      bankName: r.bankName,
      accountLast4: r.accountNumber.slice(-4),
    };
  }

  /** The buyer's own request: the account number shown masked, as on the ticket page. */
  private buyerView(r: RefundRequest) {
    return {
      id: r.id,
      code: refundCode(r.id),
      ticketId: r.ticketId,
      orderId: r.orderId,
      status: r.status,
      amount: Number(r.amount),
      ticketLabel: r.ticketLabel,
      performanceStartsAt: r.performanceStartsAt,
      reason: r.reason,
      reasonNote: r.reasonNote,
      bankCode: r.bankCode,
      bankName: r.bankName,
      accountLast4: r.accountNumber.slice(-4),
      rejectReason: r.rejectReason,
      decidedAt: r.decidedAt,
      createdAt: r.createdAt,
    };
  }

  /** Admins transfer the money, so they see the full account. */
  private adminView(r: RefundRequest) {
    return {
      ...this.buyerView(r),
      eventId: r.eventId,
      orderItemId: r.orderItemId,
      userId: r.userId,
      accountNumber: r.accountNumber,
      accountName: r.accountName,
      decidedBy: r.decidedBy,
    };
  }
}
