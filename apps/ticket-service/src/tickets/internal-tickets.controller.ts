import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { InternalTokenGuard } from "../common/internal-token.guard";
import { ResaleLockDto } from "./dto/resale-lock.dto";
import { TicketsService } from "./tickets.service";

/**
 * by-event: notification-service (event-reminder cron, event-canceled notice).
 */
@Controller("internal/tickets")
@UseGuards(InternalTokenGuard)
export class InternalTicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get("by-event/:eventId")
  byEvent(@Param("eventId") eventId: string, @Query("includeEventCanceled") includeEventCanceled?: string) {
    return this.ticketsService.attendeeUserIdsForEvent(eventId, includeEventCanceled === "true");
  }

  /** booking-service's resale listings: lock on listing, unlock on withdraw/expiry, transfer once sold. */
  @Post(":id/resale-lock")
  resaleLock(@Param("id") id: string, @Body() dto: ResaleLockDto) {
    return this.ticketsService.lockForResale(id, dto.userId);
  }

  @Post(":id/resale-unlock")
  resaleUnlock(@Param("id") id: string) {
    return this.ticketsService.unlockFromResale(id);
  }

  /** booking-service: the holder cancels their own ticket (no refund). */
  @Post(":id/owner-cancel")
  ownerCancel(@Param("id") id: string, @Body() dto: ResaleLockDto) {
    return this.ticketsService.cancelByOwner(id, dto.userId);
  }

  @Post(":id/resale-transfer")
  resaleTransfer(@Param("id") id: string) {
    return this.ticketsService.transferResold(id);
  }
}
