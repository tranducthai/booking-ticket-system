import { BadGatewayException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/**
 * ticket-service's owner cancel (and the ticket read refund requests need). Synchronous on purpose: the order item is
 * only marked canceled once the ticket (and its QR) is dead, and a 409
 * (ticket used/canceled) is the answer.
 */
@Injectable()
export class TicketServiceClient {
  private readonly baseUrl: string;
  private readonly internalToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("TICKET_SERVICE_URL") ?? "http://localhost:3005";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;
  }

  /** The holder cancels their own ISSUED ticket (no refund) — idempotent; returns the order item / event it belongs to. */
  ownerCancel(ticketId: string, userId: string): Promise<{ ticketId: string; orderItemId: string; eventId: string }> {
    return this.post(`/internal/tickets/${ticketId}/owner-cancel`, { userId });
  }

  /** Holder, order item and state of one ticket (no QR) — read before a refund request is taken. */
  get(ticketId: string): Promise<{ id: string; userId: string; orderItemId: string; eventId: string; status: string }> {
    return this.request("GET", `/internal/tickets/${ticketId}`);
  }

  private post<T>(path: string, body: unknown): Promise<T> {
    return this.request("POST", path, body);
  }

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(this.internalToken ? { "x-internal-token": this.internalToken } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new BadGatewayException("Ticket Service is unreachable");
    }
    if (res.status === 404 || res.status === 409) {
      const err = (await res.json().catch(() => ({}))) as { message?: string };
      throw res.status === 404 ? new NotFoundException(err.message ?? "Không tìm thấy vé") : new ConflictException(err.message ?? "Trạng thái vé không cho phép thao tác này");
    }
    if (!res.ok) throw new BadGatewayException("Ticket Service is unavailable");
    return (await res.json()) as T;
  }
}
