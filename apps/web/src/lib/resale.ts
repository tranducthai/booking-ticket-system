import type { EventItem } from "../api/types";

/** Resale closes this long before the event starts — same rule booking-service enforces (resale.service.ts). */
const CLOSE_BEFORE_START_MS = 60 * 60 * 1000;

/** True once tickets of this event can no longer be listed or bought as resale (it is about to start, running or over). */
export function resaleClosed(event: Pick<EventItem, "startTime">): boolean {
  return new Date(event.startTime).getTime() - Date.now() < CLOSE_BEFORE_START_MS;
}
