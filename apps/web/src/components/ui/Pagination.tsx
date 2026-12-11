import { tr } from "../../i18n";
/** Page numbers around the current one: 1 … 4 5 [6] 7 8 … 20 — always the first, the last and a window of five. */
function pageWindow(page: number, pages: number): Array<number | "gap-left" | "gap-right"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 2, pages - 5));
  const end = Math.min(pages - 1, start + 4);
  const items: Array<number | "gap-left" | "gap-right"> = [1];
  if (start > 2) items.push("gap-left");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < pages - 1) items.push("gap-right");
  items.push(pages);
  return items;
}

function PageButton({ children, active, disabled, label, onClick }: { children: React.ReactNode; active?: boolean; disabled?: boolean; label?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm font-semibold transition disabled:opacity-40 ${
        active ? "bg-brand-500 text-white" : "bg-white text-ink-600 hover:bg-ink-100"
      }`}
    >
      {children}
    </button>
  );
}

/** The one pagination control for every list: « ‹ 1 2 [3] 4 5 › ». Renders nothing for a single page. */
export function Pagination({ page, pages, onChange, className = "" }: { page: number; pages: number; onChange: (page: number) => void; className?: string }) {
  if (pages <= 1) return null;
  const go = (p: number) => onChange(Math.min(pages, Math.max(1, p)));
  return (
    <nav aria-label={tr("Phân trang")} className={`flex flex-wrap items-center justify-center gap-1 ${className}`}>
      <PageButton label={tr("Trang đầu")} disabled={page <= 1} onClick={() => go(1)}>
        «
      </PageButton>
      <PageButton label={tr("Trang trước")} disabled={page <= 1} onClick={() => go(page - 1)}>
        ‹
      </PageButton>
      {pageWindow(page, pages).map((p) =>
        typeof p === "number" ? (
          <PageButton key={p} active={p === page} onClick={() => go(p)}>
            {p}
          </PageButton>
        ) : (
          <span key={p} className="px-1 text-ink-400">
            …
          </span>
        ),
      )}
      <PageButton label={tr("Trang sau")} disabled={page >= pages} onClick={() => go(page + 1)}>
        ›
      </PageButton>
      <PageButton label={tr("Trang cuối")} disabled={page >= pages} onClick={() => go(pages)}>
        »
      </PageButton>
    </nav>
  );
}
