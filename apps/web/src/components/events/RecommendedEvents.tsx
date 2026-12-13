import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../../api/events";
import { tr } from "../../i18n";
import { EventTile } from "./EventTile";

/**
 * "Có thể bạn cũng thích" under an event page — event-service's hybrid
 * recommender (content TF-IDF + co-favorites, see recommendations/recommender.ts).
 * Renders nothing when there's nothing to suggest.
 */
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
          <EventTile key={e.id} event={{ ...e, place: e.city, note: e.reason }} />
        ))}
      </div>
    </section>
  );
}
