import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { eventsApi } from "../../api/events";
import { OrganizerStatsPanel } from "../../components/stats/OrganizerStatsPanel";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";

export function OrganizerDashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ["events", "mine"], queryFn: () => eventsApi.myEvents({ limit: 100 }) });

  const events = data?.data ?? [];
  const now = Date.now();
  const upcoming = events
    .filter((e) => e.status === "PUBLISHED" && new Date(e.endTime).getTime() > now)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Thống kê</h1>
        <Link to="/organization/events/new" className="btn-primary">
          + Tạo sự kiện mới
        </Link>
      </div>

      <OrganizerStatsPanel events={events} showRevenue />

      {isLoading ? (
        <PageSpinner />
      ) : events.length === 0 ? (
        <EmptyState title="Chưa có sự kiện nào" description="Tạo sự kiện đầu tiên để bắt đầu bán vé." />
      ) : (
        <div>
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-ink-700">Sắp diễn ra</p>
              <Link to="/organization/events" className="text-sm font-semibold text-brand-600 hover:underline">
                Tất cả sự kiện →
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="mt-3 text-sm text-ink-400">Không có sự kiện đang bán nào sắp diễn ra.</p>
            ) : (
              <div className="mt-3 divide-y divide-ink-100">
                {upcoming.map((e) => (
                  <Link key={e.id} to={`/organization/events/${e.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand-600">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink-900">{e.title}</p>
                      <p className="text-xs text-ink-500">{formatDateTime(e.startTime)}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-ink-700">
                      {e.ticketsSold}/{e.ticketsTotal} vé
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
