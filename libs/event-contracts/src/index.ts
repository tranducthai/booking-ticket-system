/**
 * Shared broker event contracts — see docs/spec/09-event-contracts.md.
 * Every service that publishes or consumes one of these events imports the
 * type from here so the two sides can never drift silently.
 */

export interface EventEnvelope<T> {
  eventId: string; // UUID, for consumer-side de-duplication (RabbitMQ is at-least-once)
  occurredAt: string; // ISO 8601
  payload: T;
}

export interface PaymentSucceededPayload {
  paymentId: string;
  orderId: string;
  amount: number;
  method: string; // "vnpay" | "momo" | "zalopay" | "card"
  paidAt: string;
}

export interface PaymentFailedPayload {
  paymentId: string;
  orderId: string;
  reason: string;
  failedAt: string;
}

export interface OrderPaidItem {
  orderItemId: string;
  ticketTypeId?: string; // General Admission
  seatId?: string; // Seat Map
  quantity: number;
  price: number;
}

export interface OrderPaidPayload {
  orderId: string;
  userId: string;
  eventId: string;
  items: OrderPaidItem[];
}

export interface TicketIssuedItem {
  ticketId: string;
  orderItemId: string;
  qrPayload: string;
}

export interface TicketIssuedPayload {
  orderId: string;
  userId: string;
  /** Lets notification-service show the event in the e-ticket email. Omitted by older publishers. */
  eventId?: string;
  tickets: TicketIssuedItem[];
}

export interface EventCanceledPayload {
  eventId: string;
  organizerId: string;
  title: string;
  reason: string;
  canceledAt: string;
}

export interface EventPostponedPayload {
  eventId: string;
  organizerId: string;
  title: string;
  previousStartTime: string;
  newStartTime: string;
}

export interface EventApprovedPayload {
  eventId: string;
  organizerId: string;
  title: string;
}

export interface EventRejectedPayload {
  eventId: string;
  organizerId: string;
  title: string;
  reason: string;
}

export interface OrderCanceledItem {
  orderItemId: string;
  ticketTypeId?: string;
  seatId?: string;
  quantity: number;
}

export interface OrderCanceledPayload {
  orderId: string;
  userId: string; // needed by event-service to release the ownership-checked hold and clean up its per-user hold-count set
  eventId: string;
  /** Only these items are canceled — consumers act per item, never on "the whole order". */
  items: OrderCanceledItem[];
  /** true when only some tickets of the order were canceled (by their holder) and the order itself stays active. */
  partial?: boolean;
}

/**
 * booking-service, when an admin decides a ticket's refund request (refund-requests.service.ts). Approving means the
 * admin has already transferred the money to the buyer's bank account; the ticket is canceled at the same time.
 * notification-service emails the buyer and puts a note in their inbox.
 */
export interface RefundRequestDecidedPayload {
  refundRequestId: string;
  /** Short code the buyer sees ("HT-1A2B3C4D"). */
  code: string;
  userId: string;
  eventId: string;
  ticketId: string;
  orderId: string;
  /** What was (or would have been) paid back, in VND. */
  amount: number;
  /** "Khu A · Ghế C12" / the ticket type's name — what the buyer bought. */
  ticketLabel: string;
  performanceStartsAt: string; // ISO 8601
  bankName: string;
  /** Last 4 digits only — the full number never leaves booking-service. */
  accountLast4: string;
  /** Set on REFUND_REQUEST_REJECTED. */
  rejectReason?: string;
}

/** QR payload signed by Ticket Service — see docs/spec/09-event-contracts.md "QR payload". */
export interface QrPayload {
  ticketId: string;
  eventId: string;
  orderItemId: string;
  issuedAt: string;
  /** Bumped every time the QR is reissued — a QR whose version is behind the ticket's is dead. Absent on v1 (HMAC) payloads, which count as version 1. */
  qrVersion?: number;
  /** Số CCCD of the ticket holder at issue time; printed in the QR so the gate can compare it with the ID card. Absent on older tickets. */
  nationalId?: string;
}

