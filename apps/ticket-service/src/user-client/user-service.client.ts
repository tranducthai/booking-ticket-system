import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface HolderProfile {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  avatarUrl: string | null;
  dateOfBirth: string | null;
}

/** Reads a holder's CCCD from user-service's internal lookup (apps/user-service/src/users/internal-users.controller.ts). */
@Injectable()
export class UserServiceClient {
  private readonly logger = new Logger(UserServiceClient.name);
  private readonly baseUrl: string;
  private readonly internalToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("USER_SERVICE_URL") ?? "http://localhost:3001";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;
  }

  /** The holder's account details for the gate (only these fields leave this client); null if user-service can't be reached. */
  async findProfile(userId: string): Promise<HolderProfile | null> {
    try {
      const res = await fetch(`${this.baseUrl}/internal/users/${userId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return null;
      const u = (await res.json()) as Partial<HolderProfile>;
      return { fullName: u.fullName ?? null, email: u.email ?? null, phone: u.phone ?? null, avatarUrl: u.avatarUrl ?? null, dateOfBirth: u.dateOfBirth ?? null };
    } catch {
      return null;
    }
  }

  /** null = the user has none on file, or user-service could not be reached. */
  async findNationalId(userId: string): Promise<string | null> {
    try {
      const res = await fetch(`${this.baseUrl}/internal/users/${userId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        this.logger.warn(`User Service returned ${res.status} for userId=${userId}`);
        return null;
      }
      return ((await res.json()) as { nationalId?: string | null }).nationalId ?? null;
    } catch (err) {
      this.logger.error(`User Service unreachable: ${(err as Error).message}`);
      return null;
    }
  }
}
