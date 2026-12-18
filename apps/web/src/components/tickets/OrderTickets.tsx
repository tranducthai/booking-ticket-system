import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { bookingApi } from "../../api/booking";
import { apiErrorMessage } from "../../api/client";
import { refundsApi, type TicketRefundInfo } from "../../api/refunds";
import { TICKET_STATUS_LABEL, TICKET_STATUS_TONE, ticketsApi } from "../../api/tickets";
import type { EventItem, Order, OrderItem } from "../../api/types";
import { useOrderSeatLayout } from "../../hooks/useOrderSeatLayout";
import { formatDateTime, formatDateTimeRange, formatVnd } from "../../lib/format";
import { orderItemLabel } from "../../lib/orderTickets";
import { Badge } from "../ui/Badge";
import { CancelConfirmDialog } from "../ui/CancelConfirmDialog";
import { QrViewer } from "./QrViewer";
import { RefundRequestDialog } from "./RefundRequestDialog";
import { tr } from "../../i18n";

/** The e-tickets of one order: details and the QR (the QR comes only from the owner-checked single-ticket read). */
export function OrderTickets({ order, event }: { order: Order; event?: EventItem }) {
  const { data: tickets } = useQuery({
    queryKey: ["tickets", "mine", "event", order.eventId],
    queryFn: () => ticketsApi.mine({ eventId: order.eventId ?? undefined, limit: 100 }),
  });
  const layout = useOrderSeatLayout(order);
  const byItem = new Map((tickets?.data ?? []).map((t) => [t.orderItemId, t]));
  const rows = order.items.flatMap((item) => {
    const ticket = byItem.get(item.id);
    return ticket ? [{ item, ticketId: ticket.id }] : [];
  });
  if (rows.length === 0) return null;

  return (
    <section className="mt-4">
      <h2 className="text-base font-bold text-ink-800">{tr("Vé của giao dịch")}</h2>
      <div className="mt-3 space-y-4">
        {rows.map(({ item, ticketId }) => (
          <TicketCard key={ticketId} ticketId={ticketId} label={orderItemLabel(item, event, layout)} item={item} event={event} />
        ))}
      </div>
    </section>
  );
}

function TicketCard({ ticketId, label, item, event }: { ticketId: string; label: string; item: OrderItem; event?: EventItem }) {
  const qc = useQueryClient();
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const { data: ticket } = useQuery({ queryKey: ["ticket", ticketId], queryFn: () => ticketsApi.get(ticketId) });
  // Amount, deadline and the latest refund request — for a ticket that is (or was, if refunded) the holder's to cancel.
  const { data: refund } = useQuery({
    queryKey: ["ticket-refund", ticketId],
    queryFn: () => refundsApi.forTicket(ticketId),
    enabled: !!ticket && (ticket.status === "ISSUED" || ticket.status === "CANCELED"),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["ticket", ticketId] });
    void qc.invalidateQueries({ queryKey: ["ticket-refund", ticketId] });
    void qc.invalidateQueries({ queryKey: ["refund-requests", "mine"] });
    void qc.invalidateQueries({ queryKey: ["tickets"] });
    void qc.invalidateQueries({ queryKey: ["order"] });
    void qc.invalidateQueries({ queryKey: ["orders"] });
  };
  const cancel = useMutation({
    mutationFn: () => bookingApi.cancelTicket(ticketId),
    onSuccess: () => {
      setCancelError(null);
      setConfirmOpen(false);
      refresh();
    },
    onError: (err) => setCancelError(apiErrorMessage(err)),
  });
  const withdraw = useMutation({
    mutationFn: (id: string) => refundsApi.withdraw(id),
    onSuccess: refresh,
    onError: (err) => setCancelError(apiErrorMessage(err)),
  });
  if (!ticket) return <div className="card h-40 animate-pulse bg-ink-50" />;
  const eventOver = !!event && new Date(event.endTime).getTime() <= Date.now();
  const pending = refund?.request?.status === "PENDING" ? refund.request : null;
  const showCancel = ticket.status === "ISSUED" && !eventOver && !!refund && !pending;
  const free = refund?.amount === 0;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row">
        <div className="flex shrink-0 flex-col items-center justify-center sm:w-48">
          {ticket.qrPayload ? (
            <QrViewer value={ticket.qrPayload} title={event?.title ?? label} fileName={`ve-${ticket.id.slice(0, 8)}`} />
          ) : (
            <p className="px-2 text-center text-xs text-ink-500">
              {ticket.status === "USED"
                ? tr("Vé đã được dùng để check-in.")
                : ticket.status === "CANCELED"
                  ? tr("Vé đã bị hủy.")
                  : tr("Mã QR tạm khóa.")}
            </p>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-ink-900">{label}</p>
            {pending ? (
              <Badge tone="warning">{tr("Đang yêu cầu hoàn tiền")}</Badge>
            ) : (
              ticket.status !== "ISSUED" && <Badge tone={TICKET_STATUS_TONE[ticket.status]}>{tr(TICKET_STATUS_LABEL[ticket.status])}</Badge>
            )}
          </div>
          {event && (
            <>
              <Row label={tr("Sự kiện")}>{event.title}</Row>
              <Row label={tr("Thời gian")}>
                {refund ? tr("Suất {{time}}", { time: formatDateTime(refund.performanceStartsAt) }) : formatDateTimeRange(event.startTime, event.endTime)}
              </Row>
              <Row label={tr("Địa điểm")}>{event.isOnline ? tr("Trực tuyến · {{venueName}}", { venueName: event.venueName }) : `${event.venueName} · ${event.venueAddress}`}</Row>
            </>
          )}
          <Row label={tr("Giá vé")}>{formatVnd(item.price)}</Row>
          <Row label={tr("Thời điểm mua")}>{formatDateTime(ticket.createdAt)}</Row>
          {ticket.checkedInAt && <Row label={tr("Check-in lúc")}>{formatDateTime(ticket.checkedInAt)}</Row>}
          {ticket.onlineUrl && (
            <div className="pt-1">
              <a href={ticket.onlineUrl} target="_blank" rel="noreferrer" className="btn-primary inline-flex">
                {tr("Tham gia sự kiện ↗")}
              </a>
              <p className="mt-1 text-xs text-ink-500">{tr("Link chỉ dành cho người có vé — vui lòng không chia sẻ.")}</p>
            </div>
          )}
        </div>
      </div>

      {refund?.request && <RefundStatus info={refund} ticketIssued={ticket.status === "ISSUED"} />}

      {pending && (
        <div className="border-t border-ink-100 p-4">
          <button
            type="button"
            className="w-full rounded-xl border border-ink-200 py-3 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-50"
            disabled={withdraw.isPending}
            onClick={() => {
              setCancelError(null);
              withdraw.mutate(pending.id);
            }}
          >
            {withdraw.isPending ? tr("Đang rút yêu cầu…") : tr("Rút yêu cầu, giữ vé")}
          </button>
          {cancelError && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{cancelError}</p>}
        </div>
      )}

      {showCancel && (
        <div className="border-t border-ink-100 p-4">
          {refund.deadlinePassed ? (
            <button type="button" disabled className="w-full cursor-not-allowed rounded-xl border border-ink-100 bg-ink-50 py-3 text-sm font-semibold text-ink-400">
              {tr("Đã quá hạn hủy vé")}
            </button>
          ) : (
            <button
              type="button"
              className="w-full rounded-xl border border-red-200 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              disabled={cancel.isPending}
              onClick={() => {
                setCancelError(null);
                if (free) setConfirmOpen(true);
                else setRefundOpen(true);
              }}
            >
              {tr("Hủy vé")}
            </button>
          )}
        </div>
      )}
      {refundOpen && refund && (
        <RefundRequestDialog
          ticketId={ticketId}
          ticketLabel={label}
          eventTitle={event?.title}
          info={refund}
          onClose={() => {
            setRefundOpen(false);
            refresh();
          }}
        />
      )}
      {confirmOpen && (
        <CancelConfirmDialog
          title={tr("Hủy vé {{label}}?", { label: label })}
          subtitle={event?.title}
          notes={[tr("Vé miễn phí: vé bị vô hiệu ngay, chỗ được mở lại cho người khác."), tr("Không thể hoàn tác sau khi hủy.")]}
          confirmLabel={tr("Xác nhận hủy vé")}
          pendingLabel={tr("Đang hủy vé…")}
          pending={cancel.isPending}
          error={cancelError}
          onConfirm={() => cancel.mutate()}
          onClose={() => !cancel.isPending && setConfirmOpen(false)}
        />
      )}
    </div>
  );
}

