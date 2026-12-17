import clsx from "clsx";
import type { Category } from "../../api/types";
import { tr } from "../../i18n";

export function CategoryChips({
  categories,
  active,
  onSelect,
}: {
  categories: Category[];
  active?: string;
  onSelect: (slug?: string) => void;
}) {
  return (
    // One line that scrolls sideways when the categories don't fit — never wraps a lone chip onto a second row.
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button
        onClick={() => onSelect(undefined)}
        className={clsx(
          "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors",
          !active ? "bg-ink-900 text-white" : "bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50",
        )}
      >
        {tr("Tất cả")}
      </button>
      {categories.map((c) => (
        <button
          key={c.id}
          onClick={() => onSelect(c.slug)}
          className={clsx(
            "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors",
            active === c.slug ? "bg-ink-900 text-white" : "bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50",
          )}
        >
          {tr(c.name)}
        </button>
      ))}
    </div>
  );
}
