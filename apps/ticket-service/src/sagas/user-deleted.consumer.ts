import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { EventEnvelope, EXCHANGES, QrPayload, ROUTING_KEYS, UserDeletedPayload } from "@booking-ticket-system/event-contracts";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { PrismaService } from "../prisma/prisma.service";
import { QrSignerService } from "../qr/qr-signer.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";

/**
 * user-service erased an account (30 days after "Xóa tài khoản"). The only
 * personal data ticket-service keeps is the holder's CCCD inside each
 * ticket's signed QR payload (order-paid.consumer.ts) — readable by anyone
 * who decodes the QR. Every ticket of that user gets a fresh QR without it,
 * with qrVersion bumped so the old code (screenshots, printouts, the emailed
 * copy) stops working. The ticket rows themselves stay: they are the order
 * history booking-service and the organizer's reports point at.
 *
 * Idempotent: ProcessedEvent is written in the same transaction as the
 * re-signing, so a redelivery is a no-op.
 */
@Injectable()
export class UserDeletedConsumer implements OnModuleInit {
  private readonly logger = new Logger(UserDeletedConsumer.name);

  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly prisma: PrismaService,
    private readonly qrSigner: QrSignerService,
    private readonly activity: ActivityLogService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbit.consume<UserDeletedPayload>(EXCHANGES.USER, "ticket-service.user-deleted", ROUTING_KEYS.USER_DELETED, (envelope) =>
      this.onUserDeleted(envelope),
    );
  }

  private async onUserDeleted(envelope: EventEnvelope<UserDeletedPayload>): Promise<void> {
    const { userId } = envelope.payload;
    const scrubbed = await this.prisma.$transaction(async (tx) => {
      if (await tx.processedEvent.findUnique({ where: { eventId: envelope.eventId } })) return null;
      await tx.processedEvent.create({ data: { eventId: envelope.eventId, consumer: "user-deleted" } });

      const tickets = await tx.ticket.findMany({ where: { userId } });
      for (const ticket of tickets) {
        const qrVersion = ticket.qrVersion + 1;
        // Rebuilt from the row, not from the old payload: that one may be signed by a rotated-out key.
        const payload: QrPayload = {
          ticketId: ticket.id,
          eventId: ticket.eventId,
          orderItemId: ticket.orderItemId,
          issuedAt: ticket.createdAt.toISOString(),
          qrVersion,
        };
        const signed = this.qrSigner.sign(payload);
        await tx.ticket.update({ where: { id: ticket.id }, data: { qrPayload: signed.qrPayload, qrSignature: signed.qrSignature, qrVersion } });
      }
      return tickets.length;
    });
    if (scrubbed === null) {
      this.logger.log(`Duplicate delivery of user-deleted eventId=${envelope.eventId} — skipping`);
      return;
    }

    await this.activity.record({
      actorId: "system",
      action: "ticket.holder_data_erased",
      targetType: "user",
      targetId: userId,
      subjectUserId: userId,
      summary: `Xóa CCCD khỏi mã QR của ${scrubbed} vé (tài khoản đã bị xóa)`,
    });
  }
}
