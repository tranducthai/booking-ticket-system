import { useQuery } from "@tanstack/react-query";
import { eventsApi } from "../api/events";
import type { Order } from "../api/types";

/** The event's seat-map layout, loaded only when the order has seats — it names each ticket's zone and seat. */
export function useOrderSeatLayout(order: Order | undefined) {
  const seated = !!order?.eventId && order.items.some((i) => i.seatId);
  return useQuery({
    queryKey: ["seat-map-layout", order?.eventId],
    queryFn: () => eventsApi.seatMap.getLayout(order!.eventId!),
    enabled: seated,
    staleTime: 5 * 60_000,
    retry: false,
  }).data;
}
