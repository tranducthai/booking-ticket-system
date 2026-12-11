import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi, type AccountType, type SignupData } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { AuthCard } from "../components/auth/AuthCard";
import { OAuthButtons } from "../components/auth/OAuthButtons";
import { PasswordInput } from "../components/auth/PasswordInput";
import { AREA } from "../lib/area";
import { check, digitsOnly, normalizePhone, rules } from "../lib/validation";
import { tr } from "../i18n";

/** user-service SignupService only sends one email per address per minute. */
const RESEND_COOLDOWN_S = 60;

/**
 * "Đăng ký": the whole form (họ tên, email, SĐT, CCCD, ngày sinh, mật khẩu).
 * Sending it emails a confirmation link; the account only exists once that
 * link is opened (VerifyEmailPage), which then sends the user to log in.
 */
export function RegisterPage() {
  const [search] = useSearchParams();
  // /register?type=organizer opens straight on the organizer option (e.g. from a "Tạo sự kiện" link).
  const [accountType, setAccountType] = useState<AccountType>(AREA === "organization" || search.get("type") === "organizer" ? "ORGANIZER" : "CUSTOMER");
  const organizer = accountType === "ORGANIZER";
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", nationalId: "", dateOfBirth: "", password: "", confirm: "" });
  /** What was sent last — "Gửi lại email" sends the same thing again. */
  const [sent, setSent] = useState<SignupData | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send(data: SignupData) {
    setError(null);
    setLoading(true);
    try {
      await authApi.startSignup(data);
      setSent(data);
      setCooldown(RESEND_COOLDOWN_S);
    } catch (err) {
      setError(apiErrorMessage(err, tr("Không thể đăng ký — vui lòng kiểm tra lại thông tin.")));
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      check(
        rules.personName(form.fullName),
        rules.email(form.email),
        rules.phone(form.phone, organizer),
        !organizer && !/^\d{12}$/.test(form.nationalId) ? tr("Số CCCD gồm đúng 12 chữ số") : null,
        !organizer && !form.dateOfBirth ? tr("Vui lòng nhập ngày sinh") : null,
        !organizer && (form.dateOfBirth > new Date().toISOString().slice(0, 10) || form.dateOfBirth < "1900-01-01") ? tr("Ngày sinh không hợp lệ") : null,
        rules.password(form.password),
        rules.confirm(form.confirm, form.password),
      );
    } catch (err) {
      setError(apiErrorMessage(err, tr("Vui lòng kiểm tra lại thông tin.")));
      return;
    }
    void send({
      fullName: form.fullName.trim().replace(/\s+/g, " "),
      email: form.email.trim(),
      password: form.password,
      phone: normalizePhone(form.phone) || undefined,
      ...(organizer ? {} : { nationalId: form.nationalId, dateOfBirth: form.dateOfBirth }),
      accountType,
    });
  }

  if (sent) {
    return (
      <AuthCard title={tr("Kiểm tra hộp thư của bạn")} subtitle={tr("Còn một bước nữa: xác nhận email để kích hoạt tài khoản.")}>
        <div className="space-y-4 text-sm text-ink-600">
          <p>
            {tr("Chúng tôi đã gửi email tới")}{" "}<strong className="text-ink-900">{sent.email}</strong>{tr(". Bấm")}{" "}<strong>{tr("“Xác nhận email”")}</strong>{" "}{tr("trong email để kích hoạt tài khoản, sau đó đăng nhập bằng email và mật khẩu bạn vừa đặt. Liên kết có hiệu lực trong 24 giờ.")}
          </p>
          {organizer && AREA !== "organization" && <p>{tr("Tài khoản ban tổ chức đăng nhập trên trang dành cho ban tổ chức; liên kết trong email sẽ mở trang đó.")}</p>}
          <p className="text-ink-500">{tr("Không thấy email? Hãy kiểm tra thư mục Spam / Quảng cáo.")}</p>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-600">{error}</p>}
          <button type="button" disabled={loading || cooldown > 0} onClick={() => void send(sent)} className="btn-secondary w-full rounded-xl py-3">
            {cooldown > 0 ? tr("Gửi lại sau {{cooldown}}s", { cooldown: cooldown }) : loading ? tr("Đang gửi...") : tr("Gửi lại email")}
          </button>
          <button
            type="button"
            onClick={() => {
              setSent(null);
              setError(null);
            }}
            className="w-full text-center font-semibold text-brand-600 hover:underline"
          >
            {tr("Sửa thông tin đăng ký")}
          </button>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={tr("Tạo tài khoản")}
      subtitle={organizer ? tr("Đăng ký để tạo và bán vé sự kiện của bạn trên EventPass.") : tr("Đăng ký để mua vé, thanh toán, và lưu vé điện tử của bạn.")}
    >
      {/* Buyers' site offers both; an organizer's confirmation link opens on the organizers' site. */}
      <div className={`mb-5 grid-cols-2 gap-2 ${AREA === "customer" ? "grid" : "hidden"}`} role="radiogroup" aria-label={tr("Loại tài khoản")}>
        {(
          [
            ["CUSTOMER", tr("Người mua vé"), tr("Mua vé điện tử")],
            ["ORGANIZER", tr("Ban tổ chức"), tr("Tạo & bán vé sự kiện")],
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
          <label className="label" htmlFor="reg-name">
            {organizer ? tr("Tên nhà tổ chức") : tr("Họ và tên")}
          </label>
          <input id="reg-name" required maxLength={100} autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="reg-email">
            Email
          </label>
          <input id="reg-email" type="email" required autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
          <p className="mt-1 text-xs text-ink-400">{tr("Chúng tôi sẽ gửi email xác nhận tới địa chỉ này.")}</p>
        </div>
        <div>
          <label className="label" htmlFor="reg-phone">
            {organizer ? tr("Số điện thoại liên hệ") : tr("Số điện thoại")}
            {!organizer && <span className="font-normal text-ink-400">{" "}{tr("(không bắt buộc)")}</span>}
          </label>
          <input
            id="reg-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={12}
            required={organizer}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: digitsOnly(e.target.value, true) })}
            className="input"
          />
        </div>
        {!organizer && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="reg-cccd">
                {tr("Số CCCD")}
              </label>
              <input
                id="reg-cccd"
                required
                inputMode="numeric"
                maxLength={12}
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value.replace(/\D/g, "") })}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="reg-dob">
                {tr("Ngày sinh")}
              </label>
              <input
                id="reg-dob"
                type="date"
                required
                min="1900-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="input"
              />
            </div>
            <p className="-mt-2 text-xs text-ink-400 sm:col-span-2">{tr("Số CCCD được in vào mã QR trên vé để soát vé tại cổng.")}</p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="reg-password">
            {tr("Mật khẩu")}
          </label>
          <PasswordInput id="reg-password" required minLength={12} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <p className="mt-1 text-xs text-ink-400">{tr("Ít nhất 12 ký tự, có chữ hoa và số.")}</p>
        </div>
        <div>
          <label className="label" htmlFor="reg-confirm">
            {tr("Nhập lại mật khẩu")}
          </label>
          <PasswordInput id="reg-confirm" required autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
          {form.confirm && form.confirm !== form.password && <p className="mt-1 text-xs text-red-600">{tr("Mật khẩu nhập lại không khớp")}</p>}
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary w-full rounded-xl py-3 text-base">
          {loading ? tr("Đang gửi...") : organizer ? tr("Đăng ký ban tổ chức") : tr("Đăng ký")}
        </button>
      </form>
      <div className="mt-4">
        <OAuthButtons />
      </div>
      <p className="mt-6 text-center text-sm text-ink-500">
        {tr("Đã có tài khoản?")}{" "}
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          {tr("Đăng nhập")}
        </Link>
      </p>
    </AuthCard>
  );
}
