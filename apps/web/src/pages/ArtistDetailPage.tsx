import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { artistsApi } from "../api/artists";
import type { ArtistDetail } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { SocialLinks } from "../components/artists/SocialLinks";
import { MembershipOffer } from "../components/artists/MembershipOffer";
import { EventPreviewCard, EventSchedule, type When } from "../components/events/EventSchedule";
import { EmptyState } from "../components/ui/EmptyState";
import { PageSpinner } from "../components/ui/Spinner";
import { tr } from "../i18n";

type Tab = "home" | "schedule" | "memberships";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "home", label: "Trang chủ" },
  { value: "schedule", label: "Lịch diễn" },
  { value: "memberships", label: "Thẻ thành viên" },
];

/** An artist's page, Ticketbox Stars style: cover + profile, then Trang chủ / Lịch diễn / Thẻ thành viên. */
export function ArtistDetailPage() {
  const { id = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const tab = (TABS.find((t) => t.value === search.get("tab"))?.value ?? "home") as Tab;
  const setTab = (t: Tab) => setSearch(t === "home" ? {} : { tab: t }, { replace: true });
  const [when, setWhen] = useState<When>("upcoming");
  const openSchedule = (w: When) => {
    setWhen(w);
    setTab("schedule");
  };
  const { data: artist, isLoading } = useQuery({ queryKey: ["artist", id], queryFn: () => artistsApi.getById(id) });

  if (isLoading || !artist) return <PageSpinner />;

  return (
    <div className="pb-12">
      <ArtistHeader artist={artist} />

      <div className="container-page max-w-5xl">
        <div className="mt-6 flex gap-1 overflow-x-auto border-b border-ink-100">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={`-mb-px shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold ${
                tab === t.value ? "border-brand-500 text-brand-600" : "border-transparent text-ink-500 hover:text-ink-800"
              }`}
            >
              {tr(t.label)}
            </button>
          ))}
        </div>

        <div className="mt-6">
          {tab === "home" && <HomeTab artist={artist} goTo={setTab} openSchedule={openSchedule} />}
          {tab === "schedule" && <EventSchedule upcoming={artist.upcomingEvents} past={artist.pastEvents} when={when} setWhen={setWhen} />}
          {tab === "memberships" &&
            (artist.membershipPlan ? <MembershipOffer artist={artist} /> : <EmptyState title={tr("Nghệ sĩ chưa mở thẻ thành viên")} />)}
        </div>
      </div>
    </div>
  );
}

function ArtistHeader({ artist }: { artist: ArtistDetail }) {
  const { isAuthenticated } = useAuth();
  const { data: viewer } = useQuery({ queryKey: ["artist", artist.id, "viewer", isAuthenticated], queryFn: () => artistsApi.viewer(artist.id) });

  return (
    <div>
      {/* Same as the event banner: the whole cover is shown (object-contain, nothing cropped); a blurred copy fills the sides. */}
      <div className="relative h-64 w-full overflow-hidden bg-gradient-to-br from-ink-900 via-brand-900 to-brand-600 sm:h-96">
        {artist.coverUrl ? (
          <>
            <img src={artist.coverUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
            <img src={artist.coverUrl} alt={artist.name} className="relative h-full w-full object-contain" />
          </>
        ) : (
          artist.avatarUrl && <img src={artist.avatarUrl} alt="" aria-hidden className="h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
        )}
      </div>
      {/* `relative` so the profile row paints above the (positioned) cover it overlaps. */}
      <div className="container-page relative max-w-5xl">
        <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end">
          {artist.avatarUrl ? (
            <img src={artist.avatarUrl} alt={artist.name} className="h-28 w-28 rounded-full border-4 border-white object-cover shadow sm:h-32 sm:w-32" />
          ) : (
            <span className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-ink-800 text-4xl font-bold text-white shadow sm:h-32 sm:w-32">
              {artist.name[0]?.toUpperCase()}
            </span>
          )}
          <div className="flex-1 sm:pb-2">
            <div className="flex items-center gap-2">
              <h1 className="text-3xl">{artist.name}</h1>
            </div>
            <p className="mt-1 text-sm text-ink-500">
              <strong className="text-ink-800">{artist.upcomingEvents.length}</strong>{" "}{tr("sự kiện sắp diễn ra")}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:pb-2">
            {artist.membershipPlan?.isActive && !viewer?.isMember && (
              <Link to="?tab=memberships" className="btn-ghost text-brand-600">
                {tr("Thẻ thành viên")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function AboutCard({ artist }: { artist: ArtistDetail }) {
  return (
    <section className="card p-5">
      <h2 className="text-lg">{tr("Giới thiệu")}</h2>
      <p className="mt-2 whitespace-pre-line text-sm text-ink-600">{artist.bio || tr("Nghệ sĩ chưa cập nhật giới thiệu.")}</p>
      <SocialLinks links={artist.socialLinks} className="mt-3" />
    </section>
  );
}

function HomeTab({ artist, goTo, openSchedule }: { artist: ArtistDetail; goTo: (t: Tab) => void; openSchedule: (w: When) => void }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <EventPreviewCard events={artist.upcomingEvents} onSeeAll={() => openSchedule("upcoming")} />
        <EventPreviewCard events={artist.pastEvents} past onSeeAll={() => openSchedule("past")} />
      </div>

      <aside className="space-y-6">
        <AboutCard artist={artist} />
        {artist.membershipPlan?.isActive && (
          <section className="card p-5">
            <h2 className="text-lg">{tr("Thẻ thành viên")}</h2>
            <p className="mt-2 text-sm text-ink-600">{artist.membershipPlan.name}</p>
            <ul className="mt-2 space-y-1 text-sm text-ink-600">
              {artist.membershipPlan.discountPercent > 0 && <li>{tr("✓ Giảm")}{" "}{artist.membershipPlan.discountPercent}{tr("% giá vé")}</li>}
              {artist.membershipPlan.presaleHours > 0 && <li>{tr("✓ Mua vé sớm")}{" "}{artist.membershipPlan.presaleHours}{" "}{tr("giờ")}</li>}
            </ul>
            <button onClick={() => goTo("memberships")} className="btn-primary mt-4 w-full">
              {tr("Xem thẻ thành viên")}
            </button>
          </section>
        )}
      </aside>
    </div>
  );
}
