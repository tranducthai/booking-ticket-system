import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/auth/AuthCard";
import { OAuthButtons } from "../components/auth/OAuthButtons";
import { PasswordInput } from "../components/auth/PasswordInput";
import { authApi } from "../api/auth";
import { AREA, ORGANIZATION_URL } from "../lib/area";
import { check, digitsOnly, normalizePhone, rules } from "../lib/validation";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  // /register?type=organizer opens straight on the organizer option (e.g. from a "Tạo sự kiện" link).
  const [accountType, setAccountType] = useState<"CUSTOMER" | "ORGANIZER">(AREA === "organization" || search.get("type") === "organizer" ? "ORGANIZER" : "CUSTOMER");
  const organizer = accountType === "ORGANIZER";
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", nationalId: "", dateOfBirth: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      check(
        rules.personName(form.fullName),
        rules.email(form.email),
        rules.phone(form.phone, organizer),
        !organizer && !/^\d{12}$/.test(form.nationalId) ? "Số CCCD gồm đúng 12 chữ số" : null,
        !organizer && !form.dateOfBirth ? "Vui lòng nhập ngày sinh" : null,
        !organizer && (form.dateOfBirth > new Date().toISOString().slice(0, 10) || form.dateOfBirth < "1900-01-01") ? "Ngày sinh không hợp lệ" : null,
        rules.password(form.password),
        rules.confirm(form.confirm, form.password),
      );
      const data = {
        fullName: form.fullName.trim().replace(/\s+/g, " "),
        email: form.email.trim(),
        password: form.password,
        phone: normalizePhone(form.phone) || undefined,
        ...(organizer ? {} : { nationalId: form.nationalId, dateOfBirth: form.dateOfBirth }),
        accountType,
      };
      if (organizer && AREA !== "organization") {
        // An organizer account lives on its own site: register it here, then sign in there (nothing is stored on this site).
        await authApi.register(data);
        window.location.assign(`${ORGANIZATION_URL}/login`);
        return;
      }
      await register(data);
      navigate(organizer ? "/organization" : "/", { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, "Không thể đăng ký — vui lòng kiểm tra lại thông tin."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard
      title="Tạo tài khoản"
      subtitle={organizer ? "Đăng ký để tạo và bán vé sự kiện của bạn trên EventPass." : "Đăng ký để mua vé, thanh toán, và lưu vé điện tử của bạn."}
    >
      {/* Buyers' site offers both; an organizer registered here signs in on the organizers' site. */}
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
          <label className="label">{organizer ? "Tên nhà tổ chức" : "Họ và tên"}</label>
          <input required maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" />
        </div>
        <div>
          <label className="label">Email</label>
          <input type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
        </div>
        <div>
          <label className="label">{organizer ? "Số điện thoại liên hệ" : "Số điện thoại"}</label>
          <input
            type="tel"
            inputMode="tel"
            maxLength={12}
            required={organizer}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: digitsOnly(e.target.value, true) })}
            className="input"
          />
        </div>
        {!organizer && (
          <>
            <div>
              <label className="label">Số CCCD</label>
              <input
                required
                inputMode="numeric"
                maxLength={12}
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value.replace(/\D/g, "") })}
                className="input"
              />
            </div>
            <div>
              <label className="label">Ngày sinh</label>
              <input
                type="date"
                required
                min="1900-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="input"
              />
            </div>
          </>
        )}
        <div>
          <label className="label">Mật khẩu</label>
          <PasswordInput required minLength={12} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <p className="mt-1 text-xs text-ink-400">Ít nhất 12 ký tự, có chữ hoa và số.</p>
        </div>
        <div>
          <label className="label">Nhập lại mật khẩu</label>
          <PasswordInput required autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          {form.confirm && form.confirm !== form.password && <p className="mt-1 text-xs text-red-600">Mật khẩu nhập lại không khớp</p>}
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full rounded-xl py-3 text-base">
          {loading ? "Đang tạo tài khoản..." : organizer ? "Đăng ký ban tổ chức" : "Đăng ký"}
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
