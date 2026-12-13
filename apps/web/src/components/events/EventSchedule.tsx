import { Link } from "react-router-dom";
import type { EventItem } from "../../api/types";
import { formatDateTime } from "../../lib/format";
import { tr } from "../../i18n";

export type When = "upcoming" | "past";

/** "Sắp diễn ra / Đã diễn ra" switch over a list of event rows — the schedule tab of the artist and organizer pages. */
export function EventSchedule({ upcoming, past, when, setWhen }: { upcoming: EventItem[]; past: EventItem[]; when: When; setWhen: (w: When) => void }) {
  const list = when === "upcoming" ? upcoming : past;
  return (
    <div>
      <div className="flex justify-center gap-8">
        {(["upcoming", "past"] as const).map((w) => (
          <button
            key={w}
            onClick={() => setWhen(w)}
            className={`border-b-2 pb-1.5 text-sm font-bold ${when === w ? "border-brand-500 text-ink-900" : "border-transparent text-ink-400 hover:text-ink-700"}`}
          >
            {w === "upcoming" ? tr("Sắp diễn ra ({{length}})", { length: upcoming.length }) : tr("Đã diễn ra ({{length}})", { length: past.length })}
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

/** First three upcoming or past events in a card, with "Xem tất cả" opening the full schedule tab. */
export function EventPreviewCard({ events, past, onSeeAll }: { events: EventItem[]; past?: boolean; onSeeAll: () => void }) {
  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg">{past ? tr("Sự kiện đã diễn ra") : tr("Sự kiện sắp diễn ra")}</h2>
        {events.length > 3 && (
          <button onClick={onSeeAll} className="text-sm font-semibold text-brand-600 hover:underline">
            {tr("Xem tất cả")}
          </button>
        )}
      </div>
      <div className="mt-3">
        {events.length === 0 ? (
          <p className="py-4 text-sm text-ink-500">{past ? tr("Chưa có sự kiện đã diễn ra.") : tr("Chưa có lịch diễn mới.")}</p>
        ) : (
          <div className="divide-y divide-ink-100">
            {events.slice(0, 3).map((e) => (
              <ScheduleRow key={e.id} event={e} past={past} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function ScheduleRow({ event: e, past }: { event: EventItem; past?: boolean }) {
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