/** user-service → notification-service: an admin invited a partner organizer; email them inviteUrl. */
export interface PartnerInvitedPayload {
  email: string;
  fullName: string;
  /** The link where the invitee sets a password — the organizer account only exists after that. */
  inviteUrl: string;
  expiresAt: string;
}

/**
 * user-service → notification-service: email a password-reset link.
 * resetUrl carries the raw single-use token (user-service only stores its
 * hash); it expires at expiresAt, so a late redelivery just sends a dead link.
 */
export interface PasswordResetRequestedPayload {
  userId: string;
  email: string;
  fullName: string;
  resetUrl: string;
  expiresAt: string;
}

/** "Đổi email": the one-time link, sent to the CURRENT address (user-service EmailChangeService); it opens the page where the new email is typed. Single-use, expires at expiresAt. */
export interface EmailChangeRequestedPayload {
  userId: string;
  /** The account's current email — the recipient. */
  email: string;
  fullName: string;
  changeUrl: string;
  expiresAt: string;
}

/**
 * "Đăng ký": user-service → notification-service, email the confirmation link
 * to the address someone just signed up with (SignupService). The account is
 * only created once the link is opened; the link is single-use and expires at
 * expiresAt.
 */
export interface SignupRequestedPayload {
  email: string;
  accountType: "CUSTOMER" | "ORGANIZER";
  /** Name from the sign-up form, for the greeting. Optional: absent on messages from before it was added. */
  fullName?: string;
  verifyUrl: string;
  expiresAt: string;
}

/**
 * "Xóa tài khoản": user-service → notification-service, confirm to the owner that
 * the account will be deleted at deletionScheduledFor unless they restore it
 * (sign in → "Khôi phục tài khoản" → emailed link).
 */
export interface AccountDeletionRequestedPayload {
  userId: string;
  email: string;
  fullName: string;
  deletionScheduledFor: string;
  /** apps/web's login page — where the restore starts. */
  loginUrl: string;
}

/**
 * "Khôi phục tài khoản": user-service → notification-service, email the single-use
 * restore link to an account waiting for deletion. Expires at expiresAt (never
 * after deletionScheduledFor).
 */
export interface AccountRestoreRequestedPayload {
  userId: string;
  email: string;
  fullName: string;
  restoreUrl: string;
  expiresAt: string;
  deletionScheduledFor: string;
}

/**
 * user-service → every service holding data about a user: the account's personal
 * data has been erased (30 days after the deletion request). The id stays valid —
 * orders/tickets still point at it — but anything personal kept elsewhere about
 * it (e.g. the CCCD inside ticket QR payloads) must go too.
 */
export interface UserDeletedPayload {
  userId: string;
  deletedAt: string;
}

/**
 * Routing keys / exchange names — 1 topic exchange per publishing service,
 * routing key = event name. Queue naming convention for consumers:
 * `<consumer-service>.<event-name>` (kebab-case).
 */
export const EXCHANGES = {
  PAYMENT: "payment.events",
  BOOKING: "booking.events",
  TICKET: "ticket.events",
  EVENT: "event.events",
  USER: "user.events",
} as const;

export const ROUTING_KEYS = {
  PAYMENT_SUCCEEDED: "payment-succeeded",
  PAYMENT_FAILED: "payment-failed",
  ORDER_PAID: "order-paid",
  TICKET_ISSUED: "ticket-issued",
  ORDER_CANCELED: "order-canceled",
  EVENT_APPROVED: "event-approved",
  EVENT_REJECTED: "event-rejected",
  EVENT_CANCELED: "event-canceled",
  EVENT_POSTPONED: "event-postponed",
  PASSWORD_RESET_REQUESTED: "password-reset-requested",
  EMAIL_CHANGE_REQUESTED: "email-change-requested",
  PARTNER_INVITED: "partner-invited",
  SIGNUP_REQUESTED: "signup-requested",
  ACCOUNT_DELETION_REQUESTED: "account-deletion-requested",
  ACCOUNT_RESTORE_REQUESTED: "account-restore-requested",
  USER_DELETED: "user-deleted",
  REFUND_REQUEST_APPROVED: "refund-request-approved",
  REFUND_REQUEST_REJECTED: "refund-request-rejected",
} as const;
