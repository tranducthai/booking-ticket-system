import type { EventItem, TicketType } from "../api/types";

export type SaleDates = Pick<EventItem, "salesStartTime" | "salesEndTime" | "endTime">;

export interface TierSale {
  /** "presale": not open to everyone yet, but already for this member. */
  state: "notYet" | "presale" | "open" | "ended";
  opensAt: Date | null;
  /** The end the organizer set (null: sells until the event is over). */
  closesAt: Date | null;
}

/**
 * When one ticket category sells — the same rule event-service enforces at purchase (memberships/purchase-window.ts):
 * the category's own window wins over the event's, and a member's presale moves the opening earlier.
 */
export function tierSale(tier: Pick<TicketType, "salesStart" | "salesEnd">, event: SaleDates, presaleHours = 0, now = Date.now()): TierSale {
  const start = tier.salesStart ?? event.salesStartTime;
  const end = tier.salesEnd ?? event.salesEndTime;
  const opensAt = start ? new Date(start) : null;
  const closesAt = end ? new Date(end) : null;
  const closed = now >= new Date(end ?? event.endTime).getTime();
  let state: TierSale["state"] = "open";
  if (closed) state = "ended";
  else if (opensAt && now < opensAt.getTime()) {
    state = presaleHours > 0 && now >= opensAt.getTime() - presaleHours * 3_600_000 ? "presale" : "notYet";
  }
  return { state, opensAt, closesAt };
}

export const isBuyable = (sale: TierSale) => sale.state === "open" || sale.state === "presale";
