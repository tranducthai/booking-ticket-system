import { Body, Controller, ForbiddenException, Get, HttpCode, HttpStatus, Post, Query, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { PasswordResetService } from "./password-reset.service";
import { EmailChangeService } from "./email-change.service";
import { CurrentUser } from "./decorators/current-user.decorator";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { JwtPayload } from "./interfaces/jwt-payload.interface";
import { ConfirmEmailChangeDto } from "./dto/email-change.dto";
import { LoginDto } from "./dto/login.dto";
import { OAuthExchangeDto } from "./dto/oauth-exchange.dto";
import { ForgotPasswordDto, ResetPasswordDto } from "./dto/password-reset.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";
import { CompleteSignupDto, StartSignupDto } from "./dto/signup.dto";
import { SignupService } from "./signup.service";

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly emailChange: EmailChangeService,
    private readonly signup: SignupService,
    private readonly config: ConfigService,
  ) {}

  /**
   * One-step sign-up without email verification — off unless
   * ALLOW_DIRECT_REGISTER=true (local seed/load-test scripts). Real sign-ups
   * go through register/start → emailed link → register/complete.
   */
  @Post("register")
  register(@Body() dto: RegisterDto) {
    if (this.config.get<string>("ALLOW_DIRECT_REGISTER") !== "true") {
      throw new ForbiddenException("Đăng ký cần xác minh email — vui lòng đăng ký lại từ trang Đăng ký");
    }
    return this.authService.register(dto);
  }

  /** Step 1: email the verification link. 409 if the email already has an account. */
  @Post("register/start")
  @HttpCode(HttpStatus.OK)
  startSignup(@Body() dto: StartSignupDto) {
    return this.signup.start(dto);
  }

  @Get("register/preview")
  previewSignup(@Query("token") token: string) {
    return this.signup.preview(String(token ?? ""));
  }

  /** Step 2, from the emailed link: profile + password → account created and signed in. */
  @Post("register/complete")
  completeSignup(@Body() dto: CompleteSignupDto) {
    return this.signup.complete(dto);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  /**
   * Takes the refresh token (not the access token) so it still works once the
   * access token has expired. Always 200 — revokes the session at once, so its
   * access token stops working at the gateway too.
   */
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  logout(@Body() dto: RefreshDto) {
    return this.authService.logout(dto.refreshToken);
  }

  /** apps/web's /oauth/callback trades the one-time code from the redirect for real tokens. */
  @Post("oauth/exchange")
  @HttpCode(HttpStatus.OK)
  oauthExchange(@Body() dto: OAuthExchangeDto) {
    return this.authService.exchangeOAuthCode(dto.code);
  }

  /** Always 200 { ok: true } — never reveals whether the email has an account. */
  @Post("forgot-password")
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.passwordReset.request(dto.email);
  }

  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.passwordReset.reset(dto.token, dto.newPassword);
  }

  /** Signed in: emails a one-time link to the CURRENT address; it opens the page where the new email is entered. */
  @Post("email-change")
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  requestEmailChange(@CurrentUser() user: JwtPayload) {
    return this.emailChange.request(user.sub);
  }

  /** Public (the link may be opened signed out): the single-use token from the current inbox is the proof. */
  @Post("confirm-email-change")
  @HttpCode(HttpStatus.OK)
  confirmEmailChange(@Body() dto: ConfirmEmailChangeDto) {
    return this.emailChange.confirm(dto.token, dto.newEmail);
  }
}
