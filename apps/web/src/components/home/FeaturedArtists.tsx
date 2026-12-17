import { Link } from "react-router-dom";
import type { FeaturedArtist } from "../../api/types";
import { formatDayMonth } from "../../lib/format";
import { tr } from "../../i18n";
import { SectionTitle } from "../ui/SectionTitle";
import { ScrollRow } from "../ui/ScrollRow";

/** The artist's next show with tickets left, as "Diễn 20 Thg 12". */
function nextShow(iso: string) {
  const { day, month } = formatDayMonth(iso);
  return tr("Diễn {{date}}", { date: `${day} ${month}` });
}

/** "Nghệ sĩ nổi bật" (artists with a show you can still buy, soonest first; then the most followed) — Ticketmaster calls these "Attractions" and gives each its own page listing upcoming shows (see ArtistDetailPage); this carousel is the homepage discovery entry point into that. */
export function FeaturedArtists({ artists }: { artists: FeaturedArtist[] }) {
  if (artists.length === 0) return null;

  return (
    <section className="container-page py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <SectionTitle>{tr("Nghệ sĩ nổi bật")}</SectionTitle>
        <Link to="/artists" className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      {/* Arrows on the middle of the avatars (80px on desktop). */}
      <ScrollRow className="gap-5" arrowTop="top-10">
        {artists.map((a) => (
          <Link key={a.id} to={`/artists/${a.id}`} className="flex w-20 shrink-0 flex-col items-center gap-2 text-center sm:w-24">
            <div className="relative">
              {a.avatarUrl ? (
                <img src={a.avatarUrl} alt={a.name} className="h-16 w-16 rounded-full object-cover ring-2 ring-white shadow-card sm:h-20 sm:w-20" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ink-800 text-xl font-bold text-white ring-2 ring-white shadow-card sm:h-20 sm:w-20">
                  {a.name[0]?.toUpperCase()}
                </div>
              )}
            </div>
            <p className="line-clamp-2 text-xs font-semibold text-ink-800">{a.name}</p>
            {a.nextShowAt && <p className="-mt-1.5 text-[11px] font-semibold text-brand-600">{nextShow(a.nextShowAt)}</p>}
          </Link>
        ))}
      </ScrollRow>
    </section>
  );
}
