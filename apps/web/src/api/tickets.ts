import { api } from "./client";
import type { Paginated, Ticket, TicketDetail, TicketStatus } from "./types";

export interface HolderLookup {
  ticketId: string;
  eventId: string;
  nationalId: string;
  account: { fullName: string | null; email: string | null; phone: string | null; avatarUrl: string | null; dateOfBirth: string | null } | null;
  history: Array<{ ticketId: string; eventId: string; checkedInAt: string }>;
}

export const ticketsApi = {
  mine: (params: { page?: number; limit?: number; eventId?: string } = {}) =>
    api.get<Paginated<Ticket>>("/ticket/tickets/mine", { params }).then((r) => r.data),

  /** Tickets this account admitted at the gate, newest first (checker history). */
  checkedInByMe: (params: { page?: number; limit?: number } = {}) =>
    api.get<Paginated<Ticket>>("/ticket/tickets/checked-in/mine", { params }).then((r) => r.data),

  get: (id: string) => api.get<TicketDetail>(`/ticket/tickets/${id}`).then((r) => r.data),

  /** `code` is whatever the scanner read: a static TBX2 code or a legacy v1 payload; the result carries the holder's CCCD for the gate to compare with their ID. */
  checkIn: (eventId: string, code: string) =>
    api.post<Ticket & { nationalId: string }>(`/ticket/events/${eventId}/check-in`, { code }).then((r) => r.data),

  /** Gate lookup: verify a scan and read the holder's account and check-in history — nothing is marked used. */
  lookupHolder: (eventId: string, code: string) =>
    api.post<HolderLookup>(`/ticket/events/${eventId}/check-in/preview`, { code }).then((r) => r.data),

  /** Every ticket of an event with its check-in state (organizer of the event / admin; no QR). */
  ofEvent: (eventId: string) => api.get<Ticket[]>(`/ticket/events/${eventId}/attendees`).then((r) => r.data),
};

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  ISSUED: "Có thể sử dụng",
  USED: "Đã sử dụng",
  CANCELED: "Đã hủy",
};

export const TICKET_STATUS_TONE: Record<TicketStatus, "success" | "warning" | "neutral" | "danger"> = {
  ISSUED: "success",
  USED: "neutral",
  CANCELED: "danger",
};
