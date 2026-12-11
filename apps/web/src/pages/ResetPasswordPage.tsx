import { useState, type FormEvent } from "react";
import { rules } from "../lib/validation";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { AuthCard } from "../components/auth/AuthCard";
import { PasswordInput } from "../components/auth/PasswordInput";
import { tr } from "../i18n";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const invalid = rules.password(password) ?? rules.confirm(confirm, password);
    if (invalid) return setError(invalid);
    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate("/login", { replace: true }), 2500);
    } catch (err) {
      setError(apiErrorMessage(err, tr("Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.")));
    } finally {
      setLoading(false);
    }
  }

  if (!/^[0-9a-f]{64}$/i.test(token)) {
    return (
      <AuthCard title={tr("Liên kết không hợp lệ")} subtitle={tr("Liên kết đặt lại mật khẩu bị thiếu hoặc sai.")}>
        <Link to="/forgot-password" className="btn-primary w-full py-3 text-base">
          {tr("Yêu cầu liên kết mới")}
        </Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title={tr("Đã đổi mật khẩu ✓")} subtitle={tr("Hãy đăng nhập bằng mật khẩu mới. Các phiên đăng nhập cũ đã được đăng xuất.")}>
        <Link to="/login" replace className="btn-primary w-full py-3 text-base">
          {tr("Đăng nhập ngay")}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={tr("Đặt lại mật khẩu")} subtitle={tr("Tạo mật khẩu mới cho tài khoản của bạn.")}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">{tr("Mật khẩu mới")}</label>
          <PasswordInput required minLength={12} autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tr("Ít nhất 12 ký tự, có chữ hoa và số")} />
        </div>
        <div>
          <label className="label">{tr("Nhập lại mật khẩu mới")}</label>
          <PasswordInput required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}{" "}
            <Link to="/forgot-password" className="font-semibold underline">
              {tr("Gửi lại liên kết")}
            </Link>
          </p>
        )}
        <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base">
          {loading ? tr("Đang lưu...") : tr("Đổi mật khẩu")}
        </button>
      </form>
    </AuthCard>
  );
}
