import { Injectable, OnModuleInit } from "@nestjs/common";
import { emailChangeEmail } from "@booking-ticket-system/email-templates";
import { EmailChangeRequestedPayload, EventEnvelope, EXCHANGES, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { MailerService } from "../mailer/mailer.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";

/**
 * "Đổi email" — user-service publishes the already-built link; it goes to the account's CURRENT address only.
 * Email only (no in-app notification). A redelivery resends the same
 * link, harmless: it is single-use and expires on its own.
 */
@Injectable()
export class EmailChangeConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly mailer: MailerService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbit.consume<EmailChangeRequestedPayload>(
      EXCHANGES.USER,
      "notification-service.email-change-requested",
      ROUTING_KEYS.EMAIL_CHANGE_REQUESTED,
      (envelope) => this.onRequested(envelope),
    );
  }

  private async onRequested(envelope: EventEnvelope<EmailChangeRequestedPayload>): Promise<void> {
    const { email, fullName, changeUrl, expiresAt } = envelope.payload;
    if (new Date(expiresAt) <= new Date()) return; // stale redelivery — the link is already dead
    const minutes = Math.max(1, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60_000));
    const { subject, html } = emailChangeEmail({ fullName, email, changeUrl, validFor: `${minutes} phút` });
    await this.mailer.send(email, subject, html);
  }
}
