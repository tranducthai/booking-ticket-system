import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

/** Asks user-service (internal lookup) whether a buyer has a CCCD on file — it is printed in the ticket QR. */
@Injectable()
export class UserServiceClient {
  private readonly baseUrl: string;
  private readonly internalToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("USER_SERVICE_URL") ?? "http://localhost:3001";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;
  }

  /** Who to pay: the seller's name and email for the admin's payout list. Best effort — the list still shows without it. */
  async contact(userId: string): Promise<{ fullName: string; email: string } | null> {
    try {
      const res = await fetch(`${this.baseUrl}/internal/users/${userId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;
      const { fullName, email } = (await res.json()) as { fullName: string; email: string };
      return { fullName, email };
    } catch {
      return null;
    }
  }

  /** Name / email / phone of many users, keyed by id — the event buyer list. Throws if user-service can't answer. */
  async contacts(ids: string[]): Promise<Map<string, { fullName: string; email: string; phone: string | null }>> {
    if (ids.length === 0) return new Map();
    let rows: Array<{ id: string; fullName: string; email: string; phone: string | null }>;
    try {
      const res = await fetch(`${this.baseUrl}/internal/users/contacts`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(this.internalToken ? { "x-internal-token": this.internalToken } : {}) },
        body: JSON.stringify({ ids }),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      rows = (await res.json()) as typeof rows;
    } catch {
      throw new ServiceUnavailableException("Không lấy được thông tin người mua — vui lòng thử lại");
    }
    return new Map(rows.map((r) => [r.id, { fullName: r.fullName, email: r.email, phone: r.phone }]));
  }

  /** Fails closed: if user-service can't be asked, the hold is refused rather than selling a ticket that can't carry a CCCD. */
  async assertHasNationalId(userId: string): Promise<void> {
    let nationalId: string | null | undefined;
    try {
      const res = await fetch(`${this.baseUrl}/internal/users/${userId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      nationalId = ((await res.json()) as { nationalId?: string | null }).nationalId;
    } catch {
      throw new ServiceUnavailableException("Không kiểm tra được thông tin tài khoản — vui lòng thử lại");
    }
    if (!nationalId) {
      throw new BadRequestException({
        statusCode: 400,
        code: "NATIONAL_ID_REQUIRED",
        message: "Vui lòng cập nhật số CCCD trong Thông tin tài khoản trước khi mua vé",
        error: "Bad Request",
      });
    }
  }
}
