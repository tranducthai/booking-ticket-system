import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OAuthProfile } from "./oauth-profile.interface";

/**
 * Google sign-in brokered by Supabase Auth, for deployments whose own domain
 * Google Cloud Console won't take as a redirect URI. (eventpass.ap.vn: `ap.vn`
 * only joined the Public Suffix List on 2026-10-05, so Google still treats
 * `ap.vn` itself as the registrable domain and refuses to authorize it.)
 *
 * Google redirects to `<project>.supabase.co/auth/v1/callback` (already a
 * valid domain); Supabase then sends the browser to apps/web's /oauth/callback
 * with a Supabase access token in the URL fragment. That token is only proof
 * of who signed in: it is checked here against Supabase's /auth/v1/user and
 * then thrown away. The session is still this service's own (SessionService),
 * exactly as for the direct Google flow, and the Google `sub` is kept as
 * oauthId, so accounts already linked to Google keep matching.
 *
 * Active only when SUPABASE_URL + SUPABASE_ANON_KEY are set. Without them the
 * direct flow in GoogleOAuthService is used (local dev on localhost works
 * with it).
 */
@Injectable()
export class SupabaseAuthService {
  private readonly logger = new Logger(SupabaseAuthService.name);
  private readonly url: string;
  private readonly anonKey: string;

  constructor(config: ConfigService) {
    this.url = (config.get<string>("SUPABASE_URL") ?? "").replace(/\/+$/, "");
    this.anonKey = config.get<string>("SUPABASE_ANON_KEY") ?? "";
  }

  isConfigured(): boolean {
    return !!this.url && !!this.anonKey;
  }

  /** `redirectTo` must match one of the project's Auth → URL Configuration → Redirect URLs. */
  buildAuthorizeUrl(redirectTo: string): string {
    const params = new URLSearchParams({ provider: "google", redirect_to: redirectTo });
    return `${this.url}/auth/v1/authorize?${params}`;
  }

  async verify(accessToken: string): Promise<OAuthProfile> {
    const res = await fetch(`${this.url}/auth/v1/user`, {
      headers: { apikey: this.anonKey, authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      this.logger.warn(`Supabase /auth/v1/user rejected the token with ${res.status}`);
      throw new Error(`Supabase token check failed with ${res.status}`);
    }
    const user = (await res.json()) as SupabaseUser;
    const google = user.identities?.find((i) => i.provider === "google");
    const data = google?.identity_data ?? {};
    const oauthId = data.sub ?? data.provider_id ?? google?.id;
    const email = data.email ?? user.email;
    if (!google || !oauthId || !email) {
      throw new Error("Supabase user has no Google identity with an email");
    }
    return {
      oauthId,
      email,
      fullName: data.full_name ?? data.name ?? email,
      emailVerified: data.email_verified === true,
    };
  }
}

interface SupabaseUser {
  email?: string;
  identities?: Array<{
    id?: string;
    provider: string;
    identity_data?: { sub?: string; provider_id?: string; email?: string; email_verified?: boolean; full_name?: string; name?: string };
  }>;
}
