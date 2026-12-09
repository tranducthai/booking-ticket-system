import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { bookingApi } from "../../api/booking";
import { apiErrorMessage } from "../../api/client";
import { TICKET_STATUS_LABEL, TICKET_STATUS_TONE, ticketsApi } from "../../api/tickets";
import type { EventItem, Order, OrderItem } from "../../api/types";
import { useOrderSeatLayout } from "../../hooks/useOrderSeatLayout";
import { formatDateTime, formatDateTimeRange, formatVnd } from "../../lib/format";
import { orderItemLabel } from "../../lib/orderTickets";
import { resaleClosed } from "../../lib/resale";
import { Badge } from "../ui/Badge";
import { CancelConfirmDialog } from "../ui/CancelConfirmDialog";
import { QrViewer } from "./QrViewer";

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
      <h2 className="text-base font-bold text-ink-800">Vé của giao dịch</h2>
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
  const { data: ticket } = useQuery({ queryKey: ["ticket", ticketId], queryFn: () => ticketsApi.get(ticketId) });
  const cancel = useMutation({
    mutationFn: () => bookingApi.cancelTicket(ticketId),
    onSuccess: () => {
      setCancelError(null);
      setConfirmOpen(false);
      void qc.invalidateQueries({ queryKey: ["ticket", ticketId] });
      void qc.invalidateQueries({ queryKey: ["tickets"] });
      void qc.invalidateQueries({ queryKey: ["order"] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (err) => setCancelError(apiErrorMessage(err)),
  });
  if (!ticket) return <div className="card h-40 animate-pulse bg-ink-50" />;
  const eventOver = !!event && new Date(event.endTime).getTime() <= Date.now();
  const canCancel = ticket.status === "ISSUED" && !eventOver;

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-5 p-5 sm:flex-row">
        <div className="flex shrink-0 flex-col items-center justify-center sm:w-48">
          {ticket.qrPayload ? (
            <QrViewer value={ticket.qrPayload} title={event?.title ?? label} fileName={`ve-${ticket.id.slice(0, 8)}`} />
          ) : (
            <p className="px-2 text-center text-xs text-ink-500">
              {ticket.status === "USED"
                ? "Vé đã được dùng để check-in."
                : ticket.status === "CANCELED"
                  ? "Vé đã bị hủy."
                  : ticket.status === "RESALE_LISTED"
                    ? "Vé đang rao bán lại nên tạm khóa."
                    : "Mã QR tạm khóa."}
            </p>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-ink-900">{label}</p>
            {ticket.status !== "ISSUED" && <Badge tone={TICKET_STATUS_TONE[ticket.status]}>{TICKET_STATUS_LABEL[ticket.status]}</Badge>}
          </div>
          {event && (
            <>
              <Row label="Sự kiện">{event.title}</Row>
              <Row label="Thời gian">{formatDateTimeRange(event.startTime, event.endTime)}</Row>
              <Row label="Địa điểm">{event.isOnline ? `Trực tuyến · ${event.venueName}` : `${event.venueName} · ${event.venueAddress}`}</Row>
            </>
          )}
          <Row label="Giá vé">{formatVnd(item.price)}</Row>
          <Row label="Thời điểm mua">{formatDateTime(ticket.createdAt)}</Row>
          {ticket.checkedInAt && <Row label="Check-in lúc">{formatDateTime(ticket.checkedInAt)}</Row>}
          {ticket.onlineUrl && (
            <div className="pt-1">
              <a href={ticket.onlineUrl} target="_blank" rel="noreferrer" className="btn-primary inline-flex">
                Tham gia sự kiện ↗
              </a>
              <p className="mt-1 text-xs text-ink-500">Link chỉ dành cho người có vé — vui lòng không chia sẻ.</p>
            </div>
          )}
        </div>
      </div>
      {(ticket.status === "RESALE_LISTED" || (ticket.status === "ISSUED" && !!event && !resaleClosed(event))) && (
        <div className="border-t border-ink-100 p-4">
          <Link to={`/resale/sell/${ticket.id}`} className="btn-secondary block w-full py-3 text-center">
            {ticket.status === "RESALE_LISTED" ? "Quản lý tin bán lại" : "Bán lại vé"}
          </Link>
        </div>
      )}
      {canCancel && (
        <div className="border-t border-ink-100 p-4">
          <button
            type="button"
            className="w-full rounded-xl border border-red-200 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
            disabled={cancel.isPending}
            onClick={() => {
              setCancelError(null);
              setConfirmOpen(true);
            }}
          >
            Hủy vé
          </button>
        </div>
      )}
      {confirmOpen && (
        <CancelConfirmDialog
          title={`Hủy vé ${label}?`}
          subtitle={event?.title}
          notes={[
            <>
              Vé bị vô hiệu ngay và <strong className="text-red-600">không được hoàn tiền</strong>.
            </>,
            "Không thể hoàn tác sau khi hủy.",
          ]}
          confirmLabel="Xác nhận hủy vé"
          pendingLabel="Đang hủy vé…"
          pending={cancel.isPending}
          error={cancelError}
          onConfirm={() => cancel.mutate()}
          onClose={() => !cancel.isPending && setConfirmOpen(false)}
        />
      )}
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
