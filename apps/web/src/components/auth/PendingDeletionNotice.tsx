import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { authApi } from "../../api/auth";
import { apiErrorMessage } from "../../api/client";
import { tr } from "../../i18n";
import { formatDate } from "../../lib/format";
import { rules } from "../../lib/validation";

/**
 * Shown on the login page when the account is waiting for deletion (user-service answers
 * ACCOUNT_PENDING_DELETION, or ?loi=oauth_tai_khoan_cho_xoa after Google). "Khôi phục tài
 * khoản" emails a confirmation link; opening it (/restore-account) cancels the deletion.
 */
export function PendingDeletionNotice({ email: initialEmail, deletionScheduledFor }: { email: string; deletionScheduledFor: string | null }) {
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => authApi.requestAccountRestore(email.trim()),
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể gửi email."))),
  });

  function submit() {
    const invalid = rules.email(email);
    setError(invalid);
    if (!invalid) send.mutate();
  }

  if (send.isSuccess) {
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
        <p className="font-semibold">{tr("Kiểm tra hộp thư của bạn")}</p>
        <p className="mt-1">
          {tr("Nếu tài khoản đang chờ xóa, chúng tôi đã gửi liên kết khôi phục tới")} <strong>{email.trim()}</strong>
          {tr(". Mở liên kết trong email để hủy yêu cầu xóa, rồi đăng nhập lại.")}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">{tr("Tài khoản này đang chờ xóa")}</p>
      <p className="mt-1">
        {deletionScheduledFor
          ? tr("Thông tin cá nhân của tài khoản sẽ bị xóa vĩnh viễn vào ngày {{date}}.", { date: formatDate(deletionScheduledFor) })
          : tr("Thông tin cá nhân của tài khoản sẽ bị xóa vĩnh viễn sau 30 ngày kể từ khi yêu cầu.")}{" "}
        {tr("Muốn tiếp tục dùng tài khoản? Chúng tôi sẽ gửi email xác nhận để khôi phục.")}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          aria-label="Email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email"
          className="input flex-1 bg-white"
        />
        <button type="button" onClick={submit} disabled={send.isPending} className="btn-primary whitespace-nowrap px-4 py-2.5">
          {send.isPending ? tr("Đang gửi...") : tr("Khôi phục tài khoản")}
        </button>
      </div>
      {error && <p className="mt-2 text-red-600">{error}</p>}
    </div>
  );
}
