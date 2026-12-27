import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";
import { bookingApi } from "../../api/booking";
import { EVENT_STATUS_TONE, eventStatusLabel, eventsApi, organizerCanEdit, type AdminEventRow } from "../../api/events";
import { Badge } from "../../components/ui/Badge";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageSpinner } from "../../components/ui/Spinner";
import { Pagination } from "../../components/ui/Pagination";
import { ExportCsvButton } from "../../components/organizer/ExportCsvButton";
import { fetchAllPages } from "../../lib/csv";
import { exportEventsCsv } from "../../lib/exports";
import { formatVnd } from "../../lib/format";

type Tab = "upcoming" | "past" | "pending" | "closed";

const TABS: { value: Tab; label: string }[] = [
  { value: "upcoming", label: "Sắp tới" },
  { value: "past", label: "Đã qua" },
  { value: "pending", label: "Chờ duyệt" },
  { value: "closed", label: "Từ chối / Đã hủy" },
];

const PAGE_SIZE = 6;

/** Status decides the tab first; only a published event is split into upcoming/past by its end time. */
function tabOf(e: AdminEventRow, now: number): Tab {
  switch (e.status) {
    case "DRAFT": // not submitted yet: listed with the pending ones, so it can still be opened and finished
    case "PENDING_APPROVAL":
      return "pending";
    case "REJECTED":
    case "CANCELED":
      return "closed";
    default:
      return new Date(e.endTime).getTime() < now ? "past" : "upcoming";
  }
}

const WEEKDAY = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

