import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { organizersApi } from "../../api/organizers";
import { tr } from "../../i18n";
import { ScheduleRow } from "./EventSchedule";

const SHOWN = 3;

/** The event page's "Ban tổ chức" section: the organizer's other upcoming events, with a link to their full page. */
export function OrganizerOtherEvents({ organizerId, eventId }: { organizerId: string; eventId: string }) {
  const { data } = useQuery({ queryKey: ["organizer", organizerId, "events"], queryFn: () => organizersApi.events(organizerId) });
  const others = (data?.upcomingEvents ?? []).filter((e) => e.id !== eventId);
  if (others.length === 0) return null;

  return (
    <div className="mt-6 border-t border-ink-100 pt-5">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-ink-900">{tr("Sự kiện khác của ban tổ chức")}</h3>
        <Link to={`/organizers/${organizerId}?tab=schedule`} className="text-sm font-semibold text-brand-600 hover:underline">
          {tr("Xem tất cả")}
        </Link>
      </div>
      <div className="mt-1 divide-y divide-ink-100">
        {others.slice(0, SHOWN).map((e) => (
          <ScheduleRow key={e.id} event={e} />
        ))}
      </div>
    </div>
  );
}
