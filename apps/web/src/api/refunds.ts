import { api } from "./client";

export type RefundRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

/** booking-service refund-requests.service.ts buyerView — the account number only as its last 4 digits. */
export interface RefundRequest {
  id: string;
  code: string;
  ticketId: string;
  orderId: string;
  status: RefundRequestStatus;
  amount: number;
  ticketLabel: string;
  performanceStartsAt: string;
  reason: string;
  reasonNote: string | null;
  bankCode: string;
  bankName: string;
  accountLast4: string;
  rejectReason: string | null;
  decidedAt: string | null;
  createdAt: string;
}

/** What the buyer sees for one ticket before (and after) asking. */
export interface TicketRefundInfo {
  ticketId: string;
  amount: number;
  performanceStartsAt: string;
  /** Requests are taken until here — 3 days before the performance. */
  deadline: string;
  deadlinePassed: boolean;
  canRequest: boolean;
  /** The latest request for this ticket, whatever its status. */
  request: RefundRequest | null;
}

export interface CreateRefundRequestInput {
  reason: string;
  reasonNote?: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

/** Admin view: the full account (they transfer the money) and who asked. */
export interface AdminRefundRequest extends RefundRequest {
  eventId: string;
  eventTitle: string | null;
  userId: string;
  accountNumber: string;
  accountName: string;
  decidedBy: string | null;
  buyer: { fullName: string | null; email: string | null; phone: string | null };
}

export interface AdminRefundRequestPage {
  data: AdminRefundRequest[];
  total: number;
  page: number;
  limit: number;
  counts: Record<RefundRequestStatus, number>;
}

/** The reasons a buyer picks from — booking-service create-refund-request.dto.ts REFUND_REASONS (sent as written). */
export const REFUND_REASONS = ["Bận việc đột xuất", "Mua nhầm vé / khu vực", "Sự kiện thay đổi lịch hoặc nghệ sĩ", "Lý do khác"] as const;
export const OTHER_REASON = "Lý do khác";

export const refundsApi = {
  forTicket: (ticketId: string) => api.get<TicketRefundInfo>(`/booking/orders/tickets/${ticketId}/refund`).then((r) => r.data),
  create: (ticketId: string, input: CreateRefundRequestInput) =>
    api.post<RefundRequest>(`/booking/orders/tickets/${ticketId}/refund-requests`, input).then((r) => r.data),
  minePending: () => api.get<RefundRequest[]>("/booking/refund-requests/mine").then((r) => r.data),
  withdraw: (id: string) => api.post<RefundRequest>(`/booking/refund-requests/${id}/withdraw`).then((r) => r.data),

  adminList: (params: { status?: RefundRequestStatus; q?: string; userId?: string; page?: number; limit?: number }) =>
    api.get<AdminRefundRequestPage>("/booking/refund-requests", { params }).then((r) => r.data),
  approve: (id: string) => api.post<AdminRefundRequest>(`/booking/refund-requests/${id}/approve`).then((r) => r.data),
  reject: (id: string, reason: string) => api.post<AdminRefundRequest>(`/booking/refund-requests/${id}/reject`, { reason }).then((r) => r.data),
};
