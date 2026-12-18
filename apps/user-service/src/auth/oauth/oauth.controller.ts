import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Logger, Post, Query, Req, Res, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import { AuthService } from "../auth.service";
import { SupabaseLoginDto } from "../dto/supabase-login.dto";
import { GoogleOAuthService } from "./google-oauth.service";
import { OAuthErrorCode, OAuthLoginError } from "./oauth-errors";
import { consumeAppChallenge, consumeOAuthState, isAppChallenge, issueOAuthState, setAppChallenge } from "./oauth-state";
import { SupabaseAuthService } from "./supabase-auth.service";

type Provider = "google";

/** Own state-cookie namespace, so a direct-Google state can't be replayed on the Supabase leg or vice versa. */
const SUPABASE_STATE = "google-supabase";

/** Where the mobile app (repo eventpass_app) waits for the result of a sign-in. */
const APP_CALLBACK = "eventpass://oauth";

interface ProviderClient {
  isConfigured(): boolean;
  usesHttps(): boolean;
  buildAuthorizeUrl(state: string): string;
  exchange(code: string): ReturnType<GoogleOAuthService["exchange"]>;
}

/**
 * Two legs per provider (only Google today), mirroring payment-service's gateway redirect
 * pattern: GET .../<provider> sends the browser to the provider's consent
 * screen, GET .../<provider>/callback is where it comes back with a `code`.
 *
 * The callback never puts tokens in a URL (browser history, Referer,
 * logs): it redirects into apps/web's /oauth/callback with a single-use,
 * 60-second code, which the SPA trades for tokens via POST
 * /auth/oauth/exchange. (An HttpOnly cookie handoff doesn't work here —
 * apps/web and the gateway are on different sites, so the cookie would be
 * third-party.) Every failure lands on /login?loi=<OAuthErrorCode>.
 */
