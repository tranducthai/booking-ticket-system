import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { Ticket, TicketStatus } from "../generated/prisma";
import { Actor } from "../auth/current-actor.decorator";
import { Role } from "../auth/role";
import { EventServiceClient, GateEvent } from "../event-client/event-service.client";
import { MetricsService } from "../metrics/metrics.service";
import { PrismaService } from "../prisma/prisma.service";
import { UserServiceClient } from "../user-client/user-service.client";
import { QrSignerService } from "../qr/qr-signer.service";
import { ListMineDto } from "./dto/list-mine.dto";

export const EVENT_CANCELED_REASON = "EVENT_CANCELED";
/** Ticket.cancelReason when the holder canceled it themselves (no refund). */
export const USER_CANCELED = "USER_CANCELED";

/**
 * A ticket as any LIST endpoint returns it: never the QR. Lesson from
 * Ticketbox's Dec-2024 incident (docs/spec/13-refund-and-anti-fraud-design.md
 * §3.4) — a list/caching bug must leak at most metadata, not scannable codes.
 * The QR only comes back from the owner-checked single-ticket read.
 */
/** The gate starts admitting a ticket this long before its event starts (TicketsService.scan). */
const GATE_OPENS_BEFORE_MS = 12 * 60 * 60 * 1000;

/** "19:30 20/12/2026" in Vietnam time, for gate refusals. */
const gateTime = (iso: string) =>
  new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso));

function withoutQr(ticket: Ticket) {
  const { qrPayload: _qr, qrSignature: _sig, ...rest } = ticket;
  return rest;
}

