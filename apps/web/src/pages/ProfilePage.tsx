import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { authApi } from "../api/auth";
import { eventsApi } from "../api/events";
import { apiErrorMessage } from "../api/client";
import type { Gender } from "../api/types";
import { AccountLayout } from "../components/account/AccountLayout";
import { ChangeEmailModal } from "../components/account/ChangeEmailModal";
import { DeleteAccountModal } from "../components/account/DeleteAccountModal";
import { useImageUpload } from "../components/ui/ImageField";
import { PageSpinner } from "../components/ui/Spinner";
import { check, digitsOnly, rules } from "../lib/validation";
import { tr } from "../i18n";

const GENDERS: Array<{ value: Gender; label: string }> = [
  { value: "MALE", label: "Nam" },
  { value: "FEMALE", label: "Nữ" },
  { value: "OTHER", label: "Khác" },
];

/** Stored "0912345678" or "+84912345678" -> "0912345678". */
const localDigits = (phone: string | null) => (phone ?? "").replace(/^\+84/, "0");
const today = () => new Date().toISOString().slice(0, 10);

/** Ticketbox-style "Thông tin tài khoản": avatar with a camera button, name, phone, verified email, birth date, gender. */
/** The profile form inside the customer's account layout, or on its own inside the organizer channel (`embedded`). */
function ProfileShell({ embedded, children }: { embedded: boolean; children: React.ReactNode }) {
  if (embedded) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl">{tr("Hồ sơ")}</h1>
        <div className="card p-6 sm:p-8">{children}</div>
      </div>
    );
  }
  return (
    <AccountLayout title={tr("Thông tin tài khoản")} crumbs={[{ label: tr("Cài đặt tài khoản") }, { label: tr("Thông tin tài khoản") }]}>
      {children}
    </AccountLayout>
  );
}

