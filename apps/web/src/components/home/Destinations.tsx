import { Link } from "react-router-dom";
import { tr } from "../../i18n";
import { SectionTitle } from "../ui/SectionTitle";

/**
 * "Điểm đến thú vị": the three cities with the most events, plus "Vị trí khác". Each opens the events list filtered
 * by that area (?khu-vuc=, the same values as EventFilters' area buttons — Đà Lạt addresses end in "Lâm Đồng");
 * "Vị trí khác" opens the full list, where any province can be picked.
 */
const DESTINATIONS = [
  { label: "Tp. Hồ Chí Minh", area: "Hồ Chí Minh", image: "/destinations/ho-chi-minh.webp" },
  { label: "Hà Nội", area: "Hà Nội", image: "/destinations/ha-noi.webp" },
  { label: "Đà Lạt", area: "Lâm Đồng", image: "/destinations/da-lat.webp" },
  { label: "Vị trí khác", area: null, image: "/destinations/khac.webp" },
] as const;

export function Destinations() {
  return (
    <section className="container-page py-8">
      <div className="mb-5">
        <SectionTitle>{tr("Điểm đến thú vị")}</SectionTitle>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {DESTINATIONS.map((d) => (
          <Link
            key={d.label}
            to={d.area ? `/events?khu-vuc=${encodeURIComponent(d.area)}` : "/events"}
            className="group relative block aspect-square overflow-hidden rounded-2xl bg-night-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <img
              src={d.image}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none"
            />
            {/* the site's teal, fading up from the bottom so the name stays readable on any photo */}
            <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-brand-900/90 via-brand-800/35 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 p-4 text-xl font-extrabold leading-tight text-white sm:p-5 sm:text-2xl">
              {tr(d.label)}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
