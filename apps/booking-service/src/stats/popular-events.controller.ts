import { Controller, Get, Logger } from "@nestjs/common";
import { EventServiceClient } from "../event-client/event-service.client";
import { Prisma } from "../generated/prisma";
import { PrismaService } from "../prisma/prisma.service";
import { paidOrderSql } from "./paid-orders";

const WINDOW_DAYS = 10;
const TOP = 5;
/** Looked at, best first, until TOP of them can still be bought. */
const CANDIDATES = 25;
const CACHE_MS = 60_000;

/**
 * Public: the home page's "Sự kiện nổi bật" — the events whose tickets were bought the most in the last 10 days,
 * among those still on sale to the public (published, made public, not ended). Only ids go out: how many were sold
 * is not public information.
 */
@Controller("popular-events")
export class PopularEventsController {
  private readonly logger = new Logger(PopularEventsController.name);
  private cache?: { until: number; eventIds: string[] };

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventServiceClient,
  ) {}

  @Get()
  async list(): Promise<{ eventIds: string[] }> {
    if (this.cache && this.cache.until > Date.now()) return { eventIds: this.cache.eventIds };
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
    const O = this.prisma.table("Order");
    const I = this.prisma.table("OrderItem");
    // First sales only: a (past) resale moved a ticket that was already counted; refunded / voided tickets don't count.
    const rows = await this.prisma.$queryRaw<Array<{ eventId: string }>>(Prisma.sql`
      SELECT o."eventId"
      FROM ${I} i JOIN ${O} o ON o."id" = i."orderId"
      WHERE o."kind" = 'TICKETS' AND o."eventId" IS NOT NULL AND o."createdAt" >= ${since} AND i."refundedAt" IS NULL AND ${paidOrderSql(I)}
      GROUP BY o."eventId"
      ORDER BY SUM(i."quantity") DESC, MAX(o."createdAt") DESC
      LIMIT ${CANDIDATES}
    `);

    const eventIds: string[] = [];
    for (const { eventId } of rows) {
      if (eventIds.length === TOP) break;
      try {
        const event = await this.events.getEvent(eventId);
        if (event.status === "PUBLISHED" && event.isPublic && new Date(event.endTime).getTime() > Date.now()) eventIds.push(eventId);
      } catch (err) {
        this.logger.warn(`Popular events: skipped ${eventId}: ${(err as Error).message}`);
      }
    }
    this.cache = { until: Date.now() + CACHE_MS, eventIds };
    return { eventIds };
  }
}
