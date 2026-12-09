import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EmailChangeRequestedPayload, EXCHANGES, ROUTING_KEYS } from "@booking-ticket-system/event-contracts";
import { createHash, randomBytes } from "crypto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { SessionService } from "../sessions/session.service";

const TOKEN_TTL_MS = 30 * 60_000;
/** One email per account per minute — stops "resend" spam flooding an inbox. */
const RESEND_COOLDOWN_MS = 60_000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const INVALID_LINK = "Liên kết đổi email không hợp lệ hoặc đã hết hạn";

/**
 * "Đổi email": POST /auth/email-change (signed in) emails a single-use link to the CURRENT address —
 * proof that whoever asked controls the inbox the account is registered to. The link opens a page
 * where the new address is typed; POST /auth/confirm-email-change {token, newEmail} consumes it.
 * Same shape as PasswordResetService.
 */
@Injectable()
export class EmailChangeService {
  private readonly logger = new Logger(EmailChangeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqService,
    private readonly config: ConfigService,
    private readonly activity: ActivityLogService,
    private readonly sessions: SessionService,
  ) {}

  async request(userId: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isLocked) throw new UnauthorizedException();

    const recent = await this.prisma.emailChangeToken.findFirst({
      where: { userId, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
    });
    if (recent) throw new BadRequestException("Vui lòng đợi một phút trước khi gửi lại email");

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    // A new request replaces any older outstanding one.
    await this.prisma.$transaction([
      this.prisma.emailChangeToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.emailChangeToken.create({ data: { userId, tokenHash, expiresAt } }),
    ]);

    const frontendUrl = (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
    const payload: EmailChangeRequestedPayload = {
      userId,
      email: user.email,
      fullName: user.fullName,
      changeUrl: `${frontendUrl}/change-email?token=${token}`,
      expiresAt: expiresAt.toISOString(),
    };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.EMAIL_CHANGE_REQUESTED, payload);
    } catch (err) {
      this.logger.error(`Could not publish email change for ${userId}: ${(err as Error).message}`);
      await this.prisma.emailChangeToken.deleteMany({ where: { tokenHash } }); // so the cooldown doesn't block a retry
      throw new ServiceUnavailableException("Không gửi được email, vui lòng thử lại sau");
    }

    await this.activity.record({
      actorId: userId,
      actorRole: user.role,
      action: "user.email_change_requested",
      targetType: "user",
      targetId: userId,
      subjectUserId: userId,
      summary: "Yêu cầu đổi email đăng nhập",
    });
    return { ok: true };
  }

  async confirm(token: string, newEmail: string): Promise<{ ok: true }> {
    const row = await this.prisma.emailChangeToken.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt <= new Date() || row.user.isLocked) throw new BadRequestException(INVALID_LINK);

    // Checked before the token is burned, so a typo or a taken address doesn't cost the user their link.
    if (newEmail === row.user.email) throw new BadRequestException("Email mới trùng với email hiện tại");
    if (await this.prisma.user.findUnique({ where: { email: newEmail } })) {
      throw new ConflictException("Email này đã được dùng bởi tài khoản khác");
    }

    const now = new Date();
    try {
      await this.prisma.$transaction(async (tx) => {
        const burned = await tx.emailChangeToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
        if (burned.count === 0) throw new BadRequestException(INVALID_LINK); // lost a race with the same link
        await tx.emailChangeToken.updateMany({ where: { userId: row.userId, usedAt: null }, data: { usedAt: now } });
        // The new inbox is unproven (only the old one was), so it starts unverified.
        await tx.user.update({ where: { id: row.userId }, data: { email: newEmail, emailVerifiedAt: null } });
      });
    } catch (err) {
      // Someone registered that address between the check and the update.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new ConflictException("Email này đã được dùng bởi tài khoản khác");
      }
      throw err;
    }
    // The address is the login: sign every device out so they sign in again with the new one.
    await this.sessions.revokeAllForUser(row.userId, "email_changed");

    await this.activity.record({
      actorId: row.userId,
      actorRole: row.user.role,
      action: "user.email_changed",
      targetType: "user",
      targetId: row.userId,
      subjectUserId: row.userId,
      summary: "Đổi email đăng nhập",
    });
    return { ok: true };
  }
}
