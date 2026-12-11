import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { artistsApi } from "../api/artists";
import type { ArtistDetail, EventItem } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { SocialLinks } from "../components/artists/SocialLinks";
import { MembershipOffer } from "../components/artists/MembershipOffer";
import { EmptyState } from "../components/ui/EmptyState";
import { PageSpinner } from "../components/ui/Spinner";
import { formatDateTime } from "../lib/format";
import { tr } from "../i18n";

type Tab = "home" | "schedule" | "memberships";
type When = "upcoming" | "past";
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
          {tab === "schedule" && <ScheduleTab artist={artist} when={when} setWhen={setWhen} />}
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
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">{tr("Sự kiện sắp diễn ra")}</h2>
            {artist.upcomingEvents.length > 3 && (
              <button onClick={() => openSchedule("upcoming")} className="text-sm font-semibold text-brand-600 hover:underline">
                {tr("Xem tất cả")}
              </button>
            )}
          </div>
          <div className="mt-3">
            {artist.upcomingEvents.length === 0 ? (
              <p className="py-4 text-sm text-ink-500">{tr("Chưa có lịch diễn mới.")}</p>
            ) : (
              <div className="divide-y divide-ink-100">
                {artist.upcomingEvents.slice(0, 3).map((e) => (
                  <ScheduleRow key={e.id} event={e} />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">{tr("Sự kiện đã diễn ra")}</h2>
            {artist.pastEvents.length > 3 && (
              <button onClick={() => openSchedule("past")} className="text-sm font-semibold text-brand-600 hover:underline">
                {tr("Xem tất cả")}
              </button>
            )}
          </div>
          <div className="mt-3">
            {artist.pastEvents.length === 0 ? (
              <p className="py-4 text-sm text-ink-500">{tr("Chưa có sự kiện đã diễn ra.")}</p>
            ) : (
              <div className="divide-y divide-ink-100">
                {artist.pastEvents.slice(0, 3).map((e) => (
                  <ScheduleRow key={e.id} event={e} past />
                ))}
              </div>
            )}
          </div>
        </section>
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

function ScheduleTab({ artist, when, setWhen }: { artist: ArtistDetail; when: When; setWhen: (w: When) => void }) {
  const list = when === "upcoming" ? artist.upcomingEvents : artist.pastEvents;
  return (
    <div>
      <div className="flex justify-center gap-8">
        {(["upcoming", "past"] as const).map((w) => (
          <button
            key={w}
            onClick={() => setWhen(w)}
            className={`border-b-2 pb-1.5 text-sm font-bold ${when === w ? "border-brand-500 text-ink-900" : "border-transparent text-ink-400 hover:text-ink-700"}`}
          >
            {w === "upcoming" ? tr("Sắp diễn ra ({{length}})", { length: artist.upcomingEvents.length }) : tr("Đã diễn ra ({{length}})", { length: artist.pastEvents.length })}
          </button>
        ))}
      </div>
      <div className="card mt-5 divide-y divide-ink-100 px-5">
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-ink-500">{when === "upcoming" ? tr("Chưa có lịch diễn sắp tới.") : tr("Chưa có sự kiện đã diễn ra.")}</p>
        ) : (
          list.map((e) => <ScheduleRow key={e.id} event={e} past={when === "past"} />)
        )}
      </div>
    </div>
  );
}

function ScheduleRow({ event: e, past }: { event: EventItem; past?: boolean }) {
  const image = e.posterUrl || e.bannerUrl;
  return (
    <div className="flex items-center gap-4 py-4">
      {image && (
        <Link to={`/events/${e.id}`} className="shrink-0">
          <img src={image} alt={e.title} className={`h-20 w-16 rounded-xl object-cover ${past ? "opacity-60 grayscale" : ""}`} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <Link to={`/events/${e.id}`} className="line-clamp-2 font-bold text-ink-900 hover:text-brand-600">
          {e.title}
        </Link>
        <p className="mt-0.5 text-sm text-ink-500">
          {formatDateTime(e.startTime)} · {e.venueName}
          {e.province ? `, ${e.province.replace(/^(Thành phố|Tỉnh) /, "")}` : ""}
        </p>
      </div>
      {past ? (
        <span className="shrink-0 text-xs font-semibold text-ink-400">{tr("Đã diễn ra")}</span>
      ) : (
        <Link to={`/events/${e.id}`} className="btn-primary shrink-0 px-4 py-2 text-sm">
          {tr("Mua vé")}
        </Link>
      )}
    </div>
  );
}
