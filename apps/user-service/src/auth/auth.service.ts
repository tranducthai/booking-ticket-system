import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { createHash, randomBytes } from "crypto";
import { ActivityLogService } from "../activity-log/activity-log.service";
import { PiiCipher, toIsoDate } from "../crypto/pii-cipher";
import { PrismaService } from "../prisma/prisma.service";
import { SessionMethod, SessionService } from "../sessions/session.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { OAuthLoginError } from "./oauth/oauth-errors";
import { OAuthProfile } from "./oauth/oauth-profile.interface";

const SALT_ROUNDS = 10;
/** The OAuth callback → apps/web handoff code is single-use and short-lived — it only has to survive one redirect. */
const OAUTH_CODE_TTL_MS = 60_000;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly activity: ActivityLogService,
    private readonly cipher: PiiCipher,
  ) {}

  /**
   * One-step sign-up that signs straight in, without email verification —
   * only where ALLOW_DIRECT_REGISTER=true (local seed/load scripts). Real
   * sign-ups go through SignupService: form → emailed link → createAccount.
   */
  async register(dto: RegisterDto) {
    const organizer = dto.accountType === "ORGANIZER";
    await this.assertCanRegister(dto.email, dto.phone, organizer);
    const user = await this.createAccount(
      {
        email: dto.email,
        passwordHash: await this.hashPassword(dto.password),
        fullName: dto.fullName,
        phone: dto.phone,
        nationalId: dto.nationalId,
        dateOfBirth: dto.dateOfBirth,
        organizer,
      },
      { emailVerified: false },
    );
    return this.buildAuthResponse(user, "register");
  }

  hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  /** The checks a sign-up must pass — run when the form is sent and again when the account is created. */
  async assertCanRegister(email: string, phone: string | null | undefined, organizer: boolean): Promise<void> {
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException("Email này đã có tài khoản — hãy đăng nhập hoặc dùng Quên mật khẩu");
    }
    if (organizer && !phone) {
      throw new BadRequestException("Ban tổ chức cần số điện thoại liên hệ");
    }
    // The phone is unique too — without this a reused number surfaced as a bare 500. It's stored encrypted,
    // so the lookup goes through its blind index.
    if (phone && (await this.prisma.user.findUnique({ where: { phoneHash: this.cipher.phoneIndex(phone) }, select: { id: true } }))) {
      throw new ConflictException("Số điện thoại này đã được dùng cho một tài khoản khác");
    }
  }

  /** Inserts the user (callers ran assertCanRegister) and logs it. Does not sign in. */
  async createAccount(
    data: {
      email: string;
      passwordHash: string;
      fullName: string;
      phone?: string | null;
      nationalId?: string | null;
      dateOfBirth?: Date | string | null;
      organizer: boolean;
    },
    opts: { emailVerified: boolean },
  ) {
    const { organizer, dateOfBirth, ...rest } = data;
    const fields = { ...rest, ...(dateOfBirth !== undefined ? { dateOfBirth: dateOfBirth && toIsoDate(dateOfBirth) } : {}) };
    const user = await this.prisma.user
      .create({
        data: {
          ...fields,
          emailVerifiedAt: opts.emailVerified ? new Date() : null,
          ...(organizer ? { role: "ORGANIZER" as const, isOrganizerVerified: false } : {}),
        },
      })
      .catch((err: unknown) => {
        // Two sign-ups racing past the checks above with the same email/phone.
        if ((err as { code?: string }).code === "P2002") {
          throw new ConflictException("Email hoặc số điện thoại này đã được dùng cho một tài khoản khác");
        }
        throw err;
      });
    await this.activity.record({
      actorId: user.id,
      actorRole: user.role,
      action: "user.registered",
      targetType: "user",
      targetId: user.id,
      subjectUserId: user.id,
      summary: organizer ? `Đăng ký tài khoản ban tổ chức ${user.email} (chờ xác minh)` : `Đăng ký tài khoản ${user.email}`,
    });
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user || !user.passwordHash) {
      return this.loginFailed(dto.email, null, "unknown_account");
    }
    if (user.isLocked) {
      return this.loginFailed(dto.email, user.id, "locked");
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      return this.loginFailed(dto.email, user.id, "bad_password");
    }

    if (dto.area && user.role !== dto.area) {
      // The four sites are unrelated to their users: on this one the account simply does not exist — same answer as
      // a wrong password (the activity log keeps the real reason).
      return this.loginFailed(dto.email, user.id, "wrong_area");
    }

    // Only after the password matched: telling "waiting for deletion" apart is for the owner, not for anyone typing an email.
    if (user.deletionRequestedAt) {
      await this.activity.record({
        actorId: "anonymous",
        action: "auth.login_failed",
        targetType: "user",
        targetId: user.id,
        subjectUserId: user.id,
        summary: `Đăng nhập vào tài khoản đang chờ xóa ${user.email}`,
        metadata: { email: dto.email, reason: "pending_deletion" },
      });
      throw pendingDeletion(user.deletionScheduledFor);
    }

    await this.recordLogin(user, "password");
    return this.buildAuthResponse(user, "password");
  }

  /**
   * Failed logins are logged (docs/spec/14-activity-log-design.md §2 — the
   * admin's brute-force trail, and the account owner sees "someone tried
   * your password" in their own feed). The client still gets the same
   * generic message for every reason, so the log doesn't become an
   * account-enumeration oracle.
   */
  private async loginFailed(email: string, userId: string | null, reason: string): Promise<never> {
    await this.activity.record({
      actorId: "anonymous",
      action: "auth.login_failed",
      targetType: "user",
      targetId: userId,
      subjectUserId: userId,
      summary: `Đăng nhập thất bại cho ${email}`,
      metadata: { email, reason },
    });
    throw new UnauthorizedException(reason === "locked" ? "Tài khoản này đã bị khóa" : "Email hoặc mật khẩu không đúng");
  }

  private async recordLogin(user: { id: string; email: string; role: string }, method: string) {
    await this.activity.record({
      actorId: user.id,
      actorRole: user.role,
      action: "auth.login",
      targetType: "user",
      targetId: user.id,
      subjectUserId: user.id,
      summary: `Đăng nhập (${method})`,
      metadata: { method },
    });
  }

  /**
   * docs/spec/11-implementation-roadmap.md Phase 1 "(stretch, can defer)
   * OAuth Google/Facebook" — only Google is offered (Facebook login was
   * removed). Find-or-create by (oauthProvider, oauthId) first, falling back
   * to linking an existing account with the same email — but only when the
   * provider vouches for that email (Google's `email_verified`); an
   * unverified email never takes over an existing account.
   *
   * Linking also closes the "pre-hijacking" hole: if someone registered this
   * email with a password but never proved they own it, that password is
   * dropped on link — otherwise whoever squatted the address would keep a
   * working password on the real owner's account. (The owner can set one
   * again via forgot-password.)
   *
   * Returns the user only — the session starts later, when apps/web redeems
   * the one-time code (createOAuthLoginCode → exchangeOAuthCode).
   */
  async resolveOAuthUser(provider: "google", profile: OAuthProfile) {
    let user = await this.prisma.user.findFirst({ where: { oauthProvider: provider, oauthId: profile.oauthId } });
    if (!user) {
      const existingByEmail = await this.prisma.user.findUnique({ where: { email: profile.email } });
      if (existingByEmail) {
        if (!profile.emailVerified) {
          throw new OAuthLoginError("oauth_email_da_ton_tai", `unverified ${provider} email ${profile.email} is already registered`);
        }
        const now = new Date();
        const dropPassword = !!existingByEmail.passwordHash && !existingByEmail.emailVerifiedAt;
        user = await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            oauthProvider: provider,
            oauthId: profile.oauthId,
            emailVerifiedAt: existingByEmail.emailVerifiedAt ?? now,
            ...(dropPassword ? { passwordHash: null, passwordChangedAt: now } : {}),
          },
        });
        await this.activity.record({
          actorId: user.id,
          actorRole: user.role,
          action: "user.oauth_linked",
          targetType: "user",
          targetId: user.id,
          subjectUserId: user.id,
          summary: `Liên kết đăng nhập ${provider}`,
          metadata: { provider, droppedUnverifiedPassword: dropPassword },
        });
      } else {
        if (!profile.emailVerified) {
          throw new OAuthLoginError("oauth_email_chua_xac_minh", `Google email ${profile.email} is not verified`);
        }
        user = await this.prisma.user.create({
          data: {
            email: profile.email,
            fullName: profile.fullName,
            oauthProvider: provider,
            oauthId: profile.oauthId,
            emailVerifiedAt: profile.emailVerified ? new Date() : null,
          },
        });
      }
    }
    if (user.isLocked) {
      await this.activity.record({
        actorId: "anonymous",
        action: "auth.login_failed",
        targetType: "user",
        targetId: user.id,
        subjectUserId: user.id,
        summary: `Đăng nhập thất bại cho ${user.email}`,
        metadata: { email: user.email, reason: "locked", method: provider },
      });
      throw new OAuthLoginError("oauth_tai_khoan_bi_khoa", `account ${user.id} is locked`);
    }
    if (user.deletionRequestedAt) {
      // apps/web shows the "restore your account" form for this code.
      throw new OAuthLoginError("oauth_tai_khoan_cho_xoa", `account ${user.id} is waiting for deletion`);
    }
    return user;
  }

  /** Only the SHA-256 is stored — the plaintext code exists only in the redirect URL. */
  /**
   * With `challenge` (mobile app) the code only works together with the matching verifier: the code travels through
   * a custom URL scheme, which another app on the phone could also have registered.
   */
  async createOAuthLoginCode(userId: string, provider: "google", challenge?: string): Promise<string> {
    const code = randomBytes(32).toString("hex");
    await this.prisma.oAuthLoginCode.create({
      data: { userId, codeHash: sha256(challenge ? `${code}.${challenge}` : code), method: provider, expiresAt: new Date(Date.now() + OAUTH_CODE_TTL_MS) },
    });
    return code;
  }

  /** POST /auth/oauth/exchange — burns the code (single use, even under a race) and starts the session. */
  async exchangeOAuthCode(code: string, verifier?: string) {
    const invalid = () => new UnauthorizedException("Mã đăng nhập không hợp lệ hoặc đã hết hạn — vui lòng thử lại.");
    const codeHash = sha256(verifier ? `${code}.${createHash("sha256").update(verifier).digest("base64url")}` : code);
    const row = await this.prisma.oAuthLoginCode.findUnique({ where: { codeHash }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt <= new Date()) throw invalid();
    const burned = await this.prisma.oAuthLoginCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
    if (burned.count === 0) throw invalid();
    if (row.user.isLocked) throw new UnauthorizedException("This account has been locked");
    if (row.user.deletionRequestedAt) throw pendingDeletion(row.user.deletionScheduledFor);

    await this.recordLogin(row.user, "google");
    return this.buildAuthResponse(row.user, "google");
  }

  /** Supabase-brokered Google sign-in (OAuthController.supabaseLogin): the user is already resolved, start the session directly. */
  async completeOAuthLogin(user: AuthUser) {
    await this.recordLogin(user, "google");
    return this.buildAuthResponse(user, "google");
  }

  /** Rotates the refresh token — see SessionService.rotate for reuse detection. */
  async refresh(refreshToken: string) {
    const { user, tokens } = await this.sessions.rotate(refreshToken);
    return { ...tokens, user };
  }

  async logout(refreshToken: string): Promise<{ ok: true }> {
    await this.sessions.logout(refreshToken);
    return { ok: true };
  }

  /** Every way of signing in ends here — starting a session also signs the user out of any other device. */
  private async buildAuthResponse(user: AuthUser, method: SessionMethod) {
    const tokens = await this.sessions.start(user, method);
    return {
      ...tokens,
      user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
    };
  }
}

/**
 * 403 for a correct sign-in to an account waiting for deletion. `code` lets apps/web show
 * "restore your account" instead of a plain error; `deletionScheduledFor` is when it goes.
 */
export function pendingDeletion(deletionScheduledFor: Date | null): ForbiddenException {
  return new ForbiddenException({
    statusCode: 403,
    error: "Forbidden",
    code: "ACCOUNT_PENDING_DELETION",
    message: "Tài khoản này đang chờ xóa. Bạn có thể khôi phục tài khoản qua email trước ngày xóa.",
    deletionScheduledFor: deletionScheduledFor?.toISOString() ?? null,
  });
}
