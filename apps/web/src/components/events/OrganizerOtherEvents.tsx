import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { organizersApi } from "../../api/organizers";
import { tr } from "../../i18n";
import { EventTile } from "./EventTile";

const SHOWN = 3;

const brand = (name: string | null | undefined) => (name ?? "").trim().toLocaleLowerCase("vi");

/**
 * The event page's "Ban tổ chức" section: one row of the organizer's other upcoming events, with a link to their full
 * page. One account can run events under several brands (Event.organizerName), so only events shown under the same
 * brand as this one are listed — a "Riot Games" event doesn't suggest the account's cooking workshops.
 */
export function OrganizerOtherEvents({ organizerId, organizerName, eventId }: { organizerId: string; organizerName: string | null; eventId: string }) {
  const { data } = useQuery({ queryKey: ["organizer", organizerId, "events"], queryFn: () => organizersApi.events(organizerId) });
  const others = (data?.upcomingEvents ?? []).filter((e) => e.id !== eventId && (!organizerName || brand(e.organizerName) === brand(organizerName)));
  if (others.length === 0) return null;

  return (
    <div className="mt-6 border-t border-ink-100 pt-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-ink-900">{tr("Sự kiện khác của ban tổ chức")}</h3>
        <Link to={`/organizers/${organizerId}?tab=schedule`} className="text-sm font-semibold text-brand-600 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-5 sm:grid-cols-3">
        {others.slice(0, SHOWN).map((e) => (
          <EventTile key={e.id} event={{ ...e, place: e.province?.replace(/^(Thành phố|Tỉnh) /, "") ?? null }} />
        ))}
      </div>
    </div>
  );
}
