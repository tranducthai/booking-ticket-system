import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { AuthCard } from "../components/auth/AuthCard";
import { tr } from "../i18n";

/** What LoginPage reads from the navigation state after a confirmed sign-up. */
export interface LoginNotice {
  email: string;
  notice: string;
}

/**
 * Opened from the "Xác nhận email" button in the sign-up email
 * (/register/verify?token=…). Confirming creates the account, then the user is
 * sent to log in with their email filled in. /register/complete (links from the
 * short-lived email-first sign-up) lands here too and gets "đăng ký lại".
 */
export function VerifyEmailPage() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const token = search.get("token") ?? "";
  const [error, setError] = useState<string | null>(null);
  // StrictMode mounts twice in dev; the link must only be spent once.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!/^[0-9a-f]{64}$/i.test(token)) {
      setError(tr("Liên kết xác nhận không hợp lệ hoặc đã hết hạn — vui lòng đăng ký lại."));
      return;
    }
    authApi
      .verifySignup(token)
      .then((res) => {
        const state: LoginNotice = {
          email: res.email,
          notice: res.alreadyConfirmed ? tr("Email này đã được xác nhận trước đó. Mời bạn đăng nhập.") : tr("Xác nhận email thành công! Tài khoản đã được kích hoạt, mời bạn đăng nhập."),
        };
        navigate("/login", { replace: true, state });
      })
      .catch((err) => setError(apiErrorMessage(err, tr("Không xác nhận được email — vui lòng thử lại."))));
  }, [token, navigate]);

  if (error) {
    return (
      <AuthCard title={tr("Không xác nhận được email")} subtitle={tr("Liên kết có thể đã hết hạn hoặc đã được thay bằng một email mới hơn.")}>
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
        <div className="mt-5 grid gap-2">
          <Link to="/register" className="btn-primary w-full rounded-xl py-3 text-center text-base">
            {tr("Đăng ký lại")}
          </Link>
          <Link to="/login" className="btn-secondary w-full rounded-xl py-3 text-center">
            {tr("Đăng nhập")}
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={tr("Đang xác nhận email…")} subtitle={tr("Vui lòng chờ trong giây lát.")}>
      <div className="flex justify-center py-6" role="status" aria-label={tr("Đang xác nhận")}>
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-500 motion-reduce:animate-none" />
      </div>
    </AuthCard>
  );
}
