import { Link } from "react-router-dom";
import type { PublicOrganizer } from "../../api/types";
import { tr } from "../../i18n";
import { SectionTitle } from "../ui/SectionTitle";
import { ScrollRow } from "../ui/ScrollRow";

/** "Nhà tổ chức" — the last homepage section, same avatar strip as FeaturedArtists; "Xem tất cả" opens the directory. */
export function FeaturedOrganizers({ organizers }: { organizers: PublicOrganizer[] }) {
  if (organizers.length === 0) return null;

  return (
    <section className="container-page py-8">
      <div className="mb-5 flex items-end justify-between gap-4">
        <SectionTitle>{tr("Nhà tổ chức")}</SectionTitle>
        <Link to="/organizers" className="text-sm font-semibold text-brand-600 underline-offset-4 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      {/* Arrows on the middle of the avatars (80px on desktop). */}
      <ScrollRow className="gap-5" arrowTop="top-10">
        {organizers.map((o) => (
          <Link key={o.id} to={`/organizers/${o.id}`} className="flex w-20 shrink-0 flex-col items-center gap-2 text-center sm:w-24">
            {o.avatarUrl ? (
              <img src={o.avatarUrl} alt="" className="h-16 w-16 rounded-full object-cover ring-2 ring-white shadow-card sm:h-20 sm:w-20" />
            ) : (
              <div aria-hidden className="flex h-16 w-16 items-center justify-center rounded-full bg-ink-800 text-xl font-bold text-white ring-2 ring-white shadow-card sm:h-20 sm:w-20">
                {o.fullName[0]?.toUpperCase()}
              </div>
            )}
            <p className="line-clamp-2 text-xs font-semibold text-ink-800">{o.fullName}</p>
          </Link>
        ))}
      </ScrollRow>
    </section>
  );
}
