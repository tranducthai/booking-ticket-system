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

  /** booking-service: the holder cancels their own ticket (no refund). */
  @Post(":id/owner-cancel")
  ownerCancel(@Param("id") id: string, @Body() dto: TicketOwnerDto) {
    return this.ticketsService.cancelByOwner(id, dto.userId);
  }
}
