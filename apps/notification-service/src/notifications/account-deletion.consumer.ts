import { Injectable, OnModuleInit } from "@nestjs/common";
import { accountDeletionRequestedEmail, accountRestoreEmail } from "@booking-ticket-system/email-templates";
import {
  AccountDeletionRequestedPayload,
  AccountRestoreRequestedPayload,
  EventEnvelope,
  EXCHANGES,
  ROUTING_KEYS,
} from "@booking-ticket-system/event-contracts";
import { MailerService } from "../mailer/mailer.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";

const displayDate = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });

/**
 * "Xóa tài khoản" emails from user-service's AccountDeletionService: the
 * confirmation that the account will be erased on a date, and the restore
 * link. Email only — the user is signed out. Like the password-reset email, a
 * redelivery just resends the same message, which is harmless.
 */
@Injectable()
export class AccountDeletionConsumer implements OnModuleInit {
  constructor(
    private readonly rabbit: RabbitMqService,
    private readonly mailer: MailerService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbit.consume<AccountDeletionRequestedPayload>(
      EXCHANGES.USER,
      "notification-service.account-deletion-requested",
      ROUTING_KEYS.ACCOUNT_DELETION_REQUESTED,
      (envelope) => this.onDeletionRequested(envelope),
    );
    await this.rabbit.consume<AccountRestoreRequestedPayload>(
      EXCHANGES.USER,
      "notification-service.account-restore-requested",
      ROUTING_KEYS.ACCOUNT_RESTORE_REQUESTED,
      (envelope) => this.onRestoreRequested(envelope),
    );
  }

  private async onDeletionRequested(envelope: EventEnvelope<AccountDeletionRequestedPayload>): Promise<void> {
    const { email, fullName, deletionScheduledFor, loginUrl } = envelope.payload;
    if (new Date(deletionScheduledFor) <= new Date()) return; // stale redelivery — the account is already gone
    const { subject, html } = accountDeletionRequestedEmail({ fullName, deletionDate: displayDate(deletionScheduledFor), loginUrl });
    await this.mailer.send(email, subject, html);
  }

  private async onRestoreRequested(envelope: EventEnvelope<AccountRestoreRequestedPayload>): Promise<void> {
    const { email, fullName, restoreUrl, expiresAt, deletionScheduledFor } = envelope.payload;
    const msLeft = new Date(expiresAt).getTime() - Date.now();
    if (msLeft <= 0) return; // stale redelivery — the link is already dead
    const hours = Math.floor(msLeft / 3_600_000);
    const validFor = hours >= 1 ? `${hours} giờ` : `${Math.max(1, Math.round(msLeft / 60_000))} phút`;
    const { subject, html } = accountRestoreEmail({ fullName, restoreUrl, validFor, deletionDate: displayDate(deletionScheduledFor) });
    await this.mailer.send(email, subject, html);
  }
}
