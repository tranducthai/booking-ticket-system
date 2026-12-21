import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { ORGANIZATION_URL } from "../../lib/area";
import { formatDayMonth } from "../../lib/format";
import { tr } from "../../i18n";
import { RowArrow } from "../ui/ScrollRow";
import { useAutoAdvance } from "../../hooks/useAutoAdvance";

/** id of the homepage section "Khám phá sự kiện" scrolls to (pages/HomePage.tsx). */
export const HOME_EVENTS_ANCHOR = "upcoming-events";

/**
 * Homepage hero, a frosted card with two slides moved by the side arrows (desktop) or the dots:
 *  1. buyers — one message on the left (searching is the header's job) and the next three real events as landscape
 *     paper tickets stacked on the right (hidden on phones);
 *  2. organizers — what selling on EventPass involves, as three numbered ticket stubs, and the sign-up button.
 * Moves on by itself every 5 s, except while the pointer or focus is on it (useAutoAdvance).
 */
export function HomeHero({ events = [] }: { events?: EventItem[]; artistCount?: number }) {
  const { role } = useAuth();
  const isOrganizer = role === "ORGANIZER" || role === "ADMIN";
  // Already an organizer/admin: straight to the event form instead of signing up again.
  const createHref = isOrganizer ? "/organization/events/new" : `${ORGANIZATION_URL}/register`;
  const [slide, setSlide] = useState(0);
  const SLIDES = 2;
  const go = (by: number) => setSlide((s) => (s + by + SLIDES) % SLIDES);
  // Moves on to the next slide every 5 s (paused while hovered or focused, in a background tab, with reduced motion);
  // a manual move restarts the 5 s.
  const autoplay = useAutoAdvance(() => go(1), { resetKey: slide });

  const fanned = events.filter((e) => e.bannerUrl || e.posterUrl).slice(0, 3);

  return (
    // A frosted card on the mint background, so the hero reads as its own block above the category chips.
    <section className="container-page pt-6 text-ink-900" aria-roledescription="carousel" aria-label={tr("Giới thiệu EventPass")}>
      <div className="relative overflow-hidden rounded-[28px] bg-white/45 shadow-[0_20px_60px_-30px_rgba(9,58,53,.35)] ring-1 ring-white/80 backdrop-blur-md" {...autoplay}>
        {/* two soft lights inside the card */}
        <div aria-hidden className="pointer-events-none absolute -top-40 left-[55%] h-[520px] w-[520px] rounded-full bg-white/50 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -top-56 right-[-8%] h-[420px] w-[420px] rounded-full bg-brand-200/40 blur-3xl" />

        <div className="relative flex transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${slide * 100}%)` }}>
          <Slide active={slide === 0} label={tr("Dành cho người mua vé")}>
            <div className={`grid items-center gap-12 px-6 pb-14 pt-12 sm:px-16 sm:pt-14 lg:min-h-[460px] ${fanned.length ? "lg:grid-cols-[1fr_minmax(0,520px)]" : ""}`}>
              <div className="max-w-xl">
                <h1 className="text-[2.1rem] font-extrabold leading-[1.12] !text-ink-900 sm:text-5xl sm:leading-[1.08]">
                  {tr("Tìm sự kiện, mua vé điện tử trong vài phút")}
                </h1>
                <p className="mt-4 max-w-md text-base leading-relaxed text-ink-600">
                  {tr("Hòa nhạc, sân khấu, thể thao và workshop trên khắp Việt Nam. Vé có mã QR, lưu ngay trong tài khoản của bạn.")}
                </p>

                <p className="mt-8 text-sm text-ink-500">
                  {tr("Bạn tổ chức sự kiện?")}{" "}
                  <button type="button" onClick={() => setSlide(1)} className="font-semibold text-brand-700 underline-offset-4 hover:underline">
                    {tr("Tạo sự kiện và bán vé")}
                  </button>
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
          </Slide>

          <Slide active={slide === 1} label={tr("Dành cho nhà tổ chức")}>
            <div className="grid items-center gap-12 px-6 pb-14 pt-12 sm:px-16 sm:pt-14 lg:min-h-[460px] lg:grid-cols-[1fr_minmax(0,520px)]">
              <div className="max-w-xl">
                <p className="text-sm font-bold text-brand-700">{tr("Dành cho nhà tổ chức")}</p>
                <h2 className="mt-2 text-[2.1rem] font-extrabold leading-[1.12] !text-ink-900 sm:text-5xl sm:leading-[1.08]">
                  {tr("Bán vé cho sự kiện của bạn trên EventPass")}
                </h2>
                <p className="mt-4 max-w-md text-base leading-relaxed text-ink-600">
                  {tr("Mở bán, nhận thanh toán và soát vé ở cùng một nơi. Đăng ký tài khoản nhà tổ chức để tạo sự kiện đầu tiên.")}
                </p>
                <a
                  href={isOrganizer ? ORGANIZATION_URL : createHref}
                  className="mt-8 inline-flex items-center rounded-xl bg-brand-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2"
                >
                  {isOrganizer ? tr("Vào kênh tổ chức") : tr("Đăng ký làm nhà tổ chức")}
                </a>
              </div>

              <ol className="hidden flex-col gap-4 lg:flex">
                {ORGANIZER_STEPS.map((step, i) => (
                  <StepTicket key={step.title} n={i + 1} title={tr(step.title)} text={tr(step.text)} slot={i} />
                ))}
              </ol>
            </div>
          </Slide>
        </div>

        <RowArrow side="left" edge="left-4" onClick={() => go(-1)} label={tr("Trang trước")} />
        <RowArrow side="right" edge="right-4" onClick={() => go(1)} label={tr("Trang sau")} />

        <div className="absolute inset-x-0 bottom-5 flex justify-center gap-1.5">
          {Array.from({ length: SLIDES }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={i === 0 ? tr("Dành cho người mua vé") : tr("Dành cho nhà tổ chức")}
              aria-current={slide === i}
              className={`h-1.5 rounded-full transition-all ${slide === i ? "w-6 bg-night-900" : "w-3 bg-ink-300 hover:bg-ink-400"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/** One slide: full width of the card; the one not shown is out of the tab order and hidden from screen readers. */
function Slide({ active, label, children }: { active: boolean; label: string; children: ReactNode }) {
  return (
    <div
      className="w-full shrink-0"
      role="group"
      aria-roledescription="slide"
      aria-label={label}
      aria-hidden={!active}
      // React 18 doesn't type `inert` yet; it keeps the hidden slide's links out of the tab order.
      {...(active ? {} : ({ inert: "" } as Record<string, string>))}
    >
      {children}
    </div>
  );
}

/** What an organizer runs from their channel (the organization site's own sections), one ticket each. */
const ORGANIZER_STEPS = [
  { title: "Tạo và quản lý sự kiện", text: "Thêm hạng vé hoặc sơ đồ chỗ ngồi, mở bán và theo dõi vé bán, doanh thu, check-in." },
  { title: "Quản lý nghệ sĩ", text: "Trang riêng cho từng nghệ sĩ: đội hình biểu diễn, bài đăng và người theo dõi." },
  { title: "Quản lý thẻ hội viên", text: "Thẻ hội viên của nghệ sĩ cho fan giảm giá vé và mua trước khi mở bán." },
] as const;

/** Same paper-ticket shape as HeroTicket: a numbered stub on the left instead of a banner. */
function StepTicket({ n, title, text, slot }: { n: number; title: string; text: string; slot: number }) {
  return (
    <li
      style={notches(120)}
      className={`flex h-[118px] overflow-hidden rounded-2xl bg-white text-ink-900 shadow-xl shadow-brand-900/15 ring-1 ring-white ${SLOTS[slot] ?? ""}`}
    >
      <div className="flex w-[120px] shrink-0 items-center justify-center bg-brand-700 text-5xl font-extrabold tabular-nums text-white">{n}</div>
      <div aria-hidden className="relative w-0">
        <span className="absolute inset-y-3 left-0 border-l border-dashed border-ink-200" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-5">
        <p className="text-[15px] font-extrabold">{title}</p>
        <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink-500">{text}</p>
      </div>
    </li>
  );
}

/** A light stagger so the three tickets read as a stack of tickets, not a table: left / right / left. */
const SLOTS = ["mr-12 -rotate-[1.5deg]", "ml-12 rotate-[1.5deg]", "mr-12 -rotate-1"];

/**
 * The two half-circle notches at the tear line (x px in: 210 where the 16:9 banner ends), cut out with a mask so
 * the page background shows through them whatever it is — painted circles only work on a flat color.
 */
function notches(x: number) {
  const mask = `radial-gradient(circle at ${x}px 0, transparent 8px, #000 8.5px), radial-gradient(circle at ${x}px 100%, transparent 8px, #000 8.5px)`;
  return { WebkitMaskImage: mask, WebkitMaskComposite: "source-in", maskImage: mask, maskComposite: "intersect" } as const;
}
const HERO_TICKET_NOTCHES = notches(210);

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
