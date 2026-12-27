import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Interval } from "@nestjs/schedule";
import { randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";

const RELEASE_INTERVAL_MS = 2000;
const RELEASE_LOCK_TTL_MS = 1500; // < the tick interval, so it always expires before the next tick fires — no unlock needed, see release()
const GATE_CACHE_MS = 15_000; // how long one replica trusts its own read of an event's gate settings (sale start, size, switch)
const REMAINING_TTL_SECONDS = 30; // the release tick refreshes this every 2s; it only outlives the tick if the worker stops

/** Members are user ids: one place in the queue per account (and an account is signed in on one device at a time). */
function queueKey(eventId: string): string {
  return `waiting-room:queue:${eventId}`; // ZSET userId -> joinedAt (ms): first come, first served
}
function seenKey(eventId: string): string {
  return `waiting-room:seen:${eventId}`; // ZSET userId -> last status poll (ms): stop polling = left the queue
}
/**
 * KEYS[1] queue, KEYS[2] active; ARGV user, now, turnEndsAt, maxActive. Admits the user (returns 1) only if nobody
 * is queued and fewer than maxActive turns are still running; otherwise 0 and the caller queues them as usual.
 */
const ADMIT_IF_NO_LINE = `
if redis.call("ZCARD", KEYS[1]) > 0 then return 0 end
if redis.call("ZCOUNT", KEYS[2], "(" .. ARGV[2], "+inf") >= tonumber(ARGV[4]) then return 0 end
redis.call("ZADD", KEYS[2], ARGV[3], ARGV[1])
return 1
`;

function activeKey(eventId: string): string {
  return `waiting-room:active:${eventId}`; // ZSET userId -> turn ends at (ms): buyers currently let in
}
function remainingKey(eventId: string): string {
  return `waiting-room:remaining:${eventId}`; // unsold inventory, written by the release tick so status polls never touch Postgres
}
function admittedRateKey(eventId: string, minute: number): string {
  return `waiting-room:admitted:${eventId}:${minute}`; // people let in during that minute — the ETA shown in the queue
}
function trackedEventsKey(): string {
  return "waiting-room:events"; // events the release tick walks: added on join, dropped once queue and active set are both empty
}
function arrivalsKey(eventId: string, second: number): string {
  return `waiting-room:arrivals:${eventId}:${second}`;
}
function autoKey(eventId: string): string {
  return `waiting-room:auto:${eventId}`; // present = the queue was switched on by load, not by the organizer or the event's size
}
function releaseLockKey(): string {
  return "waiting-room:release-lock"; // mutual-exclusion so only one event-service replica runs a tick's admissions — see release()
}

export type WaitingRoomState = "OUT" | "WAITING" | "ADMITTED" | "SOLD_OUT";

export interface WaitingRoomStatus {
  /** The event sells through the waiting room (organizer switch, more than the ticket threshold, or a traffic spike). */
  gated: boolean;
  /** When the room lets people in to queue — `salesStartAt` minus the opening lead. Null = open whenever gated. */
  opensAt: string | null;
  salesStartAt: string | null;
  /** How many buyers may choose tickets at the same time. */
  maxActive: number;
  state: WaitingRoomState;
  position?: number; // 1-based, WAITING only
  queueLength?: number;
  etaSeconds?: number | null;
  turnEndsAt?: string; // ADMITTED only
}

interface GateInfo {
  gated: boolean;
  salesStartAt: Date | null;
  opensAt: Date | null;
}

/**
 * The waiting room for big on-sales (docs/spec/12-resilience-and-failure-design.md §2.10):
 *
 * - Gated when the organizer switches it on, when the event has more than WAITING_ROOM_TICKET_THRESHOLD
 *   tickets in total (default 10,000), or automatically while one event takes more than
 *   WAITING_ROOM_AUTO_THRESHOLD_PER_SEC requests a second (noteArrival).
 * - The room opens WAITING_ROOM_OPENS_BEFORE_SALE_MINUTES (default 120) before the sale starts. Joining needs
 *   a signed-in account; positions are handed out first come, first served and shown straight away.
 * - Nobody is let in before the sale starts. Once it has, joining with nobody in line and a free slot lets the buyer
 *   straight in (no wait for the release tick). From then on at most WAITING_ROOM_MAX_ACTIVE (default 1,000) people
 *   choose tickets at once: whenever one of them holds tickets (booking-service calls completeTurn), leaves or
 *   runs out of their WAITING_ROOM_TURN_SECONDS (default 600), the next person in line is let in.
 * - Leaving loses the place: a queued user who stops polling status for WAITING_ROOM_HEARTBEAT_TIMEOUT_SECONDS
 *   is dropped, and coming back means joining at the end of the line.
 */
@Injectable()
export class WaitingRoomService {
  private readonly logger = new Logger(WaitingRoomService.name);
  private readonly autoThresholdPerSecond: number;
  private readonly autoHoldSeconds: number;
  private readonly ticketThreshold: number;
  private readonly opensBeforeSaleMs: number;
  private readonly maxActive: number;
  private readonly turnMs: number;
  private readonly heartbeatTimeoutMs: number;
  private readonly gateCache = new Map<string, { base: GateInfo; expiresAt: number }>();

  constructor(
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    // Requests per second to ONE event past which its queue switches on by itself (0 = never). Measured safe
    // ceiling of the hold path on a dev machine is ~200-400 req/s; stay well below it.
    this.autoThresholdPerSecond = Number(config.get<string>("WAITING_ROOM_AUTO_THRESHOLD_PER_SEC") ?? 120);
    this.autoHoldSeconds = Number(config.get<string>("WAITING_ROOM_AUTO_HOLD_SECONDS") ?? 300);
    this.ticketThreshold = Number(config.get<string>("WAITING_ROOM_TICKET_THRESHOLD") ?? 10_000);
    this.opensBeforeSaleMs = Number(config.get<string>("WAITING_ROOM_OPENS_BEFORE_SALE_MINUTES") ?? 120) * 60_000;
    this.maxActive = Number(config.get<string>("WAITING_ROOM_MAX_ACTIVE") ?? 1000);
    this.turnMs = Number(config.get<string>("WAITING_ROOM_TURN_SECONDS") ?? 600) * 1000;
    // Browsers may slow a background tab's timers to one run a minute, so anything under ~60s would drop people
    // who merely switched tabs; closing the page still loses the place after this long.
    this.heartbeatTimeoutMs = Number(config.get<string>("WAITING_ROOM_HEARTBEAT_TIMEOUT_SECONDS") ?? 90) * 1000;
  }

  /**
   * Counts one request against the event's per-second arrival rate; once it passes the threshold the queue is
   * switched on for `autoHoldSeconds` (renewed while the crowd keeps coming, so it switches off by itself after).
   * Best effort — a Redis hiccup must never break the request being counted.
   */
  async noteArrival(eventId: string): Promise<void> {
    if (this.autoThresholdPerSecond <= 0) return;
    try {
      const key = arrivalsKey(eventId, Math.floor(Date.now() / 1000));
      const count = await this.redis.incr(key);
      if (count === 1) await this.redis.expire(key, 5);
      if (count > this.autoThresholdPerSecond) {
        if ((await this.redis.set(autoKey(eventId), "1", "EX", this.autoHoldSeconds, "NX")) === "OK") {
          this.logger.warn(`Event ${eventId}: ${count} req/s > ${this.autoThresholdPerSecond} — waiting room switched on automatically`);
        } else {
          await this.redis.expire(autoKey(eventId), this.autoHoldSeconds);
        }
      }
    } catch (err) {
      this.logger.error(`noteArrival failed: ${(err as Error).message}`);
    }
  }

  /** Whether the event sells through the waiting room right now, and when its room opens. */
  async gateInfo(eventId: string): Promise<GateInfo> {
    const base = await this.baseGate(eventId);
    if (base.gated) return base;
    const auto = (await this.redis.exists(autoKey(eventId))) === 1;
    return { ...base, gated: auto };
  }

  async isAdmitted(eventId: string, userId: string): Promise<boolean> {
    const turnEndsAt = await this.redis.zscore(activeKey(eventId), userId);
    return turnEndsAt !== null && Number(turnEndsAt) > Date.now();
  }

  /** Puts the user at the end of the line (no-op if they are already in it or already let in). */
  async join(eventId: string, userId: string): Promise<WaitingRoomStatus> {
    const gate = await this.gateInfo(eventId);
    if (!gate.gated) return this.status(eventId, userId);
    if (gate.opensAt && Date.now() < gate.opensAt.getTime()) {
      throw new BadRequestException("Phòng chờ chưa mở");
    }
    if (await this.isAdmitted(eventId, userId)) return this.status(eventId, userId);
    if ((await this.remaining(eventId)) === 0) throw new BadRequestException("Sự kiện đã bán hết vé");

    const now = Date.now();
    // Nobody to wait for: once the sale is on, with no one in line and a free slot, the buyer goes straight in
    // instead of queueing for the next release tick. Checked and taken in one Lua call so two joiners can't both
    // take the last slot, and someone already in line is never overtaken.
    if (!gate.salesStartAt || now >= gate.salesStartAt.getTime()) {
      const admitted = await this.redis.eval(ADMIT_IF_NO_LINE, 2, queueKey(eventId), activeKey(eventId), userId, now, now + this.turnMs, this.maxActive);
      if (admitted === 1) {
        await this.redis.sadd(trackedEventsKey(), eventId); // so the release tick expires the turn and refreshes stock
        return this.status(eventId, userId);
      }
    }
    await this.redis
      .pipeline()
      .zadd(queueKey(eventId), "NX", now, userId)
      .zadd(seenKey(eventId), now, userId)
      .sadd(trackedEventsKey(), eventId)
      .exec();
    return this.status(eventId, userId);
  }

  /** Also the heartbeat: a queued user's poll is what keeps their place. */
  async status(eventId: string, userId: string | null): Promise<WaitingRoomStatus> {
    const gate = await this.gateInfo(eventId);
    const base: WaitingRoomStatus = {
      gated: gate.gated,
      opensAt: gate.opensAt?.toISOString() ?? null,
      salesStartAt: gate.salesStartAt?.toISOString() ?? null,
      maxActive: this.maxActive,
      state: "OUT",
    };
    if (!userId) return base;

    const now = Date.now();
    const turnEndsAt = await this.redis.zscore(activeKey(eventId), userId);
    if (turnEndsAt !== null && Number(turnEndsAt) > now) {
      return { ...base, state: "ADMITTED", turnEndsAt: new Date(Number(turnEndsAt)).toISOString() };
    }

    const rank = await this.redis.zrank(queueKey(eventId), userId);
    if (rank === null) return base;
    if ((await this.remaining(eventId)) === 0) return { ...base, state: "SOLD_OUT" };

    await this.redis.zadd(seenKey(eventId), "XX", now, userId);
    const queueLength = await this.redis.zcard(queueKey(eventId));
    const position = rank + 1;
    return { ...base, state: "WAITING", position, queueLength, etaSeconds: await this.etaSeconds(eventId, position) };
  }

  /** "Rời hàng chờ" — gives up the place in line, or the turn if the user was already let in. */
  async leave(eventId: string, userId: string): Promise<void> {
    await this.redis
      .pipeline()
      .zrem(queueKey(eventId), userId)
      .zrem(seenKey(eventId), userId)
      .zrem(activeKey(eventId), userId)
      .exec();
  }

  /** booking-service, after a successful hold: this buyer is done choosing, so their slot goes to the next person. */
  async completeTurn(eventId: string, userId: string): Promise<void> {
    await this.redis.zrem(activeKey(eventId), userId);
  }

  /**
   * The release worker.
   *
   * Singleton via a per-tick lock (docs/spec/12-resilience-and-failure-design.md
   * "waiting room release worker as a singleton"): every replica's timer
   * fires independently, but only the one that wins the `SET NX PX` race this
   * tick does anything — the rest see the lock held and skip. The lock's TTL
   * is shorter than the tick interval, so it always expires on its own before
   * the next tick; no explicit unlock (and no risk of one replica unlocking
   * another's lock) needed.
   *
   * Each tick, per tracked event: drop queued users who stopped polling (they
   * left), drop buyers whose turn ran out, then — once the sale has started
   * and there is stock left — let in the head of the line until
   * `maxActive` people are choosing tickets.
   */
  @Interval(RELEASE_INTERVAL_MS)
  async release(): Promise<void> {
    const lockToken = randomUUID();
    const gotLock = await this.redis.set(releaseLockKey(), lockToken, "PX", RELEASE_LOCK_TTL_MS, "NX");
    if (gotLock !== "OK") return; // another replica is running this tick

    const eventIds = await this.redis.smembers(trackedEventsKey());
    for (const eventId of eventIds) {
      try {
        await this.releaseEvent(eventId);
      } catch (err) {
        this.logger.error(`Release tick failed for event ${eventId}: ${(err as Error).message}`);
      }
    }
  }

  private async releaseEvent(eventId: string): Promise<void> {
    const now = Date.now();
    const left = await this.redis.zrangebyscore(seenKey(eventId), "-inf", now - this.heartbeatTimeoutMs);
    if (left.length > 0) {
      await this.redis
        .pipeline()
        .zrem(queueKey(eventId), ...left)
        .zrem(seenKey(eventId), ...left)
        .exec();
    }
    await this.redis.zremrangebyscore(activeKey(eventId), "-inf", now);

    const [queueLength, activeCount] = await Promise.all([this.redis.zcard(queueKey(eventId)), this.redis.zcard(activeKey(eventId))]);
    if (queueLength === 0 && activeCount === 0) {
      // Nobody left to refresh it: drop the inventory snapshot too, or a stale "0" would refuse new joins after tickets come back.
      await this.redis.multi().srem(trackedEventsKey(), eventId).del(remainingKey(eventId)).exec();
      return;
    }

    const remaining = await this.availableCapacity(eventId);
    if (remaining !== null) await this.redis.set(remainingKey(eventId), String(remaining), "EX", REMAINING_TTL_SECONDS);
    if (queueLength === 0 || remaining === 0) return; // sold out: queued users see SOLD_OUT on their next poll

    const gate = await this.gateInfo(eventId);
    if (gate.salesStartAt && now < gate.salesStartAt.getTime()) return; // the room is open but the sale isn't: nobody goes in yet

    const free = this.maxActive - activeCount;
    if (free <= 0) return;
    const batch = await this.redis.zrange(queueKey(eventId), 0, free - 1);
    if (batch.length === 0) return;

    const turnEndsAt = now + this.turnMs;
    const pipeline = this.redis.pipeline();
    for (const userId of batch) {
      pipeline.zadd(activeKey(eventId), turnEndsAt, userId);
      pipeline.zrem(queueKey(eventId), userId);
      pipeline.zrem(seenKey(eventId), userId);
    }
    const rateKey = admittedRateKey(eventId, Math.floor(now / 60_000));
    pipeline.incrby(rateKey, batch.length);
    pipeline.expire(rateKey, 180);
    await pipeline.exec();
    this.logger.log(`Let in ${batch.length} for event ${eventId} (${queueLength - batch.length} still queued)`);
  }

  /** Last count the release tick wrote; null (unknown) counts as "not sold out". */
  private async remaining(eventId: string): Promise<number | null> {
    const value = await this.redis.get(remainingKey(eventId));
    return value === null ? null : Number(value);
  }

  /** Position divided by how many people were let in over the last full minute. Null until the line has moved. */
  private async etaSeconds(eventId: string, position: number): Promise<number | null> {
    const lastMinute = Math.floor(Date.now() / 60_000) - 1;
    const perMinute = Number((await this.redis.get(admittedRateKey(eventId, lastMinute))) ?? 0);
    if (perMinute <= 0) return null;
    return Math.ceil((position / perMinute) * 60);
  }

  /** The parts of the gate that live in Postgres, cached per replica — every status poll asks for them. */
  private async baseGate(eventId: string): Promise<GateInfo> {
    const cached = this.gateCache.get(eventId);
    if (cached && cached.expiresAt > Date.now()) return cached.base;

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        highDemand: true,
        salesStartTime: true,
        ticketMode: true,
        ticketTypes: { select: { quantityTotal: true, salesStart: true } },
        seatMap: { select: { zones: { select: { _count: { select: { seats: true } } } } } },
      },
    });
    let base: GateInfo = { gated: false, salesStartAt: null, opensAt: null };
    if (event) {
      // Standing zones of a seat map sell through their own ticket types, so seats + ticket types never double count.
      const seats = event.ticketMode === "SEATMAP" ? (event.seatMap?.zones.reduce((sum, z) => sum + z._count.seats, 0) ?? 0) : 0;
      const totalTickets = seats + event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
      const tierStarts = event.ticketTypes.map((tt) => tt.salesStart).filter((d): d is Date => d !== null);
      const salesStartAt = event.salesStartTime ?? (tierStarts.length > 0 ? new Date(Math.min(...tierStarts.map((d) => d.getTime()))) : null);
      base = {
        gated: event.highDemand || totalTickets > this.ticketThreshold,
        salesStartAt,
        opensAt: salesStartAt ? new Date(salesStartAt.getTime() - this.opensBeforeSaleMs) : null,
      };
    }
    this.gateCache.set(eventId, { base, expiresAt: Date.now() + GATE_CACHE_MS });
    return base;
  }

  /** Remaining sellable inventory for an event — GA ticket types' unsold count, or unbooked seats for a seat map. Null if the event doesn't exist (racing a delete). */
  private async availableCapacity(eventId: string): Promise<number | null> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        ticketMode: true,
        ticketTypes: { select: { quantityTotal: true, quantitySold: true } },
        seatMap: { select: { zones: { select: { seats: { select: { status: true } } } } } },
      },
    });
    if (!event) return null;

    const unsoldTiers = event.ticketTypes.reduce((sum, tt) => sum + Math.max(0, tt.quantityTotal - tt.quantitySold), 0);
    if (event.ticketMode === "SEATMAP") {
      const freeSeats = event.seatMap?.zones.reduce((sum, zone) => sum + zone.seats.filter((s) => s.status === "AVAILABLE").length, 0) ?? 0;
      return freeSeats + unsoldTiers; // standing zones sell by quantity through their ticket types
    }
    return unsoldTiers;
  }
}
