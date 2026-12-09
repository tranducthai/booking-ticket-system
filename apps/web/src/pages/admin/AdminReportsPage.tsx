import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchOrganizers } from "../../api/admin";
import { eventsApi } from "../../api/events";
import { OrganizerStatsPanel } from "../../components/stats/OrganizerStatsPanel";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";

/** Admin "Thống kê": the organizer dashboard's layout, system-wide — stats panel and upcoming events. */
export function AdminReportsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["admin", "events", "all"], queryFn: () => eventsApi.adminList({ limit: 100 }) });

  const { data: organizers } = useQuery({ queryKey: ["admin", "organizers"], queryFn: fetchOrganizers });

  const events = data?.data ?? [];
  const now = Date.now();
  const upcoming = events
    .filter((e) => e.status === "PUBLISHED" && new Date(e.endTime).getTime() > now)
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl">Thống kê</h1>

      <OrganizerStatsPanel events={events} basePath="/admin" organizers={organizers ?? []} showRevenue />

      {isLoading ? (
        <PageSpinner />
      ) : (
        <div>
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-ink-700">Sắp diễn ra</p>
              <Link to="/admin/events" className="text-sm font-semibold text-brand-600 hover:underline">
                Tất cả sự kiện →
              </Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="mt-3 text-sm text-ink-400">Không có sự kiện đang bán nào sắp diễn ra.</p>
            ) : (
              <div className="mt-3 divide-y divide-ink-100">
                {upcoming.map((e) => (
                  <Link key={e.id} to={`/admin/events/${e.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand-600">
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
