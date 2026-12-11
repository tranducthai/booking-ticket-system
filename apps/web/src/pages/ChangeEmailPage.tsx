import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/auth/AuthCard";
import { rules } from "../lib/validation";
import { tr } from "../i18n";

/** The page the "Đổi email" link in the account's current inbox opens: the new address is typed here. */
export function ChangeEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const { isAuthenticated, logout } = useAuth();
  const [email, setEmail] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const invalid = rules.email(email);
    if (invalid) return setError(invalid);
    if (email.trim().toLowerCase() !== again.trim().toLowerCase()) return setError(tr("Hai email nhập chưa khớp nhau."));
    setLoading(true);
    try {
      await authApi.confirmEmailChange(token, email.trim().toLowerCase());
      setDone(true);
      // The server signed every device out; drop this browser's stale session too.
      if (isAuthenticated) logout();
    } catch (err) {
      setError(apiErrorMessage(err, tr("Liên kết đổi email không hợp lệ hoặc đã hết hạn.")));
    } finally {
      setLoading(false);
    }
  }

  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return (
      <AuthCard title={tr("Liên kết không hợp lệ")} subtitle={tr("Liên kết đổi email bị thiếu hoặc sai.")}>
        <Link to="/profile" className="btn-primary w-full py-3 text-base">
          {tr("Về trang hồ sơ để gửi lại")}
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title={tr("Đã đổi email ✓")} subtitle={tr("Hãy đăng nhập bằng email mới. Các phiên đăng nhập cũ đã được đăng xuất.")}>
        <Link to="/login" replace className="btn-primary w-full py-3 text-base">
          {tr("Đăng nhập ngay")}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={tr("Đổi email")} subtitle={tr("Nhập email mới cho tài khoản. Bạn sẽ dùng email này để đăng nhập.")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">{tr("Email mới")}</label>
          <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label">{tr("Nhập lại email mới")}</label>
          <input type="email" required autoComplete="email" value={again} onChange={(e) => setAgain(e.target.value)} className="input" />
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}{" "}
            <Link to="/profile" className="font-semibold underline">
              {tr("Gửi lại liên kết")}
            </Link>
          </p>
        )}
        <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base">
          {loading ? tr("Đang lưu...") : tr("Đổi email")}
        </button>
      </form>
    </AuthCard>
  );
}
