import { api } from "./client";
import type {
  EventMemberBenefits,
  Category,
  CursorPage,
  EventItem,
  EventPrivateInfo,
  EventStatus,
  Paginated,
  PromotionBadge,
  SeatMapLayout,
  SeatMapState,
  Showtime,
  TicketDeliveryMethod,
  TicketMode,
  TicketType,
  WaitingRoomStatus,
} from "./types";

export interface SearchEventsParams {
  categoryId?: string;
  location?: string;
  /** Province/city name as in lib/vnAdminUnits (e.g. "Thành phố Hà Nội"). */
  province?: string;
  /** Title, artists, organizer, venue, category and description; accents optional, small typos tolerated. */
  keyword?: string;
  /** With a keyword: "relevance" = best matches first, one page (search-as-you-type); default soonest first. */
  sort?: "date" | "relevance";
  minPrice?: number;
  maxPrice?: number;
  startDateFrom?: string;
  /** Only events that have not ended by this moment. */
  endDateFrom?: string;
  startDateTo?: string;
  cursor?: string;
  limit?: number;
}

/** event-service featured.ts: on sale now, ranked by tickets still available. */
export type FeaturedEvent = EventItem & { ticketsLeft: number; salesOpenAt: string };

export interface RecommendedEvent {
  id: string;
  title: string;
  bannerUrl: string | null;
  posterUrl?: string | null;
  startTime: string;
  endTime: string;
  venueName: string;
  city: string;
  category: Category | null;
  minPrice: number | null;
  promotion?: PromotionBadge | null;
  score: number;
  /** Why it was suggested — the strongest signal that applies, worded by the web app; null when none stands out. */
  reason: RecommendationReason | null;
}

export type RecommendationReason =
  | { code: "artist"; artist: string }
  | { code: "collab" }
  | { code: "category"; category: string }
  | { code: "city" };

/** An event row in a back-office list: the event plus tickets sold / available (event-service withSalesTotals). */
export type AdminEventRow = EventItem & { ticketsSold: number; ticketsTotal: number };

/** The descriptive fields of an event (event-service CreateEventDto/UpdateEventDto) — null clears minAge. */
export interface EventDetailsInput {
  description: string;
  organizerName: string;
  organizerLogoUrl: string;
  organizerDescription: string;
  terms: string;
  minAge: number | null;
  zoneMapUrl: string;
}

/** Optional per-tier settings (event-service CreateTicketTypeDto) — null clears maxPerOrder. */
export interface TicketTypeInput {
  deliveryMethod: TicketDeliveryMethod;
  description: string;
  minPerOrder: number;
  maxPerOrder: number | null;
  isHidden: boolean;
}

/** A hall as POST /event/events/:id/seat-map takes it (also what a template stores). */
export interface SeatMapPayload {
  canvas?: { rows: number; cols: number; stageLabel?: string };
  zones: Array<{
    name: string;
    price: number;
    color?: string;
    isGeneral?: boolean;
    capacity?: number;
    cells?: Array<{ r: number; c: number }>;
    rows?: number;
    seatsPerRow?: number;
  }>;
}

/** What a saved template holds: the hall's shape and zone types — never prices or capacities (those are set per event). */
export interface SeatMapTemplateData {
  canvas: { rows: number; cols: number; stageLabel?: string };
  zones: Array<{ name: string; color?: string; isGeneral?: boolean; cells: Array<{ r: number; c: number }> }>;
}

export interface SeatMapTemplateSummary {
  id: string;
  name: string;
  createdAt: string;
  rows: number | null;
  cols: number | null;
  zones: number;
  seats: number;
  standingAreas: number;
}

