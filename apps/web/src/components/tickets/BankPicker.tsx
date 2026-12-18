import { useEffect, useId, useMemo, useRef, useState } from "react";
import { BANKS, bankLogoUrl, type Bank } from "../../lib/banks";
import { tr } from "../../i18n";

/** The bank's VietQR logo; its short code on a tinted square if the logo doesn't load. */
export function BankLogo({ bank, size = 32 }: { bank: Pick<Bank, "code">; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[10px] font-extrabold text-brand-700"
        style={{ width: size, height: size }}
      >
        {bank.code.slice(0, 4)}
      </span>
    );
  }
  return (
    <img
      src={bankLogoUrl(bank.code)}
      alt=""
      aria-hidden="true"
      onError={() => setFailed(true)}
      className="shrink-0 rounded-lg border border-ink-100 bg-white object-contain p-0.5"
      style={{ width: size, height: size }}
    />
  );
}

/** Pick a bank: a button showing the chosen one, opening a searchable list. */
export function BankPicker({ value, onChange, invalid }: { value: Bank | null; onChange: (bank: Bank) => void; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const labelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return BANKS;
    return BANKS.filter((b) => `${b.code} ${b.name} ${b.fullName}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <div ref={rootRef} className="relative">
      <span id={labelId} className="mb-1.5 block text-sm text-ink-600">
        {tr("Ngân hàng")}
      </span>
      <button
        type="button"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className={`flex min-h-12 w-full items-center gap-3 rounded-xl border bg-white py-1.5 pl-2 pr-3 text-left text-sm ${
          open ? "border-brand-500 ring-2 ring-brand-100" : invalid ? "border-red-400" : "border-ink-200"
        }`}
      >
        {value ? (
          <>
            <BankLogo bank={value} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-ink-900">{value.name}</span>
              <span className="block truncate text-xs text-ink-500">{value.fullName}</span>
            </span>
          </>
        ) : (
          <span className="flex-1 pl-1 text-ink-400">{tr("Chọn ngân hàng")}</span>
        )}
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-ink-500">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-ink-200 bg-white p-2 shadow-xl" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <label className="mb-1 flex h-10 items-center gap-2 rounded-lg bg-ink-50 px-3">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="text-ink-400">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("Tìm ngân hàng")}
              aria-label={tr("Tìm ngân hàng")}
              className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none"
            />
          </label>
          <ul role="listbox" aria-labelledby={labelId} className="max-h-64 overflow-y-auto">
            {matches.map((bank) => {
              const selected = value?.code === bank.code;
              return (
                <li key={bank.code} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(bank);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-ink-50 ${selected ? "bg-brand-50" : ""}`}
                  >
                    <BankLogo bank={bank} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink-900">{bank.name}</span>
                      <span className="block truncate text-xs text-ink-500">{bank.fullName}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {matches.length === 0 && <li className="px-3 py-4 text-center text-sm text-ink-500">{tr("Không tìm thấy ngân hàng")}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
