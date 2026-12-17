/**
 * Tickets a signed-out buyer had picked when "Mua vé" sent them to sign in — put back on the event page when they
 * return (EventDetailPage), so signing in doesn't mean choosing again. localStorage for an hour, like lib/returnTo.ts
 * (sign-up may confirm the email in another tab); read once.
 */
const KEY = (eventId: string) => `ticketbox.ticketDraft.${eventId}`;
const TTL_MS = 60 * 60 * 1000;

export interface TicketDraft {
  quantities: Record<string, number>;
  seatIds: string[];
}

export function saveTicketDraft(eventId: string, draft: TicketDraft) {
  try {
    localStorage.setItem(KEY(eventId), JSON.stringify({ ...draft, at: Date.now() }));
  } catch {
    // storage unavailable: they just pick again
  }
}

export function takeTicketDraft(eventId: string): TicketDraft | null {
  try {
    const raw = localStorage.getItem(KEY(eventId));
    localStorage.removeItem(KEY(eventId));
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<TicketDraft> & { at?: number };
    if (typeof d.at !== "number" || Date.now() - d.at > TTL_MS) return null;
    const quantities = Object.fromEntries(
      Object.entries(d.quantities ?? {}).filter(([, q]) => Number.isInteger(q) && (q as number) > 0),
    ) as Record<string, number>;
    return { quantities, seatIds: Array.isArray(d.seatIds) ? d.seatIds.filter((s): s is string => typeof s === "string") : [] };
  } catch {
    return null;
  }
}
