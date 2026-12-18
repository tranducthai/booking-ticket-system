import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage, saveAuth } from "../api/client";
import { PageSpinner } from "../components/ui/Spinner";
import { roleHomePath } from "../lib/roleHome";
import { takeReturnTo } from "../lib/returnTo";
import { tr } from "../i18n";

/**
 * Landing page for GOOGLE_REDIRECT_URI's final hop —
 * user-service's OAuthController redirects here with ?code=<one-time code>
 * (never the tokens themselves). The code is single-use and valid for 60
 * seconds; POST /user/auth/oauth/exchange trades it for the same
 * AuthResponse every other login path produces.
 *
 * Supabase-brokered Google sign-in (user-service SupabaseAuthService) lands
 * here instead with ?s=<state> and #access_token=... (or #error=...), which
 * POST /user/auth/oauth/supabase trades for the same AuthResponse.
 *
 * With &app=1 the sign-in was started by the mobile app in a browser tab: the token becomes a one-time code that is
 * handed back to the app (eventpass://oauth?code=…), and nobody is signed in on this site.
 */
export function OAuthCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [appUrl, setAppUrl] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return; // StrictMode double-invokes effects in dev — the code is single-use, redeem it once
    ran.current = true;

    const code = params.get("code");
    const state = params.get("s");
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    // Out of the address bar (and history) right away — the fragment carries a token.
    window.history.replaceState(null, "", "/oauth/callback");

    if (state) {
      const providerError = fragment.get("error") ?? params.get("error");
      const accessToken = fragment.get("access_token");
      if (params.get("app")) {
        const backToApp = (query: string) => {
          const url = `eventpass://oauth?${query}`;
          setAppUrl(url); // some browsers only follow an app link when it is tapped
          window.location.href = url;
        };
        if (providerError || !accessToken) return backToApp(`loi=${providerError === "access_denied" ? "oauth_huy" : "oauth"}`);
        authApi
          .supabaseAppCode(accessToken, state)
          .then(({ code }) => backToApp(`code=${code}`))
          .catch((err) => {
            const reason = apiErrorMessage(err, "oauth");
            backToApp(`loi=${/^oauth[a-z_]*$/.test(reason) ? reason : "oauth"}`);
          });
        return;
      }
      if (providerError || !accessToken) {
        navigate(`/login?loi=${providerError === "access_denied" ? "oauth_huy" : "oauth"}`, { replace: true });
        return;
      }
      authApi
        .supabaseLogin(accessToken, state)
        .then((res) => {
          saveAuth(res);
          navigate(takeReturnTo() ?? roleHomePath(res.user.role), { replace: true });
        })
        .catch((err) => {
          const reason = apiErrorMessage(err, "oauth");
          navigate(`/login?loi=${/^oauth[a-z_]*$/.test(reason) ? reason : "oauth"}`, { replace: true });
        });
      return;
    }

    if (!code) {
      setError(tr("Thiếu thông tin đăng nhập từ nhà cung cấp."));
      return;
    }

    authApi
      .oauthExchange(code)
      .then((res) => {
        saveAuth(res);
        navigate(takeReturnTo() ?? roleHomePath(res.user.role), { replace: true });
      })
      .catch((err) => setError(apiErrorMessage(err, tr("Không thể hoàn tất đăng nhập — vui lòng thử lại."))));
  }, [params, navigate]);

  if (appUrl) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center text-center">
        <a href={appUrl} className="btn-primary">
          {tr("Quay lại ứng dụng EventPass")}
        </a>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container-page flex min-h-[60vh] flex-col items-center justify-center text-center">
        <p className="text-sm text-red-600">{error}</p>
        <a href="/login" className="btn-primary mt-4">
          {tr("Về trang đăng nhập")}
        </a>
      </div>
    );
  }

  return <PageSpinner />;
}
