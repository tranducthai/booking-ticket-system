import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { bookingApi } from "../../api/booking";
import { eventsApi } from "../../api/events";
import type { EventItem, OrganizerStats, StatsBucket, User } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { StatCard } from "./StatCard";

type Mode = "all" | "year" | "month" | "day";
const MODES: Array<{ value: Mode; label: string }> = [
  { value: "all", label: "Toàn bộ" },
  { value: "year", label: "Theo năm" },
  { value: "month", label: "Theo tháng" },
  { value: "day", label: "Theo ngày" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

interface Period {
  from?: Date;
  to?: Date;
  bucket: StatsBucket;
  /** Every bucket key of the period, so empty days/months show as zero bars. Undefined for "all" (derived from the data). */
  keys?: string[];
}

function periodOf(mode: Mode, year: number, month: string, dayFrom: string, dayTo: string): Period {
  if (mode === "all") return { bucket: "month" };
  if (mode === "year") {
    return { from: new Date(year, 0, 1), to: new Date(year + 1, 0, 1), bucket: "month", keys: Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`) };
  }
  if (mode === "month") {
    const [y, m] = month.split("-").map(Number);
    const days = new Date(y, m, 0).getDate();
    return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1), bucket: "day", keys: Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`) };
  }
  // A custom range, both ends inclusive. One day -> by hour; up to ~2 months -> by day; longer -> by month.
  const [fy, fm, fd] = dayFrom.split("-").map(Number);
  const [ty, tm, td] = dayTo.split("-").map(Number);
  const from = new Date(fy, fm - 1, fd);
  const to = new Date(ty, tm - 1, td + 1);
  const dayCount = Math.round((to.getTime() - from.getTime()) / 86_400_000);
  if (dayCount <= 1) return { from, to, bucket: "hour", keys: Array.from({ length: 24 }, (_, i) => `${dayFrom}T${pad(i)}`) };
  if (dayCount <= 62) return { from, to, bucket: "day", keys: Array.from({ length: dayCount }, (_, i) => ymd(new Date(fy, fm - 1, fd + i))) };
  return { from, to, bucket: "month", keys: monthsBetween(`${fy}-${pad(fm)}`, `${ty}-${pad(tm)}`) };
}

/** Server bucket "YYYY-MM-DDTHH:MM" -> the key at this granularity. */
const keyOf = (bucket: StatsBucket, raw: string) => (bucket === "month" ? raw.slice(0, 7) : bucket === "day" ? raw.slice(0, 10) : raw.slice(0, 13));

/** "all": every month from the first to the last bucket that has data. */
function monthsBetween(first: string, last: string): string[] {
  const out: string[] = [];
  let [y, m] = first.split("-").map(Number);
  const [ly, lm] = last.split("-").map(Number);
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${pad(m)}`);
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

function labelOf(bucket: StatsBucket, key: string, short: boolean) {
  if (bucket === "month") return short ? `T${Number(key.slice(5, 7))}` : `Tháng ${Number(key.slice(5, 7))}/${key.slice(0, 4)}`;
  if (bucket === "day") return short ? String(Number(key.slice(8, 10))) : `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`;
  return short ? `${key.slice(11, 13)}h` : `${key.slice(11, 13)}:00 ${key.slice(8, 10)}/${key.slice(5, 7)}`;
}

const NUM = new Intl.NumberFormat("vi-VN");

type Metric = "revenue" | "orders" | "tickets";

/** "12 vé mua bằng thẻ hội viên" under Vé đã bán — only when some were. */
function memberNote(t: OrganizerStats["totals"]): string | undefined {
  return t.ticketsViaMembership > 0 ? `${NUM.format(t.ticketsViaMembership)} vé mua bằng thẻ hội viên` : undefined;
}

/** The period being looked at: all time, a year, a month, or a range of days. */
function usePeriodPicker(initial: Mode) {
  const now = new Date();
  const [mode, setMode] = useState<Mode>(initial);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`);
  const [dayFrom, setDayFrom] = useState(ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)));
  const [dayTo, setDayTo] = useState(ymd(now));
  const period = useMemo(() => periodOf(mode, year, month, dayFrom, dayTo), [mode, year, month, dayFrom, dayTo]);
  const periodKey = `${mode}|${year}|${month}|${dayFrom}|${dayTo}`;
  return { mode, setMode, year, setYear, month, setMonth, dayFrom, setDayFrom, dayTo, setDayTo, period, periodKey };
}

