import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AccountDeletionRequestedPayload,
  AccountRestoreRequestedPayload,
  EXCHANGES,
  ROUTING_KEYS,
  UserDeletedPayload,
} from "@booking-ticket-system/event-contracts";
import { createHash, randomBytes } from "crypto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { SessionService } from "../sessions/session.service";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long an account waits between "Xóa tài khoản" and the actual erasure. */
export const DELETION_GRACE_MS = 30 * DAY_MS;
const RESTORE_TOKEN_TTL_MS = DAY_MS;
/** One restore email per account per minute. */
const RESEND_COOLDOWN_MS = 60_000;
/** Accounts erased per sweep — a backlog drains over a few runs instead of one long transaction storm. */
const SWEEP_BATCH = 50;
const DELETED_NAME = "Người dùng đã xóa";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const INVALID_LINK = "Liên kết khôi phục tài khoản không hợp lệ hoặc đã hết hạn";

/**
 * "Xóa tài khoản" with a 30-day grace period:
 *
 * 1. request(): the owner asks (signed in). The account is marked, every
 *    session is revoked at once, and an email confirms the date.
 * 2. While waiting, a correct sign-in is refused with ACCOUNT_PENDING_DELETION
 *    (AuthService); apps/web then offers "Khôi phục tài khoản".
 * 3. requestRestore() emails a single-use link; confirmRestore() clears the
 *    deletion — the owner signs in normally again.
 * 4. Nothing done within 30 days → sweep() (cron, AccountDeletionSweeper)
 *    erases the personal data and publishes UserDeleted for other services.
 *
 * Erasure anonymizes the row instead of deleting it: orders, tickets and
 * payments in other services reference the user id, and the activity log is
 * append-only evidence (a DB trigger forbids deleting it).
 */
