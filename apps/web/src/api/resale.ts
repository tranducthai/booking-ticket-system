import { api } from "./client";
import type { Order, Paginated, ResaleListing } from "./types";

export const RESALE_STATUS_LABEL: Record<ResaleListing["status"], string> = {
  ACTIVE: "Đang bán",
  RESERVED: "Có người đang thanh toán",
  SOLD: "Đã bán",
  CANCELED: "Đã huỷ",
};

export const PAID_OUT_LABEL = "Đã nhận tiền thanh toán";

/** What the seller sees: a sold listing moves on once the money has been sent to them. */
export const sellerStatusLabel = (l: Pick<ResaleListing, "status" | "paidOutAt">) => (l.status === "SOLD" && l.paidOutAt ? PAID_OUT_LABEL : RESALE_STATUS_LABEL[l.status]);

/** A sold resale listing in the admin's payout list. */
export interface ResalePayout extends ResaleListing {
  sellerId: string;
  seller: { fullName: string; email: string } | null;
}

export const resaleApi = {
  /** Public marketplace (ACTIVE listings). */
  list: (params: { eventId?: string; page?: number; limit?: number } = {}) =>
    api.get<Paginated<ResaleListing>>("/booking/resale/listings", { params }).then((r) => r.data),
  /** One listing for its detail page (public; sold ones included, canceled ones 404). */
  get: (id: string) => api.get<ResaleListing>(`/booking/resale/listings/${id}`).then((r) => r.data),
  mine: () => api.get<ResaleListing[]>("/booking/resale/listings/mine").then((r) => r.data),
  /** Admin: sold listings waiting for (or already given) the seller's money. */
  payouts: (params: { status: "pending" | "paid"; page?: number; limit?: number }) =>
    api.get<Paginated<ResalePayout>>("/booking/resale/payouts", { params }).then((r) => r.data),
  markPaidOut: (id: string) => api.patch(`/booking/resale/payouts/${id}/paid`).then((r) => r.data),
  config: () => api.get<{ feePercent: number }>("/booking/resale/config").then((r) => r.data),
  create: (ticketId: string, price: number) => api.post<ResaleListing>("/booking/resale/listings", { ticketId, price }).then((r) => r.data),
  cancel: (id: string) => api.delete<ResaleListing>(`/booking/resale/listings/${id}`).then((r) => r.data),
  /** Reserves the ticket and returns a RESALE order to pay at /checkout/:id. */
  buy: (id: string) => api.post<Order>(`/booking/resale/listings/${id}/buy`).then((r) => r.data),
};
