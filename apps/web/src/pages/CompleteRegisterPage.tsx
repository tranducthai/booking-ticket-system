import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { AuthCard } from "../components/auth/AuthCard";
import { PasswordInput } from "../components/auth/PasswordInput";
import { PageSpinner } from "../components/ui/Spinner";
import { roleHomePath } from "../lib/roleHome";
import { check, digitsOnly, normalizePhone, rules } from "../lib/validation";

/**
 * "Đăng ký", step 2 — the page the verification email links to
 * (/register/complete?token=…). The email is already proven by the link, so
 * it's shown read-only; the profile + password typed here create the account
 * (user-service SignupService.complete) and sign it in.
 */
export function CompleteRegisterPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { register } = useAuth();
  const token = searchParams.get("token") ?? "";
  const validShape = /^[0-9a-f]{64}$/i.test(token);
  const signup = useQuery({ queryKey: ["signup", token], queryFn: () => authApi.previewSignup(token), enabled: validShape, retry: false });
  const organizer = signup.data?.accountType === "ORGANIZER";
  const [form, setForm] = useState({ fullName: "", phone: "", nationalId: "", dateOfBirth: "", password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      check(
        rules.personName(form.fullName),
        rules.phone(form.phone, organizer),
        !organizer && !/^\d{12}$/.test(form.nationalId) ? "Số CCCD gồm đúng 12 chữ số" : null,
        !organizer && !form.dateOfBirth ? "Vui lòng nhập ngày sinh" : null,
        !organizer && (form.dateOfBirth > new Date().toISOString().slice(0, 10) || form.dateOfBirth < "1900-01-01") ? "Ngày sinh không hợp lệ" : null,
        rules.password(form.password),
        rules.confirm(form.confirm, form.password),
      );
      const role = await register({
        token,
        fullName: form.fullName.trim().replace(/\s+/g, " "),
        password: form.password,
        phone: normalizePhone(form.phone) || undefined,
        ...(organizer ? {} : { nationalId: form.nationalId, dateOfBirth: form.dateOfBirth }),
      });
      navigate(roleHomePath(role), { replace: true });
    } catch (err) {
      setError(apiErrorMessage(err, "Không thể tạo tài khoản — vui lòng kiểm tra lại thông tin."));
    } finally {
      setLoading(false);
    }
  }

  if (validShape && signup.isLoading) return <PageSpinner />;

  if (!validShape || signup.isError) {
    return (
      <AuthCard title="Liên kết không hợp lệ" subtitle="Liên kết xác minh bị thiếu, đã được dùng hoặc đã hết hạn. Hãy đăng ký lại để nhận email mới.">
        <Link to="/register" className="btn-primary w-full py-3 text-base">
          Đăng ký lại
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Thiết lập tài khoản" subtitle="Email của bạn đã được xác minh. Điền thông tin và đặt mật khẩu để hoàn tất.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label">Email đăng nhập</label>
          <input value={signup.data?.email ?? ""} readOnly className="input bg-ink-50" />
        </div>
        <div>
          <label className="label">{organizer ? "Tên nhà tổ chức" : "Họ và tên"}</label>
          <input required autoFocus maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" />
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
          {loading ? "Đang tạo tài khoản..." : "Hoàn tất đăng ký"}
        </button>
      </form>
    </AuthCard>
  );
}
