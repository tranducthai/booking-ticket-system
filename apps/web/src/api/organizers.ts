import { api } from "./client";
import type { OrganizerEvents, Paginated, PublicOrganizer } from "./types";

/** Public — the buyers' organizer page: profile from user-service, events from event-service. */
export const organizersApi = {
  /** The directory: verified organizers A→Z, with their description. */
  list: (params: { page?: number; limit?: number; q?: string } = {}) =>
    api.get<Paginated<PublicOrganizer>>("/user/organizers", { params }).then((r) => r.data),
  getById: (id: string) => api.get<PublicOrganizer>(`/user/organizers/${id}`).then((r) => r.data),
  events: (id: string) => api.get<OrganizerEvents>(`/event/organizers/${id}/events`).then((r) => r.data),
};