const CHECKIN_REJECTION: Record<string, { reason: string; message: string; status: "bad" | "conflict" }> = {
  [TicketStatus.USED]: { reason: "already_used", message: "Vé này đã được check-in", status: "conflict" },
  [TicketStatus.CANCELED]: { reason: "canceled", message: "Vé này đã bị hủy", status: "bad" },
  [TicketStatus.REFUND_PENDING]: {
    reason: "refund_pending",
    message: "Vé đang chờ hoàn tiền — khách cần rút yêu cầu hoàn trước khi vào cổng",
    status: "bad",
  },
};

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityLogService,
    private readonly qrSigner: QrSignerService,
    private readonly eventClient: EventServiceClient,
    private readonly metrics: MetricsService,
    private readonly userClient: UserServiceClient,
  ) {}

  async listMine(userId: string, query: ListMineDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = { userId, ...(query.eventId ? { eventId: query.eventId } : {}) };
    const [data, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.ticket.count({ where }),
    ]);
    return { data: data.map(withoutQr), page, limit, total };
  }

  /**
   * The holder's ticket page. For an online event a valid (or already used)
   * ticket also carries the join link — the one place it's ever shown to a
   * customer; a canceled/refunded ticket doesn't get it.
   */
  async findOwned(ticketId: string, userId: string) {
    const ticket = await this.getOwned(ticketId, userId);
    const view = this.ownerView(ticket);
    if (ticket.status !== TicketStatus.ISSUED && ticket.status !== TicketStatus.USED) return { ...view, onlineUrl: null };
    const access = await this.eventClient.getOnlineAccess(ticket.eventId).catch(() => null);
    return { ...view, onlineUrl: access?.onlineUrl ?? null };
  }

  signingKeys() {
    return this.qrSigner.signingKeys();
  }

  /**
   * UC-02 (docs/spec/02-use-cases.md), hardened per
   * docs/spec/13-refund-and-anti-fraud-design.md §3.3:
   *  1. the scanning account must own the event it is scanning for;
   *  2. the code must verify (signature, offline-safe) and the holder must have a CCCD (in the QR or on their account);
   *  3. the ticket must belong to THIS event and match its stored QR;
   *  4. ISSUED -> USED is ONE conditional UPDATE, so two gates scanning the
   *     same screenshot in the same millisecond can't both succeed — the
   *     old read-then-write let both through.
   */
  /** Everything a gate checks before admitting a ticket — nothing is changed. Throws (and logs) a refusal. */
  private async verifyForGate(eventId: string, code: string, actor: Actor) {
    // Gate staff (CHECKER) may scan any event; an organizer only their own.
    if (actor.role !== Role.CHECKER) await this.assertCanManageEvent(eventId, actor);

    const payload = this.qrSigner.parse(code);
    if (!payload) {
      return this.reject({ eventId }, "invalid_signature", "Mã QR không hợp lệ hoặc bị chỉnh sửa");
    }

    const ticket = await this.prisma.ticket.findUnique({ where: { id: payload.ticketId } });
    if (!ticket) {
      return this.reject({ eventId }, "not_found", "Không tìm thấy vé");
    }
    if (ticket.eventId !== eventId || payload.eventId !== eventId) {
      return this.reject({ eventId, ticket }, "wrong_event", "Vé không thuộc sự kiện này");
    }
    // Require the exact stored string — a validly signed code from before a
    // reissue has the right signature but is dead.
    if ((payload.qrVersion ?? 1) !== ticket.qrVersion || code.trim() !== ticket.qrPayload) {
      return this.reject({ eventId, ticket }, "stale_version", "Mã QR này đã bị thay thế bằng mã mới");
    }
    // The CCCD printed in the QR; a ticket issued before the holder had one falls back to what is on their account now.
    const nationalId = payload.nationalId ?? (await this.userClient.findNationalId(ticket.userId));
    if (!nationalId) {
      return this.reject({ eventId, ticket }, "missing_national_id", "Chủ vé chưa cập nhật số CCCD trong tài khoản");
    }
    return { ticket, nationalId };
  }

  /**
   * Gate lookup: the scan is verified, then the holder's account details and past check-ins are returned.
   * Read-only — nothing is marked used, and a ticket's status never turns the lookup into a refusal.
   * Gate staff and admins see every check-in of the holder; an organizer only those of the event being scanned.
   */
  async previewCheckIn(eventId: string, code: string, actor: Actor) {
    const { ticket, nationalId } = await this.verifyForGate(eventId, code, actor);
    const seesAllEvents = actor.role === Role.CHECKER || actor.role === Role.ADMIN;
    const [account, past] = await Promise.all([
      this.userClient.findProfile(ticket.userId),
      this.prisma.ticket.findMany({
        where: { userId: ticket.userId, checkedInAt: { not: null }, ...(seesAllEvents ? {} : { eventId }) },
        orderBy: { checkedInAt: "desc" },
        take: 50,
        select: { id: true, eventId: true, checkedInAt: true },
      }),
    ]);
    return {
      ticketId: ticket.id,
      eventId: ticket.eventId,
      // So the gate can tell "already used at …" / "canceled" before anyone presses check-in.
      status: ticket.status,
      checkedInAt: ticket.checkedInAt ?? null,
      nationalId,
      account,
      history: past.map((p) => ({ ticketId: p.id, eventId: p.eventId, checkedInAt: p.checkedInAt })),
    };
  }

  /**
   * Gate scan without picking an event first: the event comes from the signed QR itself, and the gate only
   * admits tickets of an event that is on now — from GATE_OPENS_BEFORE_MS before its start until its end.
   * That window replaces the old "this ticket isn't for the event you picked" guard: a ticket for tomorrow's
   * show, or for one that is over, is refused with the event's name. `commit` false = lookup, true = check-in.
   */
  async scan(code: string, actor: Actor, commit: boolean) {
    const payload = this.qrSigner.parse(code);
    if (!payload) return this.reject({ eventId: null }, "invalid_signature", "Mã QR không hợp lệ hoặc bị chỉnh sửa");
    const event = await this.eventClient.getGateInfo(payload.eventId);
    if (!event) return this.reject({ eventId: payload.eventId }, "not_found", "Không tìm thấy sự kiện của vé này");
    const now = Date.now();
    const start = new Date(event.startTime).getTime();
    if (now < start - GATE_OPENS_BEFORE_MS) {
      return this.reject({ eventId: event.id }, "not_open", `Vé của sự kiện "${event.title}" — chưa đến giờ soát vé (bắt đầu ${gateTime(event.startTime)})`);
    }
    if (now > new Date(event.endTime).getTime()) {
      return this.reject({ eventId: event.id }, "event_ended", `Vé của sự kiện "${event.title}" — sự kiện đã kết thúc lúc ${gateTime(event.endTime)}`);
    }
    const scanned = await this.prisma.ticket.findUnique({ where: { id: payload.ticketId } });
    if (scanned) await this.assertShowtimeOpen(event, scanned);
    const gateEvent = { id: event.id, title: event.title, startTime: event.startTime, endTime: event.endTime, venueName: event.venueName };
    if (commit) return { ...(await this.checkIn(event.id, code, actor)), event: gateEvent };
    return { ...(await this.previewCheckIn(event.id, code, actor)), event: gateEvent };
  }

  /**
   * A multi-date event's gate is open for the whole span, but a ticket is only good for its tier's showtime:
   * from GATE_OPENS_BEFORE_MS before that performance until it ends. Tickets without a tier on file (issued before
   * it was recorded) and tiers without a showtime keep the event-wide window.
   */
  private async assertShowtimeOpen(event: GateEvent, ticket: Ticket): Promise<void> {
    const showtimeId = ticket.ticketTypeId ? event.ticketTypes.find((t) => t.id === ticket.ticketTypeId)?.showtimeId : null;
    const showtime = showtimeId ? event.showtimes.find((s) => s.id === showtimeId) : undefined;
    if (!showtime) return;
    const now = Date.now();
    if (now < new Date(showtime.startTime).getTime() - GATE_OPENS_BEFORE_MS) {
      await this.reject({ eventId: event.id, ticket }, "not_open", `Vé của suất ${gateTime(showtime.startTime)} — chưa đến giờ soát vé suất này`);
    }
    if (now > new Date(showtime.endTime).getTime()) {
      await this.reject({ eventId: event.id, ticket }, "event_ended", `Vé của suất ${gateTime(showtime.startTime)} — suất diễn đã kết thúc lúc ${gateTime(showtime.endTime)}`);
    }
  }

  /** Step 2: the staff confirmed — ticket goes ISSUED -> USED. */
  async checkIn(eventId: string, code: string, actor: Actor) {
    const { ticket, nationalId } = await this.verifyForGate(eventId, code, actor);
    // The event-picked path (organizer's scanner) has no event-wide window, but a dated ticket still waits for its showtime.
    if (ticket.ticketTypeId) {
      const event = await this.eventClient.getGateInfo(eventId);
      if (event) await this.assertShowtimeOpen(event, ticket);
    }

    const { count } = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: TicketStatus.ISSUED, qrVersion: ticket.qrVersion },
      data: { status: TicketStatus.USED, checkedInAt: new Date(), checkedInBy: actor.userId! },
    });
    if (count === 0) {
      const current = await this.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } });
      const rejection = CHECKIN_REJECTION[current.status] ?? { reason: "stale_version", message: "Mã QR này đã bị thay thế bằng mã mới", status: "bad" };
      return this.reject({ eventId, ticket }, rejection.reason, rejection.message, rejection.status);
    }

    this.metrics.checkinsTotal.inc();
    await this.activity.record({
      action: "ticket.checked_in",
      targetType: "ticket",
      targetId: ticket.id,
      eventId,
      subjectUserId: ticket.userId,
      summary: `Check-in vé #${ticket.id.slice(0, 8)}`,
    });
    // The CCCD comes back so the gate can compare it with the visitor's ID card.
    return { ...withoutQr(await this.prisma.ticket.findUniqueOrThrow({ where: { id: ticket.id } })), nationalId };
  }

  /** The tickets this account admitted at the gate, newest first — the checker's history. */
  async listCheckedInBy(userId: string, page = 1, limit = 20) {
    const where = { checkedInBy: userId };
    const [data, total] = await Promise.all([
      this.prisma.ticket.findMany({ where, orderBy: { checkedInAt: "desc" }, skip: (page - 1) * limit, take: limit }),
      this.prisma.ticket.count({ where }),
    ]);
    return { data: data.map(withoutQr), page, limit, total };
  }

  async attendees(eventId: string, actor: Actor) {
    await this.assertCanManageEvent(eventId, actor);
    const tickets = await this.prisma.ticket.findMany({ where: { eventId }, orderBy: { createdAt: "asc" } });
    return tickets.map(withoutQr);
  }

  /**
   * System-to-system read for notification-service — which users hold a
   * live ticket for this event. `includeEventCanceled` also counts tickets
   * voided BY the event's cancellation, so the "event canceled" notice still
   * finds its recipients even when ticket-service's EventCanceled consumer
   * ran first.
   */
  async attendeeUserIdsForEvent(eventId: string, includeEventCanceled = false): Promise<string[]> {
    const rows = await this.prisma.ticket.findMany({
      where: {
        eventId,
        OR: [
          { status: { not: TicketStatus.CANCELED } },
          ...(includeEventCanceled ? [{ cancelReason: EVENT_CANCELED_REASON }] : []),
        ],
      },
      select: { userId: true },
      distinct: ["userId"],
    });
    return rows.map((r) => r.userId);
  }

  /** booking-service's read before taking a refund request: owner, order item, state. No QR. */
  async internalSummary(ticketId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, userId: true, orderItemId: true, eventId: true, status: true },
    });
    if (!ticket) throw new NotFoundException("Không tìm thấy vé");
    return ticket;
  }

  /**
   * The holder cancels their own ticket — no refund. ISSUED only: a ticket
   * that was used can't be canceled.
   * The QR dies with it (qrVersion bump). booking-service then marks the
   * order item and releases the seat/GA slot (OrderCanceled). Idempotent.
   */
  async cancelByOwner(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket || ticket.userId !== userId) throw new NotFoundException("Không tìm thấy vé của bạn");
    const result = { ticketId, orderItemId: ticket.orderItemId, eventId: ticket.eventId };
    if (ticket.status === TicketStatus.CANCELED && ticket.cancelReason === USER_CANCELED) return result;
    const { count } = await this.prisma.ticket.updateMany({
      where: { id: ticketId, status: TicketStatus.ISSUED },
      data: { status: TicketStatus.CANCELED, cancelReason: USER_CANCELED, qrVersion: { increment: 1 } },
    });
    if (count === 0) {
      const label: Record<string, string> = {
        [TicketStatus.USED]: "đã được check-in",
        [TicketStatus.CANCELED]: "đã bị hủy",
        [TicketStatus.REFUND_PENDING]: "đang có yêu cầu hoàn",
      };
      throw new ConflictException(`Không thể hủy: vé ${label[ticket.status] ?? ticket.status}`);
    }
    await this.activity.record({
      action: "ticket.canceled_by_owner",
      targetType: "ticket",
      targetId: ticketId,
      eventId: ticket.eventId,
      subjectUserId: ticket.userId,
      summary: `Vé #${ticketId.slice(0, 8)} đã được chủ vé hủy (không hoàn tiền)`,
    });
    return result;
  }

  private async getOwned(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new NotFoundException("Ticket not found");
    }
    if (ticket.userId !== userId) {
      throw new ForbiddenException("You do not own this ticket");
    }
    return ticket;
  }

  /** Owner's single-ticket read: the static QR (carrying the holder's CCCD) while the ticket is usable. */
  private ownerView(ticket: Ticket) {
    return { ...withoutQr(ticket), qrPayload: ticket.status === TicketStatus.ISSUED ? ticket.qrPayload : null };
  }

  private async assertCanManageEvent(eventId: string, actor: Actor) {
    if (actor.role === Role.ADMIN) return;
    const organizerId = await this.eventClient.getOrganizerId(eventId);
    if (organizerId !== actor.userId) {
      throw new ForbiddenException("You do not own this event");
    }
  }

  /**
   * Every refused scan is an audit row (docs/spec/14-activity-log-design.md §2):
   * a burst of "already_used" on one ticket is exactly what a resold
   * screenshot looks like at the gate.
   */
  private async reject(
    scan: { eventId: string | null; ticket?: Ticket },
    reason: string,
    message: string,
    status: "bad" | "conflict" = "bad",
  ): Promise<never> {
    this.metrics.checkinRejectedTotal.inc({ reason });
    await this.activity.record({
      action: "ticket.checkin_rejected",
      targetType: "ticket",
      targetId: scan.ticket?.id ?? null,
      eventId: scan.eventId,
      subjectUserId: scan.ticket?.userId ?? null,
      summary: `Từ chối check-in${scan.ticket ? ` vé #${scan.ticket.id.slice(0, 8)}` : ""}: ${message}`,
      metadata: { reason },
    });
    throw status === "conflict" ? new ConflictException(message) : new BadRequestException(message);
  }
}
