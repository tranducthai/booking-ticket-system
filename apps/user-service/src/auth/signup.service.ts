import { BadRequestException, ConflictException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EXCHANGES, ROUTING_KEYS, SignupRequestedPayload } from "@booking-ticket-system/event-contracts";
import { createHash, randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RabbitMqService } from "../rabbitmq/rabbitmq.service";
import { AuthService } from "./auth.service";
import { CompleteSignupDto, StartSignupDto } from "./dto/signup.dto";

const TOKEN_TTL_MS = 24 * 60 * 60_000;
/** One email per address per minute — stops "gửi lại" spam flooding someone's inbox. */
const RESEND_COOLDOWN_MS = 60_000;
const INVALID = "Liên kết xác minh không hợp lệ hoặc đã hết hạn — hãy đăng ký lại";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * "Đăng ký" with email verification, same shape as PartnerInviteService:
 * start() emails a single-use link (only its hash is stored), the account
 * itself is created by complete() — once the link has been opened (so the
 * signer-up owns the inbox) and the profile + password filled in. The link
 * goes to the site the account belongs on: buyers' for CUSTOMER, organizers'
 * for ORGANIZER, which is also where complete() signs them in.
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

  async start(dto: StartSignupDto): Promise<{ ok: true; email: string }> {
    const accountType = dto.accountType ?? "CUSTOMER";
    if (await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } })) {
      throw new ConflictException("Email này đã có tài khoản — hãy đăng nhập hoặc dùng Quên mật khẩu");
    }
    const recent = await this.prisma.signupRequest.findFirst({
      where: { email: dto.email, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
    });
    if (recent) return { ok: true, email: dto.email };

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    // A new request replaces the earlier link — only the newest email works.
    await this.prisma.$transaction([
      this.prisma.signupRequest.updateMany({ where: { email: dto.email, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.signupRequest.create({ data: { email: dto.email, accountType, tokenHash, expiresAt } }),
    ]);

    const site =
      accountType === "ORGANIZER"
        ? (this.config.get<string>("ORGANIZATION_URL") ?? "http://localhost:3100")
        : (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000");
    const payload: SignupRequestedPayload = {
      email: dto.email,
      accountType,
      verifyUrl: `${site.replace(/\/+$/, "")}/register/complete?token=${token}`,
      expiresAt: expiresAt.toISOString(),
    };
    try {
      await this.rabbit.publish(EXCHANGES.USER, ROUTING_KEYS.SIGNUP_REQUESTED, payload);
    } catch (err) {
      this.logger.error(`Could not publish signup verification for ${dto.email}: ${(err as Error).message}`);
      await this.prisma.signupRequest.deleteMany({ where: { tokenHash } });
      throw new ServiceUnavailableException("Không gửi được email xác minh — vui lòng thử lại sau");
    }
    return { ok: true, email: dto.email };
  }

  /** What the "thiết lập tài khoản" page shows before anything is typed. */
  async preview(token: string): Promise<{ email: string; accountType: "CUSTOMER" | "ORGANIZER" }> {
    const row = await this.findUsable(token);
    return { email: row.email, accountType: row.accountType === "ORGANIZER" ? "ORGANIZER" : "CUSTOMER" };
  }

  /** Creates the account (email already verified by the link) and signs it in, like the old one-step register. */
  async complete(dto: CompleteSignupDto) {
    const row = await this.findUsable(dto.token);
    const accountType = row.accountType === "ORGANIZER" ? "ORGANIZER" : "CUSTOMER";
    if (accountType === "CUSTOMER" && (!dto.nationalId || !dto.dateOfBirth)) {
      throw new BadRequestException("Vui lòng nhập số CCCD và ngày sinh");
    }
    // AuthService.register re-checks email/phone; a second click on the same
    // link after success gets its "email đã có tài khoản" 409, not a second account.
    const result = await this.auth.register(
      {
        email: row.email,
        accountType,
        password: dto.password,
        fullName: dto.fullName,
        phone: dto.phone,
        nationalId: dto.nationalId,
        dateOfBirth: dto.dateOfBirth,
      },
      { emailVerified: true },
    );
    await this.prisma.signupRequest.updateMany({ where: { email: row.email, usedAt: null }, data: { usedAt: new Date() } });
    return result;
  }

  private async findUsable(token: string) {
    const row = await this.prisma.signupRequest.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!row || row.usedAt || row.expiresAt <= new Date()) throw new BadRequestException(INVALID);
    return row;
  }
}
