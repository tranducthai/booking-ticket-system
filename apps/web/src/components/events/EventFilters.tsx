import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Category } from "../../api/types";
import { DateRangeCalendar } from "./DateRangeCalendar";
import { loadProvinces, type Province } from "../../lib/vnAdminUnits";
import { tr, currentLocale } from "../../i18n";

export interface Filters {
  dateFrom: string;
  dateTo: string;
  /** Matched against the venue's address; "" = anywhere. */
  area: string;
  /** A province picked under "Vị trí khác". */
  province: string;
  free: boolean;
  /** Whole VND, as typed (digits only); "" = no limit. Ignored while `free` is on. */
  minPrice: string;
  maxPrice: string;
  category: string;
}

const AREAS = [
  { value: "Hồ Chí Minh", label: "Hồ Chí Minh" },
  { value: "Hà Nội", label: "Hà Nội" },
  // Đà Lạt addresses end with their province.
  { value: "Lâm Đồng", label: "Đà Lạt" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
const shortDate = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}`;

function datePresets(): Array<{ label: string; from: string; to: string }> {
  const today = new Date();
  // Saturday and Sunday of this week (on a Sunday: just today).
  const saturday = today.getDay() === 0 ? today : addDays(today, 6 - today.getDay());
  const sunday = today.getDay() === 0 ? today : addDays(saturday, 1);
  return [
    { label: tr("Tất cả các ngày"), from: "", to: "" },
    { label: tr("Hôm nay"), from: ymd(today), to: ymd(today) },
    { label: tr("Ngày mai"), from: ymd(addDays(today, 1)), to: ymd(addDays(today, 1)) },
    { label: tr("Cuối tuần này"), from: ymd(saturday), to: ymd(sunday) },
    { label: tr("Tháng này"), from: ymd(today), to: ymd(new Date(today.getFullYear(), today.getMonth() + 1, 0)) },
  ];
}

function dateLabel(from: string, to: string): string {
  const preset = datePresets().find((p) => p.from === from && p.to === to);
  if (preset) return preset.label;
  if (from && to) return from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`;
  return from ? tr("Từ {{v0}}", { v0: shortDate(from) }) : tr("Đến {{v0}}", { v0: shortDate(to) });
}

