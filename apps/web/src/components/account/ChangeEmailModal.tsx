import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { authApi } from "../../api/auth";
import { apiErrorMessage } from "../../api/client";

/**
 * "Đổi email": one click emails a one-time link to the CURRENT address; that link opens /change-email,
 * where the new address is entered. Nothing changes on the account until then.
 */
export function ChangeEmailModal({ currentEmail, onClose }: { currentEmail: string; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => authApi.requestEmailChange(),
    onError: (err) => setError(apiErrorMessage(err, "Không thể gửi email.")),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Đổi email" className="card w-full max-w-md p-6">
        {send.isSuccess ? (
          <>
            <h2 className="text-xl">Kiểm tra hộp thư của bạn</h2>
            <p className="mt-3 text-sm text-ink-600">
              Chúng tôi đã gửi một liên kết tới <strong className="text-ink-900">{currentEmail}</strong>. Bấm vào liên kết trong email (có hiệu lực 30 phút) để nhập email mới.
            </p>
            <p className="mt-2 text-sm text-ink-500">Email hiện tại vẫn dùng được cho đến khi bạn hoàn tất. Sau khi đổi, bạn sẽ được đăng xuất và cần đăng nhập lại bằng email mới.</p>
            <button type="button" onClick={onClose} className="btn-primary mt-6 w-full py-3">
              Đã hiểu
            </button>
          </>
        ) : (
          <>
            <h2 className="text-xl">Đổi email</h2>
            <p className="mt-3 text-sm text-ink-600">
              Chúng tôi sẽ gửi một liên kết tới email hiện tại <strong className="text-ink-900">{currentEmail}</strong>. Mở liên kết đó để nhập email mới.
            </p>
            {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={onClose} className="btn-secondary flex-1 py-3">
                Hủy
              </button>
              <button type="button" onClick={() => send.mutate()} disabled={send.isPending} className="btn-primary flex-1 py-3">
                {send.isPending ? "Đang gửi..." : "Gửi email"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
