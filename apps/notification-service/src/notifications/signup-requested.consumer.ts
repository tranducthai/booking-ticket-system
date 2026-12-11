import { Injectable, OnModuleInit } from "@nestjs/common";
import { signupVerificationEmail } from "@booking-ticket-system/email-templates";
import { EventEnvelope, EXCHANGES, ROUTING_KEYS, SignupRequestedPayload } from "@booking-ticket-system/event-contracts";
import { MailerService } from "../mailer/mailer.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";

/**
 * "Xác nhận email đăng ký" — user-service's SignupService publishes the
 * already-built link; email only (there is no account yet). A redelivery
 * resends the same link, harmless: it's single-use and expires on its own.
 */
@Injectable()
export class SignupRequestedConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly mailer: MailerService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbit.consume<SignupRequestedPayload>(
      EXCHANGES.USER,
      "notification-service.signup-requested",
      ROUTING_KEYS.SIGNUP_REQUESTED,
      (envelope) => this.onRequested(envelope),
    );
  }

  private async onRequested(envelope: EventEnvelope<SignupRequestedPayload>): Promise<void> {
    const { email, accountType, fullName, verifyUrl, expiresAt } = envelope.payload;
    if (new Date(expiresAt) <= new Date()) return; // stale redelivery — the link is already dead
    const hours = Math.max(1, Math.round((new Date(expiresAt).getTime() - Date.now()) / 3_600_000));
    const { subject, html } = signupVerificationEmail({ verifyUrl, fullName, organizer: accountType === "ORGANIZER", validFor: `${hours} giờ` });
    await this.mailer.send(email, subject, html);
  }
}
