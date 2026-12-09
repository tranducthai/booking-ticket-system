import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { Actor, CurrentActor } from "../auth/current-actor.decorator";
import { RequireAuthGuard } from "../auth/require-auth.guard";
import { Role } from "../auth/role";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { CheckInDto } from "./dto/check-in.dto";
import { ListMineDto } from "./dto/list-mine.dto";
import { TicketsService } from "./tickets.service";

@Controller()
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  /** Static route: must stay above "tickets/:id". */
  @Get("tickets/checked-in/mine")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.CHECKER, Role.ORGANIZER, Role.ADMIN)
  checkedInByMe(@CurrentActor() actor: Actor, @Query() query: ListMineDto) {
    return this.ticketsService.listCheckedInBy(actor.userId!, query.page, query.limit);
  }

  @Get("tickets/mine")
  @UseGuards(RequireAuthGuard)
  listMine(@CurrentActor() actor: Actor, @Query() query: ListMineDto) {
    return this.ticketsService.listMine(actor.userId!, query);
  }

  /**
   * Public half of the Ed25519 ticket-signing key, for offline gate
   * scanners (docs/spec/13-refund-and-anti-fraud-design.md §3.1). Must be
   * registered before "tickets/:id".
   */
  @Get("tickets/signing-keys")
  signingKeys() {
    return this.ticketsService.signingKeys();
  }

  @Get("tickets/:id")
  @UseGuards(RequireAuthGuard)
  findOne(@Param("id") id: string, @CurrentActor() actor: Actor) {
    return this.ticketsService.findOwned(id, actor.userId!);
  }

  /**
   * Gate staff have their own CHECKER role (created by an admin); organizers and
   * admins can still scan too.
   * Scoped by event in the path so the gate can only admit tickets of the
   * event it is working (docs/spec/13 §3.3).
   */
  /** Gate lookup: verify a scan and return the holder's account and check-in history; nothing is marked used. */
  @Post("events/:eventId/check-in/preview")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN, Role.CHECKER)
  previewCheckIn(@Param("eventId") eventId: string, @CurrentActor() actor: Actor, @Body() dto: CheckInDto) {
    return this.ticketsService.previewCheckIn(eventId, dto.code, actor);
  }

  @Post("events/:eventId/check-in")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN, Role.CHECKER)
  checkIn(@Param("eventId") eventId: string, @CurrentActor() actor: Actor, @Body() dto: CheckInDto) {
    return this.ticketsService.checkIn(eventId, dto.code, actor);
  }

  @Get("events/:id/attendees")
  @UseGuards(RequireAuthGuard, RolesGuard)
  @Roles(Role.ORGANIZER, Role.ADMIN)
  attendees(@Param("id") id: string, @CurrentActor() actor: Actor) {
    return this.ticketsService.attendees(id, actor);
  }
}
