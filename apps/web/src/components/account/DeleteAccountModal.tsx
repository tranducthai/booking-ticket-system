import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../api/auth";
import { apiErrorMessage } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { tr } from "../../i18n";
import { formatDate } from "../../lib/format";

/**
 * "Xóa tài khoản": the account is signed out at once and its personal data erased after 30 days,
 * unless the owner signs in again and restores it through an emailed link before then.
 */
export function DeleteAccountModal({ email, onClose }: { email: string; onClose: () => void }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const confirmed = confirmText.trim().toLowerCase() === email.toLowerCase();

  const remove = useMutation({
    mutationFn: () => authApi.requestDeletion(),
    onSuccess: ({ deletionScheduledFor }) => {
      // The server already revoked every session; this clears the local copy.
      logout();
      navigate("/login", {
        replace: true,
        state: {
          email,
          notice: tr("Đã ghi nhận yêu cầu xóa tài khoản. Dữ liệu sẽ bị xóa vào ngày {{date}} — đăng nhập lại trước ngày đó nếu muốn khôi phục.", {
            date: formatDate(deletionScheduledFor),
          }),
        },
      });
    },
    onError: (err) => setError(apiErrorMessage(err, tr("Không thể gửi yêu cầu xóa tài khoản."))),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={tr("Xóa tài khoản")} className="card w-full max-w-md p-6">
        <h2 className="text-xl">{tr("Xóa tài khoản")}</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-600">
          <li>{tr("Bạn sẽ được đăng xuất khỏi mọi thiết bị ngay lập tức.")}</li>
          <li>{tr("Sau 30 ngày, họ tên, email, số điện thoại, CCCD, ngày sinh và ảnh đại diện sẽ bị xóa vĩnh viễn; vé đã mua sẽ không còn dùng được.")}</li>
          <li>{tr("Trong 30 ngày đó, bạn có thể đăng nhập lại và khôi phục tài khoản qua email xác nhận.")}</li>
        </ul>
        <label className="label mt-5">{tr("Nhập email của bạn để xác nhận")}</label>
        <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={email} autoComplete="off" className="input" />
        {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={onClose} className="btn-secondary flex-1 py-3">
            {tr("Hủy")}
          </button>
          <button
            type="button"
            onClick={() => remove.mutate()}
            disabled={!confirmed || remove.isPending}
            className="btn flex-1 bg-red-600 py-3 text-white hover:bg-red-700 disabled:opacity-50"
          >
            {remove.isPending ? tr("Đang xử lý...") : tr("Xóa tài khoản")}
          </button>
        </div>
      </div>
    </div>
  );
}
