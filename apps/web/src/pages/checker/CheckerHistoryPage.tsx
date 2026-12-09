import { useQuery, useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { eventsApi } from "../../api/events";
import { ticketsApi } from "../../api/tickets";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";
import { Pagination } from "../../components/ui/Pagination";

const PAGE_SIZE = 20;

/** Every ticket this account has admitted, newest first. */
export function CheckerHistoryPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({ queryKey: ["checker", "history", page], queryFn: () => ticketsApi.checkedInByMe({ page, limit: PAGE_SIZE }) });
  const rows = data?.data ?? [];
  const eventIds = [...new Set(rows.map((t) => t.eventId))];
  const eventQueries = useQueries({
    queries: eventIds.map((id) => ({ queryKey: ["event", id], queryFn: () => eventsApi.getById(id), staleTime: 5 * 60_000, retry: false })),
  });
  const titleOf = new Map<string, string>();
  eventQueries.forEach((q) => q.data && titleOf.set(q.data.id, q.data.title));
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl">Lịch sử soát vé</h1>
        <p className="mt-1 text-sm text-ink-500">Các vé bạn đã cho vào cửa{data ? ` — tổng ${data.total} vé` : ""}.</p>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : rows.length === 0 ? (
        <EmptyState title="Chưa soát vé nào" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="border-b border-ink-100 text-xs uppercase tracking-wide text-ink-500">
              <tr>
                <th className="px-4 py-3">Giờ soát</th>
                <th className="px-4 py-3">Sự kiện</th>
                <th className="px-4 py-3">Mã vé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink-800">{t.checkedInAt ? formatDateTime(t.checkedInAt) : "—"}</td>
                  <td className="px-4 py-3 text-ink-700">{titleOf.get(t.eventId) ?? "Sự kiện"}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-500">#{t.id.slice(0, 8)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} pages={pages} onChange={setPage} />
    </div>
  );
}
