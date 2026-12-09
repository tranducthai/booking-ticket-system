import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/events";
import type { EventItem } from "../../api/types";
import { formatDateTimeRange, formatVnd } from "../../lib/format";

const NUM = new Intl.NumberFormat("vi-VN");

interface Row {
  key: string;
  name: string;
  price: string;
  /** null when it can't be read right now. */
  sold: number | null;
  total: number;
  showtimeId: string | null;
}

/** The categories of one performance (the whole event when it has a single date). */
interface Group {
  key: string;
  time: string;
  rows: Row[];
}

const sum = (rows: Row[], of: (r: Row) => number) => rows.reduce((n, r) => n + of(r), 0);

/**
 * Tickets sold per category, all time: one row per ticket type (General Admission, per showtime) or per zone of the
 * seat map (seats booked on it; a standing zone sells through its own ticket type).
 */
export function TicketSalesBreakdown({ event }: { event: EventItem }) {
  const seated = event.ticketMode === "SEATMAP";
  const { data: layout } = useQuery({ queryKey: ["seat-map-layout", event.id], queryFn: () => eventsApi.seatMap.getLayout(event.id), enabled: seated, retry: false });
  const { data: state } = useQuery({ queryKey: ["seat-map-state", event.id, "sales"], queryFn: () => eventsApi.seatMap.getState(event.id), enabled: seated, retry: false });

  if (event.ticketMode === "FREE_ENTRY") {
    return <p className="text-sm text-ink-500">Sự kiện vào cửa tự do — không có hạng vé.</p>;
  }

  const types = event.ticketTypes ?? [];
  const rows: Row[] = seated
    ? (layout?.zones ?? []).map((z) => {
        if (z.isGeneral) {
          const type = types.find((t) => t.id === z.ticketTypeId);
          return { key: z.id, name: `${z.name} (khu đứng)`, price: z.price, sold: type ? type.quantitySold : null, total: type?.quantityTotal ?? z.capacity ?? 0, showtimeId: null };
        }
        return { key: z.id, name: z.name, price: z.price, sold: state ? z.seats.filter((s) => state[s.id] === "BOOKED").length : null, total: z.seats.length, showtimeId: null };
      })
    : types.map((t) => ({ key: t.id, name: t.name, price: t.price, sold: t.quantitySold, total: t.quantityTotal, showtimeId: t.showtimeId }));

  const showtimes = [...(event.showtimes ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const whole = { key: "event", time: formatDateTimeRange(event.startTime, event.endTime) };
  const groups: Group[] =
    showtimes.length === 0 || seated
      ? [{ ...whole, rows }]
      : showtimes.map((st) => ({ key: st.id, time: formatDateTimeRange(st.startTime, st.endTime), rows: rows.filter((r) => r.showtimeId === st.id) }));
  // A tier left without a performance still has to show up somewhere.
  const grouped = new Set(groups.flatMap((g) => g.rows.map((r) => r.key)));
  const loose = rows.filter((r) => !grouped.has(r.key));
  if (loose.length > 0) groups.push({ key: "other", time: "Chưa gắn buổi", rows: loose });

  const totalSold = sum(rows, (r) => r.sold ?? 0);
  const total = sum(rows, (r) => r.total);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-ink-700">Thông tin vé — đã bán theo hạng</h4>
        {rows.length > 0 && (
          <p className="text-sm text-ink-500">
            Tổng <strong className="text-ink-900">{NUM.format(totalSold)}</strong>/{NUM.format(total)} vé
          </p>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-ink-400">Chưa có hạng vé nào.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {groups.map((g, i) => (
            <div key={g.key} className="rounded-xl border border-ink-100">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl bg-ink-50 px-4 py-2.5 text-sm">
                <span className="font-semibold text-ink-800">
                  {showtimes.length > 1 && g.key !== "other" ? `Buổi ${i + 1} · ` : ""}
                  {g.time}
                </span>
                {groups.length > 1 && (
                  <span className="text-ink-500">
                    <strong className="text-ink-900">{NUM.format(sum(g.rows, (r) => r.sold ?? 0))}</strong>/{NUM.format(sum(g.rows, (r) => r.total))} vé
                  </span>
                )}
              </div>
              <div className="space-y-4 p-4">
                {g.rows.length === 0 && <p className="text-sm text-ink-400">Buổi này chưa có hạng vé.</p>}
                {g.rows.map((r) => (
                  <div key={r.key}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0">
                        <span className="font-semibold text-ink-900">{r.name}</span>
                        <span className="ml-2 text-ink-400">{Number(r.price) === 0 ? "Miễn phí" : formatVnd(r.price)}</span>
                      </span>
                      <span className="shrink-0 text-ink-500">
                        <strong className="text-ink-900">{r.sold === null ? "—" : NUM.format(r.sold)}</strong>/{NUM.format(r.total)} vé
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full bg-brand-400" style={{ width: `${r.sold && r.total ? Math.min(Math.max((r.sold / r.total) * 100, 1), 100) : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
