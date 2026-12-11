import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { ORGANIZATION_URL } from "../../lib/area";
import { formatDayMonth } from "../../lib/format";
import { tr } from "../../i18n";

/** id of the homepage section "Khám phá sự kiện" scrolls to (pages/HomePage.tsx). */
export const HOME_EVENTS_ANCHOR = "upcoming-events";

/**
 * Homepage hero: the same dark band as the header, one message and a search box on the left, and the next three
 * real events fanned out like paper tickets on the right (hidden on phones, where the search is what matters).
 */
export function HomeHero({ events = [] }: { events?: EventItem[]; artistCount?: number }) {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  // Already an organizer/admin: straight to the event form instead of signing up again.
  const createHref = role === "ORGANIZER" || role === "ADMIN" ? "/organization/events/new" : `${ORGANIZATION_URL}/register`;

  const search = (e: FormEvent) => {
    e.preventDefault();
    const q = keyword.trim();
    navigate(q ? `/events?keyword=${encodeURIComponent(q)}` : "/events");
  };

  const fanned = events.filter((e) => e.posterUrl || e.bannerUrl).slice(0, 3);

  return (
    <section className="relative overflow-hidden bg-night-900 text-white">
      {/* two soft stage lights from above */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-[55%] h-[520px] w-[520px] rounded-full bg-brand-500/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -top-56 right-[-8%] h-[420px] w-[420px] rounded-full bg-gold-400/10 blur-3xl" />

      <div className={`container-page relative grid items-center gap-12 py-12 sm:py-16 lg:min-h-[500px] ${fanned.length ? "lg:grid-cols-[1fr_minmax(0,520px)]" : ""}`}>
        <div className="max-w-xl">
          <h1 className="text-[2.1rem] font-extrabold leading-[1.12] !text-white sm:text-5xl sm:leading-[1.08]">
            {tr("Tìm sự kiện, mua vé điện tử trong vài phút")}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/70">
            {tr("Hòa nhạc, sân khấu, thể thao và workshop trên khắp Việt Nam. Vé có mã QR, lưu ngay trong tài khoản của bạn.")}
          </p>

          <form onSubmit={search} role="search" className="mt-8 flex max-w-lg gap-2 rounded-2xl bg-white p-1.5 shadow-xl shadow-black/20">
            <label htmlFor="hero-search" className="sr-only">
              {tr("Tìm sự kiện")}
            </label>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden className="ml-3 h-5 w-5 shrink-0 self-center text-ink-400">
              <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
              <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input
              id="hero-search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={tr("Tên sự kiện, nghệ sĩ, địa điểm")}
              className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-ink-900 placeholder:text-ink-400 focus:outline-none"
            />
            <button type="submit" className="btn-primary shrink-0 rounded-xl px-5 shadow-none">
              {tr("Tìm vé")}
            </button>
          </form>

          <p className="mt-6 text-sm text-white/60">
            {tr("Bạn tổ chức sự kiện?")}{" "}
            <Link to={createHref} className="font-semibold text-gold-400 underline-offset-4 hover:underline">
              {tr("Tạo sự kiện và bán vé")}
            </Link>
          </p>
        </div>

        {fanned.length > 0 && (
          <div className="relative hidden h-[400px] lg:block" aria-label={tr("Sự kiện sắp diễn ra")}>
            {fanned.map((event, i) => (
              <HeroTicket key={event.id} event={event} slot={fanned.length === 1 ? 1 : fanned.length === 2 ? i * 2 : i} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Where each of the three tickets sits in the fan: left / middle (front) / right. */
const SLOTS = [
  "left-0 top-10 -rotate-[7deg] z-0",
  "left-1/2 top-0 -translate-x-1/2 z-10",
  "right-0 top-10 rotate-[7deg] z-0",
];

function HeroTicket({ event, slot }: { event: EventItem; slot: number }) {
  const { day, month } = formatDayMonth(event.startTime);
  return (
    <Link
      to={`/events/${event.id}`}
      className={`absolute w-[200px] overflow-hidden rounded-2xl bg-white text-ink-900 shadow-2xl shadow-black/40 transition-transform duration-300 hover:z-20 hover:-translate-y-2 motion-reduce:transition-none ${SLOTS[slot]}`}
    >
      <img src={event.posterUrl || event.bannerUrl!} alt="" className="aspect-[4/5] w-full object-cover" />
      <div aria-hidden className="relative h-0">
        <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-night-900" />
        <span className="absolute -right-2 -top-2 h-4 w-4 rounded-full bg-night-900" />
        <span className="absolute inset-x-3 top-0 border-t border-dashed border-ink-200" />
      </div>
      <div className="flex items-center gap-3 px-3.5 py-3">
        <div className="text-center">
          <div className="text-xl font-extrabold leading-none tabular-nums">{day}</div>
          <div className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-brand-600">{month}</div>
        </div>
        <p className="line-clamp-2 border-l border-ink-100 pl-3 text-xs font-bold leading-snug">{event.title}</p>
      </div>
    </Link>
  );
}