@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly rabbit: RabbitMqService,
    private readonly activity: ActivityLogService,
    private readonly config: ConfigService,
  ) {}

  async request(userId: string): Promise<{ deletionScheduledFor: string }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new NotFoundException("User not found");
    // Organizers run events other people hold tickets for, staff/admin accounts belong to the organization:
    // those go through support, not a self-service button.
    if (user.role !== "CUSTOMER") {
      throw new ForbiddenException("Tài khoản này không tự xóa được — vui lòng liên hệ bộ phận hỗ trợ");
    }

    const now = new Date();
    const deletionScheduledFor = user.deletionScheduledFor ?? new Date(now.getTime() + DELETION_GRACE_MS);
    if (!user.deletionRequestedAt) {
      await this.prisma.user.update({ where: { id: userId }, data: { deletionRequestedAt: now, deletionScheduledFor } });
    }
    // Signed out everywhere right away — the account can't be used again until it is restored.
    await this.sessions.revokeAllForUser(userId, "account_deletion");

    const payload: AccountDeletionRequestedPayload = {
      userId,
      email: user.email,
      fullName: user.fullName,
      deletionScheduledFor: deletionScheduledFor.toISOString(),
      loginUrl: `${this.frontendUrl()}/login`,
    };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.ACCOUNT_DELETION_REQUESTED, payload);
    } catch (err) {
      // The request itself stands — the email is a courtesy; the login page explains the state anyway.
      this.logger.error(`Could not publish account-deletion email for ${userId}: ${(err as Error).message}`);
    }

    await this.activity.record({
      actorId: userId,
      actorRole: user.role,
      action: "user.deletion_requested",
      targetType: "user",
      targetId: userId,
      subjectUserId: userId,
      summary: `Yêu cầu xóa tài khoản — dữ liệu sẽ bị xóa vào ${deletionScheduledFor.toISOString().slice(0, 10)}`,
      metadata: { deletionScheduledFor: deletionScheduledFor.toISOString() },
    });
    return { deletionScheduledFor: deletionScheduledFor.toISOString() };
  }

  /** Always { ok: true } — never says whether the email has an account, or one waiting for deletion. */
  async requestRestore(email: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.deletionRequestedAt || user.deletedAt || !user.deletionScheduledFor || user.isLocked) return { ok: true };
    const now = Date.now();
    if (user.deletionScheduledFor.getTime() <= now) return { ok: true }; // the sweep is about to run

    const recent = await this.prisma.accountRestoreToken.findFirst({
      where: { userId: user.id, createdAt: { gt: new Date(now - RESEND_COOLDOWN_MS) } },
    });
    if (recent) return { ok: true };

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Math.min(now + RESTORE_TOKEN_TTL_MS, user.deletionScheduledFor.getTime()));
    await this.prisma.accountRestoreToken.create({ data: { userId: user.id, tokenHash, expiresAt } });

    const payload: AccountRestoreRequestedPayload = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      restoreUrl: `${this.frontendUrl()}/restore-account?token=${token}`,
      expiresAt: expiresAt.toISOString(),
      deletionScheduledFor: user.deletionScheduledFor.toISOString(),
    };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.ACCOUNT_RESTORE_REQUESTED, payload);
    } catch (err) {
      // Drop the token so the cooldown doesn't block a retry.
      this.logger.error(`Could not publish account-restore email for ${user.id}: ${(err as Error).message}`);
      await this.prisma.accountRestoreToken.deleteMany({ where: { tokenHash } });
      return { ok: true };
    }

    await this.activity.record({
      actorId: "anonymous",
      action: "user.restore_requested",
      targetType: "user",
      targetId: user.id,
      subjectUserId: user.id,
      summary: "Yêu cầu khôi phục tài khoản qua email",
    });
    return { ok: true };
  }

  async confirmRestore(token: string): Promise<{ ok: true; email: string }> {
    const row = await this.prisma.accountRestoreToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt <= new Date() || row.user.deletedAt) throw new BadRequestException(INVALID_LINK);

    if (!row.user.deletionRequestedAt) {
      // Already restored (a second click on the same email, say): nothing left to do.
      return { ok: true, email: row.user.email };
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const burned = await tx.accountRestoreToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
      if (burned.count === 0) throw new BadRequestException(INVALID_LINK);
      await tx.accountRestoreToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
      // Guarded on deletedAt: a sweep that got there first wins — erased data can't be restored.
      const restored = await tx.user.updateMany({
        where: { id: row.userId, deletedAt: null },
        data: { deletionRequestedAt: null, deletionScheduledFor: null },
      });
      if (restored.count === 0) throw new BadRequestException(INVALID_LINK);
    });

    await this.activity.record({
      actorId: row.userId,
      actorRole: row.user.role,
      action: "user.restored",
      targetType: "user",
      targetId: row.userId,
      subjectUserId: row.userId,
      summary: "Khôi phục tài khoản, hủy yêu cầu xóa",
    });
    return { ok: true, email: row.user.email };
  }

  /** Erases every account whose 30 days are up. Returns how many were erased. */
  async sweep(): Promise<number> {
    const due = await this.prisma.user.findMany({
      where: { deletedAt: null, deletionRequestedAt: { not: null }, deletionScheduledFor: { lte: new Date() } },
      select: { id: true, email: true },
      take: SWEEP_BATCH,
    });
    let erased = 0;
    for (const user of due) {
      try {
        if (await this.erase(user.id, user.email)) erased++;
      } catch (err) {
        // One failure mustn't hold up the rest; the next run retries it.
        this.logger.error(`Could not erase user ${user.id}: ${(err as Error).message}`);
      }
    }
    return erased;
  }

  private async erase(userId: string, email: string): Promise<boolean> {
    // Belt and braces — the sessions were revoked at request time.
    await this.sessions.revokeAllForUser(userId, "account_deletion");

    const deletedAt = new Date();
    const erased = await this.prisma.$transaction(async (tx) => {
      // Re-checked inside the transaction: a restore that landed since the query above wins.
      const res = await tx.user.updateMany({
        where: { id: userId, deletedAt: null, deletionRequestedAt: { not: null }, deletionScheduledFor: { lte: deletedAt } },
        data: {
          // Unique and undeliverable: the original address is free to sign up again.
          email: `deleted-${userId}@deleted.invalid`,
          fullName: DELETED_NAME,
          phone: null,
          nationalId: null,
          dateOfBirth: null,
          gender: null,
          avatarUrl: null,
          organizerDescription: null,
          passwordHash: null,
          oauthProvider: null,
          oauthId: null,
          emailVerifiedAt: null,
          isLocked: true,
          deletedAt,
        },
      });
      if (res.count === 0) return false;
      // Everything else here that still identifies the person: devices/IPs, pending links, forms sent with this email.
      await tx.session.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.emailChangeToken.deleteMany({ where: { userId } });
      await tx.oAuthLoginCode.deleteMany({ where: { userId } });
      await tx.accountRestoreToken.deleteMany({ where: { userId } });
      await tx.signupRequest.deleteMany({ where: { email } });
      await tx.partnerInvite.deleteMany({ where: { email } });
      return true;
    });
    if (!erased) return false;

    const payload: UserDeletedPayload = { userId, deletedAt: deletedAt.toISOString() };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.USER_DELETED, payload);
    } catch (err) {
      // The row is already anonymized, so the sweep won't pick it again — say so loudly for a manual re-publish.
      this.logger.error(`User ${userId} erased but UserDeleted could not be published: ${(err as Error).message}`);
    }
    await this.activity.record({
      actorId: "system",
      action: "user.deleted",
      targetType: "user",
      targetId: userId,
      subjectUserId: userId,
      summary: "Đã xóa dữ liệu cá nhân của tài khoản (hết 30 ngày chờ xóa)",
    });
    return true;
  }

  private frontendUrl(): string {
    return (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
  }
}
