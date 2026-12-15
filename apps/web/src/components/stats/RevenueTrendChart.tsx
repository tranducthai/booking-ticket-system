import type { OrderStatsDaily } from "../../api/types";
import { formatVnd } from "../../lib/format";
import { compactVnd } from "../../lib/promotions";

/** The last `days` calendar days (UTC, like booking-service's date_trunc buckets), oldest first, as YYYY-MM-DD. */
function dayKeys(days: number, today = new Date()): string[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** A round axis top a little above `max` (1, 2, 2.5, 5 × 10ⁿ). */
function niceCeil(max: number): number {
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= max) ?? 10) * p;
}

/**
 * Daily revenue over the last `days` days — hand-rolled inline SVG (no charting library in this project).
 * booking-service only returns days that had sales, so the missing days are filled with 0 here: one
 * sale is one narrow bar in a 30-day axis, not a bar stretched across the whole card.
 */
export function RevenueTrendChart({ data, days = 30 }: { data: OrderStatsDaily[]; days?: number }) {
  if (data.length === 0) {
    return <div className="flex h-48 items-center justify-center text-sm text-ink-400">Chưa có dữ liệu doanh thu trong khoảng thời gian này.</div>;
  }

  const byDay = new Map(data.map((d) => [d.date, d]));
  const series = dayKeys(days).map((date) => byDay.get(date) ?? { date, revenue: 0, orders: 0 });

  const width = 720;
  const height = 200;
  const padding = { top: 12, right: 8, bottom: 24, left: 44 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const top = niceCeil(Math.max(...series.map((d) => d.revenue), 1));
  const slot = chartW / series.length;
  const barW = Math.min(slot * 0.7, 18);
  const gridLines = [0, 0.5, 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Biểu đồ doanh thu theo ngày">
      {gridLines.map((f) => {
        const y = padding.top + chartH * (1 - f);
        return (
          <g key={f}>
            <line x1={padding.left} x2={width - padding.right} y1={y} y2={y} className={f === 0 ? "stroke-ink-200" : "stroke-ink-100"} strokeDasharray={f === 0 ? undefined : "3 3"} />
            <text x={padding.left - 6} y={y + 3} textAnchor="end" className="fill-ink-400 text-[9px]">
              {f === 0 ? "0" : compactVnd(top * f)}
            </text>
          </g>
        );
      })}
      {series.map((d, i) => {
        const cx = padding.left + slot * (i + 0.5);
        const barH = (d.revenue / top) * chartH;
        // A label every 5 days, counted back from today so the last one is today.
        const labelled = (series.length - 1 - i) % 5 === 0;
        const [, mm, dd] = d.date.split("-");
        return (
          <g key={d.date}>
            {d.revenue > 0 && (
              <rect x={cx - barW / 2} y={padding.top + chartH - barH} width={barW} height={Math.max(barH, 2)} rx={2} className="fill-brand-500 hover:fill-brand-700">
                <title>
                  {`${dd}/${mm}: ${formatVnd(d.revenue)} · ${d.orders} giao dịch`}
                </title>
              </rect>
            )}
            {labelled && (
              <text x={cx} y={height - 6} textAnchor="middle" className="fill-ink-400 text-[9px]">
                {`${dd}/${mm}`}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
