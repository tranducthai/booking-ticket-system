import { api } from "./client";
import type { OrganizerEvents, PublicOrganizer } from "./types";

/** Public — the buyers' organizer page: profile from user-service, events from event-service. */
export const organizersApi = {
  getById: (id: string) => api.get<PublicOrganizer>(`/user/organizers/${id}`).then((r) => r.data),
  events: (id: string) => api.get<OrganizerEvents>(`/event/organizers/${id}/events`).then((r) => r.data),
};
