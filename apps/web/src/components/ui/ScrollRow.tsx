import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "../../i18n";

/**
 * A horizontal row of cards with a dark arrow button on each side (desktop only; phones swipe).
 * An arrow scrolls by one visible width and fades out (disabled) at that end of the row;
 * both hide when everything already fits.
 *
 * `arrowTop` places the arrows vertically — e.g. on the middle of the cards' picture rather than the whole card.
 */
export function ScrollRow({ children, className = "gap-6", arrowTop = "top-1/2" }: { children: ReactNode; className?: string; arrowTop?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [measure, children]);

  const scrollBy = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    // A little less than a full width, so the last card of this view is still partly visible as context.
    el.scrollBy({ left: dir * Math.max(200, el.clientWidth * 0.9), behavior: "smooth" });
  };

  const fits = edges.start && edges.end;

  return (
    <div className="relative">
      <div ref={ref} onScroll={measure} className={`flex snap-x overflow-x-auto scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}>
        {children}
      </div>
      {!fits && (
        <>
          <RowArrow side="left" disabled={edges.start} top={arrowTop} onClick={() => scrollBy(-1)} />
          <RowArrow side="right" disabled={edges.end} top={arrowTop} onClick={() => scrollBy(1)} />
        </>
      )}
    </div>
  );
}

export function RowArrow({
  side,
  disabled = false,
  top = "top-1/2",
  edge,
  onClick,
  label,
}: {
  side: "left" | "right";
  disabled?: boolean;
  top?: string;
  /** Horizontal position; defaults to flush with the row's edge (left-0 / right-0). */
  edge?: string;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label ?? (side === "left" ? tr("Xem trước") : tr("Xem tiếp"))}
      className={`absolute z-10 hidden h-12 w-9 -translate-y-1/2 items-center justify-center rounded-md bg-night-900/90 text-white shadow-lg transition md:flex ${top} ${
        edge ?? (side === "left" ? "left-0" : "right-0")
      } ${disabled ? "pointer-events-none opacity-30" : "hover:bg-night-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"}`}
    >
      <svg viewBox="0 0 20 20" aria-hidden className={`h-5 w-5 ${side === "left" ? "" : "rotate-180"}`}>
        <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
