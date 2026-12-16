import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authApi } from "../../api/auth";
import { apiErrorMessage } from "../../api/client";
import type { User } from "../../api/types";
import { tr } from "../../i18n";
import { check, digitsOnly, normalizePhone, rules } from "../../lib/validation";

const localDigits = (phone: string | null | undefined) => (phone ?? "").replace(/^\+84/, "0");

/**
 * "Xác nhận thông tin người nhận vé" — opens on the checkout page of a ticket order, before payment.
 * Filled from the account; what the buyer corrects here is saved to the account (PATCH /users/me),
 * because the ticket is issued from the account: its QR carries the account's CCCD and the e-ticket
 * goes to the account's email. The email itself is changed only through the confirmation-link flow
 * on the Profile page.
 */
export function BuyerInfoDialog({ me, onConfirmed, onClose }: { me: User; onConfirmed: (updated: User) => void; onClose?: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ fullName: me.fullName ?? "", phone: localDigits(me.phone), nationalId: me.nationalId ?? "" });
  const [error, setError] = useState<string | null>(null);
  const firstField = useRef<HTMLInputElement>(null);

  // Focus the first field once, when the dialog opens. The checkout page re-renders every second (its
  // payment countdown) with a new onClose each time, so this must not depend on onClose — it used to,
  // and pulled the cursor back to "Họ và tên" every second.
  useEffect(() => {
    firstField.current?.focus();
  }, []);

  // Esc closes; the latest onClose is read through a ref so the listener is attached only once.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const save = useMutation({
    mutationFn: async () => {
      check(
        rules.personName(form.fullName),
        rules.phone(form.phone, true),
        !/^\d{12}$/.test(form.nationalId) ? tr("Số CCCD gồm đúng 12 chữ số") : null,
      );
      const fullName = form.fullName.trim().replace(/\s+/g, " ");
      const phone = normalizePhone(form.phone);
      const unchanged = fullName === me.fullName && phone === normalizePhone(localDigits(me.phone)) && form.nationalId === (me.nationalId ?? "");
      return unchanged ? me : authApi.updateMe({ fullName, phone, nationalId: form.nationalId });
    },
    onSuccess: (updated) => {
      qc.setQueryData(["me"], updated);
      onConfirmed(updated);
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể lưu thông tin."))),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    save.mutate();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 p-0 sm:items-center sm:p-4">
      <form
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="buyer-info-title"
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-2xl sm:rounded-2xl"
      >
        <h2 id="buyer-info-title" className="text-xl">
          {tr("Xác nhận thông tin người nhận vé")}
        </h2>

        <div className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="buyer-name">
              {tr("Họ và tên")} <span className="text-red-500">*</span>
            </label>
            <input
              ref={firstField}
              id="buyer-name"
              required
              maxLength={100}
              autoComplete="name"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="buyer-phone">
              {tr("Số điện thoại")} <span className="text-red-500">*</span>
            </label>
            <input
              id="buyer-phone"
              type="tel"
              inputMode="tel"
              required
              maxLength={12}
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: digitsOnly(e.target.value, true) })}
              className="input"
            />
          </div>
          <div>
            <label className="label" htmlFor="buyer-email">
              {tr("Email nhận vé")}
            </label>
            <input id="buyer-email" readOnly value={me.email} className="input bg-ink-50 text-ink-500" />
          </div>
          <div>
            <label className="label" htmlFor="buyer-cccd">
              {tr("Số CCCD")} <span className="text-red-500">*</span>
            </label>
            <input
              id="buyer-cccd"
              required
              inputMode="numeric"
              maxLength={12}
              value={form.nationalId}
              onChange={(e) => setForm({ ...form, nationalId: e.target.value.replace(/\D/g, "") })}
              className="input"
            />
          </div>
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onClose && (
            <button type="button" onClick={onClose} className="btn-secondary">
              {tr("Hủy")}
            </button>
          )}
          <button type="submit" disabled={save.isPending} className="btn-primary">
            {save.isPending ? tr("Đang lưu...") : tr("Xác nhận thông tin")}
          </button>
        </div>
      </form>
    </div>
  );
}
