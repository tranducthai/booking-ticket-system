import { useQuery } from "@tanstack/react-query";
import { eventsApi, type RecommendationReason } from "../../api/events";
import { tr } from "../../i18n";
import { EventTile } from "./EventTile";

/**
 * "Có thể bạn cũng thích" under an event page — event-service's hybrid
 * recommender (shared artist/category, text TF-IDF, co-favorites, then MMR — see recommendations/recommender.ts).
 * Renders nothing when there's nothing to suggest.
 */
function reasonText(reason: RecommendationReason | null): string | null {
  switch (reason?.code) {
    case "artist":
      return tr("Cùng nghệ sĩ {{artist}}", { artist: reason.artist });
    case "collab":
      return tr("Người thích sự kiện này cũng thích");
    case "category":
      return tr("Cùng thể loại {{category}}", { category: tr(reason.category) });
    case "city":
      return tr("Cùng thành phố");
    default:
      return null;
  }
}

export function RecommendedEvents({ eventId }: { eventId: string }) {
  const { data } = useQuery({
    queryKey: ["recommendations", eventId],
    queryFn: () => eventsApi.recommendations(eventId, 8),
    staleTime: 5 * 60_000,
  });
  if (!data || data.length === 0) return null;

  return (
    <section className="container-page pb-16">
      <h2 className="text-center text-xl">{tr("Có thể bạn cũng thích")}</h2>
      <div className="mt-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
        {data.map((e) => (
          <EventTile key={e.id} event={{ ...e, place: e.city, note: reasonText(e.reason) }} />
        ))}
      </div>
    </section>
  );
}
