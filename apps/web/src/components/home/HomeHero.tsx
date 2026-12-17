import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { ORGANIZATION_URL } from "../../lib/area";
import { formatDayMonth } from "../../lib/format";
import { tr } from "../../i18n";

/** id of the homepage section "Khám phá sự kiện" scrolls to (pages/HomePage.tsx). */
export const HOME_EVENTS_ANCHOR = "upcoming-events";

/**
 * Homepage hero: open on the page background (no band of its own), one message on the left (searching is the header's job), and
 * the next three real events as landscape paper tickets stacked on the right (hidden on phones).
 */
export function HomeHero({ events = [] }: { events?: EventItem[]; artistCount?: number }) {
  const { role } = useAuth();
  // Already an organizer/admin: straight to the event form instead of signing up again.
  const createHref = role === "ORGANIZER" || role === "ADMIN" ? "/organization/events/new" : `${ORGANIZATION_URL}/register`;

  const fanned = events.filter((e) => e.bannerUrl || e.posterUrl).slice(0, 3);

  return (
    // A frosted card on the mint background, so the hero reads as its own block above the category chips.
    <section className="container-page pt-6 text-ink-900">
      <div className="relative overflow-hidden rounded-[28px] bg-white/45 shadow-[0_20px_60px_-30px_rgba(9,58,53,.35)] ring-1 ring-white/80 backdrop-blur-md">
        {/* two soft lights inside the card */}
        <div aria-hidden className="pointer-events-none absolute -top-40 left-[55%] h-[520px] w-[520px] rounded-full bg-white/50 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -top-56 right-[-8%] h-[420px] w-[420px] rounded-full bg-brand-200/40 blur-3xl" />

        <div className={`relative grid items-center gap-12 px-6 py-12 sm:px-12 sm:py-14 lg:min-h-[460px] ${fanned.length ? "lg:grid-cols-[1fr_minmax(0,520px)]" : ""}`}>
          <div className="max-w-xl">
            <h1 className="text-[2.1rem] font-extrabold leading-[1.12] !text-ink-900 sm:text-5xl sm:leading-[1.08]">
              {tr("Tìm sự kiện, mua vé điện tử trong vài phút")}
            </h1>
            <p className="mt-4 max-w-md text-base leading-relaxed text-ink-600">
              {tr("Hòa nhạc, sân khấu, thể thao và workshop trên khắp Việt Nam. Vé có mã QR, lưu ngay trong tài khoản của bạn.")}
            </p>

            <p className="mt-8 text-sm text-ink-500">
              {tr("Bạn tổ chức sự kiện?")}{" "}
              <Link to={createHref} className="font-semibold text-brand-700 underline-offset-4 hover:underline">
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
      </div>
    </section>
  );
}

/** A light stagger so the three tickets read as a stack of tickets, not a table: left / right / left. */
const SLOTS = ["mr-12 -rotate-[1.5deg]", "ml-12 rotate-[1.5deg]", "mr-12 -rotate-1"];

/**
 * The two half-circle notches at the tear line (210px in, where the 16:9 banner ends), cut out with a mask so
 * the page background shows through them whatever it is — painted circles only work on a flat color.
 */
const NOTCH = "radial-gradient(circle at 210px 0, transparent 8px, #000 8.5px), radial-gradient(circle at 210px 100%, transparent 8px, #000 8.5px)";
const HERO_TICKET_NOTCHES = { WebkitMaskImage: NOTCH, WebkitMaskComposite: "source-in", maskImage: NOTCH, maskComposite: "intersect" } as const;

/** One upcoming event as a landscape ticket: the banner on the left, a perforation, and the date + title stub on the right. */
function HeroTicket({ event, slot }: { event: EventItem; slot: number }) {
  const { day, month } = formatDayMonth(event.startTime);
  return (
    <Link
      to={`/events/${event.id}`}
      style={HERO_TICKET_NOTCHES}
      className={`group flex h-[118px] overflow-hidden rounded-2xl bg-white text-ink-900 shadow-xl shadow-brand-900/15 ring-1 ring-white transition-transform duration-300 hover:-translate-y-1 hover:rotate-0 motion-reduce:transition-none ${SLOTS[slot] ?? ""}`}
    >
      <img src={event.bannerUrl || event.posterUrl!} alt="" className="h-full w-[210px] shrink-0 object-cover" />
      {/* perforation: a dashed line; the notches at its ends are cut by HERO_TICKET_NOTCHES */}
      <div aria-hidden className="relative w-0">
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
