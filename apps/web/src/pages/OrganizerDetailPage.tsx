import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { organizersApi } from "../api/organizers";
import type { OrganizerEvents, PublicOrganizer } from "../api/types";
import { EventPreviewCard, EventSchedule, type When } from "../components/events/EventSchedule";
import { Badge } from "../components/ui/Badge";
import { EmptyState } from "../components/ui/EmptyState";
import { RichText } from "../components/ui/RichText";
import { PageSpinner } from "../components/ui/Spinner";
import { tr } from "../i18n";

type Tab = "home" | "schedule";
const TABS: Array<{ value: Tab; label: string }> = [
  { value: "home", label: "Trang chủ" },
  { value: "schedule", label: "Sự kiện" },
];

/** An organizer's page — same layout as the artist page (cover + profile, Trang chủ / Sự kiện), without the membership card. */
export function OrganizerDetailPage() {
  const { id = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const tab = (TABS.find((t) => t.value === search.get("tab"))?.value ?? "home") as Tab;
  const setTab = (t: Tab) => setSearch(t === "home" ? {} : { tab: t }, { replace: true });
  const [when, setWhen] = useState<When>("upcoming");
  const openSchedule = (w: When) => {
    setWhen(w);
    setTab("schedule");
  };
  const organizer = useQuery({ queryKey: ["organizer", id], queryFn: () => organizersApi.getById(id), retry: false });
  const events = useQuery({ queryKey: ["organizer", id, "events"], queryFn: () => organizersApi.events(id) });

  if (organizer.isError || events.isError) return <EmptyState title={tr("Không tìm thấy ban tổ chức")} />;
  if (!organizer.data || !events.data) return <PageSpinner />;

  return (
    <div className="pb-12">
      <OrganizerHeader organizer={organizer.data} events={events.data} />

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
          {tab === "home" && (
            <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
              <div className="space-y-6">
                <EventPreviewCard events={events.data.upcomingEvents} onSeeAll={() => openSchedule("upcoming")} />
                <EventPreviewCard events={events.data.pastEvents} past onSeeAll={() => openSchedule("past")} />
              </div>
              <aside className="space-y-6">
                <section className="card p-5">
                  <h2 className="text-lg">{tr("Giới thiệu")}</h2>
                  {organizer.data.organizerDescription ? (
                    <RichText text={organizer.data.organizerDescription} className="mt-2" />
                  ) : (
                    <p className="mt-2 text-sm text-ink-600">{tr("Ban tổ chức chưa cập nhật giới thiệu.")}</p>
                  )}
                </section>
              </aside>
            </div>
          )}
          {tab === "schedule" && <EventSchedule upcoming={events.data.upcomingEvents} past={events.data.pastEvents} when={when} setWhen={setWhen} />}
        </div>
      </div>
    </div>
  );
}

function OrganizerHeader({ organizer, events }: { organizer: PublicOrganizer; events: OrganizerEvents }) {
  return (
    <div>
      {/* No cover photo for an organizer: the artist page's fallback — a blurred copy of the logo over the brand gradient. */}
      <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-ink-900 via-brand-900 to-brand-600 sm:h-64">
        {organizer.avatarUrl && <img src={organizer.avatarUrl} alt="" aria-hidden className="h-full w-full scale-110 object-cover opacity-40 blur-2xl" />}
      </div>
      {/* `relative` so the profile row paints above the (positioned) cover it overlaps. */}
      <div className="container-page relative max-w-5xl">
        <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end">
          {organizer.avatarUrl ? (
            <img src={organizer.avatarUrl} alt={organizer.fullName} className="h-28 w-28 rounded-full border-4 border-white bg-white object-cover shadow sm:h-32 sm:w-32" />
          ) : (
            <span className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-white bg-ink-800 text-4xl font-bold text-white shadow sm:h-32 sm:w-32">
              {organizer.fullName[0]?.toUpperCase()}
            </span>
          )}
          <div className="flex-1 sm:pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl">{organizer.fullName}</h1>
              {organizer.isOrganizerVerified && <Badge tone="success">{tr("Đã xác minh")}</Badge>}
            </div>
            <p className="mt-1 text-sm text-ink-500">
              <strong className="text-ink-800">{events.upcomingEvents.length}</strong>{" "}{tr("sự kiện sắp diễn ra")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
