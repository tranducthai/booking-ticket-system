import { BadGatewayException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import CircuitBreaker from "opossum";

/**
 * Reads an event's organizer from event-service's internal event read —
 * the ownership check of the organizer's activity-log view. Behind a
 * breaker like BookingServiceClient.getOrder().
 */
@Injectable()
export class EventServiceClient {
  private readonly baseUrl: string;
  private readonly internalToken?: string;
  private readonly breaker: CircuitBreaker<[string], { organizerId: string }>;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("EVENT_SERVICE_URL") ?? "http://localhost:3002";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;
    this.breaker = new CircuitBreaker((eventId: string) => this.rawGetEvent(eventId), {
      timeout: 5000,
      errorThresholdPercentage: 50,
      resetTimeout: 15000,
      rollingCountTimeout: 10000,
      volumeThreshold: 5,
      errorFilter: (err) => err instanceof NotFoundException,
    });
  }

  async getOrganizerId(eventId: string): Promise<string> {
    try {
      return (await this.breaker.fire(eventId)).organizerId;
    } catch (err) {
      if (this.breaker.opened) {
        throw new ServiceUnavailableException("Event Service is temporarily unavailable");
      }
      throw err;
    }
  }

  private async rawGetEvent(eventId: string): Promise<{ organizerId: string }> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/internal/events/${eventId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new BadGatewayException("Event Service is unreachable");
    }
    if (res.status === 404) throw new NotFoundException("Event not found");
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    return (await res.json()) as { organizerId: string };
  }
}
