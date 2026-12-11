import { tr } from "../../i18n";
/** Value of the account-list filter bar: one "what" (event / artist) and a date range, all optional. */
export interface ListFilterValue {
  subject: string;
  from: string; // yyyy-mm-dd, "" = open
  to: string;
}

export const EMPTY_FILTER: ListFilterValue = { subject: "", from: "", to: "" };

/** True when [start, end] overlaps the filter's date range (whole days, local time). */
export function inDateRange(filter: ListFilterValue, start: string | Date, end: string | Date = start): boolean {
  const s = new Date(start).getTime();
  const e = new Date(end).getTime();
  if (filter.from && e < new Date(`${filter.from}T00:00:00`).getTime()) return false;
  if (filter.to && s > new Date(`${filter.to}T23:59:59.999`).getTime()) return false;
  return true;
}

/** Filter bar for "Vé của tôi" / "Thẻ thành viên": a subject dropdown plus from/to dates, with a reset link. */
export function ListFilters({
  value,
  onChange,
  subjectLabel,
  subjectAll,
  subjects,
  dateLabel,
  toLabel,
}: {
  value: ListFilterValue;
  onChange: (next: ListFilterValue) => void;
  subjectLabel: string;
  subjectAll: string;
  subjects: Array<{ id: string; name: string }>;
  dateLabel: string;
  toLabel: string;
}) {
  const active = value.subject || value.from || value.to;
  const field = "h-10 w-full rounded-lg border border-ink-200 bg-white px-3 text-sm text-ink-800 focus:border-brand-500 focus:outline-none";

  return (
    <div className="rounded-xl border border-ink-100 bg-ink-50/60 p-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-semibold text-ink-500">{subjectLabel}</span>
          <select value={value.subject} onChange={(e) => onChange({ ...value, subject: e.target.value })} className={`${field} truncate`}>
            <option value="">{subjectAll}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-ink-500">{dateLabel}</span>
          <input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} className={field} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-ink-500">{toLabel}</span>
          <input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} className={field} />
        </label>
      </div>
      {active && (
        <div className="mt-2 text-right">
          <button type="button" onClick={() => onChange(EMPTY_FILTER)} className="text-xs font-semibold text-brand-600 hover:underline">
            {tr("Xóa bộ lọc")}
          </button>
        </div>
      )}
    </div>
  );
}