export const eventsApi = {
  /** Admin's one-click "Công khai" for an event that never went through review: approve it, then make it public. */
  publishNow: async (id: string) => {
    await api.patch(`/event/events/${id}/approve`);
    return (await api.patch<EventItem>(`/event/events/${id}/public`, { isPublic: true })).data;
  },

  /** The home page tabs: events whose sales haven't opened yet, and the ones that opened most recently. */
  saleTabs: () => api.get<{ upcoming: EventItem[]; newest: EventItem[] }>("/event/events/sale-tabs").then((r) => r.data),

  /** "Sự kiện nổi bật": per category the newest sale with tickets left ("new"), then the sale opening soonest ("upcoming"). */
  featured: () => api.get<FeaturedEvent[]>("/event/events/featured").then((r) => r.data),

  search: (params: SearchEventsParams) =>
    api.get<CursorPage<EventItem>>("/event/events", { params }).then((r) => r.data),

  getById: (id: string) => api.get<EventItem>(`/event/events/${id}`).then((r) => r.data),

  setHighDemand: (id: string, enabled: boolean) =>
    api.patch<EventItem>(`/event/events/${id}/high-demand`, { enabled }).then((r) => r.data),

  categories: () => api.get<Category[]>("/event/categories").then((r) => r.data),

  createCategory: (data: { name: string; slug: string }) =>
    api.post<Category>("/event/categories", data).then((r) => r.data),

  create: (data: {
    title: string;
    categoryId: string;
    venueName: string;
    venueAddress: string;
    startTime: string;
    endTime: string;
    ticketMode: TicketMode;
    description?: string;
    bannerUrl?: string;
    posterUrl?: string;
    galleryUrls?: string[];
    maxTicketsPerAccount?: number;
    isOnline?: boolean;
    province?: string;
    ward?: string;
    streetAddress?: string;
    /** Admin only — the partner organizer who will own the event. */
    organizerId?: string;
  } & Partial<EventDetailsInput>) => api.post<EventItem>("/event/events", data).then((r) => r.data),

  /** Admin console: every event, any status, with sales totals — event-service GET /events/admin. */
  adminList: (params: { view?: "draft" | "public"; status?: EventStatus; q?: string; organizerId?: string; page?: number; limit?: number } = {}) =>
    api.get<Paginated<AdminEventRow>>("/event/events/admin", { params }).then((r) => r.data),

  update: (id: string, data: Partial<EventItem>) => api.patch<EventItem>(`/event/events/${id}`, data).then((r) => r.data),

  /** Online join link + payout/invoice details (event-service events.controller.ts private-info). */
  privateInfo: {
    get: (id: string) => api.get<EventPrivateInfo>(`/event/events/${id}/private-info`).then((r) => r.data),
    save: (id: string, data: Partial<Omit<EventPrivateInfo, "eventId">>) =>
      api.put<EventPrivateInfo>(`/event/events/${id}/private-info`, data).then((r) => r.data),
  },

  submit: (id: string) => api.post<EventItem>(`/event/events/${id}/submit`).then((r) => r.data),

  approve: (id: string) => api.patch<EventItem>(`/event/events/${id}/approve`).then((r) => r.data),

  reject: (id: string, reason: string) =>
    api.patch<EventItem>(`/event/events/${id}/reject`, { reason }).then((r) => r.data),

  /** The organizer's own events, any status, with sales totals. */
  /** Public; includes the viewer's own membership card when signed in. */
  memberBenefits: (id: string) => api.get<EventMemberBenefits>(`/event/events/${id}/member-benefits`).then((r) => r.data),

  myEvents: (params: { page?: number; limit?: number } = {}) =>
    api.get<Paginated<AdminEventRow>>("/event/events/mine", { params }).then((r) => r.data),

  requestCancel: (id: string, reason: string) =>
    api.post<EventItem>(`/event/events/${id}/cancel-request`, { reason }).then((r) => r.data),
  cancelRequests: (params: { page?: number; limit?: number } = {}) =>
    api.get<Paginated<EventItem>>("/event/events/cancel-requests", { params }).then((r) => r.data),
  rejectCancelRequest: (id: string, reason: string) =>
    api.patch<EventItem>(`/event/events/${id}/cancel-request/reject`, { reason }).then((r) => r.data),
  /** Admin: undo a cancellation — the event goes back to "Nháp" (voided tickets stay void). */
  restore: (id: string) => api.patch<EventItem>(`/event/events/${id}/restore`).then((r) => r.data),

  cancel: (id: string, reason?: string) =>
    api.patch<EventItem>(`/event/events/${id}/cancel`, reason ? { reason } : {}).then((r) => r.data),
  /** Show / hide an approved event on the buyers' site. */
  setPublic: (id: string, isPublic: boolean) => api.patch<EventItem>(`/event/events/${id}/public`, { isPublic }).then((r) => r.data),

  postpone: (id: string, data: { startTime: string; endTime: string }) =>
    api.patch<EventItem>(`/event/events/${id}/postpone`, data).then((r) => r.data),

  pendingApproval: (params: { page?: number; limit?: number } = {}) =>
    api.get<Paginated<EventItem>>("/event/events/pending", { params }).then((r) => r.data),

  ticketTypes: {
    create: (eventId: string, data: { name: string; price: number; quantityTotal: number; showtimeId?: string } & Partial<TicketTypeInput>) =>
      api.post<TicketType>(`/event/events/${eventId}/ticket-types`, data).then((r) => r.data),
    update: (id: string, data: Partial<{ name: string; price: number; quantityTotal: number } & TicketTypeInput>) =>
      api.patch<TicketType>(`/event/ticket-types/${id}`, data).then((r) => r.data),
  },

  /** Multi-date events — event-service showtimes.controller.ts. */
  showtimes: {
    create: (eventId: string, data: { items: { startTime: string; endTime: string }[]; copyTicketTypesFrom?: string }) =>
      api.post<Showtime[]>(`/event/events/${eventId}/showtimes`, data).then((r) => r.data),
    remove: (id: string) => api.delete(`/event/showtimes/${id}`).then((r) => r.data),
  },

  /** "Có thể bạn cũng thích" — event-service recommendations (hybrid content + co-favorites). */
  recommendations: (eventId: string, limit = 8) =>
    api.get<RecommendedEvent[]>(`/event/events/${eventId}/recommendations`, { params: { limit } }).then((r) => r.data),

  seatMap: {
    /** Saved hall designs of the signed-in organizer/admin. */
    templates: {
      list: () => api.get<SeatMapTemplateSummary[]>("/event/seat-map-templates").then((r) => r.data),
      get: (id: string) => api.get<{ id: string; name: string; data: SeatMapTemplateData }>(`/event/seat-map-templates/${id}`).then((r) => r.data),
      create: (name: string, data: SeatMapTemplateData) => api.post<SeatMapTemplateSummary>("/event/seat-map-templates", { name, data }).then((r) => r.data),
      remove: (id: string) => api.delete<{ deleted: boolean }>(`/event/seat-map-templates/${id}`).then((r) => r.data),
    },
    getLayout: (eventId: string) => api.get<SeatMapLayout>(`/event/events/${eventId}/seat-map/layout`).then((r) => r.data),
    // While the event sells through the waiting room, only buyers it has let in (by account) may read this.
    getState: (eventId: string) => api.get<SeatMapState>(`/event/events/${eventId}/seat-map/state`).then((r) => r.data),
    createOrReplace: (
      eventId: string,
      data: {
        /** Hall designer mode: seated zones are drawn with `cells` on this grid. */
        canvas?: { rows: number; cols: number; stageLabel?: string };
        zones: Array<{
          name: string;
          price: number;
          color?: string;
          isGeneral?: boolean;
          capacity?: number;
          cells?: Array<{ r: number; c: number }>;
          rows?: number;
          seatsPerRow?: number;
        }>;
      },
    ) => api.post<SeatMapLayout>(`/event/events/${eventId}/seat-map`, data).then((r) => r.data),
    blockSeat: (seatId: string) => api.patch(`/event/seats/${seatId}/block`).then((r) => r.data),
  },

};

