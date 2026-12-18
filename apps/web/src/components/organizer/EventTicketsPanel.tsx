import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { bookingApi } from "../../api/booking";
import { eventsApi } from "../../api/events";
import { ticketsApi } from "../../api/tickets";
import type { EventBuyerOrder, EventItem, Ticket } from "../../api/types";
import { csvDate, downloadCsv } from "../../lib/csv";
import { formatDateTime, formatVnd } from "../../lib/format";
import { orderItemLabel } from "../../lib/orderTickets";

type Item = EventBuyerOrder["items"][number];
type CheckIn = "checked" | "waiting" | "void" | "issuing";
type Row = { order: EventBuyerOrder; item: Item; ticket: Ticket | undefined; check: CheckIn; label: string };

/** Booking's view of the ticket, whatever ticket-service still says: a canceled ticket (a paid one is canceled only once its money was refunded) reads "Đã hủy". */
const voidReason = (i: Item): string | null => (i.canceledAt || i.refundedAt ? "Đã hủy" : i.transferredAt ? "Đã bán lại" : null);

/** Still valid, but its holder asked to cancel and get the money back — an admin hasn't decided yet. */
const cancelRequested = (r: Row) => r.check !== "void" && !!r.item.refundRequestedAt;

function checkStateOf(item: Item, ticket: Ticket | undefined): CheckIn {
  if (voidReason(item) || ticket?.status === "CANCELED") return "void";
  if (ticket?.checkedInAt) return "checked";
  // Paid but TicketIssued hasn't landed yet (the saga is async) — no QR exists to scan.
  if (!ticket) return "issuing";
  return "waiting";
}

const FILTERS: { value: "all" | "checked" | "waiting" | "requested"; label: string }[] = [
  { value: "all", label: "Tất cả vé" },
  { value: "checked", label: "Đã check-in" },
  { value: "waiting", label: "Chưa check-in" },
  { value: "requested", label: "Đang yêu cầu hủy" },
];

/** "A1B2C3D4" — enough of the ticket id to match it to the holder's ticket page. */
const ticketCode = (t: Ticket | undefined) => (t ? t.id.replace(/-/g, "").slice(0, 8).toUpperCase() : "—");

/**
 * An event's sold tickets (organizer of the event / admin): one row per ticket with its holder and check-in state,
 * filterable by check-in, searchable, exportable to CSV. Orders come from booking-service, check-in from
 * ticket-service (GET /events/:id/attendees), joined on the order item. Hidden until the event has sold something.
 * The price column is admin-only — booking-service zeroes money for an organizer anyway.
 */
