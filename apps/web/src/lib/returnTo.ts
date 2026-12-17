/**
 * Where to go back to after signing in. Set when the login or sign-up page opens (from the page that sent the buyer
 * there) and read once on success (LoginPage, OAuthCallbackPage). In localStorage, for an hour: it has to survive the
 * detours a sign-in can take — "Đăng ký", the confirmation link opened from the email (often a new tab), Google's
 * consent screen.
 */
const KEY = "ticketbox.returnTo";
const TTL_MS = 60 * 60 * 1000;

/** Sign-in/sign-up pages themselves are never a destination to come back to. */
const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/oauth/callback", "/accept-invite", "/change-email"];

type Target = { pathname: string; search?: string; hash?: string };

export function rememberReturnTo(target: Target | null | undefined) {
  if (!target?.pathname || AUTH_PAGES.some((p) => target.pathname === p || target.pathname.startsWith(`${p}/`))) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ path: `${target.pathname}${target.search ?? ""}${target.hash ?? ""}`, at: Date.now() }));
  } catch {
    // storage unavailable (private mode): the sign-in still works, it just lands on the home page
  }
}

/** The remembered page, cleared as it is read. Only same-site paths ("/..."), never "//host". */
export function takeReturnTo(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.removeItem(KEY);
    const { path, at } = raw ? (JSON.parse(raw) as { path?: unknown; at?: unknown }) : {};
    if (typeof path !== "string" || typeof at !== "number" || Date.now() - at > TTL_MS) return null;
    return path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}
