import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiErrorMessage } from "../../api/client";
import { refundsApi, type AdminRefundRequest, type RefundRequestStatus } from "../../api/refunds";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { BankLogo } from "../../components/tickets/BankPicker";
import { bankByCode, vietQrImageUrl } from "../../lib/banks";
import { formatDateTime, formatVnd } from "../../lib/format";
import { check, rules } from "../../lib/validation";

const TABS: { status: RefundRequestStatus; label: string }[] = [
  { status: "PENDING", label: "Chờ duyệt" },
  { status: "APPROVED", label: "Đã hoàn" },
  { status: "REJECTED", label: "Từ chối" },
];

const STATUS_BADGE: Record<RefundRequestStatus, { tone: "warning" | "success" | "danger" | "neutral"; label: string }> = {
  PENDING: { tone: "warning", label: "Chờ duyệt" },
  APPROVED: { tone: "success", label: "Đã hoàn" },
  REJECTED: { tone: "danger", label: "Từ chối" },
  WITHDRAWN: { tone: "neutral", label: "Đã rút" },
};

/** "18/12 11:40" — compact, for the table. */
const shortTime = (iso: string) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", hour12: false })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}`;
};

/** Ticket refund requests: transfer the money to the buyer's account, then approve (cancels the ticket) — or reject. */
export function AdminRefundsPage() {
  const [status, setStatus] = useState<RefundRequestStatus>("PENDING");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "refund-requests", status, search],
    queryFn: () => refundsApi.adminList({ status, q: search || undefined, limit: 100 }),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;

  if (isLoading && !data) return <PageSpinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-800">Yêu cầu hoàn tiền</h2>
          <p className="mt-1 text-sm text-ink-500">Chuyển khoản hoàn đủ tiền rồi bấm duyệt, trước khi suất diễn của vé bắt đầu.</p>
        </div>
        <label className="flex h-11 w-full items-center gap-2 rounded-xl border border-ink-200 bg-white px-3 text-sm sm:w-72">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-ink-400">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã yêu cầu, chủ tài khoản, vé" aria-label="Tìm yêu cầu" className="min-w-0 flex-1 bg-transparent outline-none" />
        </label>
      </div>

      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const active = tab.status === status;
          return (
            <button
              key={tab.status}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatus(tab.status);
                setSelectedId(null);
              }}
              className={`h-10 rounded-full border px-4 text-sm font-semibold ${active ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"}`}
            >
              {tab.label} · {data?.counts[tab.status] ?? 0}
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <EmptyState title={search ? "Không có yêu cầu nào khớp" : status === "PENDING" ? "Không có yêu cầu nào chờ duyệt" : "Chưa có yêu cầu nào"} />
      ) : (
        <div className="flex flex-wrap items-start gap-5">
          <div className="card min-w-0 flex-[999_1_520px] overflow-x-auto p-0">
            <table className="w-full min-w-[600px] text-sm">
              <thead className="whitespace-nowrap bg-ink-50 text-left text-xs text-ink-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Mã</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Người mua</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Sự kiện · vé</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">Hoàn</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Suất diễn</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const active = selected?.id === r.id;
                  const soon = r.status === "PENDING" && new Date(r.performanceStartsAt).getTime() - Date.now() < 3 * 24 * 60 * 60 * 1000;
                  return (
                    <tr key={r.id} onClick={() => setSelectedId(r.id)} className={`cursor-pointer border-t border-ink-100 ${active ? "bg-brand-50" : "hover:bg-ink-50"}`}>
                      <th scope="row" className="whitespace-nowrap px-4 py-3 text-left font-medium">
                        <button type="button" onClick={() => setSelectedId(r.id)} className="font-mono hover:text-brand-600" aria-pressed={active}>
                          {r.code}
                        </button>
                        <span className="block text-xs font-normal text-ink-500">Gửi {shortTime(r.createdAt)}</span>
                      </th>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink-900">{r.buyer.fullName ?? "—"}</p>
                        <p className="text-xs text-ink-500">{r.buyer.email ?? ""}</p>
                      </td>
                      <td className="min-w-[180px] px-4 py-3">
                        <p className="line-clamp-1 text-ink-900">{r.eventTitle ?? "—"}</p>
                        <p className="text-xs text-ink-500">{r.ticketLabel}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-bold">{formatVnd(r.amount)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {soon ? (
                          <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-700" title="Sắp diễn">{shortTime(r.performanceStartsAt)}</span>
                        ) : (
                          <span className="text-ink-600">{shortTime(r.performanceStartsAt)}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {selected && <RefundDetail key={selected.id} request={selected} />}
        </div>
      )}
    </div>
  );
}

