import { BadGatewayException, BadRequestException, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import CircuitBreaker from "opossum";

/** Preserves the upstream HTTP status so callers can distinguish "Event Service rejected this" (4xx, expected sometimes) from "Event Service is broken" (5xx/network). Named httpStatus, not status — HttpException already owns `status` internally. */
export class UpstreamHttpError extends BadGatewayException {
  constructor(
    public readonly httpStatus: number,
    message: string,
  ) {
    super(message);
  }
}

/** Matches event-service's HOLD_LOST_MESSAGE (holds/holds.service.ts) — see confirmSeat below. */
const HOLD_LOST_MESSAGE = "HOLD_LOST";

/**
 * Service-to-service HTTP client for Event Service's /internal/* endpoints
 * (docs/spec/08-api-contracts.md §2) plus the public discount-code validator.
 * Uses Node's built-in fetch (Node 20+) rather than axios — axios is the
 * frontend's choice (docs/spec/05-project-structure-and-tech-stack.md §2),
 * backend service-to-service calls don't need it.
 *
 * Every call goes through an opossum circuit breaker
 * (docs/spec/12-resilience-and-failure-design.md "circuit breaker around
 * ... gateway->each service") — if Event Service is down/slow, this trips
 * open after a run of failures and fails fast (ServiceUnavailableException)
 * instead of piling up hung requests against a dead dependency. 4xx
 * responses (seat already taken, hold lost, validation errors) don't count
 * toward the trip threshold — those are expected under contention, not a
 * sign the dependency itself is unhealthy.
 */
/** The slice of event-service's public `GET /events/:id` body this service reads. */
export interface EventSummary {
  id: string;
  organizerId: string;
  title: string;
  status: string;
  maxTicketsPerAccount: number | null;
  cancelRequestedAt: string | null;
  highDemand: boolean;
  startTime: string;
  endTime: string;
  isPublic: boolean;
  /** Ticket tiers — showtimeId is the performance a tier sells (multi-date events). */
  ticketTypes?: { id: string; name: string; showtimeId: string | null }[];
  /** One per performance of a multi-date event; empty for a single-date event. */
  showtimes?: { id: string; startTime: string }[];
}

/** event-service `GET /internal/membership-plans/:id` — activeUntil: when the user's current card ends (a purchase then renews it). */
export interface MembershipPlanSummary {
  id: string;
  name: string;
  artistId: string;
  artistName: string;
  price: number;
  durationDays: number;
  isActive: boolean;
  activeUntil: string | null;
}

@Injectable()
export class EventServiceClient {
  private readonly logger = new Logger(EventServiceClient.name);
  private readonly baseUrl: string;
  private readonly internalToken?: string;
  private readonly breaker: CircuitBreaker<[string, unknown], unknown>;

  constructor(config: ConfigService) {
    this.baseUrl = config.get<string>("EVENT_SERVICE_URL") ?? "http://localhost:3002";
    this.internalToken = config.get<string>("INTERNAL_TOKEN") || undefined;

    // Two positional params, not a destructured tuple — opossum's
    // breaker.fire(a, b) below passes them as separate arguments, so the
    // wrapped function's arity has to actually be 2.
    this.breaker = new CircuitBreaker((path: string, body: unknown) => this.rawPost(path, body), {
      timeout: 5000, // a hung Event Service call shouldn't hang the whole checkout request
      errorThresholdPercentage: 50,
      resetTimeout: 15000, // how long to stay open before trying a single probe request
      rollingCountTimeout: 10000,
      volumeThreshold: 5, // don't trip on the first couple of blips
      errorFilter: (err) => err instanceof UpstreamHttpError && err.httpStatus < 500,
    });
    // Deliberately NOT using breaker.fallback() — opossum runs the fallback
    // for EVERY failure (a normal single 404/409 included), not only when
    // the circuit is actually open, so a fallback here would swallow every
    // real error (a lost hold, a sold-out seat...) behind one generic
    // message. post() below checks breaker.opened itself instead, so a
    // short-circuited call gets the friendly message and everything else
    // gets its real error.
    this.breaker.on("open", () => this.logger.warn("Circuit OPEN — Event Service calls failing fast"));
    this.breaker.on("halfOpen", () => this.logger.log("Circuit half-open — probing Event Service"));
    this.breaker.on("close", () => this.logger.log("Circuit closed — Event Service recovered"));
  }

  async holdSeat(seatId: string, orderId: string, userId: string): Promise<{ expiresAt: string; price: number }> {
    return this.post(`/internal/seats/${seatId}/hold`, { orderId, userId });
  }

  async holdSeatsBatch(
    seatIds: string[],
    orderId: string,
    userId: string,
    eventId: string,
  ): Promise<Array<{ seatId: string; expiresAt: string; price: number; discount?: number; promotionName?: string | null }>> {
    return this.post(`/internal/seats/hold-batch`, { seatIds, orderId, userId, eventId });
  }

  async extendHold(seatId: string, orderId: string, userId: string): Promise<{ expiresAt: string }> {
    return this.post(`/internal/seats/${seatId}/extend-hold`, { orderId, userId });
  }

  async releaseSeat(seatId: string, orderId: string, userId: string): Promise<void> {
    await this.post(`/internal/seats/${seatId}/release`, { orderId, userId });
  }

  /**
   * Returns `{ holdLost: true }` instead of throwing when the seat's hold
   * was lost before confirmation could land — the caller
   * (orders/order-fulfillment.service.ts) cancels the order then, so it
   * needs to be able to tell it apart from a transport/infra error, which
   * it should still let propagate as a real exception.
   */
  async confirmSeat(seatId: string, orderId: string, userId: string): Promise<{ holdLost: boolean }> {
    try {
      await this.post(`/internal/seats/${seatId}/confirm`, { orderId, userId });
      return { holdLost: false };
    } catch (err) {
      if (err instanceof UpstreamHttpError && err.httpStatus === 409 && err.message === HOLD_LOST_MESSAGE) {
        return { holdLost: true };
      }
      throw err;
    }
  }

  /** `discount` = what an admin promotion in force takes off EACH ticket (event-service promotions/). */
  async reserveTicketType(ticketTypeId: string, quantity: number): Promise<{ price: number; discount?: number; promotionName?: string | null }> {
    return this.post(`/internal/ticket-types/${ticketTypeId}/reserve`, { quantity });
  }

  async releaseTicketType(ticketTypeId: string, quantity: number): Promise<void> {
    await this.post(`/internal/ticket-types/${ticketTypeId}/release`, { quantity });
  }

  /**
   * event-service's internal `GET /internal/events/:id` — the same
   * Redis-cached body as the public read, but without its visibility rule
   * (the public one 404s drafts to anyone but their organizer). Used for
   * hold gating and the "does this organizer own this event" checks.
   * Read-only, low blast radius: not worth a breaker.
   */
  async getEvent(
    eventId: string,
    opts: { forHold?: boolean } = {},
  ): Promise<EventSummary> {
    // forHold: event-service counts this call toward the event's arrival rate and reports highDemand=true while its
    // waiting room is on (organizer switch or automatic) — see waiting-room.service.ts noteArrival().
    const res = await fetch(`${this.baseUrl}/internal/events/${eventId}${opts.forHold ? "?forHold=1" : ""}`, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) {
      throw new UpstreamHttpError(404, "Event not found");
    }
    if (!res.ok) {
      throw new BadGatewayException("Event Service is unavailable");
    }
    return (await res.json()) as EventSummary;
  }

  /** "Khu A · Ghế C12" for a seat — from the event's public seat-map layout; null when it can't be read. */
  async seatLabel(eventId: string, seatId: string): Promise<string | null> {
    try {
      const res = await fetch(`${this.baseUrl}/events/${eventId}/seat-map/layout`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      const layout = (await res.json()) as { zones?: { name: string; seats: { id: string; row: string; number: string }[] }[] };
      for (const zone of layout.zones ?? []) {
        const seat = zone.seats.find((s) => s.id === seatId);
        if (seat) return `${zone.name} · Ghế ${seat.row}${seat.number}`;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Before any hold: is the purchase inside the sales window (a member's
   * presale counts) and what membership discount applies. A refusal is the
   * buyer's problem, not an outage — surfaced as a 400 with event-service's message.
   */
  async purchaseCheck(
    eventId: string,
    userId: string,
    ticketTypeIds: string[],
    includesSeats: boolean,
  ): Promise<{ discountPercent: number; presale: boolean; artistName: string | null }> {
    return this.postAsClientError(`/internal/events/${eventId}/purchase-check`, { userId, ticketTypeIds, includesSeats });
  }

  async membershipPlan(planId: string, userId: string): Promise<MembershipPlanSummary> {
    const url = new URL(`${this.baseUrl}/internal/membership-plans/${planId}`);
    url.searchParams.set("userId", userId);
    const res = await fetch(url, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 404) throw new BadRequestException("Không tìm thấy gói thành viên");
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    return (await res.json()) as MembershipPlanSummary;
  }

  /** Idempotent on orderId (event-service MembershipsService.activate). */
  async activateMembership(input: { orderId: string; planId: string; userId: string; pricePaid: number }): Promise<{ id: string; cardNumber: string }> {
    return this.post(`/internal/memberships/activate`, input);
  }

  /** Ids of every event an organizer owns (any status) — scopes the organizer's statistics. */
  async organizerEventIds(organizerId: string): Promise<string[]> {
    const res = await fetch(`${this.baseUrl}/internal/events/by-organizer/${organizerId}`, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    return (await res.json()) as string[];
  }

  /** Ids of the membership plans of the artists an organizer manages — their card sales count in the organizer's statistics. */
  async organizerMembershipPlanIds(organizerId: string): Promise<string[]> {
    const res = await fetch(`${this.baseUrl}/internal/membership-plans/by-organizer/${organizerId}`, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new BadGatewayException("Event Service is unavailable");
    return (await res.json()) as string[];
  }

  /** Events selling through the waiting room: has it let this account in to choose tickets? (event-service InternalWaitingRoomController) */
  async isWaitingRoomAdmitted(eventId: string, userId: string): Promise<boolean> {
    const url = new URL(`${this.baseUrl}/internal/waiting-room/${eventId}/admitted`);
    url.searchParams.set("userId", userId);
    const res = await fetch(url, {
      headers: this.internalToken ? { "x-internal-token": this.internalToken } : {},
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      throw new BadGatewayException("Event Service is unavailable");
    }
    return ((await res.json()) as { admitted: boolean }).admitted;
  }

  /** After a successful hold: this buyer is done choosing, so the waiting room can let the next person in. */
  async completeWaitingRoomTurn(eventId: string, userId: string): Promise<void> {
    const res = await fetch(`${this.baseUrl}/internal/waiting-room/${eventId}/complete`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(this.internalToken ? { "x-internal-token": this.internalToken } : {}) },
      body: JSON.stringify({ userId }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      throw new BadGatewayException("Event Service is unavailable");
    }
  }

  private async postAsClientError<T>(path: string, body: unknown): Promise<T> {
    try {
      return await this.post<T>(path, body);
    } catch (err) {
      if (err instanceof UpstreamHttpError && err.httpStatus >= 400 && err.httpStatus < 500) throw new BadRequestException(err.message);
      throw err;
    }
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    try {
      return (await this.breaker.fire(path, body)) as T;
    } catch (err) {
      if (this.breaker.opened) {
        throw new ServiceUnavailableException("Event Service is temporarily unavailable");
      }
      throw err; // a real single failure — let the caller see what actually happened
    }
  }

  private async rawPost<T>(path: string, body: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.internalToken ? { "x-internal-token": this.internalToken } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      throw new UpstreamHttpError(502, `Event Service is unreachable: ${(err as Error).message}`);
    }
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({ message: res.statusText }))) as { message?: string };
      throw new UpstreamHttpError(res.status, errBody.message ?? `Event Service call to ${path} failed`);
    }
    // Some endpoints (discount-codes' redeem/release) return void, i.e. an
    // empty body — res.json() throws "Unexpected end of JSON input" on
    // that, so read as text first and only parse if there's anything there.
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
}
