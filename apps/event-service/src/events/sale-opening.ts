/**
 * When an event's tickets first go on sale — what splits the home page's "Sắp mở bán" from "Mới mở bán".
 * A visible ticket category opens at its own salesStart, else at the event's salesStartTime; seats (and an event
 * with no category) follow the event's. With no date at all it has been on sale since the event was created.
 */
export interface SaleOpeningInput {
  createdAt: Date;
  salesStartTime: Date | null;
  ticketMode: string;
  ticketTypes: Array<{ salesStart: Date | null; isHidden: boolean }>;
}

export function saleOpensAt(event: SaleOpeningInput): Date {
  const visible = event.ticketTypes.filter((t) => !t.isHidden);
  const starts =
    event.ticketMode === "SEATMAP" || visible.length === 0 ? [event.salesStartTime] : visible.map((t) => t.salesStart ?? event.salesStartTime);
  // The earliest category decides: one category on sale makes the event "on sale".
  return new Date(Math.min(...starts.map((s) => (s ?? event.createdAt).getTime())));
}
