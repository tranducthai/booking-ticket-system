import { api } from "./client";
import type { AdminPromotion, DiscountType } from "./types";

/** What the admin form sends (event-service promotions/dto/promotion.dto.ts). Empty strings clear a field. */
export interface PromotionInput {
  eventId: string;
  ticketTypeId: string | null;
  seatZoneId: string | null;
  name: string;
  discountType: DiscountType;
  value: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive?: boolean;
}

/** Admin console — automatic discounts on public events (event-service GET/POST/PATCH/DELETE /promotions). */
export const promotionsApi = {
  list: (eventId?: string) => api.get<AdminPromotion[]>("/event/promotions", { params: eventId ? { eventId } : {} }).then((r) => r.data),
  create: (data: PromotionInput) => api.post<AdminPromotion>("/event/promotions", data).then((r) => r.data),
  update: (id: string, data: Partial<Omit<PromotionInput, "eventId">>) => api.patch<AdminPromotion>(`/event/promotions/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/event/promotions/${id}`).then((r) => r.data),
};
