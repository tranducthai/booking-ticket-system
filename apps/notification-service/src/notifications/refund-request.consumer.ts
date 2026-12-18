import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { refundRequestApprovedEmail, refundRequestRejectedEmail, RefundRequestEmailData } from "@booking-ticket-system/email-templates";
import { EventEnvelope, EXCHANGES, RefundRequestDecidedPayload, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { formatVnd } from "../common/format-vnd";
import { EventServiceClient } from "../event-client/event-service.client";
import { NotificationType } from "../generated/prisma";
import { InboxService } from "../inbox/inbox.service";
import { MailerService } from "../mailer/mailer.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { UserServiceClient } from "../user-client/user-service.client";
import { frontendUrl } from "./frontend-url";

const DEADLINE_DAYS = 3; // booking-service REFUND_REQUEST_DEADLINE_DAYS
const formatWhen = (date: Date) =>
  date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

/**
 * booking-service's refund-requests.service.ts publishes these when an admin decides a buyer's request to cancel a
 * ticket: approved = the money was transferred and the ticket is canceled; rejected = the ticket stays valid.
 * The buyer gets an email and an in-app note either way.
 */
@Injectable()
export class RefundRequestConsumer implements OnModuleInit {
  private readonly logger = new Logger(RefundRequestConsumer.name);

  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly inbox: InboxService,
    private readonly userClient: UserServiceClient,
    private readonly eventClient: EventServiceClient,
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbit.consume<RefundRequestDecidedPayload>(
      EXCHANGES.BOOKING,
      "notification-service.refund-request-approved",
      ROUTING_KEYS.REFUND_REQUEST_APPROVED,
      (envelope) => this.onDecided(envelope, true),
    );
    await this.rabbit.consume<RefundRequestDecidedPayload>(
      EXCHANGES.BOOKING,
      "notification-service.refund-request-rejected",
      ROUTING_KEYS.REFUND_REQUEST_REJECTED,
      (envelope) => this.onDecided(envelope, false),
    );
  }

  private async onDecided(envelope: EventEnvelope<RefundRequestDecidedPayload>, approved: boolean): Promise<void> {
    const p = envelope.payload;
    const amount = formatVnd(p.amount);
    await this.inbox.create({
      userId: p.userId,
      type: approved ? NotificationType.REFUND_APPROVED : NotificationType.REFUND_REJECTED,
      title: approved ? "Đã hoàn tiền vé" : "Yêu cầu hủy vé bị từ chối",
      body: approved
        ? `${p.code}: ${amount} đã được chuyển vào tài khoản ${p.bankName} ••• ${p.accountLast4}. Vé đã bị hủy.`
        : `${p.code}: ${p.rejectReason ?? ""} Vé vẫn dùng bình thường.`.trim(),
      data: { orderId: p.orderId, ticketId: p.ticketId, refundRequestId: p.refundRequestId },
    });

    const user = await this.userClient.findById(p.userId);
    if (!user) {
      this.logger.warn(`Could not resolve user ${p.userId} for refund request ${p.code} — skipping email`);
      return;
    }
    const event = await this.eventClient.findById(p.eventId).catch(() => null);
    const startsAt = new Date(p.performanceStartsAt);
    const data: RefundRequestEmailData = {
      fullName: user.fullName,
      code: p.code,
      eventTitle: event?.title,
      ticketLabel: p.ticketLabel,
      performance: formatWhen(startsAt),
      amount,
      bankName: p.bankName,
      accountLast4: p.accountLast4,
      ticketsUrl: `${frontendUrl(this.config)}/orders/${p.orderId}`,
    };
    const deadline = new Date(startsAt.getTime() - DEADLINE_DAYS * 24 * 60 * 60 * 1000);
    const { subject, html } = approved
      ? refundRequestApprovedEmail(data)
      : refundRequestRejectedEmail({ ...data, reason: p.rejectReason ?? "", deadline: deadline.getTime() > Date.now() ? formatWhen(deadline) : undefined });
    await this.mailer.send(user.email, subject, html);
  }
}
