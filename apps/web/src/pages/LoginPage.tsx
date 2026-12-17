import axios from "axios";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { apiErrorMessage, clearAuthFlash, peekAuthFlash } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/auth/AuthCard";
import { OAuthButtons } from "../components/auth/OAuthButtons";
import { PendingDeletionNotice } from "../components/auth/PendingDeletionNotice";
import { PasswordInput } from "../components/auth/PasswordInput";
import { AREA, ORGANIZATION_URL } from "../lib/area";
import { roleHomePath } from "../lib/roleHome";
import { rememberReturnTo, takeReturnTo } from "../lib/returnTo";
import type { LoginNotice } from "./VerifyEmailPage";
import { rules } from "../lib/validation";
import { tr } from "../i18n";

/** `?loi=` codes from user-service's OAuthController (src/auth/oauth/oauth-errors.ts). */
const OAUTH_ERRORS: Record<string, string> = {
  oauth: "Đăng nhập bằng Google không thành công — vui lòng thử lại.",
  oauth_chua_cau_hinh: "Đăng nhập bằng Google chưa được cấu hình trên hệ thống này.",
  oauth_huy: "Bạn đã huỷ đăng nhập bằng Google.",
  oauth_state: "Phiên đăng nhập bằng Google đã hết hạn hoặc không hợp lệ — vui lòng thử lại.",
  oauth_email_chua_xac_minh: "Email của tài khoản Google này chưa được xác minh.",
  oauth_email_da_ton_tai: "Email này đã có tài khoản — hãy đăng nhập bằng mật khẩu hoặc Google.",
  oauth_tai_khoan_bi_khoa: "Tài khoản này đã bị khóa.",
};

/** user-service's 403 for a correct sign-in to an account waiting for deletion (auth.service.ts pendingDeletion()). */
function pendingDeletionOf(err: unknown): { deletionScheduledFor: string | null } | null {
  if (!axios.isAxiosError(err)) return null;
  const data = err.response?.data as { code?: string; deletionScheduledFor?: string | null } | undefined;
  return data?.code === "ACCOUNT_PENDING_DELETION" ? { deletionScheduledFor: data.deletionScheduledFor ?? null } : null;
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation() as { state?: { from?: { pathname: string; search?: string; hash?: string } } & Partial<LoginNotice> };
  const [searchParams] = useSearchParams();
  // Arriving from a confirmed sign-up (VerifyEmailPage): their email is filled in and a success note shown.
  const notice = location.state?.notice ?? null;
  const [email, setEmail] = useState(location.state?.email ?? "");
  const [password, setPassword] = useState("");
  // Google sign-in into an account waiting for deletion comes back as ?loi=oauth_tai_khoan_cho_xoa (no date, no email).
  const [pending, setPending] = useState<{ deletionScheduledFor: string | null } | null>(() =>
    searchParams.get("loi") === "oauth_tai_khoan_cho_xoa" ? { deletionScheduledFor: null } : null,
  );
  const [error, setError] = useState<string | null>(() => {
    const code = searchParams.get("loi");
    if (code === "oauth_tai_khoan_cho_xoa") return null;
    return code ? tr(OAUTH_ERRORS[code] ?? OAUTH_ERRORS.oauth) : peekAuthFlash();
  });
  const [loading, setLoading] = useState(false);

  // Read in the initializer, cleared here — StrictMode runs initializers twice.
  useEffect(() => clearAuthFlash(), []);
  // The page that sent the buyer here (event page, header link, a guarded route) is where they land after signing in.
  useEffect(() => rememberReturnTo(location.state?.from), [location.state?.from]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(null);
    const invalid = rules.email(email);
    if (invalid) return setError(invalid);
    setLoading(true);
    try {
      const role = await login(email.trim(), password);
      navigate(takeReturnTo() ?? roleHomePath(role), { replace: true });
    } catch (err) {
      const waiting = pendingDeletionOf(err);
      if (waiting) setPending(waiting);
      else setError(apiErrorMessage(err, tr("Email hoặc mật khẩu không đúng.")));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title={tr("Đăng nhập")} subtitle={AREA === "admin" ? undefined : tr("Chào mừng trở lại! Nhập thông tin để tiếp tục.")}>
      {notice && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {notice}
        </p>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">Email</label>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label">{tr("Mật khẩu")}</label>
            <Link to="/forgot-password" className="mb-1.5 text-xs font-semibold text-brand-600 hover:underline">
              {tr("Quên mật khẩu?")}
            </Link>
          </div>
          <PasswordInput required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full rounded-xl py-3 text-base">
          {loading ? tr("Đang đăng nhập...") : tr("Đăng nhập")}
        </button>
      </form>
      {pending && (
        <div className="mt-4">
          <PendingDeletionNotice email={email} deletionScheduledFor={pending.deletionScheduledFor} />
        </div>
      )}
      {AREA === "customer" && (
        <div className="mt-4">
          <OAuthButtons />
        </div>
      )}
      {(AREA === "customer" || AREA === "organization") && (
        <p className="mt-6 text-center text-sm text-ink-500">
          {tr("Chưa có tài khoản?")}{" "}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            {tr("Đăng ký ngay")}
          </Link>
        </p>
      )}
      {AREA === "customer" && (
        <p className="mt-2 text-center text-sm text-ink-500">
          {tr("Bạn là ban tổ chức?")}{" "}
          <a href={`${ORGANIZATION_URL}/login`} className="font-semibold text-brand-600 hover:underline">
            {tr("Đăng nhập ở đây")}
          </a>
        </p>
      )}
    </AuthCard>
  );
}
