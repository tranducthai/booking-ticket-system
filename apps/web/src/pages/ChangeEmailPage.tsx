import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/auth/AuthCard";
import { rules } from "../lib/validation";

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
    if (email.trim().toLowerCase() !== again.trim().toLowerCase()) return setError("Hai email nhập chưa khớp nhau.");
    setLoading(true);
    try {
      await authApi.confirmEmailChange(token, email.trim().toLowerCase());
      setDone(true);
      // The server signed every device out; drop this browser's stale session too.
      if (isAuthenticated) logout();
    } catch (err) {
      setError(apiErrorMessage(err, "Liên kết đổi email không hợp lệ hoặc đã hết hạn."));
    } finally {
      setLoading(false);
    }
  }

  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return (
      <AuthCard title="Liên kết không hợp lệ" subtitle="Liên kết đổi email bị thiếu hoặc sai.">
        <Link to="/profile" className="btn-primary w-full py-3 text-base">
          Về trang hồ sơ để gửi lại
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title="Đã đổi email ✓" subtitle="Hãy đăng nhập bằng email mới. Các phiên đăng nhập cũ đã được đăng xuất.">
        <Link to="/login" replace className="btn-primary w-full py-3 text-base">
          Đăng nhập ngay
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Đổi email" subtitle="Nhập email mới cho tài khoản. Bạn sẽ dùng email này để đăng nhập.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">Email mới</label>
          <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label">Nhập lại email mới</label>
          <input type="email" required autoComplete="email" value={again} onChange={(e) => setAgain(e.target.value)} className="input" />
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}{" "}
            <Link to="/profile" className="font-semibold underline">
              Gửi lại liên kết
            </Link>
          </p>
        )}
        <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base">
          {loading ? "Đang lưu..." : "Đổi email"}
        </button>
      </form>
    </AuthCard>
  );
}
