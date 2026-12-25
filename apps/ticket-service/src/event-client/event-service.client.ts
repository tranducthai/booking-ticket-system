import { BadGatewayException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface GateEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  venueName: string | null;
  status: string;
  organizerId: string;
  /** Tiers and their performance — a multi-date event's ticket is only good for its tier's showtime. */
  ticketTypes: { id: string; showtimeId: string | null }[];
  showtimes: { id: string; startTime: string; endTime: string }[];
}

/** Only needed to check "does this organizer own this event" (attendees, check-in, activity logs). */
@Injectable()
export class EventServiceClient {
  private readonly baseUrl: string;
  private readonly internalToken?: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("EVENT_SERVICE_URL") ?? "http://localhost:3002";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;
  }

  async getOrganizerId(eventId: string): Promise<string> {
    let res: Response;
    try {
      // Internal read: the public GET /events/:id 404s unpublished events to anyone but their organizer.
      res = await fetch(`${this.baseUrl}/internal/events/${eventId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new BadGatewayException("Event Service is unreachable");
    }
    if (res.status === 404) throw new NotFoundException("Event not found");
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    const event = (await res.json()) as { organizerId: string };
    return event.organizerId;
  }

  /** What the gate shows and checks about a scanned ticket's event (TicketsService.scan). */
  async getGateInfo(eventId: string): Promise<GateEvent | null> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/internal/events/${eventId}`, {
        headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new BadGatewayException("Event Service is unreachable");
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    const e = (await res.json()) as Omit<GateEvent, "ticketTypes" | "showtimes"> & {
      ticketTypes?: { id: string; showtimeId?: string | null }[];
      showtimes?: { id: string; startTime: string; endTime: string }[];
    };
    return {
      id: e.id,
      title: e.title,
      startTime: e.startTime,
      endTime: e.endTime,
      venueName: e.venueName ?? null,
      status: e.status,
      organizerId: e.organizerId,
      ticketTypes: (e.ticketTypes ?? []).map((t) => ({ id: t.id, showtimeId: t.showtimeId ?? null })),
      showtimes: (e.showtimes ?? []).map((st) => ({ id: st.id, startTime: st.startTime, endTime: st.endTime })),
    };
  }

  /** Online event's join link — only ever handed to a ticket holder (TicketsService.findOwned). */
  async getOnlineAccess(eventId: string): Promise<{ isOnline: boolean; onlineUrl: string | null }> {
    const res = await fetch(`${this.baseUrl}/internal/events/${eventId}/online-access`, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    return (await res.json()) as { isOnline: boolean; onlineUrl: string | null };
  }
}
