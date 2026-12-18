import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { InternalTokenGuard } from "../common/internal-token.guard";
import { TicketOwnerDto } from "./dto/ticket-owner.dto";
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

  /** booking-service: who holds a ticket and in what state, before it takes a refund request for it. */
  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.ticketsService.internalSummary(id);
  }

  /** booking-service: the holder cancels their own ticket (a free one, or once its refund request is approved). */
  @Post(":id/owner-cancel")
  ownerCancel(@Param("id") id: string, @Body() dto: TicketOwnerDto) {
    return this.ticketsService.cancelByOwner(id, dto.userId);
  }
}