export function EventTicketsPanel({ event, showMoney }: { event: EventItem; showMoney: boolean }) {
  const { data: orders, isLoading, error } = useQuery({
    queryKey: ["event-buyers", event.id],
    queryFn: () => bookingApi.eventBuyers(event.id),
    retry: false,
  });
  // Refreshes on its own while the gate is admitting people.
  const { data: tickets } = useQuery({
    queryKey: ["event-tickets", event.id],
    queryFn: () => ticketsApi.ofEvent(event.id),
    enabled: !!orders?.length,
    refetchInterval: 30_000,
    retry: false,
  });
  const seated = !!orders?.some((o) => o.items.some((i) => i.seatId));
  const { data: layout } = useQuery({
    queryKey: ["seat-map-layout", event.id],
    queryFn: () => eventsApi.seatMap.getLayout(event.id),
    enabled: seated,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");

  const rows: Row[] = useMemo(() => {
    const byItem = new Map((tickets ?? []).map((t) => [t.orderItemId, t]));
    return (orders ?? [])
      .flatMap((order) =>
        order.items.map((item) => {
          const ticket = byItem.get(item.id);
          return { order, item, ticket, check: checkStateOf(item, ticket), label: orderItemLabel(item, event, layout) };
        }),
      )
      .sort((a, b) => b.order.createdAt.localeCompare(a.order.createdAt));
  }, [orders, tickets, event, layout]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "checked" && r.check !== "checked") return false;
      if (filter === "waiting" && r.check !== "waiting" && r.check !== "issuing") return false;
      if (filter === "requested" && !cancelRequested(r)) return false;
      if (!needle) return true;
      return [r.order.fullName, r.order.email, r.order.phone, r.order.orderId, r.label, ticketCode(r.ticket)].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [rows, q, filter]);

  if (isLoading || error || !orders || orders.length === 0) return null;

  const live = rows.filter((r) => r.check !== "void");
  const checked = live.filter((r) => r.check === "checked").length;
  const voided = rows.length - live.length;
  const requested = rows.filter(cancelRequested).length;
  const counts = { all: rows.length, checked, waiting: live.length - checked, requested };
  const pct = live.length ? Math.round((checked / live.length) * 100) : 0;

  const exportCsv = () => {
    const header = ["Mã vé", "Vé", "Họ tên", "Email", "Số điện thoại", "Mã giao dịch", "Ngày mua", ...(showMoney ? ["Giá vé (VND)"] : []), "Trạng thái vé", "Check-in lúc"];
    const lines = filtered.map((r) => [
      ticketCode(r.ticket),
      r.label,
      r.order.fullName,
      r.order.email,
      r.order.phone,
      r.order.orderId,
      csvDate(r.order.createdAt),
      ...(showMoney ? [r.item.price] : []),
      voidReason(r.item) ?? (r.ticket?.status === "CANCELED" ? "Đã hủy" : r.check === "issuing" ? "Đang xuất vé" : cancelRequested(r) ? "Hợp lệ · đang yêu cầu hủy" : "Hợp lệ"),
      r.ticket?.checkedInAt ? csvDate(r.ticket.checkedInAt) : "",
    ]);
    downloadCsv(`ve-da-mua-${event.id.slice(0, 8)}`, header, lines);
  };

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink-800">Danh sách vé đã mua</h3>
          <p className="mt-1 text-sm text-ink-500">
            {live.length} vé hợp lệ · <span className="font-semibold text-emerald-700">{checked} đã check-in</span> · {live.length - checked} chưa check-in
            {requested > 0 && <span className="text-amber-700"> · {requested} đang yêu cầu hủy</span>}
            {voided > 0 && <span className="text-red-600"> · {voided} vé đã hủy</span>}
          </p>
        </div>
        <button type="button" onClick={exportCsv} className="btn-secondary px-4 py-2 text-sm">
          Xuất CSV{filtered.length !== rows.length ? ` (${filtered.length})` : ""}
        </button>
      </div>

      {live.length > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tỉ lệ check-in">
            <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <span className="w-10 text-right text-xs font-semibold tabular-nums text-ink-600">{pct}%</span>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="segmented shrink-0">
          {FILTERS.filter((f) => f.value !== "requested" || requested > 0 || filter === "requested").map((f) => (
            <button key={f.value} type="button" onClick={() => setFilter(f.value)} className={clsx("segment", filter === f.value && "segment-active")} aria-pressed={filter === f.value}>
              {f.label} <span className="ml-1 tabular-nums text-ink-400">{counts[f.value]}</span>
            </button>
          ))}
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo tên, email, số điện thoại, mã vé, mã giao dịch…"
          className="h-10 w-full rounded-lg border border-ink-200 px-3 text-sm focus:border-brand-500 focus:outline-none"
        />
      </div>

      <div className="mt-4 max-h-[32rem] overflow-auto rounded-xl border border-ink-100">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="sticky top-0 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Vé</th>
              <th className="px-3 py-2.5 font-semibold">Người mua</th>
              <th className="px-3 py-2.5 font-semibold">Số điện thoại</th>
              {showMoney && <th className="px-3 py-2.5 text-right font-semibold">Giá vé</th>}
              <th className="px-3 py-2.5 font-semibold">Ngày mua</th>
              <th className="px-3 py-2.5 font-semibold">Check-in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {filtered.map((r) => {
              const dead = r.check === "void";
              return (
                <tr key={r.item.id} className={clsx("align-top", dead && "text-ink-400")}>
                  <td className="px-3 py-2.5">
                    <p className={clsx("font-semibold", dead ? "line-through" : "text-ink-900")}>{r.label}</p>
                    <p className="font-mono text-xs text-ink-400">{ticketCode(r.ticket)}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <p className={clsx("font-medium", !dead && "text-ink-800")}>{r.order.fullName ?? "—"}</p>
                    <p className="text-xs text-ink-500">{r.order.email ?? r.order.userId}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">{r.order.phone ?? "—"}</td>
                  {showMoney && <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatVnd(r.item.price)}</td>}
                  <td className="whitespace-nowrap px-3 py-2.5 text-ink-600">{formatDateTime(r.order.createdAt)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {r.check === "checked" ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                          Đã check-in
                        </span>
                        <p className="mt-0.5 text-xs text-ink-500">{formatDateTime(r.ticket!.checkedInAt!)}</p>
                      </>
                    ) : r.check === "waiting" ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-ink-400" aria-hidden />
                        Chưa check-in
                      </span>
                    ) : r.check === "issuing" ? (
                      <span className="text-xs text-ink-500">Đang xuất vé…</span>
                    ) : (
                      <span className="text-xs font-semibold text-red-600">{voidReason(r.item) ?? "Đã hủy"}</span>
                    )}
                    {cancelRequested(r) && (
                      <p className="mt-1">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800"
                          title={`Gửi lúc ${formatDateTime(r.item.refundRequestedAt!)} · vé vẫn dùng được tới khi yêu cầu được duyệt`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
                          Đang yêu cầu hủy
                        </span>
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={showMoney ? 6 : 5} className="px-3 py-8 text-center text-ink-500">
                  {q.trim()
                    ? "Không có vé nào khớp từ khóa"
                    : filter === "checked"
                      ? "Chưa có vé nào check-in"
                      : filter === "requested"
                        ? "Không có vé nào đang yêu cầu hủy"
                        : "Không còn vé nào chưa check-in"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