/** The latest refund request of a ticket: waiting, refunded, or rejected (the ticket then stays valid). */
function RefundStatus({ info, ticketIssued }: { info: TicketRefundInfo; ticketIssued: boolean }) {
  const r = info.request;
  if (!r || r.status === "WITHDRAWN") return null;
  if (r.status === "PENDING") {
    return (
      <div className="mx-5 mb-4 space-y-1.5 rounded-xl bg-ink-50 p-3.5 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-bold text-ink-900">{tr("Yêu cầu {{code}}", { code: r.code })}</span>
          <span className="font-extrabold text-brand-600">{formatVnd(r.amount)}</span>
        </div>
        <p className="text-ink-600">
          {tr("Đang chờ duyệt. Vé vẫn dùng được tới khi yêu cầu được duyệt. Tiền về {{bank}} ••• {{last4}}.", { bank: r.bankName, last4: r.accountLast4 })}
        </p>
      </div>
    );
  }
  if (r.status === "APPROVED") {
    return (
      <div className="mx-5 mb-4 rounded-xl bg-brand-50 p-3.5 text-sm">
        <p className="font-bold text-brand-900">{tr("Đã hoàn tiền")}</p>
        <p className="mt-0.5 text-ink-700">
          {tr("{{amount}} đã chuyển vào {{bank}} ••• {{last4}} lúc {{time}}.", {
            amount: formatVnd(r.amount),
            bank: r.bankName,
            last4: r.accountLast4,
            time: r.decidedAt ? formatDateTime(r.decidedAt) : "",
          })}
        </p>
      </div>
    );
  }
  if (!ticketIssued) return null;
  return (
    <div className="mx-5 mb-4 rounded-xl bg-red-50 p-3.5 text-sm">
      <p className="font-bold text-red-700">{tr("Bị từ chối")}</p>
      <p className="mt-0.5 text-ink-700">{tr("Lý do: “{{reason}}”", { reason: r.rejectReason ?? "" })}</p>
      {info.canRequest && <p className="mt-0.5 text-ink-600">{tr("Bạn có thể gửi lại trước hạn hủy vé.")}</p>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="shrink-0 text-ink-500">{label}</span>
      <span className="min-w-0 text-right font-semibold text-ink-800">{children}</span>
    </div>
  );
}