export const favoritesApi = {
  mine: (params: { page?: number; limit?: number } = {}) =>
    api.get<Paginated<EventItem & { favoritedAt: string }>>("/event/events/favorites/mine", { params }).then((r) => r.data),

  ids: (eventIds: string[]) =>
    eventIds.length === 0
      ? Promise.resolve<string[]>([])
      : api
          .get<{ eventIds: string[] }>("/event/events/favorites/ids", { params: { eventIds: eventIds.join(",") } })
          .then((r) => r.data.eventIds),

  add: (eventId: string) => api.post<{ favorited: boolean }>(`/event/events/${eventId}/favorite`).then((r) => r.data),

  remove: (eventId: string) => api.delete<{ favorited: boolean }>(`/event/events/${eventId}/favorite`).then((r) => r.data),
};

/** The queue is per account: join/leave need a signed-in user; status works for anyone (and is the heartbeat while queued). */
export const waitingRoomApi = {
  status: (eventId: string) => api.get<WaitingRoomStatus>(`/event/events/${eventId}/waiting-room/status`).then((r) => r.data),
  join: (eventId: string) => api.post<WaitingRoomStatus>(`/event/events/${eventId}/waiting-room/join`).then((r) => r.data),
  leave: (eventId: string) => api.post<void>(`/event/events/${eventId}/waiting-room/leave`).then(() => undefined),
};

export const EVENT_STATUS_TONE: Record<EventStatus, "neutral" | "brand" | "success" | "warning" | "danger"> = {
  DRAFT: "neutral",
  PENDING_APPROVAL: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CANCELED: "danger",
};

/** What to show for an event: an approved one is "Đã công khai" only once it has been made public. */
/**
 * An organizer edits an event only while it is a draft or was sent back; from submission on it is
 * the admin's (event-service auth/manager.ts assertEditable).
 */
export function organizerCanEdit(e: { status: EventStatus }): boolean {
  return e.status === "DRAFT" || e.status === "REJECTED";
}

export function eventStatusLabel(e: { status: EventStatus; isPublic?: boolean }): string {
  if (e.status === "PUBLISHED") return e.isPublic ? "Đã công khai" : "Nháp"; // approved, waiting to be made public ("Công khai") before it sells
  return EVENT_STATUS_LABEL[e.status];
}

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  DRAFT: "Nháp",
  PENDING_APPROVAL: "Chờ duyệt",
  PUBLISHED: "Đã duyệt",
  REJECTED: "Bị từ chối",
  CANCELED: "Đã hủy",
};
