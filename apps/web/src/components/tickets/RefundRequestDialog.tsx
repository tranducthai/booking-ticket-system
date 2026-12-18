import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiErrorMessage } from "../../api/client";
import { FormError } from "../../lib/validation";
import { OTHER_REASON, REFUND_REASONS, refundsApi, type RefundRequest, type TicketRefundInfo } from "../../api/refunds";
import type { Bank } from "../../lib/banks";
import { formatDateTime, formatVnd } from "../../lib/format";
import { tr } from "../../i18n";
import { BankPicker } from "./BankPicker";

/**
 * "Yêu cầu hủy vé": the buyer asks to cancel one paid ticket and get the full price back by bank transfer. An admin
 * transfers the money and approves; until then the ticket stays usable. Ends on a "request sent" view.
 */
export function RefundRequestDialog({
  ticketId,
  ticketLabel,
  eventTitle,
  info,
  onClose,
}: {
  ticketId: string;
  ticketLabel: string;
  eventTitle?: string;
  info: TicketRefundInfo;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [reason, setReason] = useState<string>(REFUND_REASONS[0]);
  const [reasonNote, setReasonNote] = useState("");
  const [bank, setBank] = useState<Bank | null>(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<RefundRequest | null>(null);

  const submit = useMutation({
    mutationFn: () => {
      const digits = accountNumber.replace(/\s+/g, "");
      if (!bank) throw new FormError(tr("Vui lòng chọn ngân hàng nhận tiền"));
      if (!/^\d{6,20}$/.test(digits)) throw new FormError(tr("Số tài khoản chỉ gồm chữ số (6–20 số)"));
      if (accountName.trim().length < 2) throw new FormError(tr("Vui lòng nhập tên chủ tài khoản"));
      if (reason === OTHER_REASON && !reasonNote.trim()) throw new FormError(tr("Vui lòng cho biết lý do hủy vé"));
      return refundsApi.create(ticketId, {
        reason,
        reasonNote: reason === OTHER_REASON ? reasonNote.trim() : undefined,
        bankCode: bank.code,
        bankName: bank.name,
        accountNumber: digits,
        accountName: accountName.trim(),
      });
    },
    onSuccess: (request) => {
      setError(null);
      setSent(request);
      void qc.invalidateQueries({ queryKey: ["ticket-refund", ticketId] });
    },
    onError: (err) => setError(apiErrorMessage(err)),
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !submit.isPending && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, submit.isPending]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-900/50 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !submit.isPending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-title"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white px-5 pb-6 pt-4 shadow-xl sm:max-w-md sm:rounded-2xl sm:px-6"
      >
        {sent ? (
          <SentView request={sent} onClose={onClose} />
        ) : (
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (agreed) submit.mutate();
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="refund-title" className="text-xl font-extrabold text-ink-900">
                {tr("Yêu cầu hủy vé")}
              </h2>
              <button type="button" aria-label={tr("Đóng")} onClick={onClose} className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-ink-500 hover:bg-ink-50">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="rounded-xl border border-ink-100 p-3 text-sm">
              <p className="font-bold text-ink-900">{eventTitle ?? ticketLabel}</p>
              {eventTitle && <p className="mt-0.5 text-ink-600">{ticketLabel}</p>}
              <p className="mt-0.5 text-ink-500">{tr("Suất {{time}}", { time: formatDateTime(info.performanceStartsAt) })}</p>
            </div>

            <div className="flex items-baseline justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3.5">
              <span className="text-sm font-bold text-brand-900">{tr("Số tiền hoàn")}</span>
              <span className="text-xl font-extrabold text-brand-600">{formatVnd(info.amount)}</span>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-ink-100 px-3.5 py-3 text-sm text-ink-700">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-brand-500">
                <rect x="3" y="5" width="18" height="16" rx="2" />
                <path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
              <span>
                {tr("Hạn gửi yêu cầu:")} <strong>{formatDateTime(info.deadline)}</strong> {tr("(3 ngày trước suất diễn)")}
              </span>
            </div>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-bold text-ink-900">{tr("Lý do hủy vé")}</legend>
              {REFUND_REASONS.map((r) => (
                <label
                  key={r}
                  className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-sm ${reason === r ? "border-brand-500 bg-brand-50" : "border-ink-100"}`}
                >
                  <input type="radio" name="refund-reason" checked={reason === r} onChange={() => setReason(r)} className="h-4.5 w-4.5 accent-brand-500" />
                  {reasonLabel(r)}
                </label>
              ))}
              {reason === OTHER_REASON && (
                <textarea
                  value={reasonNote}
                  onChange={(e) => setReasonNote(e.target.value)}
                  rows={3}
                  maxLength={1000}
                  aria-label={tr("Mô tả thêm")}
                  placeholder={tr("Cho chúng tôi biết lý do của bạn")}
                  className="input resize-none"
                />
              )}
            </fieldset>

            <section className="space-y-3">
              <h3 className="text-sm font-bold text-ink-900">{tr("Tài khoản nhận tiền hoàn")}</h3>
              <BankPicker value={bank} onChange={setBank} />
              <label className="block text-sm text-ink-600">
                {tr("Số tài khoản")}
                <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={24} className="input mt-1.5" />
              </label>
              <label className="block text-sm text-ink-600">
                {tr("Tên chủ tài khoản")}
                <input value={accountName} onChange={(e) => setAccountName(e.target.value.toUpperCase())} autoComplete="off" maxLength={100} className="input mt-1.5 uppercase" />
              </label>
            </section>

            <ul className="space-y-1.5 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <li>{tr("Trong lúc chờ duyệt, vé vẫn dùng bình thường.")}</li>
              <li>{tr("Khi yêu cầu được duyệt, vé bị hủy và tiền đã được chuyển vào tài khoản của bạn.")}</li>
            </ul>

            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-500">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4.5 w-4.5 shrink-0 accent-brand-500" />
              <span>
                {tr("Bằng việc gửi yêu cầu, bạn đã đồng ý với")}{" "}
                <Link to="/cancel-policy" target="_blank" rel="noopener" className="font-semibold text-brand-600 hover:underline">
                  {tr("Chính sách hủy vé")}
                </Link>{" "}
                {tr("và")}{" "}
                <Link to="/terms" target="_blank" rel="noopener" className="font-semibold text-brand-600 hover:underline">
                  {tr("Điều khoản người dùng")}
                </Link>{" "}
                {tr("của nền tảng.")}
              </span>
            </label>

            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

            <div className="grid grid-cols-[1fr_1.6fr] gap-3">
              <button type="button" onClick={onClose} disabled={submit.isPending} className="btn-secondary py-3">
                {tr("Giữ vé")}
              </button>
              <button
                type="submit"
                disabled={!agreed || submit.isPending}
                className="rounded-xl bg-red-600 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-ink-300"
              >
                {submit.isPending ? tr("Đang gửi…") : tr("Gửi yêu cầu hoàn tiền")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/** Shown in the buyer's language; the Vietnamese reason is what gets stored. */
function reasonLabel(reason: string): string {
  const labels: Record<string, string> = {
    "Bận việc đột xuất": tr("Bận việc đột xuất"),
    "Mua nhầm vé / khu vực": tr("Mua nhầm vé / khu vực"),
    "Sự kiện thay đổi lịch hoặc nghệ sĩ": tr("Sự kiện thay đổi lịch hoặc nghệ sĩ"),
    "Lý do khác": tr("Lý do khác"),
  };
  return labels[reason] ?? reason;
}

function SentView({ request, onClose }: { request: RefundRequest; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-6 pt-6">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-500">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h2 id="refund-title" className="mt-1.5 text-xl font-extrabold text-ink-900">
          {tr("Đã gửi yêu cầu hoàn tiền")}
        </h2>
        <p className="text-sm text-ink-500">{tr("Chúng tôi sẽ xem xét và duyệt yêu cầu trong vài ngày tới. Vui lòng theo dõi trạng thái vé và email để nhận thông tin.")}</p>
      </div>
      <dl className="space-y-2.5 rounded-2xl border border-ink-100 p-4 text-sm">
        <SummaryRow label={tr("Mã yêu cầu")}>
          <span className="font-mono font-semibold">{request.code}</span>
        </SummaryRow>
        <SummaryRow label={tr("Vé")}>{request.ticketLabel}</SummaryRow>
        <SummaryRow label={tr("Nhận về")}>
          {request.bankName} ••• {request.accountLast4}
        </SummaryRow>
        <SummaryRow label={tr("Số tiền hoàn")}>
          <span className="text-lg font-extrabold text-brand-600">{formatVnd(request.amount)}</span>
        </SummaryRow>
      </dl>
      <button type="button" onClick={onClose} className="btn-primary py-3">
        {tr("Đóng")}
      </button>
    </div>
  );
}

function SummaryRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-right text-ink-900">{children}</dd>
    </div>
  );
}
