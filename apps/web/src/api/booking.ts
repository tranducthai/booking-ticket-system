import { getQueueSessionId } from "../lib/session";
import { api } from "./client";
import type { EventBuyerOrder, Order, OrderStats, OrderStatus, OrganizerStats, Paginated, StatsBucket } from "./types";

export interface HoldCartItem {
  ticketTypeId?: string;
  seatId?: string;
  quantity?: number;
}

export const bookingApi = {
  hold: (eventId: string, items: HoldCartItem[], ) =>
    // x-queue-session: high-demand events only accept holds from an admitted waiting-room session.
    api.post<Order>("/booking/cart/hold", { eventId, items }, { headers: { "x-queue-session": getQueueSessionId() } }).then((r) => r.data),


  getOrder: (orderId: string) => api.get<Order>(`/booking/orders/${orderId}`).then((r) => r.data),

  myOrders: (params: { page?: number; limit?: number; status?: OrderStatus } = {}) =>
    api.get<Paginated<Order>>("/booking/orders", { params }).then((r) => r.data),

  /** Buy or renew an artist's membership card — pay it at /checkout/:id; a free card comes back already PAID. */
  membershipCheckout: (planId: string) => api.post<Order>("/booking/memberships/checkout", { planId }).then((r) => r.data),

  /** 0đ order (free registration / 100% discount): fulfilled without a payment. */
  confirmFree: (orderId: string) => api.post<Order>(`/booking/orders/${orderId}/confirm-free`).then((r) => r.data),

  /** The holder cancels one of their issued tickets — no refund; the seat/slot goes back on sale and no longer counts against the per-account limit. */
  eventBuyers: (eventId: string) => api.get<EventBuyerOrder[]>("/booking/orders/event-buyers", { params: { eventId } }).then((r) => r.data),
  cancelTicket: (ticketId: string) =>
    api.post<{ ticketId: string; orderItemId: string; orderId: string; canceled: boolean }>(`/booking/orders/tickets/${ticketId}/cancel`).then((r) => r.data),

  /** Organizer's statistics over [from, to) for all their events or one. */
  organizerStats: (params: { eventId?: string; organizerId?: string; from?: string; to?: string; bucket: StatsBucket }) =>
    api.get<OrganizerStats>("/booking/orders/organizer-stats", { params }).then((r) => r.data),

  /** Omit eventId for admin-only system-wide stats — see orders.controller.ts's stats route. */
  stats: (params: { eventId?: string; days?: number } = {}) =>
    api.get<OrderStats>("/booking/orders/stats", { params }).then((r) => r.data),
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PAID: "Đã thanh toán",
  TICKET_ISSUED: "Đã mua thành công",
  CANCELED: "Đã hủy",
  EXPIRED: "Hết hạn thanh toán",
};
