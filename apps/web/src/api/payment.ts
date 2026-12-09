import { api } from "./client";
import type { Payment } from "./types";

export const paymentApi = {
  create: (orderId: string, method: string) =>
    api.post<{ paymentId: string; redirectUrl: string }>("/payment/payments", { orderId, method }).then((r) => r.data),

  get: (paymentId: string) => api.get<Payment>(`/payment/payments/${paymentId}`).then((r) => r.data),
};
