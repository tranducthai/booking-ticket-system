import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchOrganizers } from "../../api/admin";
import { apiErrorMessage } from "../../api/client";
import { EVENT_STATUS_TONE, eventStatusLabel, eventsApi } from "../../api/events";
import type { EventStatus } from "../../api/types";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { formatDateTime } from "../../lib/format";
import { Pagination } from "../../components/ui/Pagination";
import { ExportCsvButton } from "../../components/organizer/ExportCsvButton";
import { fetchAllPages } from "../../lib/csv";
import { exportEventsCsv } from "../../lib/exports";

/** A tab is either a plain status or one of the two views of an approved event. */
type TabKey = EventStatus | "" | "public";
const TABS: { value: TabKey; label: string }[] = [
  { value: "", label: "Tất cả" },
  { value: "public", label: "Đã công khai" },
  { value: "PENDING_APPROVAL", label: "Chờ duyệt" },
  { value: "DRAFT", label: "Nháp" },
  { value: "REJECTED", label: "Bị từ chối" },
  { value: "CANCELED", label: "Đã hủy" },
];
const filterOf = (tab: TabKey): { status?: EventStatus; view?: "draft" | "public" } =>
  tab === "public" ? { view: "public" } : tab === "DRAFT" ? { view: "draft" } : { status: tab || undefined };
const PAGE_SIZE = 20;

