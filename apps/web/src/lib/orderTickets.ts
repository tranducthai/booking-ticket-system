import type { EventItem, OrderItem, SeatMapLayout } from "../api/types";
import { tr } from "../i18n";

/**
 * What one order item (= one ticket) is: "Hạng A · Ghế C12" for a seat (its real zone and number, from the seat-map
 * layout), the ticket type's name for General Admission.
 */
export function orderItemLabel(item: Pick<OrderItem, "seatId" | "ticketTypeId">, event: EventItem | undefined, layout?: SeatMapLayout): string {
  if (item.seatId) {
    for (const zone of layout?.zones ?? []) {
      const seat = zone.seats.find((s) => s.id === item.seatId);
      if (seat) return tr("{{name}} · Ghế {{row}}{{number}}", { name: zone.name, row: seat.row, number: seat.number });
    }
    return tr("Ghế ngồi");
  }
  return event?.ticketTypes?.find((t) => t.id === item.ticketTypeId)?.name ?? tr("Vé");
}