function RefundDetail({ request: r }: { request: AdminRefundRequest }) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const bank = bankByCode(r.bankCode);
  const done = () => {
    setError(null);
    setRejecting(false);
    void qc.invalidateQueries({ queryKey: ["admin", "refund-requests"] });
  };
  const approve = useMutation({ mutationFn: () => refundsApi.approve(r.id), onSuccess: done, onError: (err) => setError(apiErrorMessage(err)) });
  const reject = useMutation({
    mutationFn: () => {
      check(rules.length(reason, "Lý do từ chối", 5, 1000));
      return refundsApi.reject(r.id, reason.trim());
    },
    onSuccess: done,
    onError: (err) => setError(apiErrorMessage(err)),
  });
  const busy = approve.isPending || reject.isPending;
  const badge = STATUS_BADGE[r.status];
  const note = r.code.replace("-", "");

  return (
    <aside aria-label={`Yêu cầu ${r.code}`} className="card w-full flex-[1_1_340px] space-y-4 p-5 lg:max-w-[420px]">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-mono text-base font-extrabold text-ink-900">{r.code}</h3>
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </div>

      <dl className="space-y-2 text-sm">
        <Detail label="Người mua">
          {r.buyer.fullName ?? "—"}
          {r.buyer.phone ? ` · ${r.buyer.phone}` : ""}
        </Detail>
        <Detail label="Đơn hàng">#{r.orderId.slice(0, 8)}</Detail>
        <Detail label="Suất diễn">{formatDateTime(r.performanceStartsAt)}</Detail>
        <Detail label="Lý do">
          {r.reason}
          {r.reasonNote ? `: ${r.reasonNote}` : ""}
        </Detail>
        {r.status === "PENDING" && <Detail label="Vé khi chờ duyệt">Vẫn dùng được</Detail>}
        {r.decidedAt && <Detail label={r.status === "APPROVED" ? "Duyệt lúc" : "Từ chối lúc"}>{formatDateTime(r.decidedAt)}</Detail>}
        {r.rejectReason && <Detail label="Lý do từ chối">{r.rejectReason}</Detail>}
      </dl>

      <div className="flex items-center gap-3.5 rounded-xl bg-ink-50 p-3.5">
        {bank && r.status === "PENDING" && !qrFailed ? (
          <img
            src={vietQrImageUrl(bank, r.accountNumber, r.amount, note, r.accountName)}
            alt={`Mã VietQR chuyển ${formatVnd(r.amount)} cho ${r.accountName}`}
            onError={() => setQrFailed(true)}
            className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-white object-contain text-[0px]"
          />
        ) : (
          <BankLogo bank={{ code: r.bankCode }} size={40} />
        )}
        <div className="min-w-0 text-sm leading-relaxed">
          <p className="font-bold text-ink-900">{r.bankName}</p>
          <p className="font-mono">{r.accountNumber}</p>
          <p>{r.accountName}</p>
          <p className="mt-0.5 font-extrabold text-brand-600">
            {formatVnd(r.amount)} · ND: {note}
          </p>
        </div>
      </div>
      {r.status === "PENDING" && bank && !qrFailed && <p className="-mt-2 text-xs text-ink-500">Quét VietQR bằng app ngân hàng: số tiền và nội dung đã điền sẵn.</p>}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

      {r.status === "PENDING" &&
        (rejecting ? (
          <div className="space-y-2">
            <label className="block text-sm text-ink-600">
              Lý do từ chối (gửi cho người mua)
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="input mt-1.5" autoFocus />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => reject.mutate()} disabled={busy || !reason.trim()} className="btn-danger flex-1">
                {reject.isPending ? "Đang từ chối…" : "Xác nhận từ chối"}
              </button>
              <button type="button" onClick={() => setRejecting(false)} disabled={busy} className="btn-ghost">
                Hủy
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm(`Xác nhận đã chuyển ${formatVnd(r.amount)} cho ${r.accountName}? Vé sẽ bị hủy và người mua nhận email.`)) approve.mutate();
              }}
              className="btn-primary w-full py-3"
            >
              {approve.isPending ? "Đang duyệt…" : "Đã chuyển khoản · Duyệt"}
            </button>
            <button type="button" disabled={busy} onClick={() => setRejecting(true)} className="w-full rounded-xl py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50">
              Từ chối (ghi lý do)
            </button>
            <p className="border-t border-ink-100 pt-3 text-xs leading-relaxed text-ink-500">
              Duyệt: vé bị hủy, yêu cầu sang “Đã hoàn”, người mua nhận email báo đã hoàn tiền. Từ chối: vé giữ nguyên, người mua nhận email kèm lý do.
            </p>
          </div>
        ))}
    </aside>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right text-ink-900">{children}</dd>
    </div>
  );
}