/** The two filter blocks beside the category chips: "Tất cả các ngày" and "Bộ lọc". */
export function EventFilters({ value, categories, onApply }: { value: Filters; categories: Category[]; onApply: (next: Filters) => void }) {
  const [open, setOpen] = useState<null | "date" | "more">(null);
  // Edited in the panel, applied only by "Áp dụng".
  const [draft, setDraft] = useState(value);
  const box = useRef<HTMLDivElement>(null);

  const toggle = (panel: "date" | "more") => {
    setDraft(value);
    setOpen((current) => (current === panel ? null : panel));
  };
  const apply = (next: Filters) => {
    onApply(next);
    setOpen(null);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const dateActive = !!(value.dateFrom || value.dateTo);
  const moreCount = [value.area || value.province, value.free || value.minPrice || value.maxPrice, value.category].filter(Boolean).length;

  return (
    <div ref={box} className="relative flex shrink-0 flex-wrap gap-2">
      <Trigger active={dateActive} open={open === "date"} onClick={() => toggle("date")}>
        <Icon path="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
        {dateLabel(value.dateFrom, value.dateTo)}
        <Icon path="m6 9 6 6 6-6" />
      </Trigger>
      <Trigger active={moreCount > 0} open={open === "more"} onClick={() => toggle("more")}>
        <Icon path="M4 5h16l-6 7v6l-4 2v-8L4 5Z" />
        {tr("Bộ lọc")}{moreCount > 0 ? ` (${moreCount})` : ""}
      </Trigger>

      {open === "date" && (
        <Panel wide>
          <div className="flex flex-wrap gap-2 border-b border-dashed border-ink-200 pb-3">
            {datePresets().map((p) => {
              const selected = draft.dateFrom === p.from && draft.dateTo === p.to;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setDraft({ ...draft, dateFrom: p.from, dateTo: p.to })}
                  aria-pressed={selected}
                  className={clsx("rounded-md border px-3 py-1.5 text-sm transition-colors", selected ? "border-brand-500 text-brand-600" : "border-ink-200 text-ink-500 hover:border-brand-400")}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4">
            {/* Keyed by the picked start so a quick choice in another month brings that month into view. */}
            <DateRangeCalendar key={datePresets().some((p) => p.from === draft.dateFrom && p.to === draft.dateTo) ? draft.dateFrom : "custom"} from={draft.dateFrom} to={draft.dateTo} onChange={(dateFrom, dateTo) => setDraft({ ...draft, dateFrom, dateTo })} />
          </div>
          <Actions
            onReset={() => apply({ ...value, dateFrom: "", dateTo: "" })}
            onApply={() => apply(draft)}
            applyDisabled={draft.dateFrom === value.dateFrom && draft.dateTo === value.dateTo}
          />
        </Panel>
      )}

      {open === "more" && <MorePanel draft={draft} setDraft={setDraft} categories={categories} onReset={() => apply({ ...value, area: "", province: "", free: false, minPrice: "", maxPrice: "", category: "" })} onApply={() => apply(draft)} />}
    </div>
  );
}

function MorePanel({
  draft,
  setDraft,
  categories,
  onReset,
  onApply,
}: {
  draft: Filters;
  setDraft: (next: Filters) => void;
  categories: Category[];
  onReset: () => void;
  onApply: () => void;
}) {
  const [other, setOther] = useState(!!draft.province);
  const [provinces, setProvinces] = useState<Province[]>([]);
  useEffect(() => {
    void loadProvinces().then(setProvinces);
  }, []);

  const priceError = !draft.free && draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice) ? tr("Giá từ không được lớn hơn giá đến") : null;

  const pickArea = (area: string) => {
    setOther(false);
    setDraft({ ...draft, area, province: "" });
  };

  return (
    <Panel>
      <p className="text-sm font-bold text-ink-900">{tr("Vị trí")}</p>
      <div className="mt-2 space-y-2">
        <Radio label={tr("Toàn quốc")} checked={!other && !draft.area} onChange={() => pickArea("")} />
        {AREAS.map((a) => (
          <Radio key={a.value} label={tr(a.label)} checked={!other && draft.area === a.value} onChange={() => pickArea(a.value)} />
        ))}
        <Radio
          label={tr("Vị trí khác")}
          checked={other}
          onChange={() => {
            setOther(true);
            setDraft({ ...draft, area: "" });
          }}
        />
        {other && (
          <select value={draft.province} onChange={(e) => setDraft({ ...draft, province: e.target.value })} className="input">
            <option value="">{tr("— Chọn tỉnh / thành phố —")}</option>
            {provinces.map((p) => (
              <option key={p.n} value={p.n}>
                {p.n}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="mt-4 border-t border-dashed border-ink-200 pt-4">
        <p className="text-sm font-bold text-ink-900">{tr("Giá tiền")}</p>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <PriceInput label={tr("Giá từ")} placeholder="0" value={draft.minPrice} disabled={draft.free} onChange={(minPrice) => setDraft({ ...draft, minPrice })} />
          <PriceInput label={tr("Giá đến")} placeholder="" value={draft.maxPrice} disabled={draft.free} onChange={(maxPrice) => setDraft({ ...draft, maxPrice })} />
        </div>
        {priceError && <p className="mt-1 text-xs font-semibold text-red-600">{priceError}</p>}
        <label className="mt-2 flex cursor-pointer items-center justify-between text-sm text-ink-700">
          {tr("Miễn phí")}
          <input type="checkbox" role="switch" checked={draft.free} onChange={(e) => setDraft({ ...draft, free: e.target.checked })} className="peer sr-only" />
          <span className="relative h-6 w-11 rounded-full bg-ink-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand-500 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300" />
        </label>
      </div>

      <div className="mt-4 border-t border-dashed border-ink-200 pt-4">
        <p className="text-sm font-bold text-ink-900">{tr("Thể loại")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Chip key={c.id} selected={draft.category === c.slug} onClick={() => setDraft({ ...draft, category: draft.category === c.slug ? "" : c.slug })}>
              {tr(c.name)}
            </Chip>
          ))}
        </div>
      </div>

      <Actions onReset={onReset} onApply={onApply} applyDisabled={!!priceError} />
    </Panel>
  );
}

/** Money typed as digits, shown with thousands separators (1.500.000). */
function PriceInput({ label, placeholder, value, disabled, onChange }: { label: string; placeholder: string; value: string; disabled: boolean; onChange: (digits: string) => void }) {
  return (
    <label className="text-sm text-ink-600">
      {label}
      <span className="relative mt-1 block">
        <input
          type="text"
          inputMode="numeric"
          value={value ? Number(value).toLocaleString(currentLocale()) : ""}
          disabled={disabled}
          placeholder={placeholder}
          // Up to 999.999.999 đ; anything that isn't a digit is dropped.
          onChange={(e) => onChange(e.target.value.replace(/D/g, "").replace(/^0+(?=d)/, "").slice(0, 9))}
          className="input pr-7 disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-400"
        />
        <span aria-hidden className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400">
          {tr("đ")}
        </span>
      </span>
    </label>
  );
}

function Trigger({ active, open, onClick, children }: { active: boolean; open: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      className={clsx(
        "flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
        active ? "border-brand-500 bg-brand-500 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-brand-400",
      )}
    >
      {children}
    </button>
  );
}

/** Drops below the two blocks; on a phone it spans the screen's width. */
function Panel({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div
      className={clsx(
        "absolute left-0 top-full z-30 mt-2 max-h-[80vh] overflow-y-auto rounded-xl border border-ink-100 bg-white p-4 shadow-pop lg:left-auto lg:right-0",
        wide ? "w-[min(40rem,calc(100vw-2rem))]" : "w-[min(26rem,calc(100vw-2rem))]",
      )}
    >
      {children}
    </div>
  );
}

function Actions({ onReset, onApply, applyDisabled }: { onReset: () => void; onApply: () => void; applyDisabled?: boolean }) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-3">
      <button type="button" onClick={onReset} className="rounded-lg border border-brand-500 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-50">
        {tr("Thiết lập lại")}
      </button>
      <button type="button" onClick={onApply} disabled={applyDisabled} className="btn-primary disabled:cursor-not-allowed disabled:bg-ink-200 disabled:text-ink-400 disabled:shadow-none">
        {tr("Áp dụng")}
      </button>
    </div>
  );
}

function Radio({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
      <input type="radio" name="event-area" checked={checked} onChange={onChange} className="h-4 w-4 accent-brand-500" />
      {label}
    </label>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={clsx("rounded-full border px-3 py-1.5 text-sm transition-colors", selected ? "border-brand-500 bg-brand-500 text-white" : "border-ink-300 text-ink-700 hover:border-brand-400")}
    >
      {children}
    </button>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0" aria-hidden>
      <path d={path} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
