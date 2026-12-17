import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { ORGANIZATION_URL } from "../../lib/area";
import { formatDayMonth } from "../../lib/format";
import { tr } from "../../i18n";

/** id of the homepage section "Khám phá sự kiện" scrolls to (pages/HomePage.tsx). */
export const HOME_EVENTS_ANCHOR = "upcoming-events";

/**
 * Homepage hero: the same dark band as the header, one message on the left (searching is the header's job), and
 * the next three real events as landscape paper tickets stacked on the right (hidden on phones).
 */
export function HomeHero({ events = [] }: { events?: EventItem[]; artistCount?: number }) {
  const { role } = useAuth();
  // Already an organizer/admin: straight to the event form instead of signing up again.
  const createHref = role === "ORGANIZER" || role === "ADMIN" ? "/organization/events/new" : `${ORGANIZATION_URL}/register`;

  const fanned = events.filter((e) => e.bannerUrl || e.posterUrl).slice(0, 3);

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

          <p className="mt-8 text-sm text-white/60">
            {tr("Bạn tổ chức sự kiện?")}{" "}
            <Link to={createHref} className="font-semibold text-gold-400 underline-offset-4 hover:underline">
              {tr("Tạo sự kiện và bán vé")}
            </Link>
          </p>
        </div>

        {fanned.length > 0 && (
          <div className="hidden flex-col gap-4 lg:flex" aria-label={tr("Sự kiện sắp diễn ra")}>
            {fanned.map((event, i) => (
              <HeroTicket key={event.id} event={event} slot={i} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** A light stagger so the three tickets read as a stack of tickets, not a table: left / right / left. */
const SLOTS = ["mr-12 -rotate-[1.5deg]", "ml-12 rotate-[1.5deg]", "mr-12 -rotate-1"];

/** One upcoming event as a landscape ticket: the banner on the left, a perforation, and the date + title stub on the right. */
function HeroTicket({ event, slot }: { event: EventItem; slot: number }) {
  const { day, month } = formatDayMonth(event.startTime);
  return (
    <Link
      to={`/events/${event.id}`}
      className={`group flex h-[118px] overflow-hidden rounded-2xl bg-white text-ink-900 shadow-2xl shadow-black/40 transition-transform duration-300 hover:-translate-y-1 hover:rotate-0 motion-reduce:transition-none ${SLOTS[slot] ?? ""}`}
    >
      <img src={event.bannerUrl || event.posterUrl!} alt="" className="aspect-[16/9] h-full shrink-0 object-cover" />
      {/* perforation: notches top and bottom, dashed line between */}
      <div aria-hidden className="relative w-0">
        <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-night-900" />
        <span className="absolute -bottom-2 -left-2 h-4 w-4 rounded-full bg-night-900" />
        <span className="absolute inset-y-3 left-0 border-l border-dashed border-ink-200" />
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3 px-4">
        <div className="shrink-0 text-center">
          <div className="text-2xl font-extrabold leading-none tabular-nums">{day}</div>
          <div className="mt-1 whitespace-nowrap text-[11px] font-semibold text-brand-600">{month}</div>
        </div>
        <p className="line-clamp-3 border-l border-ink-100 pl-3 text-[13px] font-bold leading-snug">{event.title}</p>
      </div>
    </Link>
  );
}