export function AdminEventsPage() {
  const [search, setSearch] = useSearchParams();
  const status = (search.get("trang-thai") ?? "") as TabKey;
  const organizerId = search.get("partner") ?? "";
  const page = Number(search.get("trang") ?? 1);
  const [q, setQ] = useState(search.get("q") ?? "");

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(search);
    for (const [k, v] of Object.entries(changes)) (v ? next.set(k, v) : next.delete(k));
    if (!("trang" in changes)) next.delete("trang");
    setSearch(next, { replace: true });
  };

  // "Duyệt thẳng": publish a draft / pending / rejected event without waiting for the organizer to (re)submit it.
  const qc = useQueryClient();
  const [approveError, setApproveError] = useState<string | null>(null);
  const approve = useMutation({
    mutationFn: (id: string) => eventsApi.approve(id),
    onSuccess: () => {
      setApproveError(null);
      void qc.invalidateQueries({ queryKey: ["admin"] });
      void qc.invalidateQueries({ queryKey: ["event"] });
    },
    onError: (err) => setApproveError(apiErrorMessage(err, "Không thể duyệt sự kiện.")),
  });
  const restore = useMutation({
    mutationFn: (id: string) => eventsApi.restore(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
    onError: (err) => alert(apiErrorMessage(err, "Không thể hoàn tác.")),
  });
  const publish = useMutation({
    mutationFn: ({ id, approved }: { id: string; approved: boolean }): Promise<unknown> => (approved ? eventsApi.setPublic(id, true) : eventsApi.publishNow(id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }),
    onError: (err) => alert(apiErrorMessage(err, "Không thể công khai sự kiện.")),
  });

  const { data: organizers } = useQuery({ queryKey: ["admin", "organizers"], queryFn: fetchOrganizers });
  const organizerName = (id: string) => organizers?.find((o) => o.id === id)?.fullName ?? "—";

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "events", status, organizerId, search.get("q") ?? "", page],
    queryFn: () =>
      eventsApi.adminList({
        ...filterOf(status),
        organizerId: organizerId || undefined,
        q: search.get("q") || undefined,
        page,
        limit: PAGE_SIZE,
      }),
  });
  // Per-status counts for the tabs (one cheap count query each, cached).
  const { data: counts } = useQuery({
    queryKey: ["admin", "events", "counts", organizerId],
    queryFn: async () => {
      const entries = await Promise.all(
        TABS.map(async (t) => [t.value, (await eventsApi.adminList({ ...filterOf(t.value), organizerId: organizerId || undefined, limit: 1 })).total] as const),
      );
      return Object.fromEntries(entries) as Record<string, number>;
    },
  });

  const rows = data?.data ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl">Tất cả sự kiện</h1>
          <p className="mt-1 text-sm text-ink-500">Theo dõi, chỉnh sửa và xử lý mọi sự kiện trên hệ thống.</p>
        </div>
        <div className="flex gap-2">
          {/* Every page of the current filter (tab, search, partner), not just the one on screen. */}
          <ExportCsvButton
            onExport={async () =>
              exportEventsCsv(
                await fetchAllPages((p, limit) =>
                  eventsApi.adminList({ ...filterOf(status), organizerId: organizerId || undefined, q: search.get("q") || undefined, page: p, limit }),
                ),
                organizerName,
              )
            }
          />
          <Link to={`/admin/events/new${organizerId ? `?partner=${organizerId}` : ""}`} className="btn-primary">
            + Tạo sự kiện
          </Link>
        </div>
      </div>

      <div className="segmented">
        {TABS.map((t) => (
          <button
            key={t.label}
            onClick={() => update({ "trang-thai": t.value })}
            className={`segment ${status === t.value ? "segment-active" : ""}`}
          >
            {t.label}
            {counts && <span className="ml-1.5 text-xs text-ink-400">{counts[t.value] ?? 0}</span>}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: q.trim() });
          }}
          className="flex min-w-[16rem] flex-1 gap-2"
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên sự kiện, địa điểm..." className="input" />
          <button type="submit" className="btn-secondary shrink-0">
            Tìm
          </button>
        </form>
        <select value={organizerId} onChange={(e) => update({ "partner": e.target.value })} className="input w-64">
          <option value="">Tất cả ban tổ chức</option>
          {organizers?.map((o) => (
            <option key={o.id} value={o.id}>
              {o.fullName}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : rows.length === 0 ? (
        <EmptyState title="Không có sự kiện nào phù hợp" />
      ) : (
        <div className="table-card">
          {approveError && <p className="m-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{approveError}</p>}
          <table className="data-table">
            <thead>
              <tr>
                <th>Sự kiện</th>
                <th>Ban tổ chức</th>
                <th>Thời gian</th>
                <th>Đã bán</th>
                <th>Trạng thái</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const pct = e.ticketsTotal > 0 ? Math.round((e.ticketsSold / e.ticketsTotal) * 100) : 0;
                return (
                  <tr key={e.id}>
                    <td>
                      <Link to={`/admin/events/${e.id}`} className="font-semibold text-ink-900 hover:text-brand-600">
                        {e.title}
                      </Link>
                      <p className="text-xs text-ink-400">
                        {e.category?.name} · {e.venueName}
                      </p>
                    </td>
                    <td className="text-ink-600">
                      <button onClick={() => update({ "partner": e.organizerId })} className="hover:text-brand-600 hover:underline">
                        {organizerName(e.organizerId)}
                      </button>
                    </td>
                    <td className="whitespace-nowrap text-ink-600">{formatDateTime(e.startTime)}</td>
                    <td>
                      <p className="whitespace-nowrap font-semibold text-ink-800">
                        {e.ticketsSold}/{e.ticketsTotal}
                      </p>
                      <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-ink-100">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                    <td>
                      <StatusBadge tone={e.status === "PUBLISHED" && !e.isPublic ? "warning" : EVENT_STATUS_TONE[e.status]}>{eventStatusLabel(e)}</StatusBadge>
                      {e.cancelRequestedAt && e.status === "PUBLISHED" && (
                        <p className="mt-1 text-xs font-semibold text-amber-600">Đang yêu cầu hủy</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      {e.status === "CANCELED" && (
                        <button
                          onClick={() =>
                            confirm(
                              `Hoàn tác hủy "${e.title}"? Sự kiện trở về Nháp. Vé đã bị vô hiệu khi hủy KHÔNG được khôi phục, và việc hoàn tiền đã tạo vẫn giữ nguyên.`,
                            ) && restore.mutate(e.id)
                          }
                          disabled={restore.isPending}
                          className="font-semibold text-brand-600 hover:underline"
                        >
                          Hoàn tác
                        </button>
                      )}
                      {e.status === "PENDING_APPROVAL" && (
                        <button
                          onClick={() => confirm(`Duyệt "${e.title}"? Sự kiện sẽ ở trạng thái Nháp, bấm "Công khai" mới đăng bán.`) && approve.mutate(e.id)}
                          disabled={approve.isPending}
                          className="ml-3 font-semibold text-emerald-600 hover:underline"
                        >
                          Duyệt
                        </button>
                      )}
                      {(e.status === "DRAFT" || e.status === "REJECTED" || (e.status === "PUBLISHED" && !e.isPublic)) && (
                        <button
                          onClick={() => confirm(`Công khai và đăng bán "${e.title}"?`) && publish.mutate({ id: e.id, approved: e.status === "PUBLISHED" })}
                          disabled={publish.isPending}
                          className="ml-3 font-semibold text-emerald-600 hover:underline"
                        >
                          Công khai
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={page} pages={totalPages} onChange={(p) => update({ trang: String(p) })} />
    </div>
  );
}
