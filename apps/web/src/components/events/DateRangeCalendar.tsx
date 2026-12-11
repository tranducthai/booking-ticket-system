import clsx from "clsx";
import { useState } from "react";
import { tr } from "../../i18n";

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

/**
 * Two months side by side (one on a phone). Click a day to pick it; click a later day to stretch it into a range;
 * any other click starts over. Past days can't be picked — the list only shows events that haven't ended.
 */
export function DateRangeCalendar({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const today = ymd(new Date());
  // The first month on screen: the picked day's, else this month.
  const [first, setFirst] = useState(() => {
    const base = from ? new Date(`${from}T00:00:00`) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const shift = (months: number) => setFirst(new Date(first.getFullYear(), first.getMonth() + months, 1));
  const atStart = ymd(first).slice(0, 7) <= today.slice(0, 7);

  const pick = (day: string) => {
    if (from && from === to && day > from) onChange(from, day);
    else onChange(day, day);
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {[0, 1].map((offset) => {
        const month = new Date(first.getFullYear(), first.getMonth() + offset, 1);
        return (
          <div key={offset} className={offset === 1 ? "hidden md:block" : ""}>
            <div className="grid grid-cols-[2rem_1fr_2rem] items-center">
              {offset === 0 ? <MonthArrow label={tr("Tháng trước")} symbol="‹" disabled={atStart} onClick={() => shift(-1)} /> : <span />}
              <p className="text-center text-sm font-bold text-ink-900">
                {tr("Tháng")}{" "}{pad(month.getMonth() + 1)}, {month.getFullYear()}
              </p>
              {/* The "next" arrow sits on whichever month is the right-most one on screen. */}
              <span className={clsx("justify-self-end", offset === 0 && "md:invisible")}>
                <MonthArrow label={tr("Tháng sau")} symbol="›" onClick={() => shift(1)} />
              </span>
            </div>
            <div className="mt-3 grid grid-cols-7 text-center text-xs text-ink-500">
              {WEEKDAYS.map((w) => (
                <span key={w} className="py-1">
                  {w}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
              {daysOf(month).map(({ date, outside }) => {
                const day = ymd(date);
                // Neighbouring months' days only fill the grid.
                if (outside) {
                  return (
                    <span key={day} aria-hidden className="py-2 text-ink-300">
                      {date.getDate()}
                    </span>
                  );
                }
                const edge = day === from || day === to;
                const inside = !!from && !!to && day > from && day < to;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={day < today}
                    onClick={() => pick(day)}
                    aria-pressed={edge || inside}
                    className={clsx(
                      "rounded-lg py-2 transition-colors disabled:cursor-default disabled:text-ink-300",
                      edge && "bg-brand-500 font-bold text-white",
                      inside && "bg-brand-100 text-brand-700",
                      !edge && !inside && day >= today && "text-ink-900 hover:bg-ink-100",
                      day === today && !edge && "ring-1 ring-inset ring-brand-500 text-brand-600",
                    )}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Whole weeks, Monday first, covering the month. */
function daysOf(month: Date): Array<{ date: Date; outside: boolean }> {
  const lead = (month.getDay() + 6) % 7;
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const date = new Date(month.getFullYear(), month.getMonth(), i - lead + 1);
    return { date, outside: date.getMonth() !== month.getMonth() };
  });
}

function MonthArrow({ label, symbol, disabled, onClick }: { label: string; symbol: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex h-8 w-8 items-center justify-center rounded-full text-2xl leading-none text-brand-600 hover:bg-ink-100 disabled:text-ink-300 disabled:hover:bg-transparent">
      {symbol}
    </button>
  );
}
