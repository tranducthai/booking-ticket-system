import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams } from "react-router-dom";
import { eventsApi } from "../api/events";
import { ticketsApi } from "../api/tickets";
import { ResellBox } from "../components/resale/ResellBox";
import { resaleClosed } from "../lib/resale";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDateTimeRange } from "../lib/format";

/** "Bán lại vé": the page opened from a ticket's button — the ticket on top, then the price form (or the open listing). */
export function ResaleSellPage() {
  const { ticketId = "" } = useParams();
  const { data: ticket, isLoading } = useQuery({ queryKey: ["ticket", ticketId], queryFn: () => ticketsApi.get(ticketId), retry: false });
  const { data: event } = useQuery({
    queryKey: ["event", ticket?.eventId],
    queryFn: () => eventsApi.getById(ticket!.eventId),
    enabled: !!ticket,
  });

  if (isLoading) return <PageSpinner />;
  if (!ticket) {
    return (
      <div className="container-page max-w-2xl py-16 text-center">
        <p className="text-ink-600">Không tìm thấy vé này.</p>
        <Link to="/my-tickets" className="btn-primary mt-4 inline-flex">
          Về Vé của tôi
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page max-w-2xl py-10">
      <Link to="/resale/mine" className="text-sm font-semibold text-ink-500 hover:text-ink-700">
        ← Vé đang bán lại
      </Link>
      <h1 className="mt-3 text-2xl">Bán lại vé</h1>

      <div className="card mt-5 overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:flex-row">
          {ticket.qrPayload && (
            <div className="shrink-0 self-center rounded-2xl bg-white p-3 shadow-card ring-1 ring-ink-100">
              <QRCodeSVG value={ticket.qrPayload} size={120} />
            </div>
          )}
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-bold text-ink-900">{event?.title ?? "Sự kiện"}</p>
            {event && (
              <>
                <p className="text-ink-600">{formatDateTimeRange(event.startTime, event.endTime)}</p>
                <p className="text-ink-600">{event.isOnline ? `Sự kiện trực tuyến · ${event.venueName}` : `${event.venueName} · ${event.venueAddress}`}</p>
              </>
            )}
            <p className="break-all pt-1 font-mono text-xs text-ink-400">Mã vé {ticket.id}</p>
          </div>
        </div>
        {ticket.status === "ISSUED" && event && resaleClosed(event) ? (
          <p className="border-t border-ink-100 p-6 text-sm text-ink-600">Sự kiện đã hoặc sắp diễn ra — không bán lại được vé nữa (đóng 1 giờ trước giờ diễn).</p>
        ) : (
          <ResellBox ticket={ticket} startOpen />
        )}
      </div>
    </div>
  );
}