/** "Thời gian": Toàn bộ / Theo năm / Theo tháng / Theo ngày, then the year, month or day range. */
function PeriodPicker({ picker }: { picker: ReturnType<typeof usePeriodPicker> }) {
  const now = new Date();
  const years = Array.from({ length: 6 }, (_, i) => now.getFullYear() - i);
  return (
    <>
    <div>
      <label className="label">Thời gian</label>
      <div className="flex gap-1 rounded-xl bg-ink-100 p-1">
        {MODES.map((m) => (
          <button
            key={m.value}
            type="button"
            onClick={() => picker.setMode(m.value)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${picker.mode === m.value ? "bg-white text-brand-600 shadow-sm" : "text-ink-500 hover:text-ink-800"}`}
          >
            {m.label}
          </button>
        ))}
      </div>
    </div>
    {picker.mode === "year" && (
      <div>
        <label className="label">Năm</label>
        <select value={picker.year} onChange={(e) => picker.setYear(Number(e.target.value))} className="input">
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
    )}
    {picker.mode === "month" && (
      <div>
        <label className="label">Tháng</label>
        <input type="month" value={picker.month} max={`${now.getFullYear()}-${pad(now.getMonth() + 1)}`} onChange={(e) => e.target.value && picker.setMonth(e.target.value)} className="input" />
      </div>
    )}
    {picker.mode === "day" && (
      <>
        <div>
          <label className="label">Từ ngày</label>
          <input
            type="date"
            value={picker.dayFrom}
            max={picker.dayTo}
            onChange={(e) => e.target.value && picker.setDayFrom(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label className="label">Đến ngày</label>
          <input
            type="date"
            value={picker.dayTo}
            min={picker.dayFrom}
            max={ymd(now)}
            onChange={(e) => e.target.value && picker.setDayTo(e.target.value)}
            className="input"
          />
        </div>
      </>
    )}
    </>
  );
}

function MetricToggle({ metric, onChange, showRevenue }: { metric: Metric; onChange: (m: Metric) => void; showRevenue: boolean }) {
  return (
    <div className="flex gap-1 rounded-lg bg-ink-100 p-1 text-xs font-semibold">
      {(
        [
          ["revenue", "Doanh thu"],
          ["orders", "Giao dịch"],
          ["tickets", "Vé bán"],
        ] as const
      )
        .filter(([v]) => showRevenue || v !== "revenue")
        .map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={`rounded-md px-3 py-1 ${metric === v ? "bg-white text-brand-600 shadow-sm" : "text-ink-500"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/**
 * Organizer statistics (admin: the same panel, system-wide — the server scopes it by role): scope (all events / one event) × period (all time /
 * a year / a month / a day) → summary cards, a trend chart, a per-event table
 * or the ticket-type split,.
 */
export function OrganizerStatsPanel({ events: allEvents, basePath = "/organization", organizers, showRevenue = false }: { events: EventItem[]; basePath?: string; organizers?: User[]; showRevenue?: boolean }) {
  const [organizerId, setOrganizerId] = useState(""); // admin only (`organizers` given)
  const [eventId, setEventId] = useState("");
  const picker = usePeriodPicker("month");
  const { period, periodKey } = picker;
  const [metric, setMetric] = useState<Metric>(showRevenue ? "revenue" : "tickets");

  const { data } = useQuery({
    queryKey: ["orders", "organizer-stats", organizerId, eventId, periodKey],
    queryFn: () => bookingApi.organizerStats({ organizerId: organizerId || undefined, eventId: eventId || undefined, from: period.from?.toISOString(), to: period.to?.toISOString(), bucket: period.bucket }),
    placeholderData: (prev) => prev,
  });
  const { data: selectedEvent } = useQuery({ queryKey: ["event", eventId], queryFn: () => eventsApi.getById(eventId), enabled: !!eventId });

  // The event list follows the chosen organizer (asked from the server: `allEvents` is only the first page).
  const { data: organizerEvents } = useQuery({
    queryKey: ["admin", "events", "of-organizer", organizerId],
    queryFn: () => eventsApi.adminList({ organizerId, limit: 100 }),
    enabled: !!organizerId,
  });
  const events = organizerId ? (organizerEvents?.data ?? []) : allEvents;

  const titleOf = (id: string) => events.find((e) => e.id === id)?.title ?? "Sự kiện đã xoá";

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-end gap-4 p-4">
        {organizers && (
          <div className="min-w-[220px] flex-1">
            <label className="label">Ban tổ chức</label>
            <select
              value={organizerId}
              onChange={(e) => {
                setOrganizerId(e.target.value);
                setEventId(""); // the chosen event may belong to someone else
              }}
              className="input"
            >
              <option value="">Tất cả ban tổ chức</option>
              {organizers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName} ({o.email})
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="min-w-[220px] flex-1">
          <label className="label">Sự kiện</label>
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="input">
            <option value="">Tất cả sự kiện</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </div>
        <PeriodPicker picker={picker} />
      </div>

      {data && (
        <>
          <Cards data={data} oneEvent={!!eventId} showRevenue={showRevenue} />

          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold text-ink-700">Xu hướng theo {period.bucket === "month" ? "tháng" : period.bucket === "day" ? "ngày" : "giờ"}</p>
              <MetricToggle metric={metric} onChange={setMetric} showRevenue={showRevenue} />
            </div>
            <TrendChart key={`${organizerId}|${eventId}|${periodKey}`} data={data} period={period} metric={metric} />
          </div>

          <div>
            {eventId ? (
              <TicketTypeTable data={data} event={selectedEvent} basePath={basePath} showRevenue={showRevenue} />
            ) : (
              <EventTable data={data} titleOf={titleOf} onPick={setEventId} showRevenue={showRevenue} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * One event's sales on its admin page: the period picker, the four headline numbers for that period (revenue net of
 * refunds, paid orders, tickets still held, tickets canceled — refunded ones included) and the trend chart.
 */
export function EventSalesStats({ eventId }: { eventId: string }) {
  const picker = usePeriodPicker("all");
  const { period, periodKey } = picker;
  const [metric, setMetric] = useState<Metric>("revenue");
  const { data } = useQuery({
    queryKey: ["orders", "organizer-stats", "", eventId, periodKey],
    queryFn: () => bookingApi.organizerStats({ eventId, from: period.from?.toISOString(), to: period.to?.toISOString(), bucket: period.bucket }),
    placeholderData: (prev) => prev,
  });
  const t = data?.totals;
  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h3 className="text-base font-bold text-ink-800">Doanh thu</h3>
        <div className="flex flex-wrap items-end gap-4">
          <PeriodPicker picker={picker} />
        </div>
      </div>
      {data && t && (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Doanh thu" value={formatVnd(t.revenue)} />
            <StatCard label="Giao dịch đã thanh toán" value={NUM.format(t.orders)} />
            <StatCard label="Vé đã bán" value={NUM.format(t.ticketsSold)} sub={memberNote(t)} />
            <StatCard label="Vé đã hủy" value={NUM.format(t.ticketsCanceled + t.ticketsRefunded)} />
          </div>
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold text-ink-700">Xu hướng theo {period.bucket === "month" ? "tháng" : period.bucket === "day" ? "ngày" : "giờ"}</p>
              <MetricToggle metric={metric} onChange={setMetric} showRevenue />
            </div>
            <TrendChart key={`${eventId}|${periodKey}`} data={data} period={period} metric={metric} />
          </div>
        </>
      )}
    </div>
  );
}

/** The headline numbers in two groups: the money (admin only), then what was sold. */
function Cards({ data, oneEvent, showRevenue }: { data: OrganizerStats; oneEvent: boolean; showRevenue: boolean }) {
  const t = data.totals;
  return (
    <div className="space-y-5">
      {showRevenue && <RevenueSummary totals={t} oneEvent={oneEvent} />}
      <section>
        {showRevenue && <h2 className="mb-2 text-sm font-bold text-ink-700">Giao dịch</h2>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Giao dịch đã thanh toán" value={NUM.format(t.orders)} />
          <StatCard label="Vé đã bán" value={NUM.format(t.ticketsSold)} sub={memberNote(t)} />
          <StatCard label="Vé đã hủy" value={NUM.format(t.ticketsCanceled + t.ticketsRefunded)} />
          <StatCard
            label="Thẻ hội viên đã bán"
            value={oneEvent ? "—" : NUM.format(t.membershipOrders)}
            sub={oneEvent ? "Thẻ không bán theo sự kiện" : undefined}
          />
        </div>
      </section>
    </div>
  );
}

/** Total revenue, where it came from, and what was paid back on approved refund requests. */
function RevenueSummary({ totals: t, oneEvent }: { totals: OrganizerStats["totals"]; oneEvent: boolean }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-bold text-ink-700">Doanh thu</h2>
      <div className="card grid divide-y divide-ink-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Tổng doanh thu</p>
          <p className="mt-2 text-3xl font-extrabold text-brand-600">{formatVnd(t.revenue)}</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Từ bán vé</p>
          <p className="mt-2 text-2xl font-extrabold text-ink-900">{formatVnd(t.ticketRevenue)}</p>
        </div>
        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Từ thẻ hội viên</p>
          <p className="mt-2 text-2xl font-extrabold text-ink-900">{oneEvent ? "—" : formatVnd(t.membershipRevenue)}</p>
          {oneEvent && <p className="mt-1 text-xs text-ink-400">Thẻ không bán theo sự kiện</p>}
        </div>
        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">Đã hoàn tiền</p>
          <p className="mt-2 text-2xl font-extrabold text-ink-900">{formatVnd(t.refundedAmount)}</p>
          <p className="mt-1 text-xs text-ink-400">{NUM.format(t.ticketsRefunded)} vé · không tính vào doanh thu</p>
        </div>
      </div>
    </section>
  );
}

const DAYS_PER_VIEW = 31; // a whole month fits in one view

function TrendChart({ data, period, metric }: { data: OrganizerStats; period: Period; metric: Metric }) {
  const bucket = period.bucket;
  // Daily bars are shown up to a month at a time (newest first); `back` = how many pages we've stepped back.
  const [back, setBack] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);
  const byKey = new Map(data.series.map((r) => [keyOf(bucket, r.bucket), r]));
  let keys = period.keys;
  if (!keys) {
    const ks = [...byKey.keys()].sort();
    keys = ks.length > 0 ? monthsBetween(ks[0], ks[ks.length - 1]) : [];
  }
  if (keys.length === 0 || data.series.length === 0) {
    return <div className="flex h-56 items-center justify-center text-sm text-ink-400">Chưa có dữ liệu trong khoảng thời gian này.</div>;
  }

  let shown = keys;
  const pages = bucket === "day" ? Math.ceil(keys.length / DAYS_PER_VIEW) : 1;
  if (pages > 1) {
    const end = keys.length - back * DAYS_PER_VIEW;
    shown = keys.slice(Math.max(end - DAYS_PER_VIEW, 0), end);
  }
  const rows = shown.map((k) => ({ key: k, value: byKey.get(k)?.[metric] ?? 0 }));
  const unit = metric === "revenue" ? "doanh thu" : metric === "orders" ? "giao dịch" : "vé";
  const full = (v: number) => (metric === "revenue" ? formatVnd(v) : `${NUM.format(v)} ${unit}`);
  const short = (v: number) => (metric === "revenue" ? shortMoney(v) : NUM.format(v));
  const top = axisTop(Math.max(...rows.map((r) => r.value), 0));
  const ticks = [4, 3, 2, 1, 0].map((i) => (top / 4) * i);
  const sum = rows.reduce((n, r) => n + r.value, 0);
  const best = rows.reduce((m, r) => (r.value > m.value ? r : m), rows[0]);
  // With few bars each one carries its number; with many (a month of days) they would collide — hover instead.
  const labelled = rows.length <= 12;

  const pager = pages > 1 && (
    <div className="mt-3 flex items-center justify-end gap-2 text-xs font-semibold text-ink-600">
      <button type="button" onClick={() => setBack(back + 1)} disabled={back >= pages - 1} className="rounded-md bg-ink-100 px-2.5 py-1 disabled:opacity-40">
        ← Trước
      </button>
      <span>
        {labelOf(bucket, rows[0].key, false)} – {labelOf(bucket, rows[rows.length - 1].key, false)}
      </span>
      <button type="button" onClick={() => setBack(back - 1)} disabled={back === 0} className="rounded-md bg-ink-100 px-2.5 py-1 disabled:opacity-40">
        Sau →
      </button>
    </div>
  );

  const shownRow = rows.find((r) => r.key === hovered);

  return (
    <>
      {pager}
      {/* What the chart says, in words — replaced by the bar under the pointer. */}
      <p className="mt-3 min-h-[1.25rem] text-sm text-ink-600" aria-live="polite">
        {shownRow ? (
          <>
            {labelOf(bucket, shownRow.key, false)}: <strong className="text-ink-900">{full(shownRow.value)}</strong>
          </>
        ) : sum === 0 ? (
          "Không có số liệu trong khoảng đang xem."
        ) : (
          <>
            Tổng <strong className="text-ink-900">{full(sum)}</strong> · Cao nhất: {labelOf(bucket, best.key, false)} (<strong className="text-ink-900">{full(best.value)}</strong>)
          </>
        )}
      </p>

      <div className="mt-4 flex gap-3" role="img" aria-label={`Biểu đồ ${unit} theo thời gian`}>
        {/* Y axis */}
        <div className="relative h-56 w-14 shrink-0 text-right text-xs text-ink-400">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(t / top) * 100}%` }}>
              {short(t)}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-56">
            {ticks.map((t) => (
              <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? "border-ink-300" : "border-dashed border-ink-100"}`} style={{ bottom: `${(t / top) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end gap-1">
              {rows.map((r) => (
                <div
                  key={r.key}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  onMouseEnter={() => setHovered(r.key)}
                  onMouseLeave={() => setHovered(null)}
                  title={`${labelOf(bucket, r.key, false)}: ${full(r.value)}`}
                >
                  {labelled && r.value > 0 && <span className="mb-1 whitespace-nowrap text-xs font-bold text-ink-800">{short(r.value)}</span>}
                  <div
                    className={`w-full max-w-[56px] rounded-t-md transition-colors ${hovered === r.key ? "bg-brand-600" : "bg-brand-400"}`}
                    // The label sits above the bar, so the tallest one must leave room for it.
                    style={{ height: r.value > 0 ? `max(${(r.value / top) * (labelled ? 90 : 100)}%, 3px)` : 0 }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* X axis */}
          <div className="mt-2 flex gap-1 text-xs text-ink-500">
            {rows.map((r) => (
              <span key={r.key} className="min-w-0 flex-1 truncate text-center">
                {labelled ? labelOf(bucket, r.key, false) : labelOf(bucket, r.key, true)}
              </span>
            ))}
          </div>
          {!labelled && <p className="mt-1 text-center text-xs text-ink-400">{bucket === "day" ? "Ngày" : bucket === "hour" ? "Giờ" : "Tháng"} — rê chuột vào cột để xem số</p>}
        </div>
      </div>
    </>
  );
}

/** A round number at or above the highest bar, divisible into the axis's four steps. */
function axisTop(max: number): number {
  if (max <= 4) return 4; // counts: steps of 1
  const step = max / 4;
  const power = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= step && Number.isInteger(v)) ?? Math.ceil(step);
  return nice * 4;
}

/** Axis / bar money: "170,4 tr", "1,2 tỷ", "399 N". The exact amount is in the text above the chart. */
function shortMoney(v: number): string {
  const one = (n: number) => n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  if (v >= 1e9) return `${one(v / 1e9)} tỷ`;
  if (v >= 1e6) return `${one(v / 1e6)} tr`;
  if (v >= 1e3) return `${one(v / 1e3)} N`;
  return one(v);
}

function EventTable({ data, titleOf, onPick, showRevenue }: { data: OrganizerStats; titleOf: (id: string) => string; onPick: (id: string) => void; showRevenue: boolean }) {
  // The bar under each title: share of the revenue, or of the tickets sold when money is hidden.
  const share = (r: OrganizerStats["byEvent"][number]) => (showRevenue ? r.revenue / (data.totals.revenue || 1) : r.tickets / (data.totals.ticketsSold || 1));
  return (
    <div className="card overflow-hidden">
      <p className="px-5 pb-2 pt-5 text-sm font-bold text-ink-700">Theo sự kiện</p>
      {data.byEvent.length === 0 ? (
        <p className="px-5 pb-6 text-sm text-ink-400">Chưa có giao dịch nào trong khoảng thời gian này.</p>
      ) : (
        <div className="overflow-x-auto px-3 pb-3">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sự kiện</th>
                {showRevenue && <th className="text-right">Doanh thu</th>}
                <th className="text-right">Giao dịch</th>
                <th className="text-right">Vé</th>
                <th className="text-right">Vé hủy</th>
                <th className="text-right">Người mua</th>
              </tr>
            </thead>
            <tbody>
              {data.byEvent.map((r) => (
                <tr key={r.eventId}>
                  <td className="max-w-[260px]">
                    <button onClick={() => onPick(r.eventId)} className="block truncate text-left font-semibold text-ink-900 hover:text-brand-600" title="Chỉ xem sự kiện này">
                      {titleOf(r.eventId)}
                    </button>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.max(share(r) * 100, 1)}%` }} />
                    </div>
                  </td>
                  {showRevenue && <td className="whitespace-nowrap text-right font-semibold">{formatVnd(r.revenue)}</td>}
                  <td className="text-right">{NUM.format(r.orders)}</td>
                  <td className="text-right">{NUM.format(r.tickets)}</td>
                  <td className={`text-right ${r.canceled > 0 ? "text-red-600" : "text-ink-400"}`}>{NUM.format(r.canceled)}</td>
                  <td className="text-right">{NUM.format(r.buyers)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TicketTypeTable({ data, event, basePath, showRevenue }: { data: OrganizerStats; event?: EventItem; basePath: string; showRevenue: boolean }) {
  // How many there are to sell: the ticket type's stock, or for seats picked on the map, the number of seats on it.
  const { data: layout } = useQuery({
    queryKey: ["seat-map-layout", event?.id],
    queryFn: () => eventsApi.seatMap.getLayout(event!.id),
    enabled: !!event && data.byTicketType.some((r) => r.seat && !r.ticketTypeId),
    retry: false,
  });
  const seatCount = layout?.zones.filter((z) => !z.isGeneral).reduce((n, z) => n + z.seats.length, 0);
  const capacityOf = (r: OrganizerStats["byTicketType"][number]) =>
    r.ticketTypeId ? event?.ticketTypes?.find((t) => t.id === r.ticketTypeId)?.quantityTotal : r.seat ? seatCount : undefined;
  const nameOf = (r: OrganizerStats["byTicketType"][number]) =>
    r.ticketTypeId ? (event?.ticketTypes?.find((t) => t.id === r.ticketTypeId)?.name ?? "Hạng vé đã xoá") : r.seat ? "Ghế chọn trên sơ đồ" : "Vé";
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <p className="text-sm font-bold text-ink-700">Theo hạng vé</p>
        {event && (
          <Link to={`${basePath}/events/${event.id}`} className="text-sm font-semibold text-brand-600 hover:underline">
            Quản lý sự kiện →
          </Link>
        )}
      </div>
      {data.byTicketType.length === 0 ? (
        <p className="px-5 pb-6 text-sm text-ink-400">Chưa bán được vé nào trong khoảng thời gian này.</p>
      ) : (
        <div className="space-y-4 px-5 pb-5 pt-2">
          {data.byTicketType.map((r, i) => (
            <div key={`${r.ticketTypeId}-${r.seat}-${i}`}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-ink-900">{nameOf(r)}</span>
                <span className="shrink-0 text-ink-500">
                  {NUM.format(r.quantity)}
                  {capacityOf(r) !== undefined && `/${NUM.format(capacityOf(r)!)}`} vé
                  {r.canceled > 0 && <span className="text-red-600"> · {NUM.format(r.canceled)} đã hủy</span>}
                  {showRevenue && (
                    <>
                      {" "}· <strong className="text-ink-800">{formatVnd(r.revenue)}</strong>
                    </>
                  )}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ink-100">
                <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.min(Math.max((r.quantity / (capacityOf(r) || r.quantity || 1)) * 100, 1), 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