/** "19:30, Thứ 6, 09 tháng 10 2026" */
function formatLongDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}, ${WEEKDAY[d.getDay()]}, ${pad(d.getDate())} tháng ${pad(d.getMonth() + 1)} ${d.getFullYear()}`;
}

/** Ticketbox Organizer Center-style list: search, time/status tabs, one banner card per event with its management shortcuts. */
export function OrganizerEventsPage() {
  const [tab, setTab] = useState<Tab>("upcoming");
  const [draft, setDraft] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  // An organizer runs tens of events, not thousands — fetch once, filter client-side.
  const { data, isLoading } = useQuery({ queryKey: ["events", "mine"], queryFn: () => eventsApi.myEvents({ limit: 100 }) });
  // All-time revenue per event (net of refunds), one request for the whole list.
  const { data: stats } = useQuery({ queryKey: ["orders", "organizer-stats", "", "", "all-time"], queryFn: () => bookingApi.organizerStats({ bucket: "month" }) });
  const revenueOf = new Map((stats?.byEvent ?? []).map((r) => [r.eventId, r.revenue]));
  const all = data?.data ?? [];
  const now = Date.now();
  const needle = term.trim().toLowerCase();
  const matchesTerm = (e: AdminEventRow) => !needle || e.title.toLowerCase().includes(needle) || e.venueName.toLowerCase().includes(needle);
  const matches = all.filter(matchesTerm);
  const rows = matches.filter((e) => tabOf(e, now) === tab).sort((a, b) =>
    // Upcoming: soonest first. Everything else: most recent first.
    tab === "upcoming" ? a.startTime.localeCompare(b.startTime) : b.startTime.localeCompare(a.startTime),
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const count = (t: Tab) => matches.filter((e) => tabOf(e, now) === t).length;

  const switchTab = (t: Tab) => {
    setTab(t);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Sự kiện của tôi</h1>
        <div className="flex gap-2">
          {/* Every event of every tab (the search still applies), with its status as a column. */}
          <ExportCsvButton
            onExport={async () => exportEventsCsv((await fetchAllPages((p, limit) => eventsApi.myEvents({ page: p, limit }))).filter(matchesTerm))}
          />
          <Link to="/organization/events/new" className="btn-primary">
            + Tạo sự kiện
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            setTerm(draft);
            setPage(1);
          }}
          className="flex w-full max-w-md overflow-hidden rounded-xl border border-ink-200 bg-white focus-within:border-brand-400"
        >
          <input
            value={draft}
            onChange={(ev) => setDraft(ev.target.value)}
            placeholder="Tìm kiếm sự kiện"
            className="min-w-0 flex-1 px-4 py-2.5 text-sm outline-none"
          />
          <button type="submit" className="bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600">
            Tìm kiếm
          </button>
        </form>

        <div className="segmented">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => switchTab(t.value)}
              className={`segment ${tab === t.value ? "segment-active" : ""}`}
            >
              {t.label}
              <span className="ml-1.5 text-xs text-ink-400">{count(t.value)}</span>
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <PageSpinner />
      ) : all.length === 0 ? (
        <EmptyState title="Chưa có sự kiện nào" description="Tạo sự kiện đầu tiên để bắt đầu bán vé." />
      ) : visible.length === 0 ? (
        <EmptyState title={needle ? "Không có sự kiện nào phù hợp" : "Không có sự kiện nào trong mục này"} />
      ) : (
        <div className="space-y-4">
          {visible.map((e) => (
            <EventCard key={e.id} event={e} revenue={revenueOf.get(e.id) ?? 0} />
          ))}
        </div>
      )}

      <Pagination page={current} pages={pages} onChange={setPage} />
    </div>
  );
}

function EventCard({ event: e, revenue }: { event: AdminEventRow; revenue: number }) {
  const base = `/organization/events/${e.id}`;
  const location = e.isOnline ? "Online Event" : [e.venueName, e.province].filter(Boolean).join(" · ");
  const pct = e.ticketsTotal > 0 ? Math.round((e.ticketsSold / e.ticketsTotal) * 100) : 0;
  const actions = [
    // Once submitted for approval, an event is edited by the admin only.
    ...(!organizerCanEdit(e)
      ? []
      : [
          ...(e.ticketMode === "FREE_ENTRY" ? [] : [{ to: `${base}/setup?buoc=2`, label: e.ticketMode === "SEATMAP" ? "Sơ đồ ghế" : "Loại vé" }]),
          { to: `${base}/setup`, label: "Chỉnh sửa" },
        ]),
  ];

  return (
    <div className="card overflow-hidden transition-shadow hover:shadow-pop">
      <div className="relative flex flex-col gap-4 p-4 sm:flex-row">
        <div className="shrink-0 overflow-hidden rounded-xl bg-ink-100 sm:w-64">
          {e.bannerUrl ? (
            <img src={e.bannerUrl} alt="" className="aspect-[16/9] h-full w-full object-cover" />
          ) : (
            <div className="flex aspect-[16/9] items-center justify-center text-xs text-ink-400">Chưa có ảnh bìa</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Link to={base} className="text-lg font-bold text-ink-900 after:absolute after:inset-0 hover:text-brand-600">
              {e.title}
            </Link>
            <Badge tone={e.status === "PUBLISHED" && !e.isPublic ? "warning" : EVENT_STATUS_TONE[e.status]}>{eventStatusLabel(e)}</Badge>
          </div>
          <p className="mt-2 flex items-center gap-2 text-sm font-medium text-brand-600">
            <span aria-hidden>🗓</span>
            {formatLongDate(e.startTime)}
          </p>
          <p className="mt-1 flex items-center gap-2 text-sm text-ink-600">
            <span aria-hidden>📍</span>
            {location}
          </p>
          {e.status === "REJECTED" && e.rejectedReason && <p className="mt-2 text-sm text-red-600">Lý do từ chối: {e.rejectedReason}</p>}
          {e.ticketMode !== "FREE_ENTRY" && e.ticketsTotal > 0 && (
            <div className="mt-3 max-w-xs">
              <p className="text-xs text-ink-500">
                Đã bán <strong className="text-ink-800">{e.ticketsSold}</strong>/{e.ticketsTotal} vé · Doanh thu{" "}
                <strong className="text-ink-800">{formatVnd(revenue)}</strong>
              </p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>
      {actions.length > 0 && (
      <div className="flex flex-wrap border-t border-ink-100 bg-ink-50/60">
        {actions.map((a) => (
          <Link
            key={a.label}
            to={a.to}
            className="flex-1 whitespace-nowrap px-3 py-2.5 text-center text-sm font-semibold text-ink-600 hover:bg-white hover:text-brand-600"
          >
            {a.label}
          </Link>
        ))}
      </div>
      )}
    </div>
  );
}
