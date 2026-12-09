import { Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { InternalTokenGuard } from "../common/internal-token.guard";
import { WaitingRoomService } from "../waiting-room/waiting-room.service";
import { EventsService } from "./events.service";

/**
 * needing-reminder/mark-reminder-sent: notification-service's event-reminder
 * cron (see EventReminderService's doc comment).
 */
@Controller("internal/events")
@UseGuards(InternalTokenGuard)
export class InternalEventsController {
  constructor(
    private readonly eventsService: EventsService,
    private readonly waitingRoom: WaitingRoomService,
  ) {}

  /** booking-service's organizer statistics: the ids of every event this organizer owns. */
  @Get("by-organizer/:organizerId")
  byOrganizer(@Param("organizerId") organizerId: string) {
    return this.eventsService.findIdsByOrganizer(organizerId);
  }

  @Get(":id/online-access")
  onlineAccess(@Param("id") id: string) {
    return this.eventsService.findOnlineAccess(id);
  }

  @Get("needing-reminder")
  needingReminder(@Query("hoursBefore") hoursBefore?: string, @Query("bandHours") bandHours?: string) {
    return this.eventsService.findNeedingReminder(Number(hoursBefore) || 24, Number(bandHours) || 1);
  }

  @Post(":id/mark-reminder-sent")
  markReminderSent(@Param("id") id: string) {
    return this.eventsService.markReminderSent(id);
  }

  /**
   * Registered LAST — ":id" would otherwise swallow "needing-reminder".
   * Same body as the public GET /events/:id, minus its visibility rule —
   * booking-service (hold gating, organizer stats) and ticket-service
   * (ownership checks) must see drafts too.
   */
  @Get(":id")
  async findOne(@Param("id") id: string, @Query("forHold") forHold?: string) {
    const event = await this.eventsService.findByIdCached(id);
    if (forHold !== "1") return event;
    // booking-service's hold path: counts toward the event's arrival rate, and reports the event as gated
    // (highDemand) when the queue is on — switched on by the organizer or automatically by load.
    await this.waitingRoom.noteArrival(id);
    return { ...event, highDemand: await this.waitingRoom.isGated(id, !!event.highDemand) };
  }
}
