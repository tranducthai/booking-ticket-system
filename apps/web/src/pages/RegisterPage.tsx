import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi, type AccountType } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { AuthCard } from "../components/auth/AuthCard";
import { OAuthButtons } from "../components/auth/OAuthButtons";
import { AREA } from "../lib/area";
import { check, rules } from "../lib/validation";

/** user-service SignupService only sends one email per address per minute. */
const RESEND_COOLDOWN_S = 60;

/**
 * "Đăng ký", step 1: just the email (and account type). user-service emails a
 * verification link; the profile + password are filled in on the page that
 * link opens (CompleteRegisterPage), and only then does the account exist.
 */
export function RegisterPage() {
  const [search] = useSearchParams();
  // /register?type=organizer opens straight on the organizer option (e.g. from a "Tạo sự kiện" link).
  const [accountType, setAccountType] = useState<AccountType>(AREA === "organization" || search.get("type") === "organizer" ? "ORGANIZER" : "CUSTOMER");
  const organizer = accountType === "ORGANIZER";
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send(address: string) {
    setError(null);
    setLoading(true);
    try {
      check(rules.email(address));
      const res = await authApi.startSignup({ email: address.trim(), accountType });
      setSentTo(res.email);
      setCooldown(RESEND_COOLDOWN_S);
    } catch (err) {
      setError(apiErrorMessage(err, "Không gửi được email xác minh — vui lòng thử lại."));
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(email);
  }

  if (sentTo) {
    return (
      <AuthCard title="Kiểm tra hộp thư của bạn" subtitle="Chúng tôi đã gửi liên kết xác minh để bạn thiết lập tài khoản.">
        <div className="space-y-4 text-sm text-ink-600">
          <p>
            Email đã được gửi tới <strong className="text-ink-900">{sentTo}</strong>. Bấm vào nút <strong>“Xác minh &amp; thiết lập tài khoản”</strong> trong email để
            điền thông tin và đặt mật khẩu. Liên kết có hiệu lực trong 24 giờ.
          </p>
          <p className="text-ink-500">Không thấy email? Hãy kiểm tra thư mục Spam / Quảng cáo.</p>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-600">{error}</p>}
          <button type="button" disabled={loading || cooldown > 0} onClick={() => void send(sentTo)} className="btn-secondary w-full rounded-xl py-3">
            {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : loading ? "Đang gửi..." : "Gửi lại email"}
          </button>
          <button
            type="button"
            onClick={() => {
              setSentTo(null);
              setError(null);
            }}
            className="w-full text-center font-semibold text-brand-600 hover:underline"
          >
            Dùng email khác
          </button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Tạo tài khoản"
      subtitle={organizer ? "Đăng ký để tạo và bán vé sự kiện của bạn trên EventPass." : "Đăng ký để mua vé, thanh toán, và lưu vé điện tử của bạn."}
    >
      {/* Buyers' site offers both; an organizer's link opens on the organizers' site. */}
      <div className={`mb-5 grid-cols-2 gap-2 ${AREA === "customer" ? "grid" : "hidden"}`} role="radiogroup" aria-label="Loại tài khoản">
        {(
          [
            ["CUSTOMER", "Người mua vé", "Mua vé điện tử"],
            ["ORGANIZER", "Ban tổ chức", "Tạo & bán vé sự kiện"],
          ] as const
        ).map(([value, label, hint]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={accountType === value}
            onClick={() => setAccountType(value)}
            className={`rounded-xl border-2 px-3 py-3 text-left transition-colors ${
              accountType === value ? "border-brand-500 bg-brand-50" : "border-ink-100 hover:border-ink-200"
            }`}
          >
            <span className={`block text-sm font-bold ${accountType === value ? "text-brand-700" : "text-ink-800"}`}>{label}</span>
            <span className="mt-0.5 block text-xs text-ink-500">{hint}</span>
          </button>
        ))}
      </div>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">Email</label>
          <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
          <p className="mt-1 text-xs text-ink-400">Chúng tôi sẽ gửi liên kết xác minh tới email này để bạn thiết lập tài khoản.</p>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full rounded-xl py-3 text-base">
          {loading ? "Đang gửi..." : organizer ? "Đăng ký ban tổ chức" : "Đăng ký"}
        </button>
      </form>
      <div className="mt-4">
        <OAuthButtons />
      </div>
      <p className="mt-6 text-center text-sm text-ink-500">
        Đã có tài khoản?{" "}
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthCard>
  );
}