@Controller("auth")
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly google: GoogleOAuthService,
    private readonly supabase: SupabaseAuthService,
    private readonly config: ConfigService,
  ) {}

  /**
   * `return_to` is the web origin the button was clicked on (customer or
   * organizer site); only origins from FRONTEND_URL/ORGANIZATION_URL are
   * honored. With Supabase configured the browser goes through Supabase Auth
   * (see SupabaseAuthService); otherwise straight to Google.
   */
  @Get("google")
  googleRedirect(@Query("return_to") returnTo: string | undefined, @Res() res: Response) {
    setAppChallenge(res, null, this.secure());
    if (this.supabase.isConfigured()) {
      const state = issueOAuthState(res, SUPABASE_STATE, this.frontendUrl().startsWith("https://"));
      const callback = `${this.returnOrigin(returnTo)}/oauth/callback?s=${state}`;
      res.redirect(this.supabase.buildAuthorizeUrl(callback));
      return;
    }
    this.redirectToProvider(res, "google");
  }

  /** The mobile app asks before showing its Google button, so an app newer than the server never offers a dead one. */
  @Get("google/app/status")
  googleAppStatus() {
    return { enabled: this.supabase.isConfigured() || this.google.isConfigured() };
  }

  /**
   * Google sign-in of the mobile app, opened in a browser tab. Same flow as the website's, but it ends at
   * eventpass://oauth?code=… (or ?loi=…). `challenge` = base64url(SHA-256(verifier)); the app proves it holds the
   * verifier when it redeems the code at POST /auth/oauth/exchange.
   */
  @Get("google/app")
  googleAppRedirect(@Query("challenge") challenge: string | undefined, @Res() res: Response) {
    if (!isAppChallenge(challenge)) throw new BadRequestException("challenge không hợp lệ");
    if (this.supabase.isConfigured()) {
      const state = issueOAuthState(res, SUPABASE_STATE, this.secure());
      setAppChallenge(res, challenge, this.secure());
      res.redirect(this.supabase.buildAuthorizeUrl(`${this.frontendUrl()}/oauth/callback?s=${state}&app=1`));
      return;
    }
    if (!this.google.isConfigured()) {
      res.redirect(303, `${APP_CALLBACK}?loi=oauth_chua_cau_hinh`);
      return;
    }
    setAppChallenge(res, challenge, this.secure());
    this.redirectToProvider(res, "google");
  }

  /** apps/web's /oauth/callback?app=1: the Supabase token becomes a one-time code for the app, not a session here. */
  @Post("oauth/supabase/app")
  @HttpCode(HttpStatus.OK)
  async supabaseAppCode(@Body() dto: SupabaseLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const challenge = consumeAppChallenge(req, res, this.secure());
    if (!consumeOAuthState(req, res, SUPABASE_STATE, dto.state, this.secure()) || !challenge) {
      this.logger.warn("Supabase OAuth app login rejected: state or challenge missing or mismatched");
      throw new UnauthorizedException("oauth_state");
    }
    try {
      const profile = await this.supabase.verify(dto.accessToken);
      const user = await this.authService.resolveOAuthUser("google", profile);
      return { code: await this.authService.createOAuthLoginCode(user.id, "google", challenge) };
    } catch (err) {
      this.logger.warn(`Supabase OAuth app login failed: ${(err as Error).message}`);
      throw new UnauthorizedException(err instanceof OAuthLoginError ? err.code : "oauth");
    }
  }

  /**
   * apps/web's /oauth/callback, Supabase leg: trades the Supabase access token
   * (from the URL fragment) for this system's own session. The state cookie
   * check is the same login-CSRF guard as the direct flow's callback. Errors
   * come back as 401 with an OAuthErrorCode as the message, which the page
   * turns into /login?loi=<code>.
   */
  @Post("oauth/supabase")
  @HttpCode(HttpStatus.OK)
  async supabaseLogin(@Body() dto: SupabaseLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    if (!this.supabase.isConfigured()) throw new UnauthorizedException("oauth_chua_cau_hinh");
    if (!consumeOAuthState(req, res, SUPABASE_STATE, dto.state, this.frontendUrl().startsWith("https://"))) {
      this.logger.warn("Supabase OAuth login rejected: state missing or mismatched");
      throw new UnauthorizedException("oauth_state");
    }
    try {
      const profile = await this.supabase.verify(dto.accessToken);
      const user = await this.authService.resolveOAuthUser("google", profile);
      return await this.authService.completeOAuthLogin(user);
    } catch (err) {
      this.logger.warn(`Supabase OAuth login failed: ${(err as Error).message}`);
      throw new UnauthorizedException(err instanceof OAuthLoginError ? err.code : "oauth");
    }
  }

  @Get("google/callback")
  googleCallback(
    @Query("code") code: string | undefined,
    @Query("state") state: string | undefined,
    @Query("error") error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.handleCallback(req, res, "google", { code, state, error });
  }

  private client(_provider: Provider): ProviderClient {
    return this.google;
  }

  private returnOrigin(requested: string | undefined): string {
    const allowed = [this.frontendUrl(), (this.config.get<string>("ORGANIZATION_URL") ?? "").replace(/\/+$/, "")].filter(Boolean);
    const wanted = (requested ?? "").replace(/\/+$/, "");
    return allowed.includes(wanted) ? wanted : this.frontendUrl();
  }

  private secure(): boolean {
    return this.frontendUrl().startsWith("https://");
  }

  private frontendUrl(): string {
    return (this.config.get<string>("FRONTEND_URL") ?? "http://localhost:3000").replace(/\/+$/, "");
  }

  private fail(res: Response, code: OAuthErrorCode, toApp = false): void {
    res.redirect(303, `${toApp ? APP_CALLBACK : `${this.frontendUrl()}/login`}?loi=${code}`);
  }

  private redirectToProvider(res: Response, provider: Provider): void {
    const client = this.client(provider);
    if (!client.isConfigured()) {
      // Without credentials the provider would only show its own cryptic
      // "missing client_id" error page — say what's actually wrong instead.
      this.logger.warn(`${provider} OAuth is not configured (client id/secret env vars are empty)`);
      this.fail(res, "oauth_chua_cau_hinh");
      return;
    }
    const state = issueOAuthState(res, provider, client.usesHttps());
    res.redirect(client.buildAuthorizeUrl(state));
  }

  private async handleCallback(
    req: Request,
    res: Response,
    provider: Provider,
    query: { code?: string; state?: string; error?: string },
  ): Promise<void> {
    const client = this.client(provider);
    const challenge = consumeAppChallenge(req, res, this.secure());
    if (!consumeOAuthState(req, res, provider, query.state, client.usesHttps())) {
      this.logger.warn(`${provider} OAuth callback rejected: state missing or mismatched`);
      this.fail(res, "oauth_state", !!challenge);
      return;
    }
    if (query.error || !query.code) {
      this.fail(res, query.error === "access_denied" ? "oauth_huy" : "oauth", !!challenge);
      return;
    }
    try {
      const profile = await client.exchange(query.code);
      const user = await this.authService.resolveOAuthUser(provider, profile);
      const loginCode = await this.authService.createOAuthLoginCode(user.id, provider, challenge);
      res.redirect(303, `${challenge ? APP_CALLBACK : `${this.frontendUrl()}/oauth/callback`}?code=${loginCode}`);
    } catch (err) {
      this.logger.warn(`${provider} OAuth callback failed: ${(err as Error).message}`);
      this.fail(res, err instanceof OAuthLoginError ? err.code : "oauth", !!challenge);
    }
  }
}
