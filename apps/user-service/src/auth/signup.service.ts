import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EXCHANGES, ROUTING_KEYS, SignupRequestedPayload } from "@booking-ticket-system/event-contracts";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { toIsoDate } from "../crypto/pii-cipher";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";

const TOKEN_TTL_MS = 24 * 60 * 60_000;
/** One email per address per minute — stops "gửi lại" spam flooding someone's inbox. */
const RESEND_COOLDOWN_MS = 60_000;
const INVALID = "Liên kết xác nhận không hợp lệ hoặc đã hết hạn — vui lòng đăng ký lại";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
/** What a used or replaced request no longer needs to keep. */
const WIPED_PROFILE = { fullName: null, passwordHash: null, phone: null, nationalId: null, dateOfBirth: null };

type AccountType = "CUSTOMER" | "ORGANIZER";

/**
 * "Đăng ký" with email confirmation:
 * 1. start(): the whole form (họ tên, email, SĐT, CCCD, ngày sinh, mật khẩu) is
 *    checked and parked on a SignupRequest (password bcrypt-hashed), and a
 *    single-use link is emailed — only the token's hash is stored.
 * 2. confirm(): opening the link creates the account with the email already
 *    verified. It does not sign in: the page then sends the user to log in.
 * The link opens on the site the account belongs to: buyers' for CUSTOMER,
 * organizers' for ORGANIZER.
 */
@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rabbit: RabbitMqService,
    private readonly config: ConfigService,
    private readonly auth: AuthService,
  ) {}

  async start(dto: RegisterDto): Promise<{ ok: true; email: string }> {
    const accountType: AccountType = dto.accountType ?? "CUSTOMER";
    const organizer = accountType === "ORGANIZER";
    await this.auth.assertCanRegister(dto.email, dto.phone, organizer);
    const profile = {
      accountType,
      fullName: dto.fullName,
      passwordHash: await this.auth.hashPassword(dto.password),
      phone: dto.phone ?? null,
      nationalId: dto.nationalId ?? null,
      dateOfBirth: dto.dateOfBirth ? toIsoDate(dto.dateOfBirth) : null,
    };

    // Sent again within the cooldown (e.g. after fixing a typo): the email already on its way
    // carries the newest link, so that request takes the corrected details instead of a second email.
    const recent = await this.prisma.signupRequest.findFirst({
      where: { email: dto.email, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
      orderBy: { createdAt: "desc" },
    });
    if (recent) {
      await this.prisma.signupRequest.update({ where: { id: recent.id }, data: profile });
      return { ok: true, email: dto.email };
    }

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    // A new request replaces the earlier link — only the newest email works.
    await this.prisma.$transaction([
      this.prisma.signupRequest.updateMany({ where: { email: dto.email, usedAt: null }, data: { usedAt: new Date(), ...WIPED_PROFILE } }),
      this.prisma.signupRequest.create({ data: { email: dto.email, tokenHash, expiresAt, ...profile } }),
    ]);

    const site = organizer
      ? (this.config.get<string>("ORGANIZATION_URL") ?? "http://localhost:3100")
      : (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000");
    const payload: SignupRequestedPayload = {
      email: dto.email,
      accountType,
      fullName: dto.fullName,
      verifyUrl: `${site.replace(/\/+$/, "")}/register/verify?token=${token}`,
      expiresAt: expiresAt.toISOString(),
    };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.SIGNUP_REQUESTED, payload);
    } catch (err) {
      this.logger.error(`Could not publish signup confirmation for ${dto.email}: ${(err as Error).message}`);
      await this.prisma.signupRequest.deleteMany({ where: { tokenHash } });
      throw new ServiceUnavailableException("Không gửi được email xác nhận — vui lòng thử lại sau");
    }
    return { ok: true, email: dto.email };
  }

  /**
   * From the emailed link: creates the account (email verified). Opening the
   * link again afterwards just says it is already done, so a double click or a
   * mail scanner prefetching it is harmless.
   */
  async confirm(token: string): Promise<{ email: string; accountType: AccountType; alreadyConfirmed: boolean }> {
    const row = await this.prisma.signupRequest.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row) throw new BadRequestException(INVALID);
    const accountType: AccountType = row.accountType === "ORGANIZER" ? "ORGANIZER" : "CUSTOMER";
    if (row.usedAt) {
      const user = await this.prisma.user.findUnique({ where: { email: row.email }, select: { emailVerifiedAt: true } });
      if (user?.emailVerifiedAt) return { email: row.email, accountType, alreadyConfirmed: true };
      throw new BadRequestException(INVALID);
    }
    if (row.expiresAt <= new Date()) throw new BadRequestException(INVALID);
    if (!row.passwordHash || !row.fullName) {
      // A link from the old email-first sign-up (before the form moved back to /register).
      throw new BadRequestException("Liên kết này thuộc cách đăng ký cũ — vui lòng đăng ký lại");
    }

    // Claim the request first so two clicks racing can't both create the account.
    const claimed = await this.prisma.signupRequest.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count === 0) return this.confirm(token);

    const organizer = accountType === "ORGANIZER";
    try {
      // Re-checked: the email or phone may have been taken since the form was sent.
      await this.auth.assertCanRegister(row.email, row.phone, organizer);
      await this.auth.createAccount(
        {
          email: row.email,
          passwordHash: row.passwordHash,
          fullName: row.fullName,
          phone: row.phone,
          nationalId: row.nationalId,
          dateOfBirth: row.dateOfBirth,
          organizer,
        },
        { emailVerified: true },
      );
    } catch (err) {
      await this.prisma.signupRequest.update({ where: { id: row.id }, data: { usedAt: null } });
      throw err;
    }
    await this.prisma.signupRequest.update({ where: { id: row.id }, data: WIPED_PROFILE });
    return { email: row.email, accountType, alreadyConfirmed: false };
  }
}
