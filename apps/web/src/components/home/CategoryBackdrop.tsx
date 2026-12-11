import { useEffect, useRef, useState, type ReactNode } from "react";
import backdropUrl from "../../assets/home-categories-backdrop.jpg";

/**
 * Where each category's band sits in the backdrop image, 0 = top, 1 = bottom
 * (the image stacks music → sports → stage & arts → workshop → family, top
 * to bottom). Used as the background's vertical position, so 0 shows the top
 * of the image and 1 the bottom, with smooth sliding in between.
 */
const BAND_POSITION: Record<string, number> = {
  "am-nhac": 0.08,
  "the-thao": 0.31,
  "san-khau-nghe-thuat": 0.52,
  "hoi-thao-workshop": 0.73,
  "gia-dinh-thieu-nhi": 0.95,
};

/**
 * Homepage per-category rows over one tall illustrated backdrop: the
 * backdrop stays pinned to the viewport while these rows scroll by, and
 * slides to the band of whichever row is crossing the middle of the screen.
 * The illustration lives on the left/right edges, so it frames the event
 * cards rather than sitting under them. Desktop only — on a phone the image
 * is too narrow for the side art to read.
 */
export function CategoryBackdrop({ slugs, children }: { slugs: string[]; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const slugKey = slugs.join(",");

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive((entry.target as HTMLElement).dataset.category ?? null);
        }
      },
      // A thin line just above the middle of the viewport: the row crossing it is "current".
      { rootMargin: "-40% 0px -55% 0px" },
    );
    root.querySelectorAll<HTMLElement>("[data-category]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [slugKey]);

  const position = BAND_POSITION[active ?? slugs[0] ?? ""] ?? 0;

  return (
    <div ref={ref} className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden md:block">
        <div
          className="sticky top-0 h-screen bg-no-repeat opacity-80 transition-[background-position] duration-700 ease-out"
          style={{ backgroundImage: `url(${backdropUrl})`, backgroundSize: "100% auto", backgroundPosition: `center ${position * 100}%` }}
        />
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}
