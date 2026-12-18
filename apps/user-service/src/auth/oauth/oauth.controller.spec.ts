import { BadRequestException, UnauthorizedException } from "@nestjs/common";
import { OAuthController } from "./oauth.controller";

const CHALLENGE = "c".repeat(43);

describe("OAuthController, mobile app sign-in", () => {
  const auth = { resolveOAuthUser: jest.fn(), createOAuthLoginCode: jest.fn(), completeOAuthLogin: jest.fn() };
  const google = { isConfigured: jest.fn(), usesHttps: () => true, buildAuthorizeUrl: (s: string) => `https://google.test/?state=${s}`, exchange: jest.fn() };
  const supabase = { isConfigured: jest.fn(), buildAuthorizeUrl: (u: string) => u, verify: jest.fn() };
  const config = { get: (k: string) => ({ FRONTEND_URL: "https://web.test", ORGANIZATION_URL: "https://org.web.test" })[k] };
  let controller: OAuthController;
  /** The cookies a browser would hold after the responses so far. */
  let jar: Record<string, string>;
  let redirected: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let res: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const req = (): any => ({ headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ") } });

  beforeEach(() => {
    jest.resetAllMocks();
    jar = {};
    redirected = "";
    res = {
      cookie: (k: string, v: string) => (jar[k] = v),
      clearCookie: (k: string) => delete jar[k],
      redirect: (...a: unknown[]) => (redirected = String(a[a.length - 1])),
    };
    auth.resolveOAuthUser.mockResolvedValue({ id: "u1" });
    auth.createOAuthLoginCode.mockResolvedValue("onetime");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    controller = new OAuthController(auth as any, google as any, supabase as any, config as any);
  });
  const state = () => jar.tb_oauth_state.split(".")[1];

  it("refuses to start without a valid challenge", () => {
    expect(() => controller.googleAppRedirect(undefined, res)).toThrow(BadRequestException);
    expect(() => controller.googleAppRedirect("short", res)).toThrow(BadRequestException);
  });

  it("direct Google: ends at the app with a code bound to the challenge", async () => {
    google.isConfigured.mockReturnValue(true);
    controller.googleAppRedirect(CHALLENGE, res);
    await controller.googleCallback("g", state(), undefined, req(), res);
    expect(auth.createOAuthLoginCode).toHaveBeenCalledWith("u1", "google", CHALLENGE);
    expect(redirected).toBe("eventpass://oauth?code=onetime");
  });

  it("direct Google: canceling goes back to the app too", async () => {
    google.isConfigured.mockReturnValue(true);
    controller.googleAppRedirect(CHALLENGE, res);
    await controller.googleCallback(undefined, state(), "access_denied", req(), res);
    expect(redirected).toBe("eventpass://oauth?loi=oauth_huy");
  });

  it("a website sign-in after an abandoned app attempt stays on the website", async () => {
    google.isConfigured.mockReturnValue(true);
    controller.googleAppRedirect(CHALLENGE, res);
    controller.googleRedirect("https://web.test", res);
    await controller.googleCallback("g", state(), undefined, req(), res);
    expect(redirected).toBe("https://web.test/oauth/callback?code=onetime");
  });

  it("Supabase: the token becomes a code for the app, once, and never a session", async () => {
    supabase.isConfigured.mockReturnValue(true);
    controller.googleAppRedirect(CHALLENGE, res);
    const s = state();
    expect(redirected).toBe(`https://web.test/oauth/callback?s=${s}&app=1`);
    await expect(controller.supabaseAppCode({ accessToken: "t", state: s }, req(), res)).resolves.toEqual({ code: "onetime" });
    expect(auth.createOAuthLoginCode).toHaveBeenCalledWith("u1", "google", CHALLENGE);
    expect(auth.completeOAuthLogin).not.toHaveBeenCalled();
    await expect(controller.supabaseAppCode({ accessToken: "t", state: s }, req(), res)).rejects.toThrow(UnauthorizedException);
  });

  it("Supabase: a website sign-in can't be turned into an app code", async () => {
    supabase.isConfigured.mockReturnValue(true);
    controller.googleRedirect("https://web.test", res);
    await expect(controller.supabaseAppCode({ accessToken: "t", state: state() }, req(), res)).rejects.toThrow("oauth_state");
  });
});
