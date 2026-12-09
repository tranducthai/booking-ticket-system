import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { bookingApi } from "../../api/booking";
import { eventsApi } from "../../api/events";
import type { EventBuyerOrder, EventItem } from "../../api/types";
import { formatDateTime, formatVnd } from "../../lib/format";
import { orderItemLabel } from "../../lib/orderTickets";

type Item = EventBuyerOrder["items"][number];

const itemState = (i: Item): { label: string; live: boolean } =>
  i.canceledAt ? { label: "Đã hủy", live: false } : i.refundedAt ? { label: "Đã hoàn tiền", live: false } : i.transferredAt ? { label: "Đã bán lại", live: false } : { label: "Hợp lệ", live: true };

const csvCell = (v: string | number | null | undefined) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * An event's buyer list (organizer of the event / admin): one row per paid order, searchable, exportable to CSV
 * (one line per ticket). Hidden until the event has sold something. Money columns only for an admin — the API
 * zeroes them for an organizer anyway.
 */
export function EventBuyersPanel({ event, showMoney }: { event: EventItem; showMoney: boolean }) {
  const { data: rows, isLoading, error } = useQuery({
    queryKey: ["event-buyers", event.id],
    queryFn: () => bookingApi.eventBuyers(event.id),
    retry: false,
  });
  const seated = !!rows?.some((o) => o.items.some((i) => i.seatId));
  const { data: layout } = useQuery({
    queryKey: ["seat-map-layout", event.id],
    queryFn: () => eventsApi.seatMap.getLayout(event.id),
    enabled: seated,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows ?? [];
    return (rows ?? []).filter((o) => [o.fullName, o.email, o.phone, o.orderId].some((v) => v?.toLowerCase().includes(needle)));
  }, [rows, q]);

  if (isLoading || error || !rows || rows.length === 0) return null;

  const allItems = rows.flatMap((o) => o.items);
  const liveTickets = allItems.filter((i) => itemState(i).live).reduce((n, i) => n + i.quantity, 0);
  const canceledTickets = allItems.filter((i) => i.canceledAt).reduce((n, i) => n + i.quantity, 0);
  const buyers = new Set(rows.map((o) => o.userId)).size;
  const label = (i: Item) => orderItemLabel(i, event, layout);

  const exportCsv = () => {
    const header = ["Mã giao dịch", "Ngày mua", "Họ tên", "Email", "Số điện thoại", "Loại giao dịch", "Vé", "Số lượng", ...(showMoney ? ["Giá vé (VND)"] : []), "Trạng thái vé"];
    const lines = filtered.flatMap((o) =>
      o.items.map((i) =>
        [
          o.orderId,
          new Date(o.createdAt).toLocaleString("vi-VN"),
          o.fullName,
          o.email,
          o.phone,
          o.kind === "RESALE" ? "Mua lại" : "Mua mới",
          label(i),
          i.quantity,
          ...(showMoney ? [i.price] : []),
          itemState(i).label,
        ]
          .map(csvCell)
          .join(","),
      ),
    );
    // BOM so Excel opens the Vietnamese text as UTF-8.
    const blob = new Blob(["﻿" + [header.map(csvCell).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nguoi-mua-${event.id.slice(0, 8)}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink-800">Danh sách người mua</h3>
          <p className="mt-1 text-sm text-ink-500">
            {buyers} người mua · {rows.length} giao dịch · {liveTickets} vé hợp lệ
            {canceledTickets > 0 && <span className="text-red-600"> · {canceledTickets} vé đã hủy</span>}
          </p>
        </div>
        <button type="button" onClick={exportCsv} className="btn-secondary px-4 py-2 text-sm">
          Xuất CSV{q.trim() ? ` (${filtered.length})` : ""}
        </button>
      </div>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Tìm theo tên, email, số điện thoại, mã giao dịch…"
        className="mt-4 h-10 w-full rounded-lg border border-ink-200 px-3 text-sm focus:border-brand-500 focus:outline-none"
      />

      <div className="mt-4 max-h-[32rem] overflow-auto rounded-xl border border-ink-100">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="sticky top-0 bg-ink-50 text-xs uppercase tracking-wide text-ink-500">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Người mua</th>
              <th className="px-3 py-2.5 font-semibold">Số điện thoại</th>
              <th className="px-3 py-2.5 font-semibold">Vé</th>
              {showMoney && <th className="px-3 py-2.5 text-right font-semibold">Tổng tiền</th>}
              <th className="px-3 py-2.5 font-semibold">Ngày mua</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {filtered.map((o) => (
              <tr key={o.orderId} className="align-top">
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-ink-900">{o.fullName ?? "—"}</p>
                  <p className="text-xs text-ink-500">{o.email ?? o.userId}</p>
                  {o.kind === "RESALE" && <span className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">Mua lại</span>}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-700">{o.phone ?? "—"}</td>
                <td className="px-3 py-2.5">
                  <ul className="space-y-0.5">
                    {o.items.map((i) => {
                      const st = itemState(i);
                      return (
                        <li key={i.id} className={st.live ? "text-ink-800" : "text-ink-400"}>
                          <span className={st.live ? "" : "line-through"}>
                            {label(i)}
                            {i.quantity > 1 && ` ×${i.quantity}`}
                          </span>
                          {!st.live && <span className={`ml-1.5 text-xs ${i.canceledAt ? "text-red-600" : "text-ink-500"}`}>{st.label}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </td>
                {showMoney && <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold text-ink-800">{formatVnd(o.totalAmount)}</td>}
                <td className="whitespace-nowrap px-3 py-2.5 text-ink-600">{formatDateTime(o.createdAt)}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={showMoney ? 5 : 4} className="px-3 py-8 text-center text-ink-500">
                  Không có người mua nào khớp từ khóa
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
