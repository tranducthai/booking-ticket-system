import { Module } from "@nestjs/common";
import { InboxModule } from "../inbox/inbox.module";
import { AccountDeletionConsumer } from "./account-deletion.consumer";
import { EventLifecycleConsumer } from "./event-lifecycle.consumer";
import { EventReminderService } from "./event-reminder.service";
import { EventStatusConsumer } from "./event-status.consumer";
import { OrderPaidConsumer } from "./order-paid.consumer";
import { PartnerInviteConsumer } from "./partner-invite.consumer";
import { SignupRequestedConsumer } from "./signup-requested.consumer";
import { EmailChangeConsumer } from "./email-change.consumer";
import { PasswordResetConsumer } from "./password-reset.consumer";
import { TicketIssuedConsumer } from "./ticket-issued.consumer";
import { RefundRequestConsumer } from "./refund-request.consumer";

@Module({
  imports: [InboxModule],
  providers: [OrderPaidConsumer, TicketIssuedConsumer, EventReminderService, EventStatusConsumer, EventLifecycleConsumer, PasswordResetConsumer, EmailChangeConsumer, PartnerInviteConsumer, SignupRequestedConsumer, AccountDeletionConsumer, RefundRequestConsumer],
})
export class NotificationsModule {}