export function ProfilePage({ embedded = false }: { embedded?: boolean } = {}) {
  const qc = useQueryClient();
  const { data: me, isLoading } = useQuery({ queryKey: ["me"], queryFn: authApi.me });
  const [form, setForm] = useState({ fullName: "", phone: "", dateOfBirth: "", gender: "" as Gender | "", nationalId: "", organizerDescription: "" });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [changingEmail, setChangingEmail] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (me) {
      setForm({ fullName: me.fullName, phone: localDigits(me.phone), dateOfBirth: me.dateOfBirth?.slice(0, 10) ?? "", gender: me.gender ?? "", nationalId: me.nationalId ?? "", organizerDescription: me.organizerDescription ?? "" });
    }
  }, [me]);

  const save = useMutation({
    mutationFn: () => {
      const phone = form.phone;
      check(
        rules.personName(form.fullName),
        rules.phone(phone),
        form.dateOfBirth && (form.dateOfBirth > today() || form.dateOfBirth < "1900-01-01") ? tr("Ngày sinh không hợp lệ") : null,
        form.nationalId && !/^\d{12}$/.test(form.nationalId) ? tr("Số CCCD gồm đúng 12 chữ số") : null,
      );
      return authApi.updateMe({
        fullName: form.fullName.trim().replace(/\s+/g, " "),
        phone: phone || undefined,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        ...(form.nationalId ? { nationalId: form.nationalId } : {}),
        ...(embedded ? { organizerDescription: form.organizerDescription.trim() } : {}),
      }).then(async (updated) => {
        // The organizer's name and description are what every event page of theirs shows: carry them onto their events.
        if (embedded) await syncToEvents({ organizerName: updated.fullName, organizerDescription: updated.organizerDescription ?? "" });
        return updated;
      });
    },
    onSuccess: (updated) => {
      setError(null);
      qc.setQueryData(["me"], updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể lưu thay đổi."))),
  });

  /** Copies the organizer's profile details onto every event they still run (events keep their own copy). */
  async function syncToEvents(patch: { organizerLogoUrl?: string; organizerName?: string; organizerDescription?: string }) {
    const mine = await eventsApi.myEvents({ limit: 100 });
    await Promise.allSettled(mine.data.filter((e) => e.status !== "CANCELED").map((e) => eventsApi.update(e.id, patch)));
    void qc.invalidateQueries({ queryKey: ["events"] });
    void qc.invalidateQueries({ queryKey: ["event"] });
  }

  const avatar = useMutation({
    mutationFn: async (avatarUrl: string) => {
      const updated = await authApi.updateMe({ avatarUrl });
      // An organizer's picture is their logo on the ticket pages.
      if (embedded) await syncToEvents({ organizerLogoUrl: avatarUrl });
      return updated;
    },
    onSuccess: (updated) => qc.setQueryData(["me"], updated),
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể cập nhật ảnh đại diện."))),
  });

  if (isLoading || !me) return <PageSpinner />;

  return (
    <ProfileShell embedded={embedded}>
      <div className="mx-auto max-w-sm">
        <AvatarPicker name={me.fullName} url={me.avatarUrl} onUploaded={(url) => avatar.mutate(url)} saving={avatar.isPending} square={embedded} />
        {!embedded && (
          <p className="mt-5 text-center text-sm text-ink-600">
            {tr("Cung cấp thông tin chính xác sẽ hỗ trợ bạn trong quá trình mua vé, hoặc khi cần xác thực vé")}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="mt-6 space-y-5"
        >
          <div>
            <label className="label">{embedded ? tr("Tên nhà tổ chức") : tr("Họ và tên")}</label>
            <input maxLength={100} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" />
          </div>

          <div>
            <label className="label">{tr("Số điện thoại")}</label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: digitsOnly(e.target.value) })}
              className="input"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="label">Email</label>
              <button type="button" onClick={() => setChangingEmail(true)} className="mb-1.5 text-xs font-semibold text-brand-600 hover:underline">
                {tr("Đổi email")}
              </button>
            </div>
            <div className="relative">
              <input value={me.email} disabled className="input bg-ink-50 pr-10 text-ink-500" />
              {me.emailVerifiedAt && (
                <span title={tr("Email đã xác thực")} className="absolute right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-500">
                  <svg viewBox="0 0 24 24" fill="none" className="h-3 w-3">
                    <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
            </div>
          </div>

          {embedded && (
            <div>
              <label className="label">{tr("Thông tin ban tổ chức")}</label>
              <textarea
                value={form.organizerDescription}
                maxLength={5000}
                onChange={(e) => setForm({ ...form, organizerDescription: e.target.value })}
                className="input min-h-[120px]"
              />
              <p className="mt-1 text-right text-xs text-ink-400">{form.organizerDescription.length} / 5000</p>
            </div>
          )}

          {!embedded && (
            <div>
              <label className="label">{tr("Số CCCD")}</label>
              <input
                inputMode="numeric"
                maxLength={12}
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value.replace(/\D/g, "") })}
                className="input"
              />
            </div>
          )}

          {!embedded && (
            <div>
              <label className="label">{tr("Ngày tháng năm sinh")}</label>
              <input type="date" min="1900-01-01" max={today()} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="input" />
            </div>
          )}

          {!embedded && (
            <div>
              <label className="label">{tr("Giới tính")}</label>
              <div className="flex gap-6">
                {GENDERS.map((g) => (
                  <label key={g.value} className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
                    <input
                      type="radio"
                      name="gender"
                      checked={form.gender === g.value}
                      onChange={() => setForm({ ...form, gender: g.value })}
                      className="h-4 w-4 accent-brand-500"
                    />
                    {tr(g.label)}
                  </label>
                ))}
              </div>
            </div>
          )}

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={save.isPending} className="btn-primary w-full py-3">
            {save.isPending ? tr("Đang lưu...") : saved ? tr("Đã lưu ✓") : tr("Lưu thông tin")}
          </button>
        </form>

        {/* Self-service deletion is for buyer accounts only (user-service refuses the others). */}
        {!embedded && me.role === "CUSTOMER" && (
          <div className="mt-10 border-t border-ink-100 pt-6">
            <h2 className="text-base font-semibold text-ink-900">{tr("Xóa tài khoản")}</h2>
            <p className="mt-1 text-sm text-ink-500">
              {tr("Thông tin cá nhân sẽ bị xóa vĩnh viễn sau 30 ngày. Trong thời gian đó bạn có thể đăng nhập lại để khôi phục.")}
            </p>
            <button type="button" onClick={() => setDeleting(true)} className="mt-3 text-sm font-semibold text-red-600 hover:underline">
              {tr("Xóa tài khoản của tôi")}
            </button>
          </div>
        )}
      </div>
      {changingEmail && <ChangeEmailModal currentEmail={me.email} onClose={() => setChangingEmail(false)} />}
      {deleting && <DeleteAccountModal email={me.email} onClose={() => setDeleting(false)} />}
    </ProfileShell>
  );
}

function AvatarPicker({ name, url, onUploaded, saving, square }: { name: string; url: string | null; onUploaded: (url: string) => void; saving: boolean; square?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { enabled, busy, error, upload } = useImageUpload("avatar", onUploaded);

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        {url ? (
          <img src={url} alt={name} className={`h-28 w-28 object-cover ${square ? "rounded-2xl" : "rounded-full"}`} />
        ) : (
          <span className={`flex h-28 w-28 items-center justify-center bg-brand-100 text-5xl font-bold text-brand-700 ${square ? "rounded-2xl" : "rounded-full"}`}>
            {name.trim().charAt(0).toUpperCase()}
          </span>
        )}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={!enabled || busy || saving}
          title={enabled ? (square ? tr("Đổi logo") : tr("Đổi ảnh đại diện")) : tr("Máy chủ chưa cấu hình nơi lưu ảnh")}
          className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-brand-500 text-white shadow hover:bg-brand-600 disabled:opacity-50"
        >
          {busy || saving ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <svg viewBox="0 0 24 24" fill="none" className="h-4.5 w-4.5">
              <path d="M4 8h3l2-3h6l2 3h3v11H4V8Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
              <circle cx="12" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.8" />
            </svg>
          )}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
